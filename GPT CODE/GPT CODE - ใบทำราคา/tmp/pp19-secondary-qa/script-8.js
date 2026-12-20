
// Selection is a viewing tool; document data is never changed here.
(() => {
  const pages = document.getElementById('pages');
  const toggle = document.getElementById('select-cells');
  const panel = document.getElementById('cell-selection-status');
  const selected = new Set();
  let active = false, anchor = null, drag = null;
  const format = new Intl.NumberFormat('en-US', {maximumFractionDigits: 12});

  function info(box) {
    const ink = box?.querySelector('[data-column]');
    if (!ink) return null;
    const {page, section, row, column} = ink.dataset;
    const capacity = section === 'primary' ? model.rowTops.length - 1 : model.secondaryRowTops.length - 1;
    return {box, ink, section, row: Number(page) * capacity + Number(row),
      column: model.columns.indexOf(column), id: [page, section, row, column].join(':')};
  }
  function cells() { return [...pages.querySelectorAll('.data-cell')].map(info).filter(Boolean); }
  function number(text) {
    const value = text.trim().replace(/[๐-๙]/g, digit => String(digit.charCodeAt(0) - 0x0e50));
    if (!/^[+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+)$/.test(value)) return null;
    const parsed = Number(value.replaceAll(',', ''));
    return Number.isFinite(parsed) ? parsed : null;
  }
  function refresh() {
    let sum = 0, numeric = 0;
    for (const cell of cells()) {
      const picked = selected.has(cell.id);
      cell.box.classList.toggle('cell-selected', picked);
      if (picked) cell.box.setAttribute('aria-selected', 'true');
      else cell.box.removeAttribute('aria-selected');
      if (picked) {
        const value = number(cell.ink.textContent);
        if (value !== null) { sum += value; numeric++; }
      }
    }
    document.getElementById('selection-count').textContent = selected.size;
    document.getElementById('selection-numeric-count').textContent = numeric;
    document.getElementById('selection-sum').textContent = format.format(Object.is(sum, -0) ? 0 : sum);
  }
  function clear() { selected.clear(); anchor = null; drag = null; refresh(); }
  function mode(enabled) {
    if (enabled && document.getElementById('edit').getAttribute('aria-pressed') === 'true') {
      document.getElementById('edit').click();
    }
    active = enabled;
    toggle.setAttribute('aria-pressed', String(active));
    pages.classList.toggle('cell-selection-mode', active);
    panel.hidden = !active;
    if (!active) clear();
  }
  function range(start, end, base) {
    selected.clear();
    for (const id of base) selected.add(id);
    if (start.section !== end.section) { selected.add(end.id); return; }
    const firstRow = Math.min(start.row, end.row), lastRow = Math.max(start.row, end.row);
    const firstCol = Math.min(start.column, end.column), lastCol = Math.max(start.column, end.column);
    for (const cell of cells()) {
      if (cell.section === start.section && cell.row >= firstRow && cell.row <= lastRow &&
          cell.column >= firstCol && cell.column <= lastCol) selected.add(cell.id);
    }
  }
  toggle.addEventListener('click', () => mode(!active));
  document.getElementById('clear-cell-selection').addEventListener('click', clear);
  document.getElementById('edit').addEventListener('click', () => { if (active) mode(false); });
  pages.addEventListener('pointerdown', event => {
    if (!active || event.button !== 0) return;
    const cell = info(event.target.closest('.data-cell'));
    if (!cell) return;
    event.preventDefault();
    window.getSelection()?.removeAllRanges();
    const additive = event.ctrlKey || event.metaKey;
    const base = additive ? new Set(selected) : new Set();
    const start = event.shiftKey && anchor?.section === cell.section ? anchor : cell;
    if (event.shiftKey) range(start, cell, base);
    else if (additive) {
      if (selected.has(cell.id)) selected.delete(cell.id); else selected.add(cell.id);
    } else { selected.clear(); selected.add(cell.id); }
    if (!event.shiftKey || !anchor) anchor = cell;
    drag = {start, base, pointerId: event.pointerId, end: cell.id};
    refresh();
  });
  document.addEventListener('pointermove', event => {
    if (!active || !drag || event.pointerId !== drag.pointerId) return;
    if (!(event.buttons & 1)) { drag = null; return; }
    const cell = info(document.elementFromPoint(event.clientX, event.clientY)?.closest('.data-cell'));
    if (!cell || cell.section !== drag.start.section || cell.id === drag.end) return;
    event.preventDefault();
    range(drag.start, cell, drag.base); drag.end = cell.id; refresh();
  });
  document.addEventListener('pointerup', () => { drag = null; });
  document.addEventListener('pointercancel', () => { drag = null; });
  window.addEventListener('blur', () => { drag = null; });
  document.addEventListener('keydown', event => {
    if (active && event.key === 'Escape') { clear(); event.preventDefault(); }
  });
  pages.addEventListener('input', () => { if (active) refresh(); });
  new MutationObserver(clear).observe(pages, {childList: true});
  // A saved document always opens in its normal viewing mode.
  mode(false);
})();

