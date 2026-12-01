const {readFileSync} = require('node:fs');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const path = require('node:path');
const read = file => readFileSync(path.join(__dirname, '..', file), 'utf8');
const snapshot = JSON.parse(read('events.json'));
const official = 'https://tolbertsrestaurant.com/calendar/';
const show = (name,date) => ({name,date,start:'7:30 pm',end:'9:45 pm',status:'Scheduled'});

async function render({state, live, at = '2026-12-01T18:00:00Z'} = {}) {
  const now = +new Date(at);
  class FixedDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const selectors = ['show-query-status','show-parking-status','show-grid','show-count','lineup-source','next-show','next-show-label','next-show-name','next-show-time','today-stage-list'];
  const nodes = new Map(selectors.map(id => ['#'+id,{contains:()=>false}]));
  let fallbackCalls = 0, liveCalls = 0;
  const date = FixedDate, location = {href:'https://example.com/index.html'}, document = {body:{dataset:{}},addEventListener(){}};
  const OwnerPreview = state && {state,published:true,ready:Promise.resolve(),eventTime:t=>t,safeImage:v=>v};
  const sandbox = vm.createContext({
    Date: date, Intl, URL, URLSearchParams, location, document, window:{OwnerPreview,addEventListener(){}},
    $:s=>nodes.get(s), $$:()=>[], esc:v=>String(v).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;'),
    setInterval() {}, setTimeout() {},
    async fetch(resource) { assert.equal(resource,'events.json'); fallbackCalls++; return {ok:true,json:async()=>structuredClone(snapshot)}; },
    CalendarData:{async fetchEvents() { liveCalls++; if (live === undefined) throw Error('Unavailable'); return live; }}
  });
  vm.runInContext(read('music-model.js'),sandbox);
  await vm.runInContext(read('music.js'),sandbox);
  await new Promise(setImmediate);
  return {html:nodes.get('#show-grid').innerHTML, hero:nodes.get('#next-show'),
    today:nodes.get('#today-stage-list').innerHTML, parking:nodes.get('#show-parking-status'), source:nodes.get('#lineup-source').textContent, fallbackCalls, liveCalls};
}

test('signed-out stale owner schedule uses dated fallback when the official feed fails', async()=>{
  const r=await render({state:{events:[show('Past show','2026-11-15')],cancelledEvents:[]}});
  assert.match(r.html,/Velvet Love Box/);
  assert.match(r.html,/7:30 pm–9:45 pm Central/);
  assert.match(r.today,/Velvet Love Box/);
  assert.match(r.source,/November 30, 2026/);
  assert.equal(r.fallbackCalls,1);
  assert.equal(r.liveCalls,1);
});

test('an expired package with no reachable feed sends visitors to the official calendar',async()=>{
  const r=await render({at:'2026-12-15T18:00:00Z'});
  assert.equal(r.hero.href,official);
  assert.ok(r.html.includes(official));
  assert.match(r.html,/Upcoming show times could not be confirmed/);
  assert.doesNotMatch(r.html,/No upcoming shows are listed/);
  assert.doesNotMatch(r.source,/Showing shows saved/);
});

test('a pending owner show takes precedence and owner cancellations suppress fallback copies',async()=>{
  const owner=await render({state:{events:[show('Owner show','2026-12-01')],cancelledEvents:[]}});
  assert.match(owner.html,/Owner show/);
  assert.equal(owner.fallbackCalls,0);
  assert.equal(owner.liveCalls,0);
  const cancelled={...snapshot[0],status:'Cancelled'};
  const r=await render({state:{events:[show('Past show','2026-11-15')],cancelledEvents:[cancelled]}});
  assert.doesNotMatch(r.html,/Velvet Love Box/);
  assert.match(r.html,/Major Keys/);
  const trusted=await render({live:[show('Fresh official show','2026-12-01')]});
  assert.match(trusted.html,/Fresh official show/);
  assert.doesNotMatch(trusted.html,/Velvet Love Box/);
});

test('parking notice sits with the parade show, remains findable afterward and expires at 6 am Central',async()=>{
  const before=await render({at:'2026-12-03T18:00:00Z'});
  assert.match(before.html,/Killing Pearce Parade Night Show[\s\S]*?show-parking-note/);
  assert.match(before.html,/Northwest Highway to Dallas Road/);
  assert.equal(before.parking.hidden,true);
  const afterShow=await render({at:'2026-12-08T11:59:59Z'});
  assert.equal(afterShow.parking.hidden,false);
  assert.match(afterShow.parking.innerHTML,/See Grapevine parking options/);
  const expired=await render({at:'2026-12-08T12:00:00Z'});
  assert.equal(expired.parking.hidden,true);
  assert.doesNotMatch(expired.html,/show-parking-note/);
});
