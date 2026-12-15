using System;
using System.Linq;
using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.EditorInput;
using Autodesk.AutoCAD.Geometry;
using Autodesk.AutoCAD.LayerManager;
using Autodesk.AutoCAD.Runtime;

public static class MahSmokeTests
{
    private static ObjectId[] ids;
    private static ObjectId[] boundaryIds;

    [CommandMethod("MAH_TEST_CREATE")]
    public static void Create()
    {
        var db = Application.DocumentManager.MdiActiveDocument.Database;
        ids = new ObjectId[2];
        boundaryIds = new ObjectId[2];
        using (var tr = db.TransactionManager.StartTransaction())
        {
            var layers = (LayerTable)tr.GetObject(db.LayerTableId, OpenMode.ForWrite);
            foreach (string name in new[] { "MAH_SOURCE", "MAH_SECOND" })
                if (!layers.Has(name))
                {
                    var layer = new LayerTableRecord { Name = name };
                    layers.Add(layer);
                    tr.AddNewlyCreatedDBObject(layer, true);
                }
            var space = (BlockTableRecord)tr.GetObject(db.CurrentSpaceId, OpenMode.ForWrite);
            for (int i = 0; i < 2; i++)
            {
                var circle = new Circle(new Point3d(i * 30, 0, 0), Vector3d.ZAxis, 10);
                circle.LayerId = layers[i == 0 ? "MAH_SOURCE" : "MAH_SECOND"];
                space.AppendEntity(circle);
                tr.AddNewlyCreatedDBObject(circle, true);
                boundaryIds[i] = circle.ObjectId;
                var hatch = new Hatch();
                space.AppendEntity(hatch);
                tr.AddNewlyCreatedDBObject(hatch, true);
                hatch.LayerId = layers[i == 0 ? "MAH_SOURCE" : "MAH_SECOND"];
                hatch.ColorIndex = 3;
                hatch.SetHatchPattern(HatchPatternType.PreDefined, "ANSI31");
                hatch.PatternScale = 2;
                hatch.PatternAngle = 0.3;
                hatch.Associative = true;
                hatch.AppendLoop(HatchLoopTypes.External, new ObjectIdCollection(new[] { circle.ObjectId }));
                hatch.EvaluateHatch(true);
                ids[i] = hatch.ObjectId;
            }
            tr.Commit();
        }
    }

    [LispFunction("TA_MAH_TEST_SELECTION")]
    public static object Selection(ResultBuffer args)
    {
        return SelectionSet.FromObjectIds(ids);
    }

    [LispFunction("TA_MAH_TEST_BOUNDARIES")]
    public static object Boundaries(ResultBuffer args)
    {
        return SelectionSet.FromObjectIds(boundaryIds);
    }

