using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.Geometry;
using Autodesk.AutoCAD.Runtime;
using App = Autodesk.AutoCAD.ApplicationServices.Core.Application;

// One data row -> one block. Every block has the same Header and Value Tags.
public static class CountTableRowAttributeBox
{
    sealed class Request
    {
        public ObjectId Table;
        public int Header, First;
        public string[] HeaderTags, ValueTags;
        public Point3d Destination;
        public double Gap;
    }
    static Request pending;

    [LispFunction("TA-ROW-ATTBOX-READY")]
    public static int Ready(ResultBuffer args) { return 1; }

    [LispFunction("TA-ROW-ATTBOX-PREPARE")]
    public static int Prepare(ResultBuffer args)
    {
        pending = null;
        var a = args.AsArray();
        if (a.Length != 7) return 0;
        pending = new Request {
            Table = (ObjectId)a[0].Value, Header = Convert.ToInt32(a[1].Value),
            First = Convert.ToInt32(a[2].Value), HeaderTags = ((string)a[3].Value).Split('\n'),
            ValueTags = ((string)a[4].Value).Split('\n'), Destination = (Point3d)a[5].Value,
            Gap = Convert.ToDouble(a[6].Value)
        };
        return 1;
    }

    [LispFunction("TA-ROW-ATTBOX-INFO")]
    public static ResultBuffer Info(ResultBuffer args)
    {
        var doc = App.DocumentManager.MdiActiveDocument;
        using (var tr = doc.Database.TransactionManager.StartTransaction())
        {
            var table = (Table)tr.GetObject((ObjectId)args.AsArray()[0].Value,OpenMode.ForRead);
            using (var snapshot = new Snapshot(table))
            {
                int guess = 1;
                if (table.Rows.Count > 2)
                {
                    int first = 0, second = 0;
                    for(int c=0;c<table.Columns.Count;c++)
                    {
                        if(!string.IsNullOrWhiteSpace(snapshot.Cell(0,c).Text.Text)) first++;
                        if(!string.IsNullOrWhiteSpace(snapshot.Cell(1,c).Text.Text)) second++;
                    }
                    if(first <= 1 && second > 1) guess = 2;
                }
                var result = new List<TypedValue> {
                    new TypedValue((int)LispDataType.ListBegin),
                    new TypedValue((int)LispDataType.Int32,table.Rows.Count),
                    new TypedValue((int)LispDataType.Int32,table.Columns.Count),
                    new TypedValue((int)LispDataType.Int32,guess),
                    new TypedValue((int)LispDataType.ListBegin)
                };
                for(int r=0;r<Math.Min(12,table.Rows.Count);r++)
                {
                    var values = new List<string>();
                    for(int c=0;c<Math.Min(4,table.Columns.Count);c++)
                    {
                        var text = snapshot.Cell(r,c).Text.Text.Replace('\r',' ').Replace('\n',' ');
                        values.Add(text.Length > 36 ? text.Substring(0,36)+"..." : text);
                    }
                    result.Add(new TypedValue((int)LispDataType.Text,(r+1)+": "+string.Join(" | ",values)));
                }
                result.Add(new TypedValue((int)LispDataType.ListEnd));
                result.Add(new TypedValue((int)LispDataType.ListEnd));
                return new ResultBuffer(result.ToArray());
            }
        }
    }

    [CommandMethod("TA:table-row-attbox-core",CommandFlags.Modal)]
    public static void Run()
    {
        var doc = App.DocumentManager.MdiActiveDocument;
        var request = pending; pending = null;
        if(request == null || request.Table.Database != doc.Database)
        { doc.Editor.WriteMessage("\nUse TA:table-attbox first."); return; }
        int count;
        try
        {
            using(var tr = doc.Database.TransactionManager.StartTransaction())
            {
                var table = (Table)tr.GetObject(request.Table,OpenMode.ForRead);
                count = CreateRows(table,request.Header,request.First,request.HeaderTags,request.ValueTags,
                    request.Destination,request.Gap,tr).Count;
                tr.Commit();
            }
        }
        catch(System.Exception error)
        { doc.Editor.WriteMessage("\nRow ATT boxes not created: "+error.Message); return; }
        doc.Editor.Regen();
        doc.Editor.WriteMessage("\nCreated "+count+" row blocks with matching Header/Value Tags. Original table kept. U = undo this conversion.");
    }

