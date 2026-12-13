/* Times as published by the Grapevine CVB. December in Grapevine is UTC−6.
   https://www.grapevinetexasusa.com/articles/post/2026-carol-of-lights/ */
(() => {
  const dates = [
    ['2026-12-03T18:00', '2026-12-08T06:00', 'Tuesday, Dec 8'],
    ['2026-12-11T06:00', '2026-12-14T06:00', 'Monday, Dec 14'],
    ['2026-12-18T06:00', '2026-12-28T06:00', 'Monday, Dec 28']
  ].map(([from, to, label]) => ({ from: Date.parse(from + ':00-06:00'), to: Date.parse(to + ':00-06:00'), label }));
  const clock = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit'
  });
  const banner = document.querySelector('#show-parking-status');
  let timer;
  function refresh() {
    const now = Date.now();
    const day = clock.format(now).replaceAll('-', '');
    const inSeason = day >= '20261201' && day <= '20270105';
    document.documentElement.classList.toggle('tolbert-christmas', inSeason);
    document.querySelectorAll('[data-christmas-2026], [data-until]').forEach(item => {
      const expiry = item.dataset.christmas2026;
      item.hidden = !inSeason || (item.dataset.until ? now >= Date.parse(item.dataset.until) : !!expiry && day > expiry);
    });
    const closure = dates.find(period => period.from <= now && now < period.to);
    if (banner) {
      banner.hidden = !closure;
      if (closure) banner.querySelector('strong').textContent = 'Main St. closed to cars until 6 am ' + closure.label + '.';
    }
    clearTimeout(timer);
    if (day <= '20270105') {
      const next = dates.flatMap(p => [p.from, p.to]).find(at => at > now);
      timer = setTimeout(refresh, Math.min(60000, (next || Infinity) - now));
    }
  }
  refresh();
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pageshow', refresh);
})();
