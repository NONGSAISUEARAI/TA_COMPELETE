using System;
using System.Collections.Generic;
using System.Linq;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.Geometry;
using Autodesk.AutoCAD.Runtime;
using App=Autodesk.AutoCAD.ApplicationServices.Core.Application;

public static class TableRowAttributeBoxTests
{
    static ObjectId fixture;
    static List<ObjectId> boxes=new List<ObjectId>();
    static readonly string[] headers={"HEADER_NO_VAL","HEADER_PART_CODE","HEADER_COUNT"};
    static readonly string[] values={"VAL_NO","VAL_PART_CODE","VAL_COUNT"};
    static Table Make(Database db,Transaction tr,bool merged,double angle)
    {
        var table=new Table { TableStyle=db.Tablestyle,Position=new Point3d(500,600,0) };
        table.SetSize(5,3); table.SetRowHeight(30);
        table.Columns[0].Width=60; table.Columns[1].Width=400; table.Columns[2].Width=80;
        if(table.Cells[0,0].IsMerged==true) table.UnmergeCells(table.Cells[0,0].GetMergeRange());
        table.MergeCells(CellRange.Create(table,0,0,0,2)); table.Cells[0,0].TextString="ASSEMBLY PART TABLE";
        table.Cells[1,0].TextString="No."; table.Cells[1,1].TextString="PANEL_CODE"; table.Cells[1,2].TextString="Count";
        for(int r=2;r<5;r++) table.Cells[r,0].TextString=(r-1).ToString();
        table.Cells[2,1].TextString="001.50";
        table.Cells[3,1].TextString="{\\C1;ภาษาไทย}\\PLINE 2";
        table.Cells[4,1].TextString="RIVET 4-4";
        table.Cells[2,2].Value=340; table.Cells[3,2].Value=34; table.Cells[4,2].Value=0;
        table.Cells[2,1].TextHeight=7; table.Cells[2,1].Alignment=CellAlignment.BottomRight;
        table.Cells[3,1].Alignment=CellAlignment.TopLeft;
        table.Rows[3].Height=45;
        if(merged)
        {
            table.MergeCells(CellRange.Create(table,2,1,3,1));
            table.Cells[2,1].TextString="SHARED PART";
        }
        table.TransformBy(Matrix3d.Rotation(angle,Vector3d.ZAxis,table.Position));
        var owner=(BlockTableRecord)tr.GetObject(db.CurrentSpaceId,OpenMode.ForWrite);
        owner.AppendEntity(table); tr.AddNewlyCreatedDBObject(table,true); table.GenerateLayout();
        return table;
    }
    [CommandMethod("ROWATTBOXFIXTURE")]
    public static void Fixture()
    {
        var db=App.DocumentManager.MdiActiveDocument.Database;
        using(var tr=db.TransactionManager.StartTransaction()) { fixture=Make(db,tr,false,0).ObjectId; tr.Commit(); }
    }
    [CommandMethod("ROWATTBOXVERIFY",CommandFlags.NoUndoMarker)]
    public static void Verify()
    {
        var doc=App.DocumentManager.MdiActiveDocument;
        bool ok=true; boxes.Clear();
        using(var tr=doc.Database.TransactionManager.StartTransaction())
        {
            var table=(Table)tr.GetObject(fixture,OpenMode.ForRead);
            var owner=(BlockTableRecord)tr.GetObject(table.OwnerId,OpenMode.ForRead);
            foreach(ObjectId id in owner)
                if(tr.GetObject(id,OpenMode.ForRead) is BlockReference br && !(br is Table)
                    && br.AttributeCollection.Count==6) boxes.Add(id);
            ok=boxes.Count==3;
            foreach(var id in boxes)
            {
                var br=(BlockReference)tr.GetObject(id,OpenMode.ForRead);
                var tags=new HashSet<string>();
                foreach(ObjectId a in br.AttributeCollection) tags.Add(((AttributeReference)tr.GetObject(a,OpenMode.ForRead)).Tag);
                ok &= tags.SetEquals(headers.Concat(values));
            }
            if(boxes.Count>0) ok &= ((BlockReference)tr.GetObject(boxes[0],OpenMode.ForRead)).Position.DistanceTo(new Point3d(1100,1200,0))<1e-6;
            ok &= table.Cells[2,1].TextString=="001.50";
        }
        doc.Editor.WriteMessage("\nROW_ATTBOX_WORKFLOW: "+(ok?"PASS":"FAIL")+"\n");
    }
    [CommandMethod("ROWATTBOXUNDOVERIFY",CommandFlags.NoUndoMarker)]
    public static void UndoVerify()
    {
        bool ok=boxes.Count==3 && boxes.All(id=>id.IsErased) && !fixture.IsErased;
        App.DocumentManager.MdiActiveDocument.Editor.WriteMessage("\nROW_ATTBOX_ONE_UNDO: "+(ok?"PASS":"FAIL")+"\n");
    }
    [CommandMethod("ROWATTBOXTEST")]
    public static void Run()
    {
        int passed=0; var doc=App.DocumentManager.MdiActiveDocument; var db=doc.Database;
        try
        {
            using(var tr=db.TransactionManager.StartTransaction())
            foreach(bool merged in new[]{false,true})
            foreach(double angle in new[]{0.0,Math.PI/6})
            {
                var table=Make(db,tr,merged,angle);
                var original=table.Handle; var originalPosition=table.Position;
                var point=new Point3d(1000,2000,0);
                var rows=CountTableRowAttributeBox.CreateRows(table,1,2,headers,values,point,5,tr);
                Check(rows.Count==3,"one block per data row",ref passed);
                double cursor=0;
                for(int i=0;i<3;i++)
                {
                    var br=(BlockReference)tr.GetObject(rows[i],OpenMode.ForRead);
                    Check(br.Position.DistanceTo(point-table.Normal.CrossProduct(table.Direction)*cursor)<1e-6,"row layout and gap",ref passed);
                    Check(br.AttributeCollection.Count==6,"Header plus Value attributes",ref passed);
                    var attributes=new Dictionary<string,AttributeReference>();
                    foreach(ObjectId attr in br.AttributeCollection)
                    {
                        var a=(AttributeReference)tr.GetObject(attr,OpenMode.ForRead);
                        attributes.Add(a.Tag,a);
                        Check(!a.Invisible && !a.IsConstant && a.IsMTextAttribute,"editable visible attributes",ref passed);
                    }
                    Check(new HashSet<string>(attributes.Keys).SetEquals(headers.Concat(values)),"same preset Tag schema in every block",ref passed);
                    Check(Plain(attributes[headers[0]])=="No." && Plain(attributes[headers[1]])=="PANEL_CODE" && Plain(attributes[headers[2]])=="Count","Header labels become ATT Values",ref passed);
                    Check(Plain(attributes[values[0]])==(i+1).ToString(),"row number Value",ref passed);
                    Check(Plain(attributes[values[2]])==new[]{"340","34","0"}[i],"Count Value including zero",ref passed);
                    string part=i==0 ? (merged?"SHARED PART":"001.50") : i==1 ? (merged?"SHARED PART":"ภาษาไทย\nLINE 2") : "RIVET 4-4";
                    Check(Plain(attributes[values[1]]).Replace("\r\n","\n")==part,"literal, Thai, multiline or merged carried Value (row="+i+", merged="+merged+")",ref passed);
                    using(var mt=attributes[values[1]].MTextAttribute)
                    {
                        Check(mt.TextStyleId==(table.Cells[merged && i==1?2:i+2,1].TextStyleId ?? db.Textstyle),"font style",ref passed);
                        if(i==0) Check(Math.Abs(mt.TextHeight-7)<1e-6 && mt.Attachment==AttachmentPoint.BottomRight,"font height and alignment",ref passed);
                        Check(Math.Abs(mt.Rotation-angle)<1e-6,"table rotation",ref passed);
                    }
                    int frames=0;
                    var def=(BlockTableRecord)tr.GetObject(br.BlockTableRecord,OpenMode.ForRead);
                    foreach(ObjectId child in def)
                        if(tr.GetObject(child,OpenMode.ForRead) is Polyline frame)
                        { frames++; Check(frame.Closed && frame.NumberOfVertices==4,"cell frame",ref passed); }
                    Check(frames==6,"Header and Value frame sections",ref passed);
                    cursor+=table.Rows[1].Height+table.Rows[i+2].Height+5;
                }
                Check(table.Handle==original && table.Position==originalPosition && Convert.ToInt32(table.Cells[2,2].Value)==340,"original table unchanged",ref passed);
                bool rejected=false;
                try { CountTableRowAttributeBox.CreateRows(table,1,2,new[]{"SAME","SAME"},values,point,0,tr); }
                catch(ArgumentException) { rejected=true; }
                Check(rejected,"duplicate Tags rejected",ref passed);
                rejected=false;
                try { CountTableRowAttributeBox.CreateRows(table,0,2,headers,values,point,0,tr); }
                catch(ArgumentException) { rejected=true; }
                Check(rejected,"merged title cannot be Header row",ref passed);
            }
            doc.Editor.WriteMessage("\nROW_ATTBOX_TESTS: "+passed+" passed, 0 failed\n");
        }
        catch(System.Exception error) { doc.Editor.WriteMessage("\nROW ATTBOX TEST ERROR: "+error+"\n"); }
    }
    static string Plain(AttributeReference a) { using(var mt=a.MTextAttribute) return mt.Text; }
    static void Check(bool ok,string label,ref int passed)
    { if(!ok) throw new InvalidOperationException(label); passed++; }
}