    public static string Tag(string value,string fallback)
    {
        string result = Regex.Replace((value ?? "").Trim().ToUpperInvariant(),@"[^\p{L}\p{M}\p{N}_]+","_").Trim('_');
        return result.Length == 0 ? fallback : result;
    }

    sealed class Rect
    {
        public double Left, Right, Bottom, Top;
        public double Width { get { return Right-Left; } }
        public double Height { get { return Top-Bottom; } }
        public bool Contains(Point3d p) { return p.X>=Left-1e-7 && p.X<=Right+1e-7 && p.Y>=Bottom-1e-7 && p.Y<=Top+1e-7; }
    }
    sealed class CellModel : IDisposable
    {
        public MText Text;
        public Rect Source;
        public double TextWidth;
        public List<BlockReference> Images = new List<BlockReference>();
        public void Dispose() { Text.Dispose(); foreach(var image in Images) image.Dispose(); }
    }

    sealed class Snapshot : IDisposable
    {
        readonly Table table;
        readonly Matrix3d local;
        readonly DBObjectCollection geometry = new DBObjectCollection();
        readonly Dictionary<string,CellModel> cells = new Dictionary<string,CellModel>();
        public Snapshot(Table source)
        {
            table = source;
            local = Matrix3d.AlignCoordinateSystem(source.Position,source.Direction,
                source.Normal.CrossProduct(source.Direction),source.Normal,
                Point3d.Origin,Vector3d.XAxis,Vector3d.YAxis,Vector3d.ZAxis);
            try
            {
                source.Explode(geometry);
                foreach(DBObject entity in geometry) if(entity is Entity e) e.TransformBy(local);
            }
            catch { Dispose(); throw; }
        }
        public CellModel Cell(int row,int col)
        {
            string key = row+":"+col;
            CellModel cached;
            if(cells.TryGetValue(key,out cached)) return cached;
            int sourceRow = row, sourceCol = col;
            CellRange range;
#pragma warning disable CS0618
            bool merged = table.IsMergedCell(row,col,out range);
#pragma warning restore CS0618
            bool horizontalSlave = merged && col != range.LeftColumn;
            if(merged) { sourceRow=range.TopRow; sourceCol=range.LeftColumn; }
            var points = new Point3dCollection();
#pragma warning disable CS0618
            table.GetCellExtents(sourceRow,sourceCol,true,points);
#pragma warning restore CS0618
            var box = new Rect { Left=double.PositiveInfinity, Right=double.NegativeInfinity,
                Bottom=double.PositiveInfinity, Top=double.NegativeInfinity };
            foreach(Point3d world in points)
            {
                var p=world.TransformBy(local);
                box.Left=Math.Min(box.Left,p.X); box.Right=Math.Max(box.Right,p.X);
                box.Bottom=Math.Min(box.Bottom,p.Y); box.Top=Math.Max(box.Top,p.Y);
            }
            var result = new CellModel { Source=box };
#pragma warning disable CS0618
            result.TextWidth=Math.Max(0.1,table.Columns[col].Width-2*table.HorizontalCellMargin);
#pragma warning restore CS0618
            try
            {
                if(!horizontalSlave)
                    foreach(DBObject entity in geometry)
                    {
                        if(entity is MText text && box.Contains(text.Location))
                        {
                            if(result.Text != null) throw new InvalidOperationException("Cell R"+(row+1)+" C"+(col+1)+" has multiple text contents.");
                            result.Text=(MText)text.Clone();
                        }
                        else if(entity is BlockReference image && box.Contains(image.Position))
                            result.Images.Add((BlockReference)image.Clone());
                    }
                if(result.Text == null)
                {
                    var cell=table.Cells[sourceRow,sourceCol];
                    var mt=new MText(); mt.SetDatabaseDefaults(table.Database);
                    var style=cell.TextStyleId ?? table.Database.Textstyle;
                    mt.TextStyleId=style.IsNull ? table.Database.Textstyle : style;
                    mt.TextHeight=(cell.TextHeight ?? 0)>0 ? cell.TextHeight.Value : 2.5;
                    mt.Attachment=AttachmentPoint.MiddleCenter;
                    mt.Location=new Point3d((box.Left+box.Right)/2,(box.Top+box.Bottom)/2,0);
#pragma warning disable CS0618
                    mt.Width=Math.Max(0.1,table.Columns[col].Width-2*table.HorizontalCellMargin);
#pragma warning restore CS0618
                    mt.Contents=""; result.Text=mt;
                }
                cells.Add(key,result); return result;
            }
            catch { if(result.Text != null) result.Dispose(); throw; }
        }
        public void Dispose()
        {
            foreach(var cell in cells.Values) cell.Dispose(); cells.Clear();
            foreach(DBObject entity in geometry) entity.Dispose(); geometry.Clear();
        }
    }

