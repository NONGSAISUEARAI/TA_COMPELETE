using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.Colors;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.EditorInput;
using Autodesk.AutoCAD.Geometry;
using Autodesk.AutoCAD.Runtime;
using App = Autodesk.AutoCAD.ApplicationServices.Core.Application;

[assembly: System.Runtime.Versioning.TargetFramework(".NETCoreApp,Version=v8.0")]

namespace TA.AddAttribute
{
    public sealed class AttributeSpec
    {
        public string Tag, Prompt, Value, Style, Layer, Color;
        public Point3d Position;
        public double Height, Rotation;
        public AttachmentPoint Justify;
        public bool Invisible, Constant, Preset, Verify, LockPosition;
    }

    public sealed class AddResult
    {
        public int Definitions, References, Preserved;
    }

    public static class Engine
    {
        // One transaction for the entire request. No ATTSYNC, no erasing or
        // resetting existing references, and no automatic file save.
        public static AddResult Apply(Database db, ObjectId[] selected,
            string scope, IList<AttributeSpec> specs, Point3d? pickedWorld)
        {
            if (scope != "Selected" && scope != "All")
                throw new ArgumentException("UPDATE-SCOPE must be Selected or All.");
            if (selected == null || selected.Length == 0)
                throw new ArgumentException("Select at least one block.");
            if (!db.UndoRecording)
                throw new InvalidOperationException("Enable drawing Undo recording before adding Attributes (required for rollback).");
            ValidateSpecs(specs);
            Database previous = HostApplicationServices.WorkingDatabase;
            HostApplicationServices.WorkingDatabase = db;
            try
            {
                using (Transaction tr = db.TransactionManager.StartTransaction())
                {
                    var groups = new Dictionary<ObjectId, List<ObjectId>>();
                    foreach (ObjectId id in selected.Distinct())
                    {
                        if (id.Database != db || id.IsErased)
                            throw new ArgumentException("Selection belongs to another drawing or was erased.");
                        var br = tr.GetObject(id, OpenMode.ForRead) as BlockReference;
                        if (br == null || br is MInsertBlock)
                            throw new ArgumentException("Only ordinary or dynamic block references are supported (no MINSERT).");
                        ObjectId definitionId = br.IsDynamicBlock
                            ? br.DynamicBlockTableRecord : br.BlockTableRecord;
                        var def = (BlockTableRecord)tr.GetObject(definitionId, OpenMode.ForRead);
                        if (def.IsLayout || def.IsFromExternalReference || def.IsFromOverlayReference ||
                            def.IsDependent || (def.IsAnonymous && !def.IsDynamicBlock))
                            throw new ArgumentException("Unsupported block definition: " + def.Name);
                        if (!groups.TryGetValue(definitionId, out List<ObjectId> members))
                            groups.Add(definitionId, members = new List<ObjectId>());
                        members.Add(id);
                    }
                    if (pickedWorld.HasValue && groups.Count != 1)
                        throw new ArgumentException("Pick Position requires blocks of one definition. Use Preset Position for mixed block names.");

                    var result = new AddResult();
                    var styles = (TextStyleTable)tr.GetObject(db.TextStyleTableId, OpenMode.ForRead);
                    foreach (var pair in groups)
                    {
                        var def = (BlockTableRecord)tr.GetObject(pair.Key, OpenMode.ForWrite);
                        var representative = (BlockReference)tr.GetObject(pair.Value[0], OpenMode.ForRead);
                        Vector3d offset = pickedWorld.HasValue
                            ? pickedWorld.Value.TransformBy(representative.BlockTransform.Inverse()) - specs[0].Position
                            : new Vector3d(0, 0, 0);
                        var definitions = new Dictionary<string, AttributeDefinition>(StringComparer.OrdinalIgnoreCase);
                        var requestedTags = new HashSet<string>(specs.Select(s => s.Tag), StringComparer.OrdinalIgnoreCase);
                        foreach (ObjectId child in def)
                        {
                            var ad = tr.GetObject(child, OpenMode.ForRead) as AttributeDefinition;
                            if (ad == null || !requestedTags.Contains(ad.Tag)) continue;
                            if (definitions.ContainsKey(ad.Tag))
                                throw new InvalidOperationException("Duplicate existing Tag in block " + def.Name + ": " + ad.Tag);
                            definitions.Add(ad.Tag, ad);
                        }
                        bool changed = false;
                        foreach (AttributeSpec s in specs)
                        {
                            // Existing definition wins, including all its properties/defaults.
                            if (definitions.ContainsKey(s.Tag)) continue;
                            if (!styles.Has(s.Style))
                                throw new ArgumentException("Text style does not exist: " + s.Style);
                            ObjectId layerId = EnsureLayer(db, tr, s.Layer);
                            var ad = new AttributeDefinition
                            {
                                Tag = s.Tag.ToUpperInvariant(), Prompt = s.Prompt,
                                TextString = s.Value, Position = s.Position + offset,
                                Height = s.Height, Rotation = s.Rotation * Math.PI / 180.0,
                                Justify = s.Justify, TextStyleId = styles[s.Style], LayerId = layerId,
                                Invisible = s.Invisible, Constant = s.Constant,
                                Preset = s.Preset, Verifiable = s.Verify,
                                LockPositionInBlock = s.LockPosition
                            };
                            using (Color color = ParseColor(s.Color)) ad.Color = color;
                            if (s.Justify != AttachmentPoint.BaseLeft) ad.AlignmentPoint = ad.Position;
                            def.AppendEntity(ad);
                            tr.AddNewlyCreatedDBObject(ad, true);
                            ad.AdjustAlignment(db);
                            definitions.Add(s.Tag, ad);
                            result.Definitions++;
                            changed = true;
                        }
                        if (changed && def.IsDynamicBlock) def.UpdateAnonymousBlocks();
                        var referenceIds = new HashSet<ObjectId>(pair.Value);
                        if (scope == "All")
                        {
                            foreach (ObjectId id in def.GetBlockReferenceIds(true, false)) referenceIds.Add(id);
                            if (def.IsDynamicBlock)
                                foreach (ObjectId anonymousId in def.GetAnonymousBlockIds())
                                {
                                    var anonymous = (BlockTableRecord)tr.GetObject(anonymousId, OpenMode.ForRead);
                                    foreach (ObjectId id in anonymous.GetBlockReferenceIds(true, false)) referenceIds.Add(id);
                                }
                        }
                        foreach (ObjectId id in referenceIds)
                        {
                            var br = (BlockReference)tr.GetObject(id, OpenMode.ForRead);
                            if (br is MInsertBlock)
                                throw new InvalidOperationException("A matching reference is an unsupported MINSERT. No changes committed.");
                            var existing = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                            foreach (ObjectId attributeId in br.AttributeCollection)
                            {
                                var ar = tr.GetObject(attributeId, OpenMode.ForRead) as AttributeReference;
                                if (ar != null) existing.Add(ar.Tag);
                            }
                            foreach (AttributeDefinition ad in definitions.Values)
                            {
                                // Constants belong to the shared definition, not AttributeCollection.
                                if (ad.Constant) continue;
                                if (existing.Contains(ad.Tag)) { result.Preserved++; continue; }
                                var sourceLayer = (LayerTableRecord)tr.GetObject(br.LayerId, OpenMode.ForRead);
                                if (sourceLayer.IsLocked)
                                    throw new InvalidOperationException("Block is on locked layer: " + sourceLayer.Name + ". No changes committed.");
                                if (!br.IsWriteEnabled) br.UpgradeOpen();
                                var ar = new AttributeReference();
                                ar.SetAttributeFromBlock(ad, br.BlockTransform);
                                ar.TextString = ad.TextString;
                                br.AttributeCollection.AppendAttribute(ar);
                                tr.AddNewlyCreatedDBObject(ar, true);
                                ar.AdjustAlignment(db);
                                existing.Add(ad.Tag);
                                result.References++;
                            }
                            if (br.IsWriteEnabled) br.RecordGraphicsModified(true);
                        }
                    }
                    tr.Commit();
                    return result;
                }
            }
            finally { HostApplicationServices.WorkingDatabase = previous; }
        }

