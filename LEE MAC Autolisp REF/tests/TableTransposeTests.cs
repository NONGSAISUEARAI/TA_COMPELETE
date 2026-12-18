using System;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.Geometry;
using Autodesk.AutoCAD.Runtime;
using App = Autodesk.AutoCAD.ApplicationServices.Core.Application;

public static class TableTransposeTests
{
    static ObjectId fixtureId;
    [CommandMethod("COUNTTRANSPOSEFIXTURE")]
    public static void Fixture()
    {
        var db = App.DocumentManager.MdiActiveDocument.Database;
        using (var tr = db.TransactionManager.StartTransaction())
        {
            var space = (BlockTableRecord)tr.GetObject(db.CurrentSpaceId, OpenMode.ForWrite);
            var table = new Table { TableStyle = db.Tablestyle };
            table.SetSize(3,2); table.SetRowHeight(20); table.SetColumnWidth(100);
            table.Cells[1,0].TextString = "Name";
            table.Cells[1,1].TextString = "Count";
            table.Cells[2,0].TextString = "BLOCK A";
            table.Cells[2,1].Value = 340;
            fixtureId = space.AppendEntity(table);
            tr.AddNewlyCreatedDBObject(table,true);
            tr.Commit();
        }
    }
    [CommandMethod("COUNTTRANSPOSEVERIFY", CommandFlags.NoUndoMarker)]
    public static void Verify() { VerifyFixture(false); }
    [CommandMethod("COUNTTRANSPOSEUNDOVERIFY", CommandFlags.NoUndoMarker)]
    public static void VerifyUndo() { VerifyFixture(true); }
    static void VerifyFixture(bool undo)
    {
        var doc = App.DocumentManager.MdiActiveDocument;
        using (var tr = doc.Database.TransactionManager.StartTransaction())
        {
            var table = (Table)tr.GetObject(fixtureId, OpenMode.ForRead);
            bool ok = undo
                ? table.Rows.Count == 3 && table.Columns.Count == 2 && Convert.ToInt32(table.Cells[2,1].Value) == 340
                : table.Rows.Count == 2 && table.Columns.Count == 3 && Convert.ToInt32(table.Cells[1,2].Value) == 340;
            doc.Editor.WriteMessage("\nTRANSPOSE_WRAPPER_" + (undo ? "UNDO" : "EDIT") + ": " + (ok ? "PASS" : "FAIL") + "\n");
        }
    }
    [CommandMethod("COUNTTABLETRANSPOSETEST")]
    public static void Run()
    {
        int passed = 0;
        var doc = App.DocumentManager.MdiActiveDocument;
        try
        {
            using (var tr = doc.Database.TransactionManager.StartTransaction())
            {
                var db = doc.Database;
                var blocks = (BlockTable)tr.GetObject(db.BlockTableId, OpenMode.ForWrite);
                var definition = new BlockTableRecord { Name = "COUNT_TRANSPOSE_PREVIEW" };
                blocks.Add(definition); tr.AddNewlyCreatedDBObject(definition, true);
                var line = new Line(Point3d.Origin, new Point3d(1900, 50, 0));
                definition.AppendEntity(line); tr.AddNewlyCreatedDBObject(line, true);
                var space = (BlockTableRecord)tr.GetObject(db.CurrentSpaceId, OpenMode.ForWrite);
                foreach (bool merge in new[] { false, true })
                {
                    var table = new Table { TableStyle = db.Tablestyle, Position = new Point3d(500, 600, 0) };
                    table.SetSize(5, 4); table.SetRowHeight(25); table.SetColumnWidth(150);
                    space.AppendEntity(table); tr.AddNewlyCreatedDBObject(table, true);
                    if (table.Cells[0, 0].IsMerged == true)
                        table.UnmergeCells(table.Cells[0, 0].GetMergeRange());
                    for (int r = 0; r < 5; r++)
                    for (int c = 0; c < 4; c++) table.Cells[r,c].TextString = "R" + r + "C" + c;
                    table.Cells[0,0].TextString = "Block Data";
                    table.Cells[1,0].TextString = "Name";
                    table.Cells[1,1].TextString = "Preview";
                    table.Cells[1,2].TextString = "Attribute";
                    table.Cells[1,3].TextString = "Count";
                    table.Cells[2,2].TextString = "001.50";
                    table.Cells[2,3].Value = 340;
                    table.Cells[3,3].Value = 34;
                    table.Cells[2,0].TextHeight = 7;
                    table.Cells[2,0].Alignment = CellAlignment.MiddleLeft;
                    table.Cells[2,0].BackgroundColor = Autodesk.AutoCAD.Colors.Color.FromRgb(25, 100, 150);
                    var preview = table.Cells[2,1];
                    preview.BlockTableRecordId = definition.ObjectId;
                    preview.Contents[0].IsAutoScale = false;
                    preview.Contents[0].Scale = 0.05;
                    preview.Contents[0].Rotation = Math.PI / 6;
                    table.Cells[3,1].BlockTableRecordId = definition.ObjectId;
                    table.Cells[3,1].Contents[0].IsAutoScale = true;
                    if (merge)
                    {
                        table.MergeCells(CellRange.Create(table, 0,0,0,3));
                        table.MergeCells(CellRange.Create(table, 2,0,3,0));
                    }
                    table.GenerateLayout();
                    var id = table.ObjectId;
                    var handle = table.Handle;
                    var position = table.Position;
                    var direction = table.Direction;
                    CountTableTranspose.Transpose(table);
                    Check(table.ObjectId == id && table.Handle == handle, "identity", ref passed);
                    Check(table.Position == position && table.Direction == direction, "placement", ref passed);
                    Check(table.Rows.Count == 4 && table.Columns.Count == 5, "dimensions", ref passed);
                    Check(table.Cells[2,2].TextString == "001.50", "attribute literal", ref passed);
                    Check(Convert.ToInt32(table.Cells[3,2].Value) == 340, "numeric count", ref passed);
                    Check(Convert.ToInt32(table.Cells[3,3].Value) == 34, "second count", ref passed);
                    Check(table.Cells[0,2].TextHeight == 7, "text height", ref passed);
                    Check(table.Cells[0,2].Alignment == CellAlignment.MiddleLeft, "alignment", ref passed);
                    Check(table.Cells[0,2].BackgroundColor.Red == 25, "background", ref passed);
                    var moved = table.Cells[1,2];
                    Check(moved.BlockTableRecordId == definition.ObjectId, "preview definition", ref passed);
                    Check(moved.Contents[0].IsAutoScale == false, "physical preview mode", ref passed);
                    Check(Math.Abs(moved.Contents[0].Scale - 0.05) < 1e-8, "preview scale", ref passed);
                    Check(Math.Abs(moved.Contents[0].Rotation - Math.PI / 6) < 1e-8, "preview angle", ref passed);
                    Check(table.Columns[2].Width >= 0.05 * (1900 * Math.Cos(Math.PI/6) + 50 * Math.Sin(Math.PI/6)), "preview fits width", ref passed);
                    Check(table.Rows[1].Height >= 0.05 * (1900 * Math.Sin(Math.PI/6) + 50 * Math.Cos(Math.PI/6)), "preview fits height", ref passed);
                    Check(table.Cells[1,3].Contents[0].IsAutoScale == true, "fit preview mode", ref passed);
                    if (merge)
                    {
                        var title = table.Cells[0,0].GetMergeRange();
                        Check(title.TopRow == 0 && title.BottomRow == 3 && title.LeftColumn == 0 && title.RightColumn == 0, "title merge", ref passed);
                        var name = table.Cells[0,2].GetMergeRange();
                        Check(name.TopRow == 0 && name.BottomRow == 0 && name.LeftColumn == 2 && name.RightColumn == 3, "name merge", ref passed);
                    }
                    CountTableTranspose.Transpose(table);
                    Check(table.Rows.Count == 5 && table.Columns.Count == 4, "switch back dimensions", ref passed);
                    Check(table.Cells[2,2].TextString == "001.50" && Convert.ToInt32(table.Cells[2,3].Value) == 340, "switch back contents", ref passed);
                    Check(table.Cells[2,1].BlockTableRecordId == definition.ObjectId, "switch back preview", ref passed);
                    table.Cells[4,3].Contents[0].Formula = "=SUM(D3:D4)";
                    bool rejected = false;
                    try { CountTableTranspose.Transpose(table); }
                    catch (InvalidOperationException) { rejected = true; }
                    Check(rejected && table.Rows.Count == 5 && table.Columns.Count == 4, "formula rejected without mutation", ref passed);
                    // No Commit: every fixture and edit is discarded.
                }
            }
            doc.Editor.WriteMessage("\nCOUNT_TABLE_TRANSPOSE_TESTS: " + passed + " passed, 0 failed\n");
        }
        catch (System.Exception error) { doc.Editor.WriteMessage("\nTRANSPOSE TEST ERROR: " + error + "\n"); }
    }
    static void Check(bool ok, string label, ref int passed)
    {
        if (!ok) throw new InvalidOperationException(label);
        passed++;
    }
}
