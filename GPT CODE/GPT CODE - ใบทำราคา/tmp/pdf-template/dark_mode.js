(() => {
  const root = document.documentElement;
  const storageKey = 'rfq.ui.theme.v1';
  let theme = root.dataset.rfqTheme === 'light' ? 'light' : 'dark';
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored === 'dark' || stored === 'light') theme = stored;
  } catch (_) { /* Saved HTML retains the setting when storage is unavailable. */ }
  root.dataset.rfqTheme = theme;
  function reflect() {
    const button = document.getElementById('dark-mode');
    if (!button) return;
    const dark = root.dataset.rfqTheme === 'dark';
    button.setAttribute('aria-pressed', String(dark));
    button.title = dark ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นดาร์กโหมด';
  }
  document.addEventListener('DOMContentLoaded', () => {
    reflect();
    document.getElementById('dark-mode').addEventListener('click', () => {
      const next = root.dataset.rfqTheme === 'dark' ? 'light' : 'dark';
      root.dataset.rfqTheme = next;
      try { localStorage.setItem(storageKey, next); } catch (_) {}
      reflect();
    });
  });
})();
