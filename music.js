'use strict';

(async () => {
  const parkingNoticeUntil = Date.parse('2026-12-08T12:00:00Z'); // 6 am Central
  const parkingBanner = $('#show-parking-status');
  function syncParkingBanner() {
    if (parkingBanner) parkingBanner.hidden = Date.now() >= parkingNoticeUntil;
  }
  syncParkingBanner();
  const untilParkingExpiry = parkingNoticeUntil - Date.now();
  if (untilParkingExpiry > 0 && untilParkingExpiry < 2147483647) setTimeout(syncParkingBanner, untilParkingExpiry);
  document.addEventListener('visibilitychange', syncParkingBanner);

  // The live bill above this anchor can grow after the browser's first jump.
  const lineupAnchor = location.hash === '#lineup' ? $('#lineup') : null;
  let alignInitialLineup;
  if (lineupAnchor && !new URL(location.href).searchParams.has('show') &&
      window.performance?.getEntriesByType('navigation')[0]?.type === 'navigate') {
    const intent = new AbortController();
    for (const type of ['wheel', 'pointerdown', 'touchstart', 'keydown', 'hashchange', 'pagehide']) {
      window.addEventListener(type, () => intent.abort(), {passive: true, signal: intent.signal});
    }
    alignInitialLineup = async () => {
      alignInitialLineup = null;
      await document.fonts.ready;
      if (!intent.signal.aborted && location.hash === '#lineup') {
        lineupAnchor.scrollIntoView({block: 'start', behavior: 'instant'});
      }
      intent.abort();
    };
  }

  await (window.OwnerPreview?.ready || Promise.resolve());
  const grid = $('#show-grid');
  if (!grid || typeof MusicModel === 'undefined') return;

  const count = $('#show-count');
  const source = $('#lineup-source');
  const showMore = $('#show-more');
  const search = $('#show-search');
  const dateSelect = $('#show-date');
  const resetButton = $('#reset-shows');
  const fullPage = document.body.dataset.musicPage === 'full';
  // Date checked in America/Chicago against the restaurant's published schedule.
  const snapshotDate = new Date('2026-11-30T12:00:00Z');
  const snapshotLabel = month => snapshotDate.toLocaleDateString('en-US', {month, day: 'numeric', year: 'numeric', timeZone: 'UTC'});
  const savedChecked = snapshotLabel('long');
  const savedStamp = snapshotLabel('short');
  const parkingNoticeLink = '<a class="show-parking-link" href="#show-parking-status">Parade parking &amp; road closure ↑</a>';
  function isParadeShow(event) {
    return event.date === '2026-12-03' && /^killing pearce\b/i.test(event.name.trim());
  }

  const previewState = window.OwnerPreview?.state || null;
  const stateMode = Boolean(previewState && Array.isArray(previewState.events));
  const ownerViewMode = Boolean(stateMode && window.OwnerPreview?.active);
  const publishedMode = Boolean(stateMode && window.OwnerPreview?.published);
  const cancelledEvents = Array.isArray(previewState?.cancelledEvents) ? previewState.cancelledEvents : null;
  const previewLink = value => ownerViewMode ? window.OwnerPreview.guestUrl(value) : value;
  const guestCalendar = () => previewLink('music.html');
  const previewPhone = previewState?.settings?.phone || '(817) 421-4888';
  const previewPhoneDigits = previewPhone.replace(/\D/g, '');
  const previewPhoneDial = /^\d{10}$/.test(previewPhoneDigits)
    ? `+1${previewPhoneDigits}`
    : /^1\d{10}$/.test(previewPhoneDigits) || previewPhone.trim().startsWith('+')
      ? `+${previewPhoneDigits}`
      : previewPhoneDigits;
  const previewPhoneHref = `tel:${previewPhoneDial || '+18174214888'}`;
  const previewAddress = previewState?.settings?.address || '423 S. Main Street, Grapevine, Texas 76051';
  const detailAddress = stateMode ? previewAddress : '423 S. Main Street · Grapevine, Texas';
  const directions = stateMode
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(previewAddress)}`
    : 'https://www.google.com/maps/dir/?api=1&destination=Tolbert%27s+Restaurant+423+S+Main+St+Grapevine+TX+76051';

  let savedEvents = [];
  let packagedFallbackLoaded = false;
  let events = [];
  let sharedScheduleActive = stateMode;
  let publishedFallbackMode = false;
  let filter = 'all';
  let query = '';
  let selectedDate = '';
  let expanded = fullPage;
  let liveChecked = null;
  let liveResolved = false;
  let lastFetch = 0;
  let fetching = false;
  let lastOpenedKey = '';
  let detailsWerePushed = false;
  let pendingFocusKey = '';
  let pendingFocusSurface = '';
  let pendingScrollPosition = null;
  let pendingScrollRestoration = '';
  let lastDetailSignature = '';
  let expandedRegion = null;
  let expandedOpener = null;
  let expandedSurface = '';
  let lastGridMarkup = '';
  let linkedShowOutsideFilters = false;
  let linkedShowNeedsExtraRow = false;
  let lastTodaySignature = '';

  // These short-lived calendar snapshots were verified byte-for-byte against
  // the listed official Tolbert's CMS images on December 6, 2026. Keeping the
  // bundled copy avoids a visible blank repaint when the saved schedule is
  // replaced by the live schedule; a changed URL still uses the live artwork.
  const verifiedBundledArtwork = new Map([
    ['2026-12-06|David Carr Jr.|https://tolbertscms.com/wp-content/uploads/2022/01/DavidCarrJr.jpg', 'assets/calendar-david-carr-jr.jpg'],
    ['2026-12-07|Dj Mike Wilson Karaoke|https://tolbertscms.com/wp-content/uploads/2022/12/karaoke.jpg', 'assets/calendar-dj-mike-wilson-karaoke.jpg'],
    ['2026-12-08|Zoe Cimino Band|https://tolbertscms.com/wp-content/uploads/2025/08/ZoeCiminoBand.webp', 'assets/calendar-zoe-cimino-band.webp'],
    ['2026-12-09|Shaken Not Stirred|https://tolbertscms.com/wp-content/uploads/2026/06/ShakedNotStirred.jpg', 'assets/calendar-shaken-not-stirred.jpg'],
    ['2026-12-10|Rumble Kings|https://tolbertscms.com/wp-content/uploads/2024/02/rumblekings.jpg', 'assets/calendar-rumble-kings.jpg'],
    ['2026-12-11|Fossil Rock|https://tolbertscms.com/wp-content/uploads/2024/09/FossilRock.jpg', 'assets/calendar-fossil-rock.jpg'],
    ['2026-12-12|Incognito|https://tolbertscms.com/wp-content/uploads/2024/10/Incognito.jpg', 'assets/calendar-incognito.jpg']
  ]);

  function keepVerifiedBundledArtwork(liveEvents) {
    return liveEvents.map(event => {
      const bundled = verifiedBundledArtwork.get(`${event.date}|${event.name}|${event.image}`);
      const saved = bundled && savedEvents.find(item =>
        item.date === event.date && item.name === event.name && item.image === bundled
      );
      return saved ? {...event, image: bundled, imageAlt: saved.imageAlt || event.imageAlt} : event;
    });
  }

  function ownerPreviewEvents() {
    if (!stateMode) return [];
    return previewState.events
      .filter(event => String(event.status || '').toLowerCase() !== 'cancelled')
      .map(event => ({
        ...event,
        start: window.OwnerPreview.eventTime(event.start),
        end: window.OwnerPreview.eventTime(event.end),
        image: window.OwnerPreview.safeImage(event.image)
      }))
      .filter(event => event.name && MusicModel.validDate(event.date) && event.start && event.end);
  }

  function setSource(message) {
    if (source) source.textContent = message;
  }

  async function loadSavedCalendar() {
    try {
      const response = await fetch('events.json', {cache: 'no-store'});
      if (!response.ok) throw new Error('Saved calendar unavailable');
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('Invalid saved calendar');
      packagedFallbackLoaded = true;
      savedEvents = publishedFallbackMode
        ? MusicModel.excludeCancelledEvents(data, cancelledEvents)
        : data;
      events = savedEvents;
      setSource(MusicModel.pendingEvents(events).length
        ? `Showing shows saved ${savedChecked} while we check for updates…`
        : 'Checking Tolbert’s calendar…');
      renderShows();
    } catch {
      setSource(publishedFallbackMode
        ? 'The current list has ended. Checking Tolbert’s calendar…'
        : 'Checking Tolbert’s calendar…');
    }
  }

  function linkStatusNode() {
    let node = $('#show-query-status') || $('#show-link-status');
    if (!node) {
      node = document.createElement('p');
      node.id = 'show-query-status';
      node.className = 'show-link-status';
      node.setAttribute('role', 'status');
      grid.before(node);
    }
    return node;
  }

  function setLinkStatus(message = '') {
    const node = linkStatusNode();
    node.textContent = message;
    node.hidden = !message;
  }

  function readUrlState() {
    const params = new URL(location.href).searchParams;
    const requestedFilter = params.get('when') || params.get('filter') || 'all';
    filter = MusicModel.VALID_FILTERS.has(requestedFilter) ? requestedFilter : 'all';
    query = (params.get('q') || '').slice(0, 200);
    const requestedDate = params.get('date') || '';
    selectedDate = MusicModel.dateFilterValue(requestedDate);
    if (search) search.value = query;
    if (dateSelect) dateSelect.value = selectedDate;
  }

  function writeBrowseState(mode = 'replaceState') {
    const url = new URL(location.href);
    url.searchParams.delete('filter');
    filter === 'all' ? url.searchParams.delete('when') : url.searchParams.set('when', filter);
    query ? url.searchParams.set('q', query) : url.searchParams.delete('q');
    selectedDate ? url.searchParams.set('date', selectedDate) : url.searchParams.delete('date');
    history[mode]({}, '', url);
  }

  function setImageFallback(image, event) {
    function useArtwork(src, alt) {
      event.image = src;
      event.imageAlt = alt;
      image.alt = alt;
      const fullImageLink = image.closest('.detail-image-link');
      if (fullImageLink) fullImageLink.href = src;
      image.src = src;
    }

    const useStagePhoto = () => useArtwork('assets/stage.webp', 'Live music at Tolbert’s');
    image.addEventListener('error', () => {
      const saved = !sharedScheduleActive && savedEvents.find(item =>
        item.date === event.date && item.name === event.name
      );
      if (saved?.image?.startsWith('assets/calendar-') && saved.image !== image.getAttribute('src')) {
        image.addEventListener('error', useStagePhoto, {once: true});
        useArtwork(saved.image, saved.imageAlt);
      } else {
        useStagePhoto();
      }
    }, {once: true});
  }

  function hasArtworkTimeConflict(event) {
    return !sharedScheduleActive && event?.date === '2026-11-22' && event?.start === '2:30 pm' &&
      MusicModel.normalizeText(event?.name) === 'the country dead';
  }

  function monthLabel(date) {
    return new Intl.DateTimeFormat('en-US', {month: 'short', timeZone: 'UTC'})
      .format(new Date(`${date}T12:00:00Z`))
      .toUpperCase();
  }

  function detailRegionId(key) {
    let hash = 5381;
    for (const character of String(key)) hash = ((hash << 5) + hash) ^ character.codePointAt(0);
    return `show-expansion-${(hash >>> 0).toString(36)}`;
  }

  function renderDateOptions(now = Date.now()) {
    if (!dateSelect) return;
    const dates = [...new Set(MusicModel.pendingEvents(events, now).map(event => event.date).filter(MusicModel.validDate))];
    if (selectedDate && !dates.includes(selectedDate)) dates.push(selectedDate);
    dates.sort();
    dateSelect.replaceChildren();
    const all = document.createElement('option');
    all.value = '';
    all.textContent = 'All dates';
    dateSelect.append(all);
    for (const date of dates) {
      const option = document.createElement('option');
      option.value = date;
      option.textContent = MusicModel.displayDate(date, {long: true, year: true});
      dateSelect.append(option);
    }
    dateSelect.value = selectedDate;
  }

  function updateHero(now = Date.now()) {
    const heroLink = $('#next-show');
    if (!heroLink) return;
    const label = $('#next-show-label');
    const name = $('#next-show-name');
    const time = $('#next-show-time');
    const next = MusicModel.pendingEvents(events, now)[0];
    if (!next) {
      if (label) label.textContent = 'LATEST LINEUP';
      if (name) name.textContent = 'View the music calendar';
      else heroLink.textContent = 'View the music calendar →';
      heroLink.href = guestCalendar();
      if (time) time.textContent = '';
      return;
    }
    const happening = MusicModel.eventPhase(next, now) === 'live';
    if (label) label.textContent = happening ? 'SCHEDULED NOW' : 'NEXT ON STAGE';
    if (name) name.textContent = next.name;
    else heroLink.textContent = time ? `${next.name} →` : `${MusicModel.displayDate(next.date)} · ${next.name} · ${next.start} →`;
    heroLink.href = previewLink(MusicModel.shareUrl(next, location.href));
    if (time) time.textContent = `${MusicModel.displayDate(next.date, {long: true})} · ${next.start}–${next.end} Central`;
  }

  function shortClockTime(value) {
    return String(value || '').replace(':00', '').replace(/\s+/g, ' ').trim();
  }

  function compactSetTime(start, end) {
    const from = shortClockTime(start);
    const to = shortClockTime(end);
    const fromPeriod = /\s+(am|pm)$/i.exec(from)?.[1] || '';
    const toPeriod = /\s+(am|pm)$/i.exec(to)?.[1] || '';
    return fromPeriod && fromPeriod.toLowerCase() === toPeriod.toLowerCase()
      ? `${from.replace(/\s+(?:am|pm)$/i, '')}–${to}`
      : `${from}–${to}`;
  }

  function upcomingAriaLabel(event, expanded = false) {
    const longDate = MusicModel.displayDate(event.date, {long: true, year: true});
    const genre = event.genre ? `, ${event.genre}` : '';
    return `${expanded ? 'Hide' : 'Show'} details for ${event.name} at Tolbert’s on ${longDate}, from ${event.start} to ${event.end} Central${genre}`;
  }

  function frontEventAction(event, phase) {
    const key = MusicModel.eventKey(event);
    const href = previewLink(MusicModel.shareUrl(event, location.href));
    return `<a class="today-artist today-artist-action" data-event="${esc(key)}" data-phase="${phase}" href="${esc(href)}" aria-expanded="false" aria-label="Show details for ${esc(event.name)}">Show details <span aria-hidden="true">↓</span></a>`;
  }

  const todaySetEnd = $('#today-set-end');
  const visitDate = $('#visit-date');
  const visitDateSetEnd = $('#visit-date-set-end');

  function scheduledEndLabel(date) {
    if (!MusicModel.validDate(date)) return '';
    const day = new Date(date + 'T12:00:00Z');
    if (window.OwnerPreview?.getTodaySchedule?.(day)?.closed) return '';

    let lastSet = null;
    let lastEnd = 0;
    for (const event of events) {
      if (event.date !== date || MusicModel.eventPhase(event) === 'invalid') continue;
      const end = MusicModel.eventEnd(event).getTime();
      if (end > lastEnd) {
        lastEnd = end;
        lastSet = event;
      }
    }
    if (!lastSet) return '';
    const activity = /karaoke/i.test(lastSet.genre) ? 'Karaoke' : 'Music';
    const sourceNote = sharedScheduleActive || liveChecked ? '' : ' (saved lineup)';
    return `${activity} scheduled until ${lastSet.end}${sourceNote}`;
  }

  function updateSetEndTimes(now = new Date()) {
    if (todaySetEnd) todaySetEnd.textContent = scheduledEndLabel(MusicModel.chicagoDate(now)) || 'All hours ↓';
    if (visitDate && visitDateSetEnd) {
      const label = visitDate.validity.valid ? scheduledEndLabel(visitDate.value) : '';
      visitDateSetEnd.textContent = label;
      visitDateSetEnd.hidden = !label;
    }
  }
  visitDate?.addEventListener('input', () => updateSetEndTimes());
  visitDate?.closest('details')?.addEventListener('toggle', () => updateSetEndTimes());

  function renderFrontUpcoming(now = new Date()) {
    const section = $('.front-coming');
    const list = $('#front-upcoming');
    if (!section || !list) return;
    const today = MusicModel.chicagoDate(now);
    const scheduleVerified = sharedScheduleActive || Boolean(liveChecked);
    const activeToday = MusicModel.todayEvents(events, now).filter(event => MusicModel.isPending(event, now));
    const promoted = activeToday.length ? null : MusicModel.pendingEvents(events, now)[0];
    const promotedKey = promoted ? MusicModel.eventKey(promoted) : '';
    const upcoming = scheduleVerified
      ? MusicModel.pendingEvents(events, now)
          .filter(event => event.date > today)
          .filter(event => MusicModel.eventKey(event) !== promotedKey)
          .filter((event, index, items) => items.findIndex(candidate => MusicModel.eventKey(candidate) === MusicModel.eventKey(event)) === index)
          .slice(0, 2)
      : [];
    section.hidden = upcoming.length === 0;
    if (!upcoming.length) {
      list.replaceChildren();
      return;
    }
    list.innerHTML = upcoming.map(event => {
      const key = MusicModel.eventKey(event);
      const href = previewLink(MusicModel.shareUrl(event, location.href));
      const shortDate = MusicModel.displayDate(event.date);
      const setTime = `${shortClockTime(event.start)} to ${shortClockTime(event.end)}`;
      const genre = event.genre
        ? `<span class="front-upcoming-genre">${esc(event.genre)}</span>`
        : '';
      return `<a class="front-upcoming-event" data-event="${esc(key)}" href="${esc(href)}" aria-expanded="false" aria-label="${esc(upcomingAriaLabel(event))}"><time datetime="${esc(event.date)}">${esc(shortDate)}</time><strong>${esc(event.name)}</strong><span class="front-upcoming-time">Plays ${esc(setTime)} Central</span>${genre}<span class="front-upcoming-action" aria-hidden="true">Show details ↓</span></a>`;
    }).join('');
  }

  function renderTodayStage(now = new Date()) {
    const list = $('#today-stage-list');
    if (!list) return;
    const today = MusicModel.chicagoDate(now);
    const frontMode = Boolean(list.closest?.('[data-front-bill]'));
    const listedTodayArtists = MusicModel.todayEvents(events, now);
    const todayArtists = frontMode
      ? listedTodayArtists.filter(event => MusicModel.isPending(event, now))
      : listedTodayArtists;
    const nextArtist = frontMode && !todayArtists.length ? MusicModel.pendingEvents(events, now)[0] : null;
    const artists = nextArtist ? [nextArtist] : todayArtists;
    const dateLabel = $('#today-stage-date');
    const heading = $('#today-stage-heading');
    const status = $('#today-stage-source');
    if (dateLabel) {
      const displayedDate = nextArtist?.date || today;
      dateLabel.textContent = MusicModel.displayDate(displayedDate);
      dateLabel.title = MusicModel.displayDate(displayedDate, {long: true, year: true});
    }
    if (heading && frontMode) {
      heading.textContent = nextArtist
        ? 'Next at Tolbert’s'
        : artists.length
          ? 'Tonight at Tolbert’s'
          : 'Live music at Tolbert’s';
    }
    const sourceText = source?.textContent || 'Times are Central. Call to confirm.';
    if (status) {
      const savedBill = artists.length && !sharedScheduleActive && !liveChecked && packagedFallbackLoaded;
      const note = savedBill
        ? `Saved ${savedStamp} · ${liveResolved ? 'Call to confirm.' : 'Checking updates…'}`
        : sourceText;
      if (status.textContent !== note) status.textContent = note;
      status.hidden = (sharedScheduleActive || Boolean(liveChecked)) && !/unavailable|could not refresh/i.test(sourceText);
    }
    if (!artists.length) {
      lastTodaySignature = '';
      const message = sharedScheduleActive
        ? 'No show is listed for today. See the full calendar for another date.'
        : !liveResolved
        ? 'Checking today’s artists and set times…'
        : liveChecked
          ? 'No show is listed for today. See another date.'
          : 'Today’s schedule could not be confirmed. Call Tolbert’s for the latest set time.';
      list.innerHTML = `<p class="today-empty">${esc(message)} <a href="${esc(guestCalendar())}">Full music calendar →</a></p>`;
      return;
    }
    const signature = JSON.stringify(artists.map(event => [event, MusicModel.eventPhase(event, now)]));
    if (signature === lastTodaySignature) return;
    lastTodaySignature = signature;
    list.innerHTML = artists.map((event, index) => {
      const key = MusicModel.eventKey(event);
      const phase = MusicModel.eventPhase(event, now);
      const ended = phase === 'ended';
      const state = ended ? 'Scheduled set ended' : phase === 'live' ? 'Scheduled now · View details ↓' : 'Later today · View details ↓';
      const href = ended ? previewLink('music.html') : previewLink(MusicModel.shareUrl(event, location.href));
      const image = event.image || 'assets/stage.webp';
      const alt = event.image ? (event.imageAlt || `Promotional image for ${event.name}`) : 'The Tolbert’s stage';
      if (frontMode) {
        const calendar = index === 0 ? `<a class="front-calendar-action" href="${esc(guestCalendar())}">Full calendar <span aria-hidden="true">↗</span></a>` : '';
        return `<article class="front-act" data-event="${esc(key)}"><img class="today-artist-photo" src="${esc(image)}" alt="${esc(alt)}" width="900" height="900"><div class="today-artist-copy"><h2 class="today-artist-name">${esc(event.name)}</h2><span class="today-artist-time" aria-label="${esc(event.start)} to ${esc(event.end)} Central"><span aria-hidden="true">${esc(compactSetTime(event.start, event.end))}</span></span><span class="today-artist-genre">${esc(event.genre || 'Live music')}</span><div class="front-bill-actions">${frontEventAction(event, phase)}${calendar}</div></div></article>`;
      }
      return `<a class="today-artist" data-event="${esc(key)}" data-phase="${phase}" href="${esc(href)}" aria-expanded="false" aria-label="${esc(event.name)}, ${esc(event.start)} to ${esc(event.end)} Central. ${ended ? 'Scheduled set ended. View upcoming shows.' : 'Show details.'}"><img class="today-artist-photo" src="${esc(image)}" alt="${esc(alt)}" width="80" height="80"><span class="today-artist-copy"><span class="today-card-label">Playing today</span><strong class="today-artist-name">${esc(event.name)}</strong><span class="today-artist-time">${esc(event.start)}–${esc(event.end)} <span>Central</span></span><span class="today-artist-state">${esc(state)}</span></span></a>`;
    }).join('');
    $$('.today-artist-photo', list).forEach((image, index) => setImageFallback(image, artists[index]));
  }

  function renderShows() {
    const now = new Date();
    const today = MusicModel.chicagoDate(now);
    const focusedEventKey = grid.contains(document.activeElement)
      ? document.activeElement.closest('[data-event]')?.dataset.event
      : null;
    renderDateOptions(now);
    const matching = MusicModel.filterEvents(events, {
      filter,
      query,
      date: selectedDate,
      now
    });
    const requestedKey = new URL(location.href).searchParams.get('show') || '';
    const requestedEvent = requestedKey
      ? events.find(event => MusicModel.eventKey(event) === requestedKey && MusicModel.isPending(event, now))
      : null;
    linkedShowOutsideFilters = Boolean(requestedEvent && !matching.includes(requestedEvent));
    const matchingVisible = fullPage || expanded ? matching : matching.slice(0, 3);
    linkedShowNeedsExtraRow = Boolean(requestedEvent && !matchingVisible.includes(requestedEvent));
    const visible = linkedShowNeedsExtraRow ? [requestedEvent, ...matchingVisible] : matchingVisible;
    const available = MusicModel.pendingEvents(events, now);
    const parkingActive = now.getTime() < parkingNoticeUntil;
    const hasFilters = filter !== 'all' || Boolean(query) || Boolean(selectedDate);
    const emptyMessage = available.length ? 'No shows match these filters.'
      : sharedScheduleActive || liveChecked ? 'No upcoming shows are listed.'
      : liveResolved ? 'Upcoming show times could not be confirmed.'
      : 'Checking upcoming show times…';
    if (resetButton) resetButton.hidden = !hasFilters;

    if (count) {
      count.textContent = linkedShowOutsideFilters
        ? `Shared show · ${matching.length} ${matching.length === 1 ? 'show matches' : 'shows match'} your filters`
        : linkedShowNeedsExtraRow
          ? `Shared show · ${matchingVisible.length} of ${matching.length} other upcoming shows shown`
        : matching.length
          ? `${matchingVisible.length} of ${matching.length} upcoming ${matching.length === 1 ? 'show' : 'shows'}`
          : emptyMessage;
    }

    const unavailableAction = available.length || (!liveResolved && !sharedScheduleActive)
      ? ''
      : fullPage
        ? `<a class="text-link light" href="${esc(previewPhoneHref)}">Call for the latest set time →</a>`
        : `<a class="text-link light" href="${esc(guestCalendar())}">Full music calendar →</a>`;
    const gridMarkup = visible.length ? visible.map(event => {
      const key = MusicModel.eventKey(event);
      const link = previewLink(MusicModel.shareUrl(event, location.href));
      const image = event.image || 'assets/stage.webp';
      const imageAlt = event.imageAlt || `${event.name} — promotional image`;
      const phase = MusicModel.eventPhase(event, now);
      const timing = phase === 'live'
        ? '<span class="show-state show-state-live">Scheduled now</span>'
        : event.date === today
          ? '<span class="show-state">Later today</span>'
          : '';
      const genre = event.genre && event.genre.trim().toLowerCase() !== 'live music'
        ? `<p class="genre">${esc(event.genre)}</p>`
        : '';
      return `<article class="show-card"><div class="show-image"><img src="${esc(image)}" width="900" height="560" alt="${esc(imageAlt)}" loading="lazy"></div><time class="show-date" datetime="${esc(event.date)}"><span>${monthLabel(event.date)}</span><strong>${Number(event.date.slice(8))}</strong><span class="show-weekday">${new Intl.DateTimeFormat('en-US', {weekday: 'short', timeZone: 'UTC'}).format(new Date(`${event.date}T12:00:00Z`))}</span></time><div class="show-copy"><h3>${esc(event.name)}</h3><p class="show-time">${esc(event.start)}–${esc(event.end)} Central</p>${genre}${timing}${parkingActive && isParadeShow(event) ? parkingNoticeLink : ''}</div><a class="show-detail" data-event="${esc(key)}" href="${esc(link)}" aria-expanded="false" aria-label="Show details for ${esc(event.name)}">Details <span aria-hidden="true">↓</span></a></article>`;
    }).join('') : `<div class="no-results"><p>${emptyMessage}</p>${hasFilters ? '<button type="button" class="reset-shows" data-reset-shows>Clear filters</button>' : ''}${unavailableAction}</div>`;
    const gridChanged = gridMarkup !== lastGridMarkup;
    if (gridChanged) {
      grid.innerHTML = gridMarkup;
      lastGridMarkup = gridMarkup;
    }

    if (showMore) {
      showMore.hidden = fullPage || matching.length <= 3;
      showMore.setAttribute('aria-expanded', String(expanded));
      showMore.innerHTML = expanded
        ? 'Show fewer <span aria-hidden="true">↑</span>'
        : `View all ${matching.length} shows <span aria-hidden="true">↓</span>`;
    }

    $$('[data-filter]').forEach(button => {
      const active = button.dataset.filter === filter;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });

    if (gridChanged) $$('.show-card', grid).forEach((card, index) => setImageFallback($('img', card), visible[index]));
    if (gridChanged) $('[data-reset-shows]', grid)?.addEventListener('click', resetFilters);
    if (gridChanged && focusedEventKey) {
      const replacement = $$('.show-detail', grid).find(link => link.dataset.event === focusedEventKey);
      if (replacement) replacement.focus({preventScroll: true});
      else if (count) {
        count.setAttribute('tabindex', '-1');
        count.focus({preventScroll: true});
      }
    }

    updateHero(now);
    updateSetEndTimes(now);
    renderTodayStage(now);
    renderFrontUpcoming(now);
    resolveRequestedShow();
    if (liveResolved) alignInitialLineup?.();
  }

  function resetFilters() {
    filter = 'all';
    query = '';
    selectedDate = '';
    expanded = fullPage;
    if (search) search.value = '';
    if (dateSelect) dateSelect.value = '';
    writeBrowseState();
    renderShows();
    (search || $('[data-filter="all"]'))?.focus({preventScroll: true});
  }

  resetButton?.addEventListener('click', resetFilters);

  function actionStatus(message) {
    const node = $('#show-action-status');
    if (node) node.textContent = message;
  }

  function detailSignature(event) {
    return JSON.stringify([
      MusicModel.eventKey(event),
      event.endDate || '',
      event.end,
      event.genre || '',
      event.image || '',
      event.imageAlt || '',
      MusicModel.eventPhase(event),
      isParadeShow(event) && Date.now() < parkingNoticeUntil,
      sharedScheduleActive ? 'published' : liveChecked ? 'live' : 'saved'
    ]);
  }

  function downloadCalendar(event) {
    const calendarText = MusicModel.buildIcs(event, {
      preview: ownerViewMode,
      live: Boolean(liveChecked) && !sharedScheduleActive,
      published: sharedScheduleActive && publishedMode,
      savedChecked,
      url: previewLink(MusicModel.shareUrl(event, location.href)),
      ...(stateMode ? {address: previewAddress, phone: previewPhone} : {})
    });
    const blob = new Blob([calendarText], {type: 'text/calendar;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const filename = event.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'show';
    anchor.href = url;
    anchor.download = `tolberts-${event.date}-${filename}.ics`;
    anchor.hidden = true;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    actionStatus('Calendar download requested. Confirm the schedule before you go.');
  }

  async function copyShowLink(input) {
    try {
      await navigator.clipboard.writeText(input.value);
      actionStatus('Show link copied.');
    } catch {
      input.closest('.show-share-fallback').hidden = false;
      input.focus();
      input.select();
      actionStatus('Copy the selected show link.');
    }
  }

  function triggersFor(key) {
    return $$('.show-detail, .today-artist, .front-upcoming-event').filter(link => link.dataset.event === key);
  }

  function triggerFor(key, preferredSurface = expandedSurface) {
    const triggers = triggersFor(key);
    if (preferredSurface === 'today') return triggers.find(link => link.classList.contains('today-artist')) || triggers[0];
    if (preferredSurface === 'upcoming') return triggers.find(link => link.classList.contains('front-upcoming-event')) || triggers[0];
    if (preferredSurface === 'grid') return triggers.find(link => link.classList.contains('show-detail')) || triggers[0];
    return triggers.find(link => link.classList.contains('show-detail')) || triggers[0];
  }

  function syncTriggerState(key = '', active = expandedOpener) {
    $$('.show-detail, .today-artist, .front-upcoming-event').forEach(link => {
      const selected = Boolean(key && link === active && link.dataset.event === key && expandedRegion?.isConnected);
      const event = events.find(item => MusicModel.eventKey(item) === link.dataset.event);
      link.setAttribute('aria-expanded', String(selected));
      if (selected) link.setAttribute('aria-controls', expandedRegion.id);
      else link.removeAttribute('aria-controls');
      if (link.classList.contains('show-detail')) {
        link.setAttribute('aria-label', `${selected ? 'Hide' : 'Show'} details for ${event?.name || 'this show'}`);
        link.innerHTML = `${selected ? 'Hide details' : 'Details'} <span aria-hidden="true">${selected ? '↑' : '↓'}</span>`;
      } else if (link.classList.contains('front-upcoming-event')) {
        link.setAttribute('aria-label', event
          ? upcomingAriaLabel(event, selected)
          : `${selected ? 'Hide' : 'Show'} details for this show`);
        const action = $('.front-upcoming-action', link);
        if (action) action.textContent = selected ? 'Hide details ↑' : 'Show details ↓';
      } else if (link.classList.contains('today-artist-action')) {
        link.setAttribute('aria-label', `${selected ? 'Hide' : 'Show'} details for ${event?.name || 'this show'}`);
        link.innerHTML = `${selected ? 'Hide details' : 'Show details'} <span aria-hidden="true">${selected ? '↑' : '↓'}</span>`;
      } else if (event) {
        const phase = link.dataset.phase;
        const state = phase === 'ended'
          ? 'Scheduled set ended'
          : selected
            ? 'Hide details ↑'
            : phase === 'live' ? 'Scheduled now · View details ↓' : 'Later today · View details ↓';
        $('.today-artist-state', link).textContent = state;
        link.setAttribute('aria-label', `${event.name}, ${event.start} to ${event.end} Central. ${phase === 'ended' ? 'Scheduled set ended. View upcoming shows.' : selected ? 'Hide show details.' : 'Show details.'}`);
      }
    });
  }

  function removeExpandedRegion() {
    expandedRegion?.remove();
    expandedRegion = null;
    syncTriggerState();
  }

  function showInlineDetails(event, opener = document.activeElement, {moveFocus = false} = {}) {
    const key = MusicModel.eventKey(event);
    const regionId = detailRegionId(key);
    const signature = detailSignature(event);
    if (expandedRegion?.isConnected && expandedRegion.dataset.event === key && lastDetailSignature === signature) {
      expandedOpener = opener?.isConnected ? opener : expandedOpener;
      syncTriggerState(key);
      if (moveFocus) {
        expandedRegion.focus({preventScroll: true});
        expandedRegion.scrollIntoView({block: 'nearest', behavior: 'auto'});
      }
      return;
    }

    removeExpandedRegion();
    const share = previewLink(MusicModel.shareUrl(event, location.href));
    const image = event.image || 'assets/stage.webp';
    const imageAlt = event.imageAlt || `${event.name} — promotional image`;
    const savedScheduleNote = sharedScheduleActive || liveChecked
      ? ''
      : `<p class="detail-source">Last checked ${esc(savedChecked)}. Call to confirm the set time.</p>`;
    const artworkAdvisory = hasArtworkTimeConflict(event)
      ? '<p class="detail-note"><strong>Schedule note:</strong> When checked November 16, the calendar listed 2:30 pm and the promotional artwork showed 3:00 pm. Call Tolbert’s to confirm before you go.</p>'
      : '';
    const now = new Date();
    const phase = MusicModel.eventPhase(event, now);
    const timing = phase === 'live'
      ? '<p class="detail-state detail-state-live">Scheduled now</p>'
      : phase === 'upcoming' && event.date === MusicModel.chicagoDate(now)
        ? '<p class="detail-state">Later today</p>'
        : '';
    const titleId = `${regionId}-title`;
    const shareId = `${regionId}-share-url`;
    const region = document.createElement('section');
    region.className = 'show-expansion';
    region.id = regionId;
    region.dataset.event = key;
    region.tabIndex = -1;
    region.setAttribute('role', 'region');
    region.setAttribute('aria-labelledby', titleId);
    region.innerHTML = `<div class="show-expansion-bar"><span>Show details</span><button type="button" class="close-show-details" aria-label="Close show details">Close <span aria-hidden="true">×</span></button></div>
      <div class="detail-layout">
        <figure class="detail-art"><a class="detail-image-link" href="${esc(image)}" target="_blank" rel="noopener" aria-label="Open full-size image for ${esc(event.name)}"><img class="detail-image" src="${esc(image)}" alt="${esc(imageAlt)}"><span>Full image ↗</span></a></figure>
        <div class="detail-heading">${timing}<p class="detail-genre">${esc(event.genre || 'Live music')}</p><h2 id="${titleId}">${esc(event.name)}</h2>
          <div class="detail-meta"><strong>${esc(MusicModel.displayDate(event.date, {long: true, year: true}))}</strong><span>${esc(event.start)}–${esc(event.end)} <small>Central</small></span></div>
        </div>
        <div class="detail-information">
          <p class="detail-place"><strong>Tolbert’s Restaurant &amp; Chili Parlor</strong><span>${esc(detailAddress)}</span></p>
          <div class="detail-actions"><a class="detail-call" href="${esc(previewPhoneHref)}">Call for seating <span aria-hidden="true">↗</span></a><a href="${esc(previewLink('menu.html'))}">View menu</a><a href="${esc(directions)}" target="_blank" rel="noopener">Directions ↗</a></div>
          <p class="detail-note">For reservations and any cover charge, call the restaurant.</p>${artworkAdvisory}${now.getTime() < parkingNoticeUntil && isParadeShow(event) ? '<p class="detail-note"><a href="https://www.grapevinetexasusa.com/christmas-capital-of-texas/know-before-you-go/grapevine-christmas-parking/">Parade parking map ↗</a></p>' : ''}
          <div class="detail-utilities"><button id="save-show" type="button"><span aria-hidden="true">↓</span> Add to calendar</button><button id="copy-show-link" type="button"><span aria-hidden="true">↗</span> Copy show link</button></div>
          <div class="show-share-fallback" hidden><label for="${shareId}">Select and copy this show link</label><input id="${shareId}" type="text" readonly value="${esc(share)}"></div>
          <p id="show-action-status" role="status"></p>${savedScheduleNote}
        </div>
      </div>`;

    const card = opener?.closest?.('.show-card');
    const frontAct = opener?.closest?.('.front-act');
    const frontComing = opener?.closest?.('.front-coming');
    const todayStage = opener?.closest?.('.today-stage') || $('#playing-today');
    if (card) {
      card.append(region);
      expandedSurface = 'grid';
    } else if (frontAct) {
      frontAct.after(region);
      expandedSurface = 'today';
    } else if (frontComing) {
      frontComing.append(region);
      expandedSurface = 'upcoming';
    } else if (todayStage) {
      const todayList = opener?.closest?.('.today-stage-list');
      const multipleArtists = todayList && $$('.today-artist', todayList).length > 1;
      if (multipleArtists) opener.after(region);
      else todayStage.append(region);
      expandedSurface = 'today';
    } else {
      grid.append(region);
      expandedSurface = 'grid';
    }
    expandedRegion = region;
    expandedOpener = opener?.isConnected ? opener : null;
    lastDetailSignature = signature;
    syncTriggerState(key);
    setImageFallback($('.detail-image', region), event);
    $('#save-show', region).addEventListener('click', () => downloadCalendar(event));
    $('#copy-show-link', region).addEventListener('click', () => copyShowLink($(`#${shareId}`, region)));
    $('.close-show-details', region).addEventListener('click', () => requestCloseDetails({returnFocus: true}));
    if (moveFocus) {
      region.focus({preventScroll: true});
      region.scrollIntoView({block: 'nearest', behavior: 'auto'});
    }
  }

  function openShowFromPage(event, opener) {
    const url = new URL(location.href);
    const key = MusicModel.eventKey(event);
    const currentKey = url.searchParams.get('show') || '';
    if (currentKey === key && expandedRegion?.isConnected) {
      if (expandedOpener === opener) {
        requestCloseDetails({returnFocus: true});
        return;
      }
      removeExpandedRegion();
      lastDetailSignature = '';
      expandedSurface = opener?.classList.contains('today-artist') ? 'today' : 'grid';
      showInlineDetails(event, opener);
      return;
    }
    url.searchParams.set('show', key);
    if (currentKey) {
      history.replaceState(history.state || {}, '', url);
    } else {
      history.pushState({tolbertsShow: true}, '', url);
      detailsWerePushed = true;
    }
    lastOpenedKey = key;
    expandedSurface = opener?.classList.contains('today-artist') ? 'today' : 'grid';
    setLinkStatus('');
    showInlineDetails(event, opener);
  }

  function replaceWithoutShow() {
    const url = new URL(location.href);
    url.searchParams.delete('show');
    history.replaceState({}, '', url);
  }

  function backWithoutScrollJump(position = {x: window.scrollX || 0, y: window.scrollY || 0}) {
    pendingScrollPosition = position;
    if ('scrollRestoration' in history) {
      pendingScrollRestoration = history.scrollRestoration;
      history.scrollRestoration = 'manual';
    }
    history.back();
  }

  function restoreScrollPosition() {
    if (!pendingScrollPosition) return;
    const position = pendingScrollPosition;
    pendingScrollPosition = null;
    const restore = () => window.scrollTo(position.x, position.y);
    restore();
    window.requestAnimationFrame?.(restore);
    if (pendingScrollRestoration) {
      history.scrollRestoration = pendingScrollRestoration;
      pendingScrollRestoration = '';
    }
  }

  function requestCloseDetails({returnFocus = false, useHistory = detailsWerePushed} = {}) {
    const closingKey = new URL(location.href).searchParams.get('show') || lastOpenedKey;
    const closingSurface = expandedSurface;
    const closingScrollPosition = {x: window.scrollX || 0, y: window.scrollY || 0};
    const opener = expandedOpener?.isConnected ? expandedOpener : triggerFor(closingKey);
    removeExpandedRegion();
    lastOpenedKey = '';
    lastDetailSignature = '';
    expandedOpener = null;
    expandedSurface = '';
    setLinkStatus('');
    if (new URL(location.href).searchParams.has('show')) {
      if (useHistory && history.state?.tolbertsShow) {
        pendingFocusKey = returnFocus ? closingKey : '';
        pendingFocusSurface = returnFocus ? closingSurface : '';
        detailsWerePushed = false;
        backWithoutScrollJump(closingScrollPosition);
        return;
      }
      replaceWithoutShow();
      renderShows();
    }
    if (returnFocus) (opener?.isConnected ? opener : triggerFor(closingKey))?.focus({preventScroll: true});
  }

  function resolveRequestedShow() {
    const requested = new URL(location.href).searchParams.get('show') || '';
    if (!requested) {
      removeExpandedRegion();
      lastOpenedKey = '';
      lastDetailSignature = '';
      setLinkStatus('');
      return;
    }
    const matching = events.find(event => MusicModel.eventKey(event) === requested);
    if (matching && MusicModel.isPending(matching)) {
      setLinkStatus(linkedShowOutsideFilters ? 'Showing the shared show with your filters still applied.' : '');
      const signature = detailSignature(matching);
      if (lastOpenedKey === requested && expandedRegion?.isConnected && lastDetailSignature === signature) {
        expandedOpener = triggerFor(requested) || expandedOpener;
        syncTriggerState(requested, expandedOpener);
        return;
      }
      const wasNewRequest = lastOpenedKey !== requested;
      lastOpenedKey = requested;
      detailsWerePushed = Boolean(history.state?.tolbertsShow);
      const linkedOpener = triggerFor(requested);
      if (!linkedOpener) {
        setLinkStatus('Open the full calendar to see that show’s details.');
        return;
      }
      showInlineDetails(matching, linkedOpener, {moveFocus: wasNewRequest && !detailsWerePushed});
      return;
    }
    if (!liveResolved) {
      setLinkStatus('Checking that show…');
      return;
    }
    removeExpandedRegion();
    lastOpenedKey = requested;
    if (matching) {
      setLinkStatus('That show has ended. Upcoming shows appear below.');
    } else if (sharedScheduleActive) {
      setLinkStatus('That show is not in the upcoming schedule.');
    } else if (liveChecked) {
      setLinkStatus('That show was not found. Upcoming shows appear below.');
    } else {
      setLinkStatus('That show could not be confirmed. Call Tolbert’s for the latest set time.');
    }
  }

  async function refreshCalendar() {
    if (fetching) return;
    fetching = true;
    lastFetch = Date.now();
    try {
      const liveEvents = keepVerifiedBundledArtwork(await CalendarData.fetchEvents(savedEvents));
      events = publishedFallbackMode
        ? MusicModel.excludeCancelledEvents(liveEvents, cancelledEvents)
        : liveEvents;
      liveChecked = new Date();
      const checked = new Intl.DateTimeFormat('en-US', {
        timeZone: MusicModel.CHICAGO,
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
      }).format(liveChecked);
      setSource(`Checked ${checked} Central. Call to confirm before you go.`);
    } catch {
      if (!liveChecked) events = savedEvents;
      if (liveChecked) {
        setSource('Could not refresh. Showing the last check from this visit.');
      } else if (packagedFallbackLoaded && MusicModel.pendingEvents(events).length) {
        setSource(`Showing the schedule saved ${savedChecked}. Call Tolbert’s to confirm before you go.`);
      } else {
        setSource('Show times could not be confirmed here. Call Tolbert’s for the latest set time.');
      }
    } finally {
      liveResolved = true;
      fetching = false;
      renderShows();
    }
  }

  $$('[data-filter]').forEach(button => button.addEventListener('click', () => {
    filter = MusicModel.VALID_FILTERS.has(button.dataset.filter) ? button.dataset.filter : 'all';
    selectedDate = '';
    expanded = fullPage;
    writeBrowseState();
    renderShows();
  }));

  search?.addEventListener('input', () => {
    query = search.value.trim().slice(0, 200);
    expanded = fullPage;
    writeBrowseState();
    renderShows();
  });

  dateSelect?.addEventListener('change', () => {
    selectedDate = dateSelect.value;
    filter = 'all';
    expanded = fullPage;
    writeBrowseState();
    renderShows();
  });

  showMore?.addEventListener('click', () => {
    expanded = !expanded;
    renderShows();
  });

  document.addEventListener('click', event => {
    const trigger = event.target.closest?.('.show-detail, .today-artist, .front-upcoming-event');
    if (trigger) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      const show = events.find(item => MusicModel.eventKey(item) === trigger.dataset.event);
      if (!show || !MusicModel.isPending(show)) return;
      event.preventDefault();
      openShowFromPage(show, trigger);
      return;
    }
    if (!event.isTrusted || !expandedRegion?.isConnected || expandedRegion.contains(event.target)) return;
    const followedControl = event.target.closest?.('a, button, input, select, textarea, summary, label');
    requestCloseDetails({useHistory: !followedControl});
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && expandedRegion?.isConnected) {
      event.preventDefault();
      requestCloseDetails({returnFocus: true});
    }
  });

  window.addEventListener('popstate', () => {
    const closingKey = lastOpenedKey;
    readUrlState();
    const requested = new URL(location.href).searchParams.get('show');
    if (!requested && expandedRegion?.isConnected) {
      if (closingKey) pendingFocusKey ||= closingKey;
      if (closingKey) pendingFocusSurface ||= expandedSurface;
      removeExpandedRegion();
      lastOpenedKey = '';
      lastDetailSignature = '';
      expandedOpener = null;
      expandedSurface = '';
    }
    detailsWerePushed = Boolean(requested && history.state?.tolbertsShow);
    renderShows();
    if (pendingFocusKey && !requested) {
      const replacement = triggerFor(pendingFocusKey, pendingFocusSurface);
      replacement?.focus({preventScroll: true});
      pendingFocusKey = '';
      pendingFocusSurface = '';
    }
    restoreScrollPosition();
  });

  function refreshTimeSensitiveContent() {
    if (publishedMode && !ownerViewMode && cancelledEvents !== null && sharedScheduleActive &&
        MusicModel.publishedLineupNeedsRefresh(previewState.events, ownerPreviewEvents())) {
      sharedScheduleActive = false;
      publishedFallbackMode = true;
      liveResolved = false;
      setSource('The current list has ended. Checking Tolbert’s calendar…');
      renderShows();
      loadSavedCalendar().finally(refreshCalendar);
      return;
    }
    renderShows();
    if (!sharedScheduleActive && !document.hidden && Date.now() - lastFetch > 300000) refreshCalendar();
  }

  setInterval(refreshTimeSensitiveContent, 60000);
  if (untilParkingExpiry > 0 && untilParkingExpiry < 2147483647) setTimeout(renderShows, untilParkingExpiry);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshTimeSensitiveContent();
  });

  readUrlState();
  if (stateMode) {
    savedEvents = ownerPreviewEvents();
    events = savedEvents;
    publishedFallbackMode = publishedMode && !ownerViewMode && cancelledEvents !== null &&
      MusicModel.publishedLineupNeedsRefresh(previewState.events, savedEvents);
    sharedScheduleActive = !publishedFallbackMode;
    if (sharedScheduleActive) {
      liveResolved = true;
      setSource('Times are Central. Call to confirm before you go.');
      renderShows();
      return;
    }
    setSource('The current list has ended. Checking Tolbert’s calendar…');
    renderShows();
    loadSavedCalendar().finally(refreshCalendar);
    return;
  }
  setSource(`Loading shows saved ${savedChecked} and checking Tolbert’s calendar…`);
  loadSavedCalendar().finally(refreshCalendar);
})();
