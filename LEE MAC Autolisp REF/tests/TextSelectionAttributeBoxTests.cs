using System;
using System.Collections.Generic;
using System.Linq;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.Geometry;
using Autodesk.AutoCAD.Runtime;
using App=Autodesk.AutoCAD.ApplicationServices.Core.Application;

public static class TextSelectionAttributeBoxTests
{
    static ObjectId[] fixture; static ObjectId output;
    static readonly string[] tags={"HEADER_NO_VAL","HEADER_PART_CODE","HEADER_COUNT","VAL_NO","VAL_PART_CODE","VAL_COUNT"};
    static readonly string[] strings={"No.","PANEL_CODE","Count","001.50","MEGA","340\nLINE 2"};
    static ObjectId[] Make(Database db,Transaction tr,double angle)
    {
        var owner=(BlockTableRecord)tr.GetObject(db.CurrentSpaceId,OpenMode.ForWrite);
        var result=new List<ObjectId>();
        for(int i=0;i<6;i++)
        {
            var p=new Point3d(30+100*(i%3),i<3?100:50,0); Entity entity;
            if(i%2==1)
            {
                var mt=new MText(); mt.SetDatabaseDefaults(db); mt.TextHeight=5; mt.Width=90;
                mt.Attachment=AttachmentPoint.MiddleCenter; mt.Location=p;
                mt.Contents=strings[i].Replace("\n","\\P"); entity=mt;
            }
            else
            {
                var text=new DBText(); text.SetDatabaseDefaults(db); text.Height=5; text.TextString=strings[i];
                text.Justify=AttachmentPoint.MiddleCenter; text.Position=p; text.AlignmentPoint=p; entity=text;
            }
            entity.TransformBy(Matrix3d.Rotation(angle,Vector3d.ZAxis,Point3d.Origin));
            result.Add(owner.AppendEntity(entity)); tr.AddNewlyCreatedDBObject(entity,true);
            if(entity is DBText dt) dt.AdjustAlignment(db);
        }
        var frame=new Polyline();
        frame.AddVertexAt(0,new Point2d(0,20),0,0,0); frame.AddVertexAt(1,new Point2d(280,20),0,0,0);
        frame.AddVertexAt(2,new Point2d(280,120),0,0,0); frame.AddVertexAt(3,new Point2d(0,120),0,0,0); frame.Closed=true;
        frame.TransformBy(Matrix3d.Rotation(angle,Vector3d.ZAxis,Point3d.Origin));
        result.Add(owner.AppendEntity(frame)); tr.AddNewlyCreatedDBObject(frame,true);
        return result.ToArray();
    }
    [CommandMethod("TEXTATTBOXFIXTURE")]
    public static void Fixture()
    {
        var db=App.DocumentManager.MdiActiveDocument.Database;
        using(var tr=db.TransactionManager.StartTransaction()) { fixture=Make(db,tr,0); tr.Commit(); }
    }
    [CommandMethod("TEXTATTBOXVERIFY",CommandFlags.NoUndoMarker)]
    public static void Verify()
    {
        var doc=App.DocumentManager.MdiActiveDocument; bool ok=fixture.All(id=>id.IsErased); output=ObjectId.Null;
        using(var tr=doc.Database.TransactionManager.StartTransaction())
        {
            var owner=(BlockTableRecord)tr.GetObject(doc.Database.CurrentSpaceId,OpenMode.ForRead);
            foreach(ObjectId id in owner)
                if(tr.GetObject(id,OpenMode.ForRead) is BlockReference b && b.AttributeCollection.Count==6) output=id;
        }
        doc.Editor.WriteMessage("\nTEXT_ATTBOX_SSGI: "+(ok&&!output.IsNull?"PASS":"FAIL")+"\n");
    }
    [CommandMethod("TEXTATTBOXUNDOVERIFY",CommandFlags.NoUndoMarker)]
    public static void UndoVerify()
    {
        bool ok=!output.IsNull&&output.IsErased&&fixture.All(id=>!id.IsErased);
        App.DocumentManager.MdiActiveDocument.Editor.WriteMessage("\nTEXT_ATTBOX_ONE_UNDO: "+(ok?"PASS":"FAIL")+"\n");
    }
    [CommandMethod("TEXTATTBOXTEST")]
    public static void Run()
    {
        var doc=App.DocumentManager.MdiActiveDocument; int pass=0;
        try
        {
            using(var tr=doc.Database.TransactionManager.StartTransaction())
            foreach(double angle in new[]{0.0,Math.PI/6})
            foreach(bool replace in new[]{false,true})
            {
                var ids=Make(doc.Database,tr,angle);
                var reversed=ids.AsEnumerable().Reverse().ToArray(); var ucs=Matrix3d.Rotation(angle,Vector3d.ZAxis,Point3d.Origin);
                bool rejected=false;
                try { TextSelectionAttributeBox.Validate(reversed,tags.Take(5).ToArray(),ucs,5,replace,tr); }
                catch(ArgumentException) { rejected=true; }
                Check(rejected && ids.All(id=>!id.IsErased),"count mismatch stops before changes",ref pass);
                var duplicate=(string[])tags.Clone(); duplicate[1]=duplicate[0]; rejected=false;
                try { TextSelectionAttributeBox.Validate(reversed,duplicate,ucs,5,replace,tr); }
                catch(ArgumentException) { rejected=true; }
                Check(rejected && ids.All(id=>!id.IsErased),"duplicate Tags stop before changes",ref pass);
                var blockId=TextSelectionAttributeBox.Create(reversed,tags,ucs,5,replace,tr);
                var block=(BlockReference)tr.GetObject(blockId,OpenMode.ForRead);
                Check(block.AttributeCollection.Count==6,"one attribute per selected text",ref pass);
                int i=0;
                foreach(ObjectId attrId in block.AttributeCollection)
                {
                    var attr=(AttributeReference)tr.GetObject(attrId,OpenMode.ForRead);
                    Check(attr.Tag==tags[i],"preset ordering",ref pass);
                    string actual=attr.IsMTextAttribute ? attr.MTextAttribute.Text : attr.TextString;
                    Check(actual.Replace("\r\n","\n")==strings[i],"string stays mapped to its Tag",ref pass);
                    var original=(Entity)tr.GetObject(ids[i],OpenMode.ForRead,true);
                    if(original is MText mt)
                    {
                        using(var value=attr.MTextAttribute)
                        {
                            Check(value.Location.DistanceTo(mt.Location)<1e-6,"MText position",ref pass);
                            Check(value.TextStyleId==mt.TextStyleId && value.TextHeight==mt.TextHeight && value.Attachment==mt.Attachment,"MText font and alignment",ref pass);
                        }
                    }
                    else
                    {
                        var text=(DBText)original;
                        Check(attr.Position.DistanceTo(text.Position)<1e-6,"TEXT position",ref pass);
                        Check(attr.TextStyleId==text.TextStyleId && attr.Height==text.Height,"TEXT style",ref pass);
                    }
                    i++;
                }
                int frames=0; var def=(BlockTableRecord)tr.GetObject(block.BlockTableRecord,OpenMode.ForRead);
                foreach(ObjectId id in def)
                    if(tr.GetObject(id,OpenMode.ForRead) is Polyline frame)
                    { frames++; Check(frame.Closed && frame.NumberOfVertices==4,"Polyline frame retained",ref pass); }
                Check(frames==1,"frame does not consume a Tag",ref pass);
                Check(ids.All(id=>id.IsErased==replace),"replace/keep preset",ref pass);
            }
            ReuseTests(doc.Database,ref pass);
            doc.Editor.WriteMessage("\nTEXT_ATTBOX_TESTS: "+pass+" passed, 0 failed\n");
        }
        catch(System.Exception error) { doc.Editor.WriteMessage("\nTEXT ATTBOX TEST ERROR: "+error+"\n"); }
    }
    static void ReuseTests(Database db,ref int pass)
    {
        using(var tr=db.TransactionManager.StartTransaction())
        {
            var one=Make(db,tr,0);
            var first=(BlockReference)tr.GetObject(TextSelectionAttributeBox.Create(one,tags,Matrix3d.Identity,5,false,tr,"ATTBOX_REUSE_TEST"),OpenMode.ForRead);
            var two=Make(db,tr,0);
            foreach(var id in two) ((Entity)tr.GetObject(id,OpenMode.ForWrite)).TransformBy(Matrix3d.Displacement(new Vector3d(1000,0,0)));
            ((MText)tr.GetObject(two[3],OpenMode.ForWrite)).Contents="A DIFFERENT LONG VALUE";
            var second=(BlockReference)tr.GetObject(TextSelectionAttributeBox.Create(two,tags,Matrix3d.Identity,5,false,tr,"ATTBOX_REUSE_TEST"),OpenMode.ForRead);
            Check(first.BlockTableRecord==second.BlockTableRecord,"same geometry and Tags reuse named definition despite different Values",ref pass);
            Check(second.Position-first.Position==new Vector3d(1000,0,0),"translated set retains location",ref pass);
            var vals=second.AttributeCollection.Cast<ObjectId>().Select(id=>(AttributeReference)tr.GetObject(id,OpenMode.ForRead)).ToDictionary(a=>a.Tag);
            Check(vals[tags[3]].MTextAttribute.Text=="A DIFFERENT LONG VALUE","new Value applied to reused definition",ref pass);
            var old=first.AttributeCollection.Cast<ObjectId>().Select(id=>(AttributeReference)tr.GetObject(id,OpenMode.ForRead)).ToDictionary(a=>a.Tag);
            Check(old[tags[3]].MTextAttribute.Text=="001.50","existing instance Values unchanged",ref pass);
            var three=Make(db,tr,0);
            ((Polyline)tr.GetObject(three[6],OpenMode.ForWrite)).SetPointAt(1,new Point2d(320,20));
            var third=(BlockReference)tr.GetObject(TextSelectionAttributeBox.Create(three,tags,Matrix3d.Identity,5,false,tr,"ATTBOX_REUSE_TEST"),OpenMode.ForRead);
            Check(third.BlockTableRecord==first.BlockTableRecord,"different frame still reuses when text count matches",ref pass);
            var fourth=(BlockReference)tr.GetObject(TextSelectionAttributeBox.Create(three,tags,Matrix3d.Identity,5,false,tr,"ATTBOX_REUSE_TEST"),OpenMode.ForRead);
            Check(fourth.BlockTableRecord==third.BlockTableRecord,"compatible suffix is reused",ref pass);
            var baseDef=(BlockTableRecord)tr.GetObject(first.BlockTableRecord,OpenMode.ForWrite);
            var extra=new AttributeDefinition { Tag="EXTRA",TextString="extra",Height=5 };
            baseDef.AppendEntity(extra); tr.AddNewlyCreatedDBObject(extra,true);
            var fifth=(BlockReference)tr.GetObject(TextSelectionAttributeBox.Create(one,tags,Matrix3d.Identity,5,false,tr,"ATTBOX_REUSE_TEST"),OpenMode.ForRead);
            Check(((BlockTableRecord)tr.GetObject(fifth.BlockTableRecord,OpenMode.ForRead)).Name=="ATTBOX_REUSE_TEST_1","extra existing ATT gets suffix",ref pass);
            var sixth=(BlockReference)tr.GetObject(TextSelectionAttributeBox.Create(one,tags,Matrix3d.Identity,5,false,tr,"ATTBOX_REUSE_TEST"),OpenMode.ForRead);
            Check(fifth.BlockTableRecord==sixth.BlockTableRecord,"second compatible suffix is reused",ref pass);
            var reusedDef=(BlockTableRecord)tr.GetObject(fifth.BlockTableRecord,OpenMode.ForWrite);
            foreach(ObjectId child in reusedDef)
                if(tr.GetObject(child,OpenMode.ForWrite) is AttributeDefinition att) { att.Tag="OTHER_TAG"; att.Height=12; break; }
            var seventh=(BlockReference)tr.GetObject(TextSelectionAttributeBox.Create(one,tags,Matrix3d.Identity,5,false,tr,"ATTBOX_REUSE_TEST"),OpenMode.ForRead);
            Check(seventh.BlockTableRecord==fifth.BlockTableRecord,"Tag/font differences ignored when count matches",ref pass);
            var seventhAttrs=seventh.AttributeCollection.Cast<ObjectId>().Select(id=>(AttributeReference)tr.GetObject(id,OpenMode.ForRead)).ToList();
            Check(seventhAttrs[0].Tag=="OTHER_TAG" && seventhAttrs[0].TextString=="No.","existing Tags kept and values mapped by definition order",ref pass);
        }
    }
    static void Check(bool ok,string label,ref int pass) { if(!ok) throw new InvalidOperationException(label); pass++; }
}
