
// Local UI gesture gate only. It does not authenticate a document or protect its source code.
(() => {
  const expected='089365';
  const button=document.getElementById('unlock-button');
  const overlay=document.getElementById('pattern-overlay');
  const pad=document.getElementById('pattern-pad');
  const lines=document.getElementById('pattern-lines');
  const status=document.getElementById('pattern-status');
  const stampRail=document.getElementById('stamp-rail');
  const dots=[...pad.querySelectorAll('[data-dot]')];
  let sequence=[],drawing=false,pointerId=null,unlocked=false;

  function reset(message='เริ่มลากจากจุดแรก',error=false){
    sequence=[];drawing=false;pointerId=null;
    dots.forEach(dot=>dot.classList.remove('active'));
    lines.replaceChildren();status.textContent=message;status.classList.toggle('error',error);
  }
  function close(){overlay.hidden=true;button.setAttribute('aria-expanded','false');reset();button.focus();}
  function center(dot){const box=dot.getBoundingClientRect(),base=pad.getBoundingClientRect();return [box.left+box.width/2-base.left,box.top+box.height/2-base.top];}
  function redraw(pointer){
    lines.replaceChildren();if(!sequence.length)return;
    const points=sequence.map(value=>center(dots.find(dot=>dot.dataset.dot===value)));
    if(pointer)points.push(pointer);
    const polyline=document.createElementNS('http://www.w3.org/2000/svg','polyline');
    polyline.setAttribute('points',points.map(point=>point.join(',')).join(' '));
    polyline.setAttribute('fill','none');polyline.setAttribute('stroke','#1768a5');polyline.setAttribute('stroke-width','4');polyline.setAttribute('stroke-linecap','round');polyline.setAttribute('stroke-linejoin','round');
    lines.append(polyline);
  }
  function add(dot){if(!dot||sequence.includes(dot.dataset.dot))return;sequence.push(dot.dataset.dot);dot.classList.add('active');redraw();}
  function atPointer(event){const hit=document.elementFromPoint(event.clientX,event.clientY);return hit?.closest('#pattern-pad [data-dot]')||null;}

  button.addEventListener('click',()=>{
    if(unlocked){unlocked=false;stampRail.hidden=true;button.textContent='ปลดล็อก';button.setAttribute('aria-pressed','false');return;}
    overlay.hidden=false;button.setAttribute('aria-expanded','true');reset();document.getElementById('pattern-close').focus();
  });
  document.getElementById('pattern-close').addEventListener('click',close);
  overlay.addEventListener('pointerdown',event=>{if(event.target===overlay)close();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!overlay.hidden)close();});
  pad.addEventListener('pointerdown',event=>{
    const dot=event.target.closest('[data-dot]');if(!dot)return;
    event.preventDefault();reset('ลากต่อเนื่องจนถึงจุดสุดท้าย');drawing=true;pointerId=event.pointerId;
    pad.setPointerCapture(pointerId);add(dot);
  });
  pad.addEventListener('pointermove',event=>{
    if(!drawing||event.pointerId!==pointerId)return;
    add(atPointer(event));
    const box=pad.getBoundingClientRect();redraw([event.clientX-box.left,event.clientY-box.top]);
  });
  pad.addEventListener('pointerup',event=>{
    if(!drawing||event.pointerId!==pointerId)return;
    add(atPointer(event));drawing=false;
    if(pad.hasPointerCapture(pointerId))pad.releasePointerCapture(pointerId);
    if(sequence.join('')===expected){unlocked=true;stampRail.hidden=false;button.textContent='ล็อกอีกครั้ง';button.setAttribute('aria-pressed','true');close();}
    else reset('ลายลากไม่ถูกต้อง ลองอีกครั้ง',true);
  });
  pad.addEventListener('pointercancel',()=>reset('ยกเลิกการลาก ลองอีกครั้ง'));
})();
