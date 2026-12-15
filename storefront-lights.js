// Each sign keeps its own irregular on and off times. Manual lighting is handled
// by CSS and the existing touch feedback, even when automatic lighting is off.
(() => {
  if (!('IntersectionObserver' in window)) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const between = (low, high) => low + Math.random() * (high - low);

  // The logos and Order Online button each run independently of the photo.
  const photo = document.querySelector('.front-sign .sign-neon');
  if (photo) illuminate(photo, [...photo.querySelectorAll('.sign-hit')]);
  const links = 'a[href]:is(.brand,.login-brand,.document-brand,.sidebar-brand,.comparison-brand,.wordmark,.header .order-link)';
  for (const link of document.querySelectorAll(links)) {
    illuminate(link, [link]);
  }

  function illuminate(overlay, signs) {
    if (!signs.length) return;
    const timers = new Map();
    let visible = false;
    let pointing = false;

    function stop() {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      overlay.removeAttribute('data-ambient');
      for (const sign of signs) sign.removeAttribute('data-lit');
    }

    function schedule(sign, delay) {
      timers.set(sign, setTimeout(() => {
        const lit = sign.toggleAttribute('data-lit');
        schedule(sign, lit ? between(2400, 4900) : between(5100, 13900));
      }, delay));
    }

    function update(afterInteraction = false) {
      if (!visible || document.hidden || reduced.matches || pointing) {
        stop();
        return;
      }
      if (timers.size) return;
      overlay.setAttribute('data-ambient', '');
      const first = signs[Math.floor(Math.random() * signs.length)];
      const start = afterInteraction ? between(3900, 6500) : between(900, signs.length === 1 ? 4500 : 1850);
      for (const sign of signs) {
        schedule(sign, sign === first ? start : start + between(1550, 9600));
      }
    }

    for (const sign of signs) {
      sign.addEventListener('pointerenter', () => {
        pointing = true;
        stop();
      });
      const release = () => {
        pointing = false;
        update(true);
      };
      sign.addEventListener('pointerleave', release);
      sign.addEventListener('pointercancel', release);
    }

    // Observing the overlay also stops the timers when a different photo replaces it.
    new IntersectionObserver(entries => {
      const entry = entries[entries.length - 1];
      visible = entry.isIntersecting && entry.intersectionRatio >= .2;
      update();
    }, {threshold: [0, .2]}).observe(overlay);
    reduced.addEventListener('change', () => update());
    document.addEventListener('visibilitychange', () => update());
    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', () => update());
  }
})();
