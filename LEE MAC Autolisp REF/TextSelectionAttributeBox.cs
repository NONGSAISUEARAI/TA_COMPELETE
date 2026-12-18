using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.EditorInput;
using Autodesk.AutoCAD.Geometry;
using Autodesk.AutoCAD.Runtime;
using App=Autodesk.AutoCAD.ApplicationServices.Core.Application;

public static class TextSelectionAttributeBox
{
    sealed class Request
    {
        public ObjectId[] Ids; public string[] Tags; public Matrix3d Ucs;
        public double Tolerance; public bool Replace; public string Name;
    }
    static Request pending;
    [LispFunction("TA-TEXT-ATTBOX-PREPARE-V3")]
    public static int Prepare(ResultBuffer args)
    {
        pending=null;
        var doc=App.DocumentManager.MdiActiveDocument;
        try
        {
            var a=args.AsArray();
            var request=new Request { Ids=((SelectionSet)a[0].Value).GetObjectIds(),
                Tags=((string)a[1].Value).Split('\n'),Tolerance=Convert.ToDouble(a[2].Value),
                Replace=Convert.ToInt32(a[3].Value)==1,Ucs=doc.Editor.CurrentUserCoordinateSystem,Name=((string)a[4].Value).Trim() };
            SymbolUtilityServices.ValidateSymbolName(request.Name,false);
            if(request.Name.Length==0 || request.Name.StartsWith("*")) throw new ArgumentException("Enter a normal Block name in the preset.");
            using(var tr=doc.Database.TransactionManager.StartTransaction())
            {
                var ordered=Validate(request.Ids,request.Tags,request.Ucs,request.Tolerance,request.Replace,tr);
                for(int i=0;i<ordered.Count;i++)
                    doc.Editor.WriteMessage("\n"+(i+1)+". "+Normalize(request.Tags[i])+" = "+StringValue(ordered[i].Text).Replace('\r',' ').Replace('\n',' '));
            }
            pending=request; return 1;
        }
        catch(System.Exception error) { doc.Editor.WriteMessage("\nNo conversion: "+error.Message); return 0; }
    }
    [CommandMethod("TA:text-attbox-core-v3",CommandFlags.Modal)]
    public static void Run()
    {
        var doc=App.DocumentManager.MdiActiveDocument; var request=pending; pending=null;
        if(request==null) return;
        try
        {
            using(var tr=doc.Database.TransactionManager.StartTransaction())
            {
                var id=Create(request.Ids,request.Tags,request.Ucs,request.Tolerance,request.Replace,tr,request.Name);
                var reference=(BlockReference)tr.GetObject(id,OpenMode.ForRead);
                doc.Editor.WriteMessage("\nATT Block: "+((BlockTableRecord)tr.GetObject(reference.BlockTableRecord,OpenMode.ForRead)).Name);
                tr.Commit();
            }
        }
        catch(System.Exception error) { doc.Editor.WriteMessage("\nOriginals unchanged: "+error.Message); return; }
        doc.Editor.Regen();
        doc.Editor.WriteMessage("\nCreated one ATT block. EATTEDIT = edit values; U = undo.");
    }
    public sealed class Item
    {
        public Entity Text; public Point3d Center; public double Height;
    }
    public static string StringValue(Entity text) { return text is MText mt ? mt.Text : ((DBText)text).TextString; }
    static string Normalize(string s) { return Regex.Replace((s??"").Trim().ToUpperInvariant(),@"[^\p{L}\p{M}\p{N}_]+","_").Trim('_'); }
    static bool Frame(Entity e) { return e is Polyline || e is Polyline2d || e is Polyline3d; }
    public static List<Item> Validate(ObjectId[] ids,string[] tags,Matrix3d ucs,double tolerance,bool replace,Transaction tr)
    {
        if(ids==null || ids.Length==0) throw new ArgumentException("No preselected objects.");
        if(double.IsNaN(tolerance)||double.IsInfinity(tolerance)||tolerance<0) throw new ArgumentException("Invalid line tolerance.");
        var items=new List<Item>(); var unique=new HashSet<string>(); ObjectId owner=ObjectId.Null;
        foreach(var id in ids.Distinct())
        {
            var e=(Entity)tr.GetObject(id,OpenMode.ForRead);
            if(!(e is MText) && !(e is DBText) && !Frame(e)) throw new ArgumentException("Only TEXT, MTEXT and Polylines are supported.");
            if(e is AttributeDefinition || e is AttributeReference) throw new ArgumentException("Select ordinary TEXT / MTEXT.");
            if(owner.IsNull) owner=e.OwnerId;
            if(owner!=e.OwnerId) throw new ArgumentException("Objects must belong to the same space.");
            if(replace && ((LayerTableRecord)tr.GetObject(e.LayerId,OpenMode.ForRead)).IsLocked)
                throw new ArgumentException("A selected object's layer is locked.");
            if(Frame(e)) continue;
            var ext=e.GeometricExtents;
            var center=new Point3d((ext.MinPoint.X+ext.MaxPoint.X)/2,(ext.MinPoint.Y+ext.MaxPoint.Y)/2,(ext.MinPoint.Z+ext.MaxPoint.Z)/2).TransformBy(ucs.Inverse());
            items.Add(new Item { Text=e,Center=center,Height=e is MText mt ? mt.TextHeight : ((DBText)e).Height });
        }
        if(items.Count==0 || items.Count!=tags.Length)
            throw new ArgumentException("Selected text count ("+items.Count+") must equal preset Tag count ("+tags.Length+").");
        foreach(var tag in tags)
            if(Normalize(tag).Length==0 || !unique.Add(Normalize(tag))) throw new ArgumentException("Tags must be nonempty and unique.");
        if(tolerance==0) tolerance=items.Select(x=>x.Height).OrderBy(x=>x).ElementAt(items.Count/2)*0.5;
        var sorted=items.OrderByDescending(x=>x.Center.Y).ThenBy(x=>x.Center.X).ThenBy(x=>x.Text.Handle.Value).ToList();
        var result=new List<Item>(); int index=0;
        while(index<sorted.Count)
        {
            double top=sorted[index].Center.Y; var line=new List<Item>();
            do { line.Add(sorted[index++]); } while(index<sorted.Count && top-sorted[index].Center.Y<=tolerance);
            result.AddRange(line.OrderBy(x=>x.Center.X).ThenByDescending(x=>x.Center.Y).ThenBy(x=>x.Text.Handle.Value));
        }
        return result;
    }
    public static ObjectId Create(ObjectId[] ids,string[] tags,Matrix3d ucs,double tolerance,bool replace,Transaction tr,string blockName=null)
    {
        var ordered=Validate(ids,tags,ucs,tolerance,replace,tr);
        var db=ordered[0].Text.Database;
        var source=ids.Distinct().Select(id=>(Entity)tr.GetObject(id,OpenMode.ForRead)).ToList();
        // A frame's anchor does not change when an Attribute Value gets longer.
        var frameSources=source.Where(Frame).ToList();
        Point3d origin;
        if(frameSources.Count>0)
        {
            var bounds=frameSources[0].GeometricExtents;
            foreach(var entity in frameSources.Skip(1)) bounds.AddExtents(entity.GeometricExtents);
            origin=bounds.MinPoint;
        }
        else if(ordered[0].Text is MText first) origin=first.Location;
        else { var firstText=(DBText)ordered[0].Text; origin=firstText.Justify==AttachmentPoint.BaseLeft ? firstText.Position : firstText.AlignmentPoint; }
        if(!string.IsNullOrWhiteSpace(blockName)) SymbolUtilityServices.ValidateSymbolName(blockName.Trim(),false);
        var shift=Matrix3d.Displacement(Point3d.Origin-origin);
        var blocks=(BlockTable)tr.GetObject(db.BlockTableId,OpenMode.ForWrite);
        var def=new BlockTableRecord { Name="TA_TEXT_ATTBOX_"+Guid.NewGuid().ToString("N").Substring(0,12).ToUpperInvariant() };
        blocks.Add(def); tr.AddNewlyCreatedDBObject(def,true);
        var definitions=new List<AttributeDefinition>();
        for(int i=0;i<ordered.Count;i++)
        {
            var text=ordered[i].Text;
            var attribute=new AttributeDefinition(); attribute.SetPropertiesFrom(text);
            attribute.Tag=Normalize(tags[i]); attribute.Prompt=attribute.Tag;
            attribute.Preset=true; attribute.LockPositionInBlock=true;
            if(text is MText mt)
            {
                attribute.TextString=mt.Text; attribute.TextStyleId=mt.TextStyleId;
                attribute.Height=mt.TextHeight; attribute.Normal=mt.Normal; attribute.Rotation=mt.Rotation;
                attribute.Justify=mt.Attachment; attribute.Position=mt.Location.TransformBy(shift); attribute.AlignmentPoint=attribute.Position;
                def.AppendEntity(attribute); tr.AddNewlyCreatedDBObject(attribute,true);
                attribute.IsMTextAttributeDefinition=true;
                using(var inner=attribute.MTextAttributeDefinition)
                {
                    inner.SetPropertiesFrom(mt); inner.Contents=mt.Contents; inner.TextStyleId=mt.TextStyleId; inner.TextHeight=mt.TextHeight;
                    inner.Normal=mt.Normal; inner.Direction=mt.Direction; inner.Attachment=mt.Attachment; inner.Width=mt.Width;
                    inner.LineSpacingFactor=mt.LineSpacingFactor; inner.LineSpacingStyle=mt.LineSpacingStyle;
                    inner.Location=mt.Location.TransformBy(shift); attribute.MTextAttributeDefinition=inner;
                }
                attribute.AlignmentPoint=mt.Location.TransformBy(shift);
            }
            else
            {
                var dbtext=(DBText)text;
                attribute.TextString=dbtext.TextString; attribute.TextStyleId=dbtext.TextStyleId;
                attribute.Height=dbtext.Height; attribute.Normal=dbtext.Normal; attribute.Rotation=dbtext.Rotation;
                attribute.WidthFactor=dbtext.WidthFactor; attribute.Oblique=dbtext.Oblique;
                attribute.IsMirroredInX=dbtext.IsMirroredInX; attribute.IsMirroredInY=dbtext.IsMirroredInY;
                attribute.HorizontalMode=dbtext.HorizontalMode; attribute.VerticalMode=dbtext.VerticalMode;
                attribute.Position=dbtext.Position.TransformBy(shift); attribute.AlignmentPoint=dbtext.AlignmentPoint.TransformBy(shift);
                def.AppendEntity(attribute); tr.AddNewlyCreatedDBObject(attribute,true);
            }
            definitions.Add(attribute);
        }
        var frames=new ObjectIdCollection(source.Where(Frame).Select(e=>e.ObjectId).ToArray());
        if(frames.Count>0)
        {
            var map=new IdMapping(); db.DeepCloneObjects(frames,def.ObjectId,map,false);
            foreach(ObjectId id in frames) ((Entity)tr.GetObject(map[id].Value,OpenMode.ForWrite)).TransformBy(shift);
        }
        ObjectId chosen=def.ObjectId;
        if(!string.IsNullOrWhiteSpace(blockName))
        {
            string root=blockName.Trim(); int suffix=0;
            while(true)
            {
                string name=suffix==0 ? root : root+"_"+suffix;
                if(!blocks.Has(name)) { def.Name=name; break; }
                var existing=(BlockTableRecord)tr.GetObject(blocks[name],OpenMode.ForRead);
                if(Matches(existing,def,tr)) { chosen=existing.ObjectId; break; }
                suffix++;
            }
        }
        var owner=(BlockTableRecord)tr.GetObject(source[0].OwnerId,OpenMode.ForWrite);
        var block=new BlockReference(origin,chosen) { LayerId=db.Clayer };
        owner.AppendEntity(block); tr.AddNewlyCreatedDBObject(block,true);
        var target=chosen==def.ObjectId ? definitions : Slots((BlockTableRecord)tr.GetObject(chosen,OpenMode.ForRead),tr);
        var byTag=target.GroupBy(a=>a.Tag,StringComparer.OrdinalIgnoreCase).ToDictionary(g=>g.Key,g=>g.First(),StringComparer.OrdinalIgnoreCase);
        bool mapped=byTag.Count==target.Count && definitions.All(a=>byTag.ContainsKey(a.Tag));
        if(!mapped) App.DocumentManager.MdiActiveDocument.Editor.WriteMessage("\nExisting ATT Tags kept; Values follow existing definition order.");
        for(int i=0;i<definitions.Count;i++)
        {
            var definition=mapped ? byTag[definitions[i].Tag] : target[i];
            var value=new AttributeReference(); value.SetAttributeFromBlock(definition,block.BlockTransform);
            block.AttributeCollection.AppendAttribute(value); tr.AddNewlyCreatedDBObject(value,true);
            var text=ordered[i].Text;
            if(value.IsMTextAttribute)
                using(var mt=value.MTextAttribute)
                {
                    mt.Contents=text is MText sourceText ? sourceText.Contents :
                        ((DBText)text).TextString.Replace("\\","\\\\").Replace("{","\\{").Replace("}","\\}");
                    value.MTextAttribute=mt;
                }
            else { value.TextString=StringValue(text); value.AdjustAlignment(db); }
        }
        if(chosen!=def.ObjectId) def.Erase();
        if(replace) foreach(var entity in source) { entity.UpgradeOpen(); entity.Erase(); }
        return block.ObjectId;
    }

    static List<AttributeDefinition> Slots(BlockTableRecord definition,Transaction tr)
    {
        var slots=new List<AttributeDefinition>();
        foreach(ObjectId id in definition)
            if(tr.GetObject(id,OpenMode.ForRead) is AttributeDefinition a && !a.Constant) slots.Add(a);
        return slots;
    }
    static bool Matches(BlockTableRecord existing,BlockTableRecord candidate,Transaction tr)
    {
        if(existing.IsDynamicBlock || existing.IsLayout || existing.IsFromExternalReference || existing.IsDependent) return false;
        return Slots(existing,tr).Count==Slots(candidate,tr).Count;
    }
}
