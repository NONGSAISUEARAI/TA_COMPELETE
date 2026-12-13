from pathlib import Path
import sys,io,math,json
from pypdf import PdfReader,PdfWriter
from reportlab.pdfgen import canvas
root=Path(__file__).resolve().parents[1];sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import read_model
source=Path('C:/Users/popul/Downloads/BU2-DE-26111_โครงการ MRT PURPLE LINE 4 STATION (ABOVE GROUND) - PERFORMANCE -LOUVER PANEL.pdf')
html=Path('C:/TA/PPLINE CKST/C1&C2_0121-1 Update (29.01.26) PPedit/MRT ABOVE GROUND ขอราคา/BU2-DE-26111/BU2-DE-26111_โครงการ MRT PURPLE LINE 4 STATION (ABOVE GROUND) - PERFORMANCE -LOUVER PANEL.html')
m=read_model(html.read_text(encoding='utf-8'));reader=PdfReader(source);assert len(reader.pages)==3;original_texts=[p.extract_text().split() for p in reader.pages]
out=root/'output/pdf';out.mkdir(parents=True,exist_ok=True)
output=out/(source.stem+'_วงเมฆรายการแก้ไข.pdf')
groups={0:[(16,16),(20,20)],1:[(28,31),(35,35),(37,37)]}
expected={16:'1520x1456',20:'1520x1037',28:'1120x1147',29:'1300x1147',30:'1330x1147',31:'1440x1147',35:'1120x464',37:'1330x464'}
def cloud(c,x0,y0,x1,y1):
 p=c.beginPath();p.moveTo(x0,y1)
 # Cubic scallops bow outward, keeping the text and table cells unobscured.
 for ax,ay,bx,by,nx,ny in [(x0,y1,x1,y1,0,1),(x1,y1,x1,y0,1,0),(x1,y0,x0,y0,0,-1),(x0,y0,x0,y1,-1,0)]:
  n=max(2,math.ceil(math.hypot(bx-ax,by-ay)/7));dx=(bx-ax)/n;dy=(by-ay)/n
  for i in range(n):
   x=ax+i*dx;y=ay+i*dy
   p.curveTo(x+dx/3+nx*1.6,y+dy/3+ny*1.6,x+2*dx/3+nx*1.6,y+2*dy/3+ny*1.6,x+dx,y+dy)
 p.close();c.setStrokeColorRGB(1,0,0);c.setLineWidth(.65);c.drawPath(p,stroke=1,fill=0)
writer=PdfWriter();audit=[]
for index,page in enumerate(reader.pages):
 assert float(page.mediabox.width)==792 and float(page.mediabox.height)==612
 if index in groups:
  buf=io.BytesIO();c=canvas.Canvas(buf,pagesize=(792,612))
  for first,last in groups[index]:
   for no in range(first,last+1):
    assert expected[no] in page.extract_text(),(index,no)
   top=m['rowTops'][(first-1)%20];bottom=m['rowTops'][(last-1)%20+1]
   cloud(c,m['edges'][0]-.5,612-bottom-.25,m['edges'][-1]+.5,612-top+.25)
   audit.append(dict(page=index+1,rows=list(range(first,last+1)),top=top,bottom=bottom))
  c.save();buf.seek(0);page.merge_page(PdfReader(buf).pages[0])
 writer.add_page(page)
writer.add_metadata({'/Title':source.stem+' - Revision clouds','/Subject':'Revision clouds around items 16, 20, 28-31, 35, 37'})
with output.open('wb') as f:writer.write(f)
check=PdfReader(output);assert len(check.pages)==3
for i in range(3):assert check.pages[i].extract_text().split()==original_texts[i]
(out/'26111_cloud_audit.json').write_text(json.dumps(dict(source=str(source),output=str(output),clouds=audit),ensure_ascii=False,indent=2),encoding='utf-8')
print(output)
