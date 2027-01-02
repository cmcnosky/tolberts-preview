const {readFileSync} = require('node:fs');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const path = require('node:path');
const read = file => readFileSync(path.join(__dirname, '..', file), 'utf8');
const snapshot = JSON.parse(read('events.json'));
const show = (name,date) => ({name,date,start:'7:30 pm',end:'9:45 pm',status:'Scheduled'});

async function render({state, live, at = '2026-12-01T18:00:00Z', fullPage = false, frontMode = false} = {}) {
  const now = +new Date(at);
  class FixedDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const selectors = ['lineup-closure','show-query-status','show-parking-status','show-grid','show-count','lineup-source','next-show','next-show-label','next-show-name','next-show-time','today-stage-list','today-stage-heading','today-stage-date','today-stage-source'];
  const nodes = new Map(selectors.map(id => ['#'+id,{contains:()=>false}]));
  if (frontMode) nodes.get('#today-stage-list').closest = () => ({});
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
  vm.runInContext(read('performers.js'),sandbox);
  await vm.runInContext(read('music.js'),sandbox);
  await new Promise(setImmediate);
  return {closure:nodes.get('#lineup-closure').textContent, count:nodes.get('#show-count').textContent,html:nodes.get('#show-grid').innerHTML, hero:nodes.get('#next-show'),
    today:nodes.get('#today-stage-list').innerHTML, heading:nodes.get('#today-stage-heading').textContent, parking:nodes.get('#show-parking-status'), source:nodes.get('#lineup-source').textContent, fallbackCalls, liveCalls};
}

test('signed-out stale owner schedule uses the current dated fallback when the official feed fails', async()=>{
  const r=await render({state:{events:[show('Past show','2026-11-15')],cancelledEvents:[]},at:'2026-12-30T18:00:00Z'});
  assert.match(r.html,/Babylon Brothers/);
  assert.match(r.html,/3:00 pm–6:00 pm/);
  assert.doesNotMatch(r.html,/3:00 pm–6:00 pm Central/);
  assert.match(r.today,/Incognito/);
  assert.match(r.source,/December 30, 2026/);
  assert.equal(r.fallbackCalls,1);
  assert.equal(r.liveCalls,1);
});

test('an expired package with no reachable feed keeps visitors on Tolbert’s website',async()=>{
  const r=await render({at:'2027-01-11T18:00:00Z'});
  assert.equal(r.hero.href,'music.html');
  assert.doesNotMatch(r.html,/tolbertsrestaurant\.com/);
  assert.match(r.html,/Full music calendar/);
  assert.match(r.html,/href="music\.html"/);
  assert.match(r.html,/Upcoming show times could not be confirmed/);
  assert.doesNotMatch(r.html,/No upcoming shows are listed/);
  assert.doesNotMatch(r.source,/Showing shows saved/);
});

test('the full calendar uses Tolbert’s phone when no current lineup can be confirmed',async()=>{
  const r=await render({at:'2027-01-11T18:00:00Z',fullPage:true});
  assert.match(r.html,/tel:\+18174214888/);
  assert.match(r.html,/Call for the latest set time/);
  assert.doesNotMatch(r.html,/tolbertsrestaurant\.com/);
});

test('guest music surfaces never refer visitors to the former calendar',()=>{
  for (const route of ['index.html','music.html']) {
    const html=read(route);
    assert.doesNotMatch(html,/tolbertsrestaurant\.com\/calendar/i,route);
    assert.doesNotMatch(html,/official (?:concert )?calendar/i,route);
  }
  for (const script of ['music.js','music-model.js']) {
    assert.doesNotMatch(read(script),/tolbertsrestaurant\.com\/calendar/i,script);
  }
});