    public static List<ObjectId> CreateRows(Table table,int header,int first,string[] headerPreset,string[] valuePreset,
        Point3d destination,double gap,Transaction tr)
    {
        if(header<0 || header>=table.Rows.Count-1 || first<=header || first>=table.Rows.Count)
            throw new ArgumentException("Header / first Value row is outside the table.");
        if(double.IsNaN(gap) || double.IsInfinity(gap) || gap<0) throw new ArgumentException("Row gap must be zero or positive.");
        int columns=table.Columns.Count;
        var headers=new string[columns]; var values=new string[columns];
        var used=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        for(int c=0;c<columns;c++)
        {
            headers[c]=Tag(c<headerPreset.Length ? headerPreset[c] : "","HEADER_"+(c+1));
            values[c]=Tag(c<valuePreset.Length ? valuePreset[c] : "","VAL_"+(c+1));
            if(!used.Add(headers[c]) || !used.Add(values[c])) throw new ArgumentException("Duplicate ATT Tag in Header/Value presets.");
        }
        for(int c=0;c<columns;c++)
        {
            CellRange merge;
#pragma warning disable CS0618
            if(table.IsMergedCell(header,c,out merge) && merge.RightColumn>merge.LeftColumn)
                throw new ArgumentException("Choose the column Header row, not a title merged across columns.");
#pragma warning restore CS0618
        }
        var result=new List<ObjectId>();
        var db=table.Database;
        var blocks=(BlockTable)tr.GetObject(db.BlockTableId,OpenMode.ForWrite);
        var owner=(BlockTableRecord)tr.GetObject(table.OwnerId,OpenMode.ForWrite);
        var yaxis=table.Normal.CrossProduct(table.Direction);
        string batch=Guid.NewGuid().ToString("N").Substring(0,10).ToUpperInvariant();
        double cursor=0;
        using(var snapshot=new Snapshot(table))
        for(int r=first;r<table.Rows.Count;r++)
        {
            double headerHeight=table.Rows[header].Height, dataHeight=table.Rows[r].Height;
            var def=new BlockTableRecord { Name="TA_ROW_ATTBOX_"+batch+"_"+(r+1) };
            blocks.Add(def); tr.AddNewlyCreatedDBObject(def,true);
            var attributes=new List<AttributeDefinition>();
            double left=0;
            for(int c=0;c<columns;c++)
            {
                double width=table.Columns[c].Width;
                var headerBox=new Rect { Left=left,Right=left+width,Top=0,Bottom=-headerHeight };
                var valueBox=new Rect { Left=left,Right=left+width,Top=-headerHeight,Bottom=-headerHeight-dataHeight };
                AddFrame(table,headerBox,def,tr); AddFrame(table,valueBox,def,tr);
                attributes.Add(AddAttribute(snapshot.Cell(header,c),headerBox,headers[c],def,tr));
                attributes.Add(AddAttribute(snapshot.Cell(r,c),valueBox,values[c],def,tr));
                foreach(var original in snapshot.Cell(r,c).Images)
                {
                    var image=(BlockReference)original.Clone();
                    var source=snapshot.Cell(r,c).Source;
                    image.TransformBy(Matrix3d.Displacement(new Vector3d(valueBox.Left-source.Left,valueBox.Top-source.Top,0)));
                    def.AppendEntity(image); tr.AddNewlyCreatedDBObject(image,true);
                }
                left+=width;
            }
            var insert=new BlockReference(Point3d.Origin,def.ObjectId);
            insert.SetPropertiesFrom(table);
            insert.TransformBy(Matrix3d.AlignCoordinateSystem(Point3d.Origin,Vector3d.XAxis,Vector3d.YAxis,Vector3d.ZAxis,
                destination-yaxis*cursor,table.Direction,yaxis,table.Normal));
            owner.AppendEntity(insert); tr.AddNewlyCreatedDBObject(insert,true);
            foreach(var definition in attributes)
            {
                var attribute=new AttributeReference();
                attribute.SetAttributeFromBlock(definition,insert.BlockTransform);
                insert.AttributeCollection.AppendAttribute(attribute); tr.AddNewlyCreatedDBObject(attribute,true);
            }
            result.Add(insert.ObjectId); cursor+=headerHeight+dataHeight+gap;
        }
        return result;
    }

