const {readFileSync} = require('node:fs');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const path = require('node:path');
const read = file => readFileSync(path.join(__dirname, '..', file), 'utf8');
const snapshot = JSON.parse(read('events.json'));
const show = (name,date) => ({name,date,start:'7:30 pm',end:'9:45 pm',status:'Scheduled'});

async function render({state, live, at = '2026-12-01T18:00:00Z', fullPage = false} = {}) {
  const now = +new Date(at);
  class FixedDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const selectors = ['show-query-status','show-parking-status','show-grid','show-count','lineup-source','next-show','next-show-label','next-show-name','next-show-time','today-stage-list'];
  const nodes = new Map(selectors.map(id => ['#'+id,{contains:()=>false}]));
  let fallbackCalls = 0, liveCalls = 0;
  const date = FixedDate, location = {href:`https://example.com/${fullPage ? 'music.html' : 'index.html'}`}, document = {body:{dataset:fullPage ? {musicPage:'full'} : {}},addEventListener(){}};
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

test('signed-out stale owner schedule uses the current dated fallback when the official feed fails', async()=>{
  const r=await render({state:{events:[show('Past show','2026-11-15')],cancelledEvents:[]},at:'2026-12-13T18:00:00Z'});
  assert.match(r.html,/Chad Stockslager/);
  assert.match(r.html,/7:00 pm–9:00 pm/);
  assert.doesNotMatch(r.html,/7:00 pm–9:00 pm Central/);
  assert.match(r.today,/Honkytwang/);
  assert.match(r.source,/December 13, 2026/);
  assert.equal(r.fallbackCalls,1);
  assert.equal(r.liveCalls,1);
});

test('an expired package with no reachable feed keeps visitors on Tolbert’s website',async()=>{
  const r=await render({at:'2026-12-22T18:00:00Z'});
  assert.equal(r.hero.href,'music.html');
  assert.doesNotMatch(r.html,/tolbertsrestaurant\.com/);
  assert.match(r.html,/Full music calendar/);
  assert.match(r.html,/href="music\.html"/);
  assert.match(r.html,/Upcoming show times could not be confirmed/);
  assert.doesNotMatch(r.html,/No upcoming shows are listed/);
  assert.doesNotMatch(r.source,/Showing shows saved/);
});

test('the full calendar uses Tolbert’s phone when no current lineup can be confirmed',async()=>{
  const r=await render({at:'2026-12-22T18:00:00Z',fullPage:true});
  assert.match(r.html,/tel:\+18174214888/);
  assert.match(r.html,/Call for the latest set time/);
  assert.doesNotMatch(r.html,/tolbertsrestaurant\.com/);
});

test('guest music surfaces never refer visitors to the former calendar',()=>{
  for (const route of ['index.html','home-editorial.html','home-classic.html','music.html']) {
    const html=read(route);
    assert.doesNotMatch(html,/tolbertsrestaurant\.com\/calendar/i,route);
    assert.doesNotMatch(html,/official (?:concert )?calendar/i,route);
  }
  for (const script of ['music.js','music-model.js']) {
    assert.doesNotMatch(read(script),/tolbertsrestaurant\.com\/calendar/i,script);
  }
});

test('a pending owner show takes precedence and owner cancellations suppress fallback copies',async()=>{
  const owner=await render({state:{events:[show('Owner show','2026-12-13')],cancelledEvents:[]},at:'2026-12-13T18:00:00Z'});
  assert.match(owner.today,/Owner show/);
  assert.equal(owner.fallbackCalls,1);
  assert.equal(owner.liveCalls,1);
  assert.match(owner.html,/Chad Stockslager/,'one owner edit must not hide other acts');
  const edited={...snapshot[0],id:'feed-'+snapshot[0].id,cover:'Free',name:'Updated headliner',imageAlt:'Updated headliner'};
  const combined=await render({state:{events:[edited],cancelledEvents:[]},live:snapshot,at:'2026-12-13T18:00:00Z'});
  assert.match(combined.today,/Updated headliner/);
  assert.doesNotMatch(combined.today,/Honkytwang/);
  assert.match(combined.html,/Jackie Don Loe/);
  const blank=await render({state:{events:[],cancelledEvents:[]},live:snapshot,at:'2026-12-13T18:00:00Z'});
  assert.equal(blank.liveCalls,0);
  assert.doesNotMatch(blank.html,/Jackie Don Loe/);
  const cancelled={...snapshot[0],status:'Cancelled'};
  const r=await render({state:{events:[show('Past show','2026-11-15')],cancelledEvents:[cancelled]},at:'2026-12-13T18:00:00Z'});
  assert.doesNotMatch(r.today,/Honkytwang/);
  assert.match(r.html,/Jackie Don Loe/);
  const trusted=await render({live:[show('Fresh official show','2026-12-13')],at:'2026-12-13T18:00:00Z'});
  assert.match(trusted.today,/Fresh official show/);
  assert.doesNotMatch(trusted.today,/Honkytwang/);
});

test('music rendering has no hard-coded event-specific traffic notice',()=>{
  const music=read('music.js');
  assert.doesNotMatch(music,/parkingNoticeUntil|isParadeShow|Killing Pearce|Dec(?:ember)? 3/i);
});

test('show details are rendered as inline disclosures instead of a second window',async()=>{
  const r=await render({state:{events:[show('Today act','2026-12-13')],cancelledEvents:[]},at:'2026-12-13T18:00:00Z',fullPage:true});
  assert.match(r.html,/class="show-detail"[^>]*aria-expanded="false"/);
  assert.doesNotMatch(r.html,/class="show-detail"[^>]*aria-controls=/, 'closed controls must not reference a missing region');
  assert.match(r.today,/class="today-artist"[^>]*data-event=/);
  assert.match(r.today,/View details ↓/);
  const musicSource=read('music.js');
  assert.doesNotMatch(musicSource,/showModal|showDialogFor|#show-dialog/);
  assert.match(musicSource,/preview: ownerViewMode/);
  assert.match(musicSource,/url: previewLink\(MusicModel\.shareUrl\(event, location\.href\)\)/);
  for (const route of ['index.html','home-editorial.html','home-classic.html','music.html']) {
    assert.doesNotMatch(read(route),/<dialog[^>]+show-dialog/);
  }
});