    [LispFunction("TA_MAH_TEST_OBJECT_FILTERS")]
    public static object ObjectFilters(ResultBuffer args)
    {
        int mode = Convert.ToInt32(args.AsArray()[0].Value);
        var db = Application.DocumentManager.MdiActiveDocument.Database;
        var root = db.LayerFilters.Root ?? new LayerFilter { Name = "All" };
        foreach (LayerFilter child in root.NestedFilters.Cast<LayerFilter>().ToArray())
            if (child.AllowDelete && (child.Name == "PROJECT" || child.Name == "WRONG_CURRENT_FILTER"))
                root.NestedFilters.Remove(child);
        var parent = new LayerGroup { Name = "PROJECT" };
        var a = new LayerGroup { Name = "PP18" };
        var b = new LayerGroup { Name = "PP19" };
        var unrelated = new LayerGroup { Name = "WRONG_CURRENT_FILTER" };
        using (var tr = db.TransactionManager.StartTransaction())
        {
            var table = (LayerTable)tr.GetObject(db.LayerTableId, OpenMode.ForWrite);
            foreach (string name in new[] { "PP18-HATCH", "PP19-HATCH", "WRONG-HATCH", "PP18-HATCH-ALT" })
                if (!table.Has(name))
                {
                    var layer = new LayerTableRecord { Name = name };
                    table.Add(layer);
                    tr.AddNewlyCreatedDBObject(layer, true);
                }
            a.LayerIds.Add(table["MAH_SOURCE"]);
            if (mode != 1 && mode != 7) a.LayerIds.Add(table["PP18-HATCH"]);
            if (mode == 4) a.LayerIds.Add(table["PP18-HATCH-ALT"]);
            if (mode == 3)
            {
                var duplicate = new LayerGroup { Name = "PP18-ALT" };
                duplicate.LayerIds.Add(table["MAH_SOURCE"]);
                duplicate.LayerIds.Add(table["PP18-HATCH-ALT"]);
                parent.NestedFilters.Add(duplicate);
            }
            b.LayerIds.Add(table["MAH_SECOND"]);
            b.LayerIds.Add(table["PP19-HATCH"]);
            unrelated.LayerIds.Add(table["0"]);
            unrelated.LayerIds.Add(table["WRONG-HATCH"]);
            var target = (LayerTableRecord)tr.GetObject(table["PP18-HATCH"], OpenMode.ForWrite);
            target.IsLocked = mode == 2 || mode == 6;
            if (mode >= 5)
            {
                var cutA = new LayerGroup { Name = "PP18_CUT_COLOR_1" };
                cutA.LayerIds.Add(table["MAH_SOURCE"]);
                a.NestedFilters.Add(cutA);
                if (mode != 7)
                {
                    var hatchA = new LayerGroup { Name = "PP18_HATCH_" };
                    hatchA.LayerIds.Add(table["PP18-HATCH"]);
                    a.NestedFilters.Add(hatchA);
                }
                var cutB = new LayerGroup { Name = "PP19_CUT_COLOR_1" };
                cutB.LayerIds.Add(table["MAH_SECOND"]);
                b.NestedFilters.Add(cutB);
                var hatchB = new LayerGroup { Name = "PP19_HATCH_" };
                hatchB.LayerIds.Add(table["PP19-HATCH"]);
                b.NestedFilters.Add(hatchB);
            }
            tr.Commit();
        }
        parent.NestedFilters.Add(a);
        parent.NestedFilters.Add(b);
        root.NestedFilters.Add(parent);
        root.NestedFilters.Add(unrelated);
        db.LayerFilters = new LayerFilterTree(root, unrelated);
        return true;
    }

    [LispFunction("TA_MAH_TEST_NEW_HATCHES")]
    public static object NewHatches(ResultBuffer args)
    {
        bool expectCreated = Convert.ToInt32(args.AsArray()[0].Value) != 0;
        var doc = Application.DocumentManager.MdiActiveDocument;
        using (var tr = doc.Database.TransactionManager.StartTransaction())
        {
            var space = (BlockTableRecord)tr.GetObject(doc.Database.CurrentSpaceId, OpenMode.ForRead);
            var hatches = space.Cast<ObjectId>().Where(id => !ids.Contains(id))
                .Select(id => tr.GetObject(id, OpenMode.ForRead)).OfType<Hatch>().ToList();
            bool valid = expectCreated ? hatches.Count == 2 : hatches.Count == 0;
            if (expectCreated && valid)
                for (int i = 0; i < 2; i++)
                {
                    string layer = i == 0 ? "PP18-HATCH" : "PP19-HATCH";
                    var hatch = hatches.SingleOrDefault(item => item.Layer == layer);
                    valid &= hatch != null && hatch.Associative && hatch.NumberOfLoops == 1 &&
                        hatch.PatternName == "DOTS" && Math.Abs(hatch.PatternScale - 0.5) < 1e-8 &&
                        hatch.GetAssociatedObjectIds().Contains(boundaryIds[i]);
                }
            doc.Editor.WriteMessage("\n{0}: {1}", valid ? "PASS" : "FAIL",
                expectCreated ? "TAHB routes each boundary to its own group HATCH layer" : "no new Hatches remain");
            return valid ? (object)true : null;
        }
    }