test('a pending owner show takes precedence and owner cancellations suppress fallback copies',async()=>{
  const owner=await render({state:{events:[show('Owner show','2026-12-30')],cancelledEvents:[]},at:'2026-12-30T18:00:00Z'});
  assert.match(owner.today,/Owner show/);
  assert.equal(owner.fallbackCalls,1);
  assert.equal(owner.liveCalls,1);
  assert.match(owner.html,/Babylon Brothers/,'one owner edit must not hide other acts');
  const edited={...snapshot[0],id:'feed-'+snapshot[0].id,cover:'Free',name:'Updated headliner',imageAlt:'Updated headliner'};
  const combined=await render({state:{events:[edited],cancelledEvents:[]},live:snapshot,at:'2026-12-30T18:00:00Z'});
  assert.match(combined.today,/Updated headliner/);
  assert.doesNotMatch(combined.today,/>Incognito<\/strong>/);
  assert.match(combined.html,/The Alternatives|Babylon Brothers|Big Mike/);
  const blank=await render({state:{events:[],cancelledEvents:[]},live:snapshot,at:'2026-12-30T18:00:00Z'});
  assert.equal(blank.liveCalls,0);
  assert.doesNotMatch(blank.html,/The Alternatives|Babylon Brothers|Big Mike/);
  const cancelled={...snapshot[0],status:'Cancelled'};
  const r=await render({state:{events:[show('Past show','2026-11-15')],cancelledEvents:[cancelled]},at:'2026-12-30T18:00:00Z'});
  assert.doesNotMatch(r.today,/Incognito/);
  assert.match(r.html,/The Alternatives|Babylon Brothers|Big Mike/);
  const trusted=await render({live:[show('Fresh official show','2026-12-30')],at:'2026-12-30T18:00:00Z'});
  assert.match(trusted.today,/Fresh official show/);
  assert.doesNotMatch(trusted.today,/Incognito/);
});

test('music rendering has no hard-coded event-specific traffic notice',()=>{
  const music=read('music.js');
  assert.doesNotMatch(music,/parkingNoticeUntil|isParadeShow|Killing Pearce|Dec(?:ember)? 3/i);
});