        public static void ValidateSpecs(IList<AttributeSpec> specs)
        {
            if (specs == null || specs.Count == 0) throw new ArgumentException("Preset has no attributes.");
            var tags = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var s in specs)
            {
                if (string.IsNullOrWhiteSpace(s.Tag) || s.Tag.Any(char.IsWhiteSpace) || s.Tag.Contains('!'))
                    throw new ArgumentException("Tag must be nonempty, with no whitespace or !.");
                if (!tags.Add(s.Tag)) throw new ArgumentException("Duplicate Tag in preset: " + s.Tag);
                if (!double.IsFinite(s.Height) || s.Height <= 0 || !double.IsFinite(s.Rotation) ||
                    !double.IsFinite(s.Position.X) || !double.IsFinite(s.Position.Y) || !double.IsFinite(s.Position.Z))
                    throw new ArgumentException("Position/rotation must be finite; height must be positive.");
                if (string.IsNullOrWhiteSpace(s.Style) || string.IsNullOrWhiteSpace(s.Layer))
                    throw new ArgumentException("STYLE and LAYER must be nonempty.");
                if (!Enum.IsDefined(typeof(AttachmentPoint), s.Justify) ||
                    s.Justify == AttachmentPoint.BaseAlign || s.Justify == AttachmentPoint.BaseFit)
                    throw new ArgumentException("Use a text justification such as BaseLeft or MiddleCenter (no Align/Fit).");
                using (Color color = ParseColor(s.Color)) { }
            }
        }

