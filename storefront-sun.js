// Grapevine, Texas. Work in UTC so the viewer's time zone and clock changes
// for daylight saving never shift the sun over Main Street.
(() => {
  const radians = Math.PI / 180;
  const latitude = 32.93691 * radians;
  const longitude = -97.07823 * radians;
  const epoch = Date.UTC(2000, 0, 1, 12);

  // US Naval Observatory solar coordinates and equation of time.
  // https://aa.usno.navy.mil/faq/sun_approx
  function sunHeight(time) {
    const days = (time - epoch) / 86400000;
    const anomaly = (357.529 + .98560028 * days) * radians;
    const mean = (280.459 + .98564736 * days) * radians;
    const ecliptic = mean + (1.915 * Math.sin(anomaly) + .020 * Math.sin(2 * anomaly)) * radians;
    const tilt = (23.439 - .00000036 * days) * radians;
    const ascension = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic));
    const declination = Math.asin(Math.sin(tilt) * Math.sin(ecliptic));
    const hourAngle = (days % 1) * 2 * Math.PI + longitude + mean - ascension;
    return Math.asin(Math.sin(latitude) * Math.sin(declination) +
      Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle)) / radians;
  }

  function blend(value) {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
  }

  function lighting(time) {
    const height = sunHeight(time);
    // Full daylight above 10°, twilight at apparent sunrise/sunset,
    // and deep night below -7°. The night layer covers twilight.
    const horizon = -.833;
    const night = blend((horizon - height) / (horizon + 7));
    const twilight = night === 1 ? 0 : blend((10 - height) / (10 - horizon));
    return { twilight, night };
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { sunHeight, lighting };
    return;
  }

  const scene = document.querySelector('.front-sign .sign-neon');
  if (!scene) return;
  const layers = scene.querySelectorAll('[data-light]');
  let timer;
  function refresh() {
    clearTimeout(timer);
    if (document.hidden) return;
    const levels = lighting(Date.now());
    // Match the painted wall to the same sky as the original three exposures.
    scene.style.setProperty('--night',levels.night.toFixed(4));
    scene.style.setProperty('--twilight',levels.twilight.toFixed(4));
    // Only the two darker exposures have a lit lamp. Its dimmer shares
    // the vertical sign’s opacity, so reversing the fade also restores it.
    scene.style.setProperty('--lamp-power', (1 - (1 - levels.twilight) * (1 - levels.night)).toFixed(4));
    for (const layer of layers) {
      const opacity = levels[layer.dataset.light];
      // The original photograph stays underneath. Only request an exposure
      // when needed, and never cover a replacement uploaded by the restaurant.
      if (opacity && !layer.hasAttribute('href') && scene.getClientRects().length) {
        layer.setAttribute('href', layer.dataset.src);
      }
      layer.style.opacity = opacity.toFixed(4);
    }
    // Check more often while the sky is changing. No animation loop is needed.
    timer = setTimeout(refresh, levels.twilight > 0 ? 10000 : 30000);
  }

  refresh();
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pageshow', refresh);
  window.addEventListener('pagehide', () => clearTimeout(timer));
})();