test('show details are rendered as inline disclosures instead of a second window',async()=>{
  const r=await render({state:{events:[show('Today act','2026-12-30')],cancelledEvents:[]},at:'2026-12-30T18:00:00Z',fullPage:true});
  assert.match(r.html,/class="show-detail"[^>]*aria-expanded="false"/);
  assert.doesNotMatch(r.html,/class="show-detail"[^>]*aria-controls=/, 'closed controls must not reference a missing region');
  assert.match(r.today,/class="today-artist"[^>]*data-event=/);
  assert.match(r.today,/View details ↓/);
  const musicSource=read('music.js');
  assert.doesNotMatch(musicSource,/showModal|showDialogFor|#show-dialog/);
  assert.match(musicSource,/preview: ownerViewMode/);
  assert.match(musicSource,/url: previewLink\(MusicModel\.shareUrl\(event, location\.href\)\)/);
  for (const route of ['index.html','music.html']) {
    assert.doesNotMatch(read(route),/<dialog[^>]+show-dialog/);
  }
});

test('homepage holds the current band when the live feed drops it, and switches after set end',async()=>{
  const tomorrow = snapshot.filter(item=>item.date > '2026-12-30');
  const before = await render({live:tomorrow,at:'2026-12-31T01:15:00Z',frontMode:true});
  assert.match(before.today,/Incognito/);
  assert.match(before.html.match(/<article class="show-card">[\s\S]*?<\/article>/)[0],/Incognito[\s\S]*Later today/);
  assert.match(before.heading,/Live tonight/);
  const active = await render({live:tomorrow,at:'2026-12-31T02:31:00Z',frontMode:true});
  assert.match(active.today,/Incognito/);
  assert.match(active.html.match(/<article class="show-card">[\s\S]*?<\/article>/)[0],/Incognito[\s\S]*Scheduled now/);
  assert.match(active.heading,/Scheduled now/);
  assert.match(active.source,/last verified set/);
  const after = await render({live:tomorrow,at:'2026-12-31T05:30:00Z',frontMode:true});
  assert.doesNotMatch(after.today,/Incognito/);
  assert.doesNotMatch(after.html,/Incognito/);
  assert.match(after.today,/Babylon Brothers/);
  const noMidnight = snapshot.filter(item=>item.id !== 5800);
  const late = await render({live:noMidnight,at:'2027-01-01T06:15:00Z',frontMode:true});
  assert.match(late.today,/Big Mike/);
  assert.match(late.heading,/Scheduled now/);
});

test('NYE homepage distinguishes the performing set from later artists and the next-day closure',async()=>{
  const cases = [
    ['2026-12-31T23:00:00Z',/Babylon Brothers/,/Big Mike/,/Scheduled now/],
    ['2027-01-01T02:00:00Z',/Big Mike/,/Babylon Brothers/,/Live tonight/],
    ['2027-01-01T06:15:00Z',/Big Mike/,/Closed for New Year/,/Scheduled now/],
    ['2027-01-01T06:30:00Z',/Closed for New Year/,/Big Mike/,/Closed today/],
    ['2027-01-01T07:00:00Z',/Closed for New Year/,/Big Mike/,/Closed today/]
  ];
  for(const [at,visible,hidden,heading] of cases){
    for(const live of [undefined,snapshot]){
      const page=await render({at,frontMode:true,live});
      assert.match(page.today,visible,at);
      assert.doesNotMatch(page.today,hidden,at);
      assert.match(page.heading,heading,at);
      if(at==='2026-12-31T23:00:00Z'){
        assert.match(page.html,/Big Mike/);
        assert.match(page.html,/Later today/);
      }
      if(at>='2027-01-01T06:30:00Z'){
        assert.match(page.today,/Restaurant closure/);
        assert.doesNotMatch(page.today,/Call for a table|Live music/);
      }
    }
  }
});

test('the default homepage lineup starts with tonight’s featured act, including before the set',async()=>{
  for(const [at,label] of [['2026-12-31T01:50:00Z','Later today'],['2026-12-31T02:35:00Z','Scheduled now']]){
    for(const live of [undefined,snapshot]){
      const page=await render({at,frontMode:true,live});
      assert.match(page.today,/Incognito/);
      const first=page.html.match(/<article class="show-card">[\s\S]*?<\/article>/)[0];
      assert.match(first,/Incognito/);
      assert.ok(first.includes(label),label);
      assert.match(page.html,/Babylon Brothers/);
      assert.ok(page.html.indexOf('Incognito')<page.html.indexOf('Babylon Brothers'));
    }
  }
});

test('closures carry no set times or show actions and never count as performers', async () => {
  const at = '2027-01-01T18:00:00Z';
  for (const live of [undefined,snapshot]) {
    const calendar = await render({live,at,fullPage:true});
    assert.match(calendar.closure, /Closed for New Year/);
    assert.doesNotMatch(calendar.html, /Closed for New Year|1:00 am/);
    assert.equal(calendar.count, '9 of 9 scheduled shows');
    const front = await render({live,at,frontMode:true});
    assert.doesNotMatch(front.today,/1 am|11:59 pm|Show details|Call for a table/);
    assert.match(front.html, /The Alternatives/);
    assert.equal(front.count, '3 of 9 scheduled shows');
  }
});

test('today, homepage lineup and full calendar use the same curated pictures for saved and refreshed shows',async()=>{
  const at='2027-01-02T18:00:00Z';
  const photos=require('../performers.js');
  const dates=snapshot.filter(e=>e.date>='2027-01-02');
  const refreshed=dates.map(e=>({...e,image:'https://tolbertscms.com/logo.jpg',imageId:48131}));
  for (const live of [undefined,refreshed]){
    const home=await render({live,at,frontMode:true});
    const calendar=await render({live,at,fullPage:true});
    for (const markup of [home.today,home.html,calendar.html]){
      assert.match(markup,/src="assets\/bill\/the-alternatives.webp"/);
      assert.doesNotMatch(markup,/calendar-5802.jpg|logo.jpg|calendar-581[01].jpg/);
    }
    for(const event of dates){
      const photo=photos.photoFor(event.name);
      assert.ok(photo && calendar.html.includes('src="'+photo.file+'"'),event.name);
    }
  }
});

test('custom uploads for a show still win, and a tribute act never inherits another band’s photo',async()=>{
  const name='The Alternatives',date='2027-01-02',at='2027-01-02T18:00:00Z';
  const upload='https://images.example/api/v1/images/'+'1'.repeat(64)+'.jpg';
  const state={events:[{...show(name,date),image:upload}],cancelledEvents:[]};
  const home=await render({at,state,frontMode:true,live:snapshot});
  assert.ok(home.today.includes(upload) && home.html.includes(upload));
  assert.doesNotMatch(home.today,/the-alternatives.webp/);
  const unknown=await render({at,live:[{...show('The Alternatives Tribute',date),image:'assets/unique.jpg'}]});
  assert.match(unknown.html,/assets\/unique.jpg/);
  assert.doesNotMatch(unknown.html,/the-alternatives.webp/);
});
