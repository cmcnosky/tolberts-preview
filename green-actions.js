// Touch browsers may keep :hover on the last link tapped, even after release.
(() => {
  const root = document.documentElement;
  const targets = '.sign-hit, a[href], button, summary, input[type="button"], input[type="submit"], input[type="reset"], input[type="file"], [role="button"], [role="tab"]';
  let held, timer, started;

  function clearPress() {
    clearTimeout(timer);
    held?.removeAttribute('data-touch-press');
    held = null;
  }

  document.addEventListener('pointerover', event => {
    if (event.isPrimary) root.toggleAttribute('data-touch-input', event.pointerType === 'touch');
  }, true);
  document.addEventListener('pointerdown', event => {
    if (!event.isPrimary) return;
    clearPress();
    if (event.pointerType !== 'touch') return;
    held = event.target.closest(targets);
    if (!held || held.matches(':disabled,[aria-disabled="true"]')) return;
    started = performance.now();
    held.setAttribute('data-touch-press', '');
  }, true);
  document.addEventListener('pointerup', event => {
    if (!held || !event.isPrimary) return;
    // Make even a very quick tap visible without delaying the action.
    const duration = held.matches('.sign-hit') ? 850 : 120;
    timer = setTimeout(clearPress, Math.max(0, duration - (performance.now() - started)));
  }, true);
  document.addEventListener('pointercancel', clearPress, true);
  window.addEventListener('blur', clearPress);
  window.addEventListener('pagehide', clearPress);
})();