        private static ObjectId EnsureLayer(Database db, Transaction tr, string name)
        {
            var table = (LayerTable)tr.GetObject(db.LayerTableId, OpenMode.ForRead);
            if (table.Has(name)) return table[name];
            SymbolUtilityServices.ValidateSymbolName(name, false);
            table.UpgradeOpen();
            var layer = new LayerTableRecord { Name = name };
            ObjectId id = table.Add(layer); tr.AddNewlyCreatedDBObject(layer, true);
            return id;
        }

        private static Color ParseColor(string value)
        {
            value = (value ?? "").ToUpperInvariant();
            if (value == "BYLAYER") return Color.FromColorIndex(ColorMethod.ByLayer, 256);
            if (value == "BYBLOCK") return Color.FromColorIndex(ColorMethod.ByBlock, 0);
            if (value.StartsWith("ACI:") && short.TryParse(value.Substring(4), out short index) && index >= 1 && index <= 255)
                return Color.FromColorIndex(ColorMethod.ByAci, index);
            if (value.StartsWith("RGB:"))
            {
                string[] rgb = value.Substring(4).Split(',');
                if (rgb.Length == 3 && byte.TryParse(rgb[0], out byte r) && byte.TryParse(rgb[1], out byte g) && byte.TryParse(rgb[2], out byte b))
                    return Color.FromRgb(r, g, b);
            }
            throw new ArgumentException("Invalid COLOR: " + value);
        }
    }

    public sealed class Commands
    {
        [LispFunction("TA_ADDATT_READY_V1")]
        public static bool Ready(ResultBuffer args) { return true; }

        // selection, scope, collision-policy, rows, optional WCS anchor.
        // Each row: tag prompt default x y z height degrees justify style
        // layer color invisible constant preset verify lock-position.
        [LispFunction("TA_ADDATT_APPLY_V1")]
        public static ResultBuffer Apply(ResultBuffer args)
        {
            try
            {
                TypedValue[] values = args?.AsArray() ?? Array.Empty<TypedValue>();
                int position = 0;
                var arguments = new List<object>();
                while (position < values.Length) arguments.Add(Read(values, ref position));
                if (arguments.Count != 5 || !(arguments[0] is SelectionSet selection))
                    throw new ArgumentException("Expected selection, scope, policy, attribute rows, anchor/nil.");
                if (Text(arguments[2]) != "Skip") throw new ArgumentException("IF-TAG-EXISTS supports Skip only.");
                var rows = arguments[3] as List<object>;
                if (rows == null) throw new ArgumentException("ATTRIBUTES must be a list.");
                var specs = new List<AttributeSpec>();
                foreach (object item in rows)
                {
                    var row = item as List<object>;
                    if (row == null || row.Count != 17) throw new ArgumentException("Each attribute requires 17 fields.");
                    if (!Enum.TryParse(Text(row[8]), true, out AttachmentPoint justify))
                        throw new ArgumentException("Invalid JUSTIFY: " + Text(row[8]));
                    specs.Add(new AttributeSpec
                    {
                        Tag = Text(row[0]), Prompt = Text(row[1]), Value = Text(row[2]),
                        Position = new Point3d(Number(row[3]), Number(row[4]), Number(row[5])),
                        Height = Number(row[6]), Rotation = Number(row[7]), Justify = justify,
                        Style = Text(row[9]), Layer = Text(row[10]), Color = Text(row[11]),
                        Invisible = Flag(row[12]), Constant = Flag(row[13]), Preset = Flag(row[14]),
                        Verify = Flag(row[15]), LockPosition = Flag(row[16])
                    });
                }
                Point3d? anchor = null;
                if (arguments[4] is Point3d p) anchor = p;
                else if (arguments[4] is List<object> xyz && xyz.Count == 3)
                    anchor = new Point3d(Number(xyz[0]), Number(xyz[1]), Number(xyz[2]));
                else if (arguments[4] != null) throw new ArgumentException("Anchor must be a 3D WCS point or nil.");
                var doc = App.DocumentManager.MdiActiveDocument;
                if (doc == null) throw new InvalidOperationException("No active drawing.");
                AddResult result = Engine.Apply(doc.Database, selection.GetObjectIds(), Text(arguments[1]), specs, anchor);
                doc.Editor.Regen();
                return Result(true, result.Definitions, result.References, result.Preserved, "Attributes added; existing attributes preserved.");
            }
            catch (System.Exception ex) { return Result(false, 0, 0, 0, ex.Message); }
        }

        private static object Read(TypedValue[] values, ref int index)
        {
            TypedValue value = values[index++];
            if (value.TypeCode == (int)LispDataType.ListBegin)
            {
                var list = new List<object>();
                while (index < values.Length && values[index].TypeCode != (int)LispDataType.ListEnd)
                    list.Add(Read(values, ref index));
                if (index >= values.Length) throw new ArgumentException("Unterminated Lisp list.");
                index++;
                return list;
            }
            if (value.TypeCode == (int)LispDataType.Nil) return null;
            if (value.TypeCode == (int)LispDataType.ListEnd) throw new ArgumentException("Unexpected list end.");
            return value.Value;
        }
        private static string Text(object value) { return Convert.ToString(value, CultureInfo.InvariantCulture) ?? ""; }
        private static double Number(object value) { if (value == null) throw new ArgumentException("Missing numeric value."); return Convert.ToDouble(value, CultureInfo.InvariantCulture); }
        private static bool Flag(object value) { double number = Number(value); if (number != 0 && number != 1) throw new ArgumentException("Flags must be 0 or 1."); return number == 1; }
        private static ResultBuffer Result(bool ok, int defs, int refs, int kept, string message)
        {
            return new ResultBuffer(new TypedValue((int)LispDataType.ListBegin),
                new TypedValue((int)LispDataType.Int32, ok ? 1 : 0),
                new TypedValue((int)LispDataType.Int32, defs),
                new TypedValue((int)LispDataType.Int32, refs),
                new TypedValue((int)LispDataType.Int32, kept),
                new TypedValue((int)LispDataType.Text, message),
                new TypedValue((int)LispDataType.ListEnd));
        }
    }
}
