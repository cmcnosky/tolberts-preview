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
