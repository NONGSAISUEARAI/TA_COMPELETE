using System;
using System.Collections.Generic;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.Runtime;
using Autodesk.AutoCAD.EditorInput;
using Autodesk.AutoCAD.Geometry;
using App = Autodesk.AutoCAD.ApplicationServices.Core.Application;

// Companion to CountV1-6.lsp. All changes belong to one transaction and command.
public static class CountTableTranspose
{
    [LispFunction("TA-COUNT-TRANSPOSE-READY")]
    public static ResultBuffer Ready(ResultBuffer arguments)
    {
        return new ResultBuffer(new TypedValue((int)LispDataType.Int32, 1));
    }

    [CommandMethod("TA:table-transpose-core", CommandFlags.Modal)]
    public static void Run()
    {
        var doc = App.DocumentManager.MdiActiveDocument;
        var options = new PromptEntityOptions("\nSelect table to transpose: ");
        options.SetRejectMessage("\nPlease select an AutoCAD Table.");
        options.AddAllowedClass(typeof(Table), true);
        var result = doc.Editor.GetEntity(options);
        if (result.Status != PromptStatus.OK) return;
        try
        {
            using (var tr = doc.Database.TransactionManager.StartTransaction())
            {
                var table = (Table)tr.GetObject(result.ObjectId, OpenMode.ForWrite);
                Transpose(table);
                tr.Commit();
            }
        }
        catch (System.Exception error)
        {
            doc.Editor.WriteMessage("\nTable unchanged: " + error.Message);
            return;
        }
        doc.Editor.Regen();
        doc.Editor.WriteMessage("\nTable transposed. Run again to switch back; UNDO restores the previous table.");
    }

    public static void Transpose(Table table)
    {
        if (table.GetDataLink().Count != 0)
            throw new InvalidOperationException("Detach the external data link before transposing.");
        var merges = new List<int[]>();
        int rows = table.Rows.Count, cols = table.Columns.Count;
        for (int r = 0; r < rows; r++)
        for (int c = 0; c < cols; c++)
        {
            var cell = table.Cells[r, c];
            foreach (CellContent content in cell.Contents)
                if (content.HasFormula)
                    throw new InvalidOperationException("Tables containing formulas cannot be transposed safely.");
            if (cell.IsMerged != true) continue;
            var range = cell.GetMergeRange();
            if (r == range.TopRow && c == range.LeftColumn)
                merges.Add(new[] { range.TopRow, range.LeftColumn, range.BottomRow, range.RightColumn });
        }
        using (var source = (Table)table.Clone())
        using (var target = (Table)table.Clone())
        {
            // Remove merges from the snapshot too, so every source cell is independent.
            foreach (var m in merges)
            {
                source.UnmergeCells(CellRange.Create(source, m[0], m[1], m[2], m[3]));
                target.UnmergeCells(CellRange.Create(target, m[0], m[1], m[2], m[3]));
            }
            CellRange.Create(target, 0, 0, rows - 1, cols - 1).DeleteContent();
            target.SetSize(cols, rows);
            var flags = TableCopyOptions.SkipGeometry | TableCopyOptions.SkipMerges
                | TableCopyOptions.ConvertFormatToOverrides;
            for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++)
                target.CopyFrom(source, flags,
                    CellRange.Create(source, r, c, r, c),
                    CellRange.Create(target, c, r, c, r));
            // Keep text upright and size the new axes for their contents. Simply
            // swapping widths/heights makes former narrow rows unreadable columns.
            var widths = new double[rows];
            var heights = new double[cols];
            for (int r = 0; r < rows; r++) widths[r] = source.Rows[r].Height;
            for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++)
            {
                var cell = source.Cells[r,c];
                double width = 0, height = cell.TextHeight ?? 2.5;
                if (!string.IsNullOrEmpty(cell.TextString))
                    using (var text = new MText())
                    {
                        text.SetDatabaseDefaults(table.Database);
                        text.TextStyleId = cell.TextStyleId ?? table.Database.Textstyle;
                        text.TextHeight = cell.TextHeight ?? 2.5;
                        text.Contents = cell.TextString;
                        width = text.ActualWidth;
                        height = text.ActualHeight;
                    }
                foreach (CellContent content in cell.Contents)
                    if (!content.BlockTableRecordId.IsNull)
                    {
                        if (content.IsAutoScale)
                        {
                            width = Math.Max(width, source.Columns[c].Width);
                            height = Math.Max(height, source.Rows[r].Height);
                        }
                        else using (var image = new BlockReference(Point3d.Origin, content.BlockTableRecordId))
                        {
                            image.ScaleFactors = new Scale3d(content.Scale);
                            image.Rotation = content.Rotation;
                            var extents = image.GeometricExtents;
                            width = Math.Max(width, extents.MaxPoint.X - extents.MinPoint.X);
                            height = Math.Max(height, extents.MaxPoint.Y - extents.MinPoint.Y);
                        }
                    }
                widths[r] = Math.Max(widths[r], width + 2 * source.HorizontalCellMargin);
                heights[c] = Math.Max(heights[c], height + 2 * source.VerticalCellMargin);
            }
            for (int r = 0; r < rows; r++) target.Columns[r].Width = widths[r];
            for (int c = 0; c < cols; c++) target.Rows[c].Height = heights[c];
            foreach (var m in merges)
                target.MergeCells(CellRange.Create(target, m[1], m[0], m[3], m[2]));
            target.GenerateLayout();
            table.CopyFrom(target);
            table.GenerateLayout();
        }
    }
}
