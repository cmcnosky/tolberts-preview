'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {profilesFor, render} = require('../performers.js');
const {normalizeEvent} = require('../calendar-data.js');

const names = [
  'Chad Stockslager', 'Jackie Don Loe', 'Big City Outlaws', 'Empiires',
  'The Songs Remain', 'Ashmore', 'Sleigher', 'Trinity River Ramblers',
  'Clara Mitchell', 'Texas Flood', 'Wes Jeans'
];
const escape = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

test('Each researched act has a named video and usable links without duplicate destinations', () => {
  for (const name of names) {
    const [act] = profilesFor(name);
    assert.equal(act.name, name);
    assert.ok(act.watch.length);
    const urls = new Set();
    for (const group of ['watch', 'links', 'booking', 'contact', 'project']) {
      for (const [title, address] of act[group] || []) {
        assert.ok(title.trim());
        assert.ok(!urls.has(address), name + ' duplicate ' + address);
        urls.add(address);
        const url = new URL(address);
        assert.ok(!url.username && !url.password);
        if (group === 'watch') assert.match(address, /^https:\/\/www\.(?:youtube\.com\/(?:watch\?v=|playlist\?list=)|instagram\.com\/p\/).+/);
        if (url.protocol !== 'https:') assert.match(address, /^(?:mailto:[^@\s]+@[^@\s]+\.[a-z]+|(?:tel|sms):\+1\d{10})$/);
      }
    }
    const html = render(name, '', escape);
    assert.equal((html.match(/<a /g) || []).length, urls.size);
    assert.equal((html.match(/rel="noopener noreferrer"/g) || []).length,
      [...urls].filter(url => url.startsWith('https:')).length);
  }
});

test('An artist can return on a different bill without transferring links to a namesake', () => {
  const artists = name => profilesFor(name).map(a => a.name);
  assert.deepEqual(artists('  BIG  CITY OUTLAWS BAND '), ['Big City Outlaws']);
  assert.deepEqual(artists('Tommy Katona & Texas Flood + Wes Jeans'), ['Texas Flood', 'Wes Jeans']);
  assert.deepEqual(artists('Honkytwang + Clara Mitchell on Fiddle'), ['Clara Mitchell']);
  assert.deepEqual(artists('Ashmore feat. Ashmore Rocks'), ['Ashmore']);
  assert.deepEqual(artists('The Songs Remain (New York)'), []);
  assert.deepEqual(artists('A tribute to Ashmore'), []);
  assert.equal(render('Unknown', '', escape), '');
  for (const name of ['The Songs Remain','Sleigher']) assert.doesNotMatch(render(name, '', escape), /mailto:|tel:|Booking/);
});

test('Editor links override only their platform, preserving the curated record and show videos', () => {
  const page = 'https://example.org/newpage';
  const [before] = profilesFor('Ashmore');
  const oldSite = before.links[0][1];
  const [edited] = profilesFor('Ashmore', page);
  assert.deepEqual(edited.links[0], ['Website', page]);
  assert.equal(edited.links.length, before.links.length);
  assert.deepEqual(edited.watch, before.watch);
  assert.deepEqual(edited.booking, before.booking);
  assert.equal(profilesFor('Ashmore')[0].links[0][1], oldSite);
  assert.deepEqual(profilesFor('Ashmore', oldSite.replace(/\/$/, '')), [before]);
  assert.deepEqual(profilesFor('Ashmore', before.watch[0][1]), [before]);
  assert.match(render('New <band>', page, escape), /New &lt;band>/);
  assert.doesNotMatch(render('New <band>', page, escape), /<band>/);
});

test('Calendar imports keep a supplied artist page, reject unsafe values, and leave empty profiles out', () => {
  const event = website_url => normalizeEvent({id: 1, acf: {
    date:'20261215', start_time:'19:30:00', end_time:'21:45:00', primary_header:'New act', website_url
  }});
  const page = 'https://www.instagram.com/example/';
  assert.equal(event(page).artistUrl, page);
  assert.deepEqual(profilesFor('New act', page)[0].links, [['Instagram',page]]);
  for (const url of [null,'','http://example.com','javascript:alert(1)','https://user:pass@example.org','/bad']) {
    assert.equal(event(url).artistUrl, undefined);
    assert.equal(render('New act', url, escape), '');
    assert.deepEqual(profilesFor('Ashmore', url), profilesFor('Ashmore'));
  }
});

test('Social, music, and video destinations carry local brand artwork and accessible names', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const icons = new Map();
  for (const name of names) {
    const html = render(name, '', escape);
    for (const [anchor, title, brand, file] of html.matchAll(/<a [^>]*aria-label="([^"]+)"[^>]*data-platform="([^"]+)"[^>]*><img class="platform-mark" src="([^"]+)"/g)) {
      assert.ok(title.includes(brand), anchor);
      assert.match(file, /^assets\/(?:platforms\/|social-)[a-z-]+\.(svg|png|jpg)$/);
      assert.ok(fs.statSync(path.join(__dirname, '..', file)).size > 0, file);
      if (icons.has(brand)) assert.equal(file, icons.get(brand));
      icons.set(brand, file);
    }
    const watch = html.match(/class="performer-row performer-watch"([\s\S]*?)<\/dd>/)[1];
    assert.equal((watch.match(/data-platform="(?:Instagram|YouTube)"/g) || []).length, profilesFor(name)[0].watch.length);
  }
  const expected = ['Instagram','Facebook','YouTube','Spotify','Apple Music','Apple Podcasts','TikTok','X','Linktree','Bandsintown','Bandcamp','ReverbNation','GigSalad','EVA','KNON NOW'];
  assert.deepEqual([...icons.keys()].sort(), expected.sort());
  assert.equal(new Set(icons.values()).size,expected.length);
});

test('Editor-supplied links use the actual host and keep other websites unbranded', () => {
  for (const [address, title] of [
    ['https://open.spotify.com/artist/test','Spotify'],
    ['https://test.bandcamp.com/','Bandcamp'],
    ['https://youtu.be/abc','YouTube'],
    ['https://twitter.com/test','X']
  ]) assert.ok(render('New band',address,escape).includes('data-platform="' + title + '"'));
  for (const address of ['https://example.com/youtube.com/', 'https://notinstagram.com/', 'https://spotify.com.example.org/', 'https://spinitron.com/other']) {
    const html = render('New band', address, escape);
    assert.match(html, /Website/);
    assert.doesNotMatch(html, /data-platform|platform-mark/);
  }
});

test('the bill and daily renderer share exact photo identities, approved aliases and usable framing',()=>{
  const {photoFor,reviewedPhotos}=require('../performers.js');
  const daily=require('../scripts/daily-bill.cjs');
  assert.equal(daily.reviewedPhotos,reviewedPhotos);
  assert.ok(reviewedPhotos.length>=23);
  assert.deepEqual(photoFor('Tommy Katona and Texas Flood'),photoFor('Texas Flood'));
  assert.deepEqual(photoFor('Jackie Don Loe Band'),photoFor('Jackie Don Loe'));
  assert.deepEqual(photoFor('Zoe Cimino Band'),photoFor('Zoë Cimino Band'));
  assert.equal(photoFor('Dávid  Carr Jr.').file,'assets/calendar-david-carr-jr.jpg');
  assert.equal(photoFor('Unrelated Escape Band'),null);
  assert.equal(photoFor('The Alternatives').file,'assets/bill/the-alternatives.webp');
  assert.equal(photoFor('Escape').frame,'wide');
  assert.equal(photoFor('Chicago Tribute Authority').frame,'wide');
});
