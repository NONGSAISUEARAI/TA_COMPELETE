function pdfFilename(now = new Date()) {
  return 'AIS_VoiceUsageDetails_' + pad(now.getMonth()+1) + now.getFullYear() + '-month_trailing_data.pdf';
}
function makeImagePdf(images) {
  const encoder=new TextEncoder(),chunks=[],offsets=[0];let size=0;
  const add=value=>{const bytes=typeof value==='string'?encoder.encode(value):value;chunks.push(bytes);size+=bytes.length;};
  const object=(id,body)=>{offsets[id]=size;add(id+' 0 obj\n');add(body);add('\nendobj\n');};
  add('%PDF-1.4\n');
  object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  object(2,'<< /Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
  images.forEach((image,i)=>{
    const page=3+i*3,img=page+1,content=page+2;
    object(page,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.27559 841.88976] /Resources << /XObject << /Im'+i+' '+img+' 0 R >> >> /Contents '+content+' 0 R >>');
    offsets[img]=size;add(img+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+image.width+' /Height '+image.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+image.bytes.length+' >>\nstream\n');add(image.bytes);add('\nendstream\nendobj\n');
    const commands='q\n595.27559 0 0 841.88976 0 0 cm\n/Im'+i+' Do\nQ\n';
    object(content,'<< /Length '+encoder.encode(commands).length+' >>\nstream\n'+commands+'endstream');
  });
  const xref=size,count=3+images.length*3;add('xref\n0 '+count+'\n0000000000 65535 f \n');
  for(let i=1;i<count;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
  add('trailer\n<< /Size '+count+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF');
  return new Blob(chunks,{type:'application/pdf'});
}
function capturePage(page){
  const bounds=page.getBoundingClientRect(),scale=3;
  const canvas=document.createElement('canvas');canvas.width=Math.ceil(bounds.width*scale);canvas.height=Math.ceil(bounds.height*scale);
  const ctx=canvas.getContext('2d');ctx.scale(scale,scale);ctx.fillStyle='#fff';ctx.fillRect(0,0,bounds.width,bounds.height);
  const drawText=(element,text,x,y,align)=>{const style=getComputedStyle(element);ctx.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;ctx.fillStyle=style.color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(text,x,y);};
  for(const cell of page.querySelectorAll('td,th')){
    const r=cell.getBoundingClientRect(),s=getComputedStyle(cell),x=r.left-bounds.left,y=r.top-bounds.top;
    for(const [side,x1,y1,x2,y2] of [['Top',x,y,x+r.width,y],['Bottom',x,y+r.height,x+r.width,y+r.height],['Left',x,y,x,y+r.height],['Right',x+r.width,y,x+r.width,y+r.height]]){
      const width=parseFloat(s['border'+side+'Width']);if(width&&s['border'+side+'Style']!=='none'){ctx.strokeStyle=s['border'+side+'Color'];ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
    }
    const align=s.textAlign;drawText(cell,cell.textContent,align==='right'?x+r.width-parseFloat(s.paddingRight):align==='left'?x+parseFloat(s.paddingLeft):x+r.width/2,y+r.height/2,align);
  }
  const note=page.querySelector('.notes');
  if(note){
    const r=note.getBoundingClientRect(),s=getComputedStyle(note),height=parseFloat(s.lineHeight),fontSize=parseFloat(s.fontSize);let y=r.top-bounds.top+height/2;
    ctx.font=s.fontWeight+' '+s.fontSize+' '+s.fontFamily;
    for(const paragraph of note.innerText.split('\n')){let line='';for(const ch of paragraph){if(ctx.measureText(line+ch).width>r.width&&line){drawText(note,line,r.left-bounds.left,y,'left');y+=height;line='';}line+=ch;}drawText(note,line,r.left-bounds.left,y,'left');y+=height;}
  }
  const number=page.querySelector('.page-number');if(number){const r=number.getBoundingClientRect();drawText(number,number.textContent,r.left-bounds.left,r.top-bounds.top+r.height/2,'left');}
  const encoded=atob(canvas.toDataURL('image/jpeg',0.98).split(',')[1]);const bytes=Uint8Array.from(encoded,c=>c.charCodeAt(0));
  canvas.width=canvas.height=1;return {width:Math.ceil(bounds.width*scale),height:Math.ceil(bounds.height*scale),bytes};
}
document.getElementById('download-pdf').addEventListener('click',async function(){
  if(this.disabled)return;this.disabled=true;
  try{
    await document.fonts.ready;
    const now=new Date();render(now);
    const images=Array.from(document.querySelectorAll('.page'),capturePage);
    const url=URL.createObjectURL(makeImagePdf(images)),link=document.createElement('a');
    link.href=url;link.download=pdfFilename(now);document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch(error){console.error(error);alert('ดาวน์โหลดไม่สำเร็จ กรุณาลองอีกครั้ง');}finally{this.disabled=false;}
});
