
(() => {
  const shell = document.getElementById('rfq-tools');
  const setting = document.getElementById('toolbar-auto-hide');
  const handle = document.getElementById('show-toolbar');
  let previous = window.scrollY, distance = 0, direction = 0, frame = 0;
  function show() {
    shell.classList.remove('tools-collapsed');
    handle.setAttribute('aria-expanded', 'true');
  }
  function interacting() {
    const focused = document.activeElement;
    return shell.matches(':hover') || (shell.contains(focused) &&
      focused.matches('input[type=text],select,[contenteditable=true]'));
  }
  function sync() {
    shell.classList.toggle('tools-auto-hide', setting.checked);
    distance = 0; direction = 0; previous = window.scrollY; show();
  }
  setting.addEventListener('change', sync);
  shell.addEventListener('pointerenter', show);
  shell.addEventListener('focusin', show);
  handle.addEventListener('click', show);
  window.addEventListener('scroll', () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const current = Math.max(0, window.scrollY), delta = current - previous;
      previous = current;
      if (!setting.checked || current < 24 || interacting()) { show(); distance = 0; return; }
      const nextDirection = Math.sign(delta);
      if (nextDirection && nextDirection !== direction) { distance = 0; direction = nextDirection; }
      distance += Math.abs(delta);
      if (delta < 0 && distance >= 8) show();
      else if (delta > 0 && distance >= 24) {
        shell.classList.add('tools-collapsed');
        handle.setAttribute('aria-expanded', 'false');
      }
    });
  }, {passive: true});
  window.addEventListener('resize', show);
  sync();
})();