    [LispFunction("TA_MAH_TEST_LOCK")]
    public static ResultBuffer Lock(ResultBuffer args)
    {
        var db = Application.DocumentManager.MdiActiveDocument.Database;
        using (var tr = db.TransactionManager.StartTransaction())
        {
            var hatch = (Hatch)tr.GetObject(ids[1], OpenMode.ForRead);
            var layer = (LayerTableRecord)tr.GetObject(hatch.LayerId, OpenMode.ForWrite);
            layer.IsLocked = Convert.ToInt32(args.AsArray()[0].Value) != 0;
            tr.Commit();
        }
        return new ResultBuffer(new TypedValue((int)LispDataType.T_atom));
    }

    [LispFunction("TA_MAH_TEST_FILTER")]
    public static ResultBuffer Filter(ResultBuffer args)
    {
        var db = Application.DocumentManager.MdiActiveDocument.Database;
        var tree = db.LayerFilters;
        var root = tree.Root ?? new LayerFilter { Name = "All" };
        var group = new LayerGroup { Name = "MAH_TEST_GROUP" };
        using (var tr = db.TransactionManager.StartTransaction())
        {
            var layers = (LayerTable)tr.GetObject(db.LayerTableId, OpenMode.ForRead);
            foreach (ObjectId id in layers) group.LayerIds.Add(id);
        }
        root.NestedFilters.Add(group);
        db.LayerFilters = new LayerFilterTree(root, group);
        return new ResultBuffer(new TypedValue((int)LispDataType.T_atom));
    }

    // label, pattern, scale, angle radians, layer (empty = original),
    // annotative, expected annotation names, color ACI.
    [LispFunction("TA_MAH_TEST_CHECK")]
    public static ResultBuffer Check(ResultBuffer args)
    {
        var values = args.AsArray();
        string label = (string)values[0].Value;
        var doc = Application.DocumentManager.MdiActiveDocument;
        try
        {
            using (var tr = doc.Database.TransactionManager.StartTransaction())
            {
                for (int i = 0; i < ids.Length; i++)
                {
                    var hatch = (Hatch)tr.GetObject(ids[i], OpenMode.ForRead);
                    string layer = (string)values[4].Value;
                    if (layer.Contains('|')) layer = layer.Split('|')[i];
                    if (layer == "") layer = i == 0 ? "MAH_SOURCE" : "MAH_SECOND";
                    bool annotative = Convert.ToInt32(values[5].Value) != 0;
                    if (hatch.PatternName != (string)values[1].Value ||
                        Math.Abs(hatch.PatternScale - Convert.ToDouble(values[2].Value)) > 1e-8 ||
                        Math.Abs(hatch.PatternAngle - Convert.ToDouble(values[3].Value)) > 1e-8 ||
                        hatch.Layer != layer ||
                        (hatch.Annotative == AnnotativeStates.True) != annotative ||
                        hatch.ColorIndex != Convert.ToInt32(values[7].Value) ||
                        !hatch.Associative || hatch.NumberOfLoops != 1)
                        throw new InvalidOperationException("Hatch properties differ from expected values.");
                    if (annotative)
                    {
                        var collection = doc.Database.ObjectContextManager.GetContextCollection("ACDB_ANNOTATIONSCALES");
                        var actual = collection.Cast<ObjectContext>().Where(hatch.HasContext)
                            .Select(context => context.Name).OrderBy(name => name);
                        var expected = ((string)values[6].Value).Split(';').OrderBy(name => name);
                        if (!actual.SequenceEqual(expected))
                            throw new InvalidOperationException("Annotation contexts differ: " + string.Join(";", actual));
                    }
                }
            }
            doc.Editor.WriteMessage("\nPASS: " + label);
            return new ResultBuffer(new TypedValue((int)LispDataType.T_atom));
        }
        catch (System.Exception ex)
        {
            doc.Editor.WriteMessage("\nFAIL: {0}: {1}", label, ex.Message);
            return new ResultBuffer(new TypedValue((int)LispDataType.Nil));
        }
    }
}
