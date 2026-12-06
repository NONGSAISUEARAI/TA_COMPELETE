using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.Geometry;
using Autodesk.AutoCAD.Runtime;
using App = Autodesk.AutoCAD.ApplicationServices.Core.Application;

namespace TA.AddAttribute.Tests
{
    public static class Integration
    {
        private static readonly List<string> Log = new List<string>();
        private const string ResultPath = @"C:\TA\TA_COMPELETE\GPT CODE\TA_ADD_ATTRIBUTE\tests\result.txt";
        [CommandMethod("TAADDATTTESTS")]
        public static void Run()
        {
            try
            {
                TestSelectedAllAndRepeat();
                TestPositionAndProperties();
                TestRollback();
                TestValidation();
                Log.Add("ALL PASSED");
            }
            catch (System.Exception ex) { Log.Add("FAILED: " + ex); }
            File.WriteAllLines(ResultPath, Log);
            App.DocumentManager.MdiActiveDocument.Editor.WriteMessage("\n" + string.Join("\n", Log));
        }
        private static AttributeSpec Spec(string tag, string value = "DEFAULT")
        {
            return new AttributeSpec { Tag = tag, Prompt = tag, Value = value,
                Position = new Point3d(1, 2, 0), Height = 2.5, Rotation = 15,
                Justify = AttachmentPoint.BaseLeft, Style = "Standard", Layer = "0",
                Color = "BYLAYER", LockPosition = true };
        }
        private static void Check(bool condition, string label)
        {
            if (!condition) throw new InvalidOperationException(label);
            Log.Add("PASS: " + label);
        }
        private static void TestSelectedAllAndRepeat()
        {
            using (var f = new Fixture())
            {
                var specs = new[] { Spec("CODE"), Spec("WIDTH"), Spec("KEEP", "REPLACEMENT") };
                var old = f.Read(f.Blocks[0], "KEEP");
                AddResult first = Engine.Apply(f.Db, new[] { f.Blocks[0] }, "Selected", specs, null);
                Check(first.Definitions == 2 && first.References == 2, "multi-Attribute preset creates two definitions and references");
                Check(f.Count(f.Blocks[1]) == 1 && f.Count(f.Blocks[2]) == 1, "Selected leaves unselected AttributeCollections unchanged");
                Check(f.Read(f.Blocks[0], "KEEP") == old, "existing value/position/height/rotation preserved");
                Engine.Apply(f.Db, new[] { f.Blocks[0] }, "All", specs, null);
                Check(f.Blocks.All(id => f.Count(id) == 3), "All updates all references of selected definition");
                Check(f.Read(f.Blocks[0], "KEEP") == old, "All also preserves customized original attribute");
                var repeated = Engine.Apply(f.Db, f.Blocks, "All", specs, null);
                Check(repeated.Definitions == 0 && repeated.References == 0, "repeat does not duplicate Tags");
                var altered = new[] { Spec("CODE", "SHOULD_NOT_REPLACE") };
                Engine.Apply(f.Db, f.Blocks, "All", altered, null);
                Check(f.Value(f.Blocks[0], "CODE") == "DEFAULT", "Skip retains an existing Tag's value and definition");
            }
        }
        private static void TestPositionAndProperties()
        {
            using (var f = new Fixture())
            {
                var s = Spec("POSITION");
                s.Position = new Point3d(3, 4, 0); s.Justify = AttachmentPoint.MiddleCenter;
                s.Color = "RGB:12,34,56"; s.Layer = "ATTRIBUTE_TEST"; s.Invisible = true;
                Engine.Apply(f.Db, f.Blocks, "Selected", new[] { s }, null);
                using (var tr = f.Db.TransactionManager.StartTransaction())
                {
                    foreach (ObjectId id in f.Blocks)
                    {
                        var br = (BlockReference)tr.GetObject(id, OpenMode.ForRead);
                        var ar = Find(tr, br, "POSITION");
                        Check(ar.AlignmentPoint.DistanceTo(s.Position.TransformBy(br.BlockTransform)) < 1e-7,
                            "aligned attribute follows reference rotation/scale/mirroring");
                        Check(ar.Layer == "ATTRIBUTE_TEST" && ar.Invisible && ar.Color.Red == 12 && ar.Color.Blue == 56,
                            "new attribute inherits preset layer/color/invisibility");
                    }
                }
                Point3d picked = new Point3d(137, 221, 0);
                Engine.Apply(f.Db, new[] { f.Blocks[0] }, "Selected", new[] { Spec("PICKED") }, picked);
                using (var tr = f.Db.TransactionManager.StartTransaction())
                {
                    var br = (BlockReference)tr.GetObject(f.Blocks[0], OpenMode.ForRead);
                    Check(Find(tr, br, "PICKED").Position.DistanceTo(picked) < 1e-7, "picked WCS anchor maps back into rotated/scaled block");
                }
                var constant = Spec("CONSTANT"); constant.Constant = true;
                var result = Engine.Apply(f.Db, f.Blocks, "All", new[] { constant }, null);
                Check(result.Definitions == 1 && result.References == 0, "constant uses shared ATTDEF without instance ATTRIB");
            }
        }
        private static void TestRollback()
        {
            using (var f = new Fixture())
            {
                using (var tr = f.Db.TransactionManager.StartTransaction())
                {
                    var table = (LayerTable)tr.GetObject(f.Db.LayerTableId, OpenMode.ForWrite);
                    var layer = new LayerTableRecord { Name = "LOCKED_TEST", IsLocked = true };
                    var id = table.Add(layer); tr.AddNewlyCreatedDBObject(layer, true);
                    ((BlockReference)tr.GetObject(f.Blocks[1], OpenMode.ForWrite)).LayerId = id;
                    tr.Commit();
                }
                var s = Spec("ROLLBACK"); s.Layer = "ROLLBACK_LAYER";
                bool failed = false;
                try { Engine.Apply(f.Db, new[] { f.Blocks[0] }, "All", new[] { s }, null); }
                catch (InvalidOperationException) { failed = true; }
                Check(failed, "locked reference aborts All request");
                using (var tr = f.Db.TransactionManager.StartTransaction())
                {
                    var def = (BlockTableRecord)tr.GetObject(f.Definition, OpenMode.ForRead);
                    Check(!def.Cast<ObjectId>().Any(id => tr.GetObject(id, OpenMode.ForRead) is AttributeDefinition a && a.Tag == "ROLLBACK"),
                        "failure rolls back new ATTDEF");
                    Check(!((LayerTable)tr.GetObject(f.Db.LayerTableId, OpenMode.ForRead)).Has("ROLLBACK_LAYER"),
                        "failure rolls back newly created layer");
                }
                Check(f.Blocks.All(id => f.Count(id) == 1), "failure rolls back all added reference Attributes");
            }
        }
        private static void TestValidation()
        {
            bool failed = false;
            try { Engine.ValidateSpecs(new[] { Spec("CODE"), Spec("code") }); }
            catch (ArgumentException) { failed = true; }
            Check(failed, "case-insensitive duplicate preset Tags rejected");
            using (var f = new Fixture())
            {
                var bad = Spec("BAD_STYLE"); bad.Style = "MISSING_STYLE";
                failed = false;
                try { Engine.Apply(f.Db, f.Blocks, "Selected", new[] { bad }, null); }
                catch (ArgumentException) { failed = true; }
                Check(failed && f.Blocks.All(id => f.Count(id) == 1), "missing text style rejected without changing references");
            }
            using (var empty = new ResultBuffer())
            using (var result = Commands.Apply(empty))
                Check(Convert.ToInt32(result.AsArray()[1].Value) == 0, "Lisp API reports invalid arguments as failure");
        }
        private static AttributeReference Find(Transaction tr, BlockReference br, string tag)
        {
            return br.AttributeCollection.Cast<ObjectId>().Select(id => tr.GetObject(id, OpenMode.ForRead))
                .OfType<AttributeReference>().Single(a => a.Tag == tag);
        }
        private sealed class Fixture : IDisposable
        {
            public readonly Database Db = new Database(true, true);
            public ObjectId Definition;
            public ObjectId[] Blocks;
            public Fixture()
            {
                // Side databases default to Undo off, unlike an active drawing.
                Db.DisableUndoRecording(false);
                using (var tr = Db.TransactionManager.StartTransaction())
                {
                    var table = (BlockTable)tr.GetObject(Db.BlockTableId, OpenMode.ForWrite);
                    var def = new BlockTableRecord { Name = "TA_ATTRIBUTE_TEST" };
                    Definition = table.Add(def); tr.AddNewlyCreatedDBObject(def, true);
                    var line = new Line(Point3d.Origin, new Point3d(10, 0, 0));
                    def.AppendEntity(line); tr.AddNewlyCreatedDBObject(line, true);
                    var ad = new AttributeDefinition { Tag = "KEEP", Prompt = "KEEP", TextString = "ORIGINAL", Height = 1,
                        Position = new Point3d(2, 2, 0) };
                    def.AppendEntity(ad); tr.AddNewlyCreatedDBObject(ad, true);
                    var model = (BlockTableRecord)tr.GetObject(table[BlockTableRecord.ModelSpace], OpenMode.ForWrite);
                    var ids = new List<ObjectId>();
                    for (int i = 0; i < 3; i++)
                    {
                        var br = new BlockReference(new Point3d(100 + i * 50, 200, 0), Definition);
                        if (i == 0) { br.Rotation = 0.43; br.ScaleFactors = new Scale3d(2, 3, 1); }
                        if (i == 1) br.ScaleFactors = new Scale3d(-1, 1, 1);
                        ids.Add(model.AppendEntity(br)); tr.AddNewlyCreatedDBObject(br, true);
                        var ar = new AttributeReference(); ar.SetAttributeFromBlock(ad, br.BlockTransform);
                        ar.TextString = "USER_" + i; ar.Position += new Vector3d(7, 11, 0);
                        ar.Height = 3; ar.Rotation += 0.1;
                        br.AttributeCollection.AppendAttribute(ar); tr.AddNewlyCreatedDBObject(ar, true);
                    }
                    Blocks = ids.ToArray();
                    tr.Commit();
                }
            }
            public int Count(ObjectId id)
            {
                using (var tr = Db.TransactionManager.StartTransaction())
                    return ((BlockReference)tr.GetObject(id, OpenMode.ForRead)).AttributeCollection.Count;
            }
            public string Value(ObjectId id, string tag)
            {
                using (var tr = Db.TransactionManager.StartTransaction())
                    return Find(tr, (BlockReference)tr.GetObject(id, OpenMode.ForRead), tag).TextString;
            }
            public string Read(ObjectId id, string tag)
            {
                using (var tr = Db.TransactionManager.StartTransaction())
                {
                    var a = Find(tr, (BlockReference)tr.GetObject(id, OpenMode.ForRead), tag);
                    return a.TextString + "|" + a.Position + "|" + a.Height + "|" + a.Rotation;
                }
            }
            public void Dispose() { Db.Dispose(); }
        }
    }
}