    static void AddFrame(Table table,Rect box,BlockTableRecord def,Transaction tr)
    {
        var frame=new Polyline(); frame.SetPropertiesFrom(table);
        frame.AddVertexAt(0,new Point2d(box.Left,box.Top),0,0,0);
        frame.AddVertexAt(1,new Point2d(box.Right,box.Top),0,0,0);
        frame.AddVertexAt(2,new Point2d(box.Right,box.Bottom),0,0,0);
        frame.AddVertexAt(3,new Point2d(box.Left,box.Bottom),0,0,0); frame.Closed=true;
        def.AppendEntity(frame); tr.AddNewlyCreatedDBObject(frame,true);
    }

    static AttributeDefinition AddAttribute(CellModel cell,Rect target,string tag,BlockTableRecord def,Transaction tr)
    {
        var text=cell.Text;
        string align=text.Attachment.ToString();
        double x=text.Location.X, y=text.Location.Y;
        x+=align.EndsWith("Left") ? target.Left-cell.Source.Left
            : align.EndsWith("Right") ? target.Right-cell.Source.Right
            : (target.Left+target.Right-cell.Source.Left-cell.Source.Right)/2;
        y+=align.StartsWith("Top") ? target.Top-cell.Source.Top
            : align.StartsWith("Bottom") ? target.Bottom-cell.Source.Bottom
            : (target.Top+target.Bottom-cell.Source.Top-cell.Source.Bottom)/2;
        var location=new Point3d(x,y,0);
        var attribute=new AttributeDefinition(); attribute.SetPropertiesFrom(text);
        attribute.Tag=tag; attribute.Prompt=tag; attribute.TextString=text.Text;
        attribute.TextStyleId=text.TextStyleId; attribute.Height=text.TextHeight;
        attribute.Normal=text.Normal; attribute.Rotation=text.Rotation;
        attribute.Justify=text.Attachment; attribute.Position=location; attribute.AlignmentPoint=location;
        attribute.Preset=true; attribute.LockPositionInBlock=true;
        def.AppendEntity(attribute); tr.AddNewlyCreatedDBObject(attribute,true);
        attribute.IsMTextAttributeDefinition=true;
        using(var mt=attribute.MTextAttributeDefinition)
        {
            // Table MText clones carry private layout state; copy public properties.
            mt.SetPropertiesFrom(text); mt.Contents=text.Contents;
            mt.TextStyleId=text.TextStyleId; mt.TextHeight=text.TextHeight;
            mt.Normal=text.Normal; mt.Direction=text.Direction; mt.Attachment=text.Attachment;
            mt.Width=text.Width>0 ? Math.Min(text.Width,cell.TextWidth) : cell.TextWidth;
            mt.LineSpacingFactor=text.LineSpacingFactor; mt.LineSpacingStyle=text.LineSpacingStyle;
            mt.Location=location; attribute.MTextAttributeDefinition=mt;
        }
        attribute.AlignmentPoint=location;
        return attribute;
    }
}
