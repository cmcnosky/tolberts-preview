// Each sign keeps its own irregular on and off times. Manual lighting is handled
// by CSS and the existing touch feedback, even when automatic lighting is off.
(() => {
  // CSS keeps the lights running if a webview lacks the scheduling APIs.
  if (typeof IntersectionObserver !== 'function' || typeof matchMedia !== 'function') return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const between = (low, high) => low + Math.random() * (high - low);

  // Logos and photo signs have random timing. Order Online pulses continuously in CSS.
  const photo = document.querySelector('.front-sign .sign-neon');
  if (photo) illuminate(photo, [...photo.querySelectorAll('.sign-hit')]);
  const links = '[data-neon-logo]';
  for (const link of document.querySelectorAll(links)) {
    illuminate(link, [link]);
  }

  function illuminate(overlay, signs) {
    if (!signs.length) return;
    const timers = new Map();
    let visible = false;
    const hoverTimers = new Map();

    function stop() {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      overlay.removeAttribute('data-ambient');
      for (const sign of signs) {
        sign.removeAttribute('data-lit');
        release(sign);
      }
    }

    function schedule(sign, delay) {
      timers.set(sign, setTimeout(() => {
        const lit = !sign.hasAttribute('data-lit');
        if (lit) sign.setAttribute('data-lit', '');
        else sign.removeAttribute('data-lit');
        schedule(sign, lit ? between(2200, 3900) : between(2100, 5700));
      }, delay));
    }

    function update() {
      if (!visible || document.hidden || reduced.matches) {
        stop();
        return;
      }
      if (timers.size) return;
      overlay.setAttribute('data-ambient', '');
      const first = signs[Math.floor(Math.random() * signs.length)];
      const start = between(500, signs.length === 1 ? 2200 : 1250);
      for (const sign of signs) {
        schedule(sign, sign === first ? start : start + between(800, 4500));
      }
    }

    // Hover lights the chosen sign instantly. Yield to its running clock
    // after a short look, even if the cursor stays on it. No mousemove loop.
    function release(sign) {
      clearTimeout(hoverTimers.get(sign));
      hoverTimers.delete(sign);
      sign.removeAttribute('data-resting');
    }

    for (const sign of signs) {
      sign.addEventListener('pointerenter', event => {
        if (event.pointerType === 'touch' || reduced.matches) return;
        release(sign);
        hoverTimers.set(sign, setTimeout(() => {
          sign.setAttribute('data-resting', '');
          hoverTimers.delete(sign);
        }, 1800));
      });
      sign.addEventListener('pointerleave', () => release(sign));
      sign.addEventListener('pointercancel', () => release(sign));
    }

    // Observing the overlay also stops the timers when a different photo replaces it.
    new IntersectionObserver(entries => {
      // Hand off only after the first visibility report. Keep this marker
      // while offscreen so CSS does not start a second clock when we stop.
      overlay.setAttribute('data-neon-managed', '');
      const entry = entries[entries.length - 1];
      visible = entry.isIntersecting && entry.intersectionRatio >= .2;
      update();
    }, {threshold: [0, .2]}).observe(overlay);
    if (reduced.addEventListener) reduced.addEventListener('change', update);
    else if (reduced.addListener) reduced.addListener(update);
    document.addEventListener('visibilitychange', () => update());
    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', () => update());
  }
})();
