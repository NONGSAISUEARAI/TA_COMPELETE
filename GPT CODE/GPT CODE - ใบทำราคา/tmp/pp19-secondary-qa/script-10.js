
(() => {
  const save = document.getElementById('save');
  const saveAs = document.getElementById('save-as');
  let currentHandle = null, busy = false;

  function download(reason) {
    const name = exportFileBase() + '.html';
    const blob = new Blob([rfqSerializeHtml()], {type: 'text/html;charset=utf-8'});
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    fileSaveStatus.textContent = `${reason} ดาวน์โหลด HTML: ${name} (ยังไม่ได้เขียนทับไฟล์เดิม)`;
  }
  async function write(asNew) {
    if (busy) return;
    if (!window.isSecureContext || typeof window.showSaveFilePicker !== 'function') {
      download('เบราว์เซอร์นี้ไม่รองรับการบันทึกตรงลงไฟล์'); return;
    }
    busy = true; save.disabled = saveAs.disabled = true;
    const previousNaming = {...model.fileNaming};
    let writable = null, renamed = false;
    try {
      let target = currentHandle;
      if (asNew || !target) {
        // Invoke the picker directly from the button gesture, before any await.
        target = await window.showSaveFilePicker({
          suggestedName: exportFileBase() + '.html',
          types: [{description: 'ใบขอราคา HTML', accept: {'text/html': ['.html']}}],
          excludeAcceptAllOption: true
        });
      }
      fileSaveStatus.textContent = `กำลังบันทึก: ${target.name}…`;
      writable = await target.createWritable();
      model.fileNaming.baseName = safeFileBase(target.name);
      model.fileNaming.manual = true; syncFileName(); renamed = true;
      await writable.write(rfqSerializeHtml());
      await writable.close(); writable = null;
      currentHandle = target;
      save.title = `บันทึกทับ ${target.name} (Ctrl+S)`;
      fileSaveStatus.textContent = `บันทึกแล้ว: ${target.name}`;
    } catch (error) {
      if (writable) { try { await writable.abort(); } catch (_) {} }
      if (renamed) { model.fileNaming = previousNaming; syncFileName(); }
      if (error.name === 'AbortError') fileSaveStatus.textContent = 'ยกเลิกการบันทึก';
      else if (error.name === 'SecurityError' || error.name === 'NotSupportedError') {
        download('เบราว์เซอร์นี้ไม่อนุญาตให้เลือกไฟล์บันทึก');
      } else {
        fileSaveStatus.textContent = 'บันทึกไม่สำเร็จ: ' + (error.name === 'NotAllowedError'
          ? 'ไม่ได้รับสิทธิ์เขียนไฟล์ กรุณากด Save As เพื่อเลือกไฟล์อีกครั้ง'
          : error.message);
      }
    } finally {
      busy = false; save.disabled = saveAs.disabled = false;
    }
  }
  save.addEventListener('click', () => write(false));
  saveAs.addEventListener('click', () => write(true));
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && !event.altKey) {
      event.preventDefault(); write(event.shiftKey);
    }
  });
})();

