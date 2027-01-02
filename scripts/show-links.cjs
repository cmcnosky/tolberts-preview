'use strict';
// Refresh public listings outside the browser. Store only identifiers from
// matching listings. The site constructs URLs on two known hosts.
const fs = require('node:fs');
const path = require('node:path');
const {CHICAGO, chicagoDate, validDate} = require('../music-model.js');
const output = path.join(__dirname,'../assets/show-links.json');
const venue = 'https://tolbertsrestaurant.com/calendar/';
const guide = 'https://grapevine-rocks-live-publishing.cmcnosky.chatgpt.site/public/catalog.json';
const press = 'https://fortworthlivemusic.com';
const localTime = new Intl.DateTimeFormat('en-GB',{timeZone:CHICAGO,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const normalize = s => String(s || '').trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ');
const excluded = /\b(cancelled|canceled|closed|postponed|private event|no music|tentative|unconfirmed|recheck|differ)\b/i;

function concerts(html) {
  const found = [];
  for (const tag of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let parsed;
    try { parsed = JSON.parse(tag[1]); } catch { continue; }
    for(const row of [parsed?.['@graph'] || parsed].flat()) {
      const addr = row?.location?.address;
      if (!['Event','MusicEvent'].includes(row?.['@type']) || row.eventStatus !== 'https://schema.org/EventScheduled'
        || normalize(row.location?.name) !== "tolbert's restaurant & chili parlor" || addr?.addressLocality !== 'Grapevine'
        || addr.addressRegion !== 'TX' || !/^423 s(?:outh)?\.? main st(?:reet)?\.?$/i.test(addr.streetAddress)
        || typeof row.name !== 'string' || !row.name.trim() || excluded.test(row.name) || !/(?:Z|[+-]\d\d:\d\d)$/.test(row.startDate)) continue;
      const when = new Date(row.startDate);
      if (Number.isFinite(+when)) found.push({name:row.name.trim(),date:chicagoDate(when),time:localTime.format(when),url:row.url});
    }
  }
  return found;
}
function matchGuide(show, rows) {
  const hits = rows.filter(r => r.venueId === 'tolberts' && r.date === show.date && r.time === show.time
    && normalize(r.artist || r.title) === normalize(show.name) && validDate(r.verifiedAt)
    && !excluded.test([r.sourceStatus,r.status,r.title].join(' ')) && typeof r.id === 'string' && /^[-a-zA-Z0-9_]{1,124}$/.test(r.id));
  return hits.length === 1 ? hits[0].id : undefined;
}
function matchPress(show, listing) {
  if (listing.date !== show.date || listing.time !== show.time) return false;
  if (normalize(listing.name) === normalize(show.name)) return true;
  // The band's own schedule confirms this is a band set, not the solo act.
  return show.date === '2027-01-07' && show.name === 'The Brad Thompson Band' && listing.name === 'Brad Thompson';
}
async function read(url) {
  for(let attempt=0; ;attempt++) {
    try {
      const r = await fetch(url,{signal:AbortSignal.timeout(16000),redirect:'error'});
      if (!r.ok) throw Error('HTTP '+r.status);
      return await r.text();
    } catch(error) {
      if (attempt) throw error;
      await new Promise(done=>setTimeout(done,1500));
    }
  }
}
async function pressListings(schedule, get) {
  const html = await get(press+'/venues/tolbert-s-restaurant-chili-parlor/');
  const paths = new Set([...html.matchAll(/href="(\/events\/[a-z0-9-]+-\d{4}-\d\d-\d\d-tolbert-s-restaurant-chili-parlor)\/?"/g)].map(m=>m[1]));
  const listings = [];
  for (const slug of paths) {
    if (!schedule.some(s=>slug.includes('-'+s.date+'-'))) continue;
    const url = press + slug + '/';
    const events = concerts(await get(url));
    if (events.length===1 && events[0].url === url) listings.push(events[0]);
  }
  if (!paths.size) throw Error('Unrecognized listings page');
  return listings;
}
async function build(get=read, today=chicagoDate(), previous=[]) {
  const schedule = concerts(await get(venue)).filter(r=>r.date>=today);
  if (!schedule.length) throw Error('No current Tolbert’s calendar found. Keeping last verified file.');
  // An unavailable guide must not prevent the other guide from adding new
  // shows. A removed listing, unlike a network failure, drops out on refresh.
  const [guideResult, pressResult] = await Promise.allSettled([
    get(guide).then(text=>{
      const data=JSON.parse(text);
      if (!Array.isArray(data.shows) || !data.shows.length) throw Error('No guide data');
      return data.shows;
    }),
    pressListings(schedule,get)
  ]);
  if (!guideResult.value && !pressResult.value) throw Error('Both listing services unavailable');
  for (const r of [guideResult,pressResult]) if (r.reason) console.warn('Retaining previous matches:',r.reason.message);
  const rows = schedule.map(({name,date,time})=>{
    const show = {name,date,time};
    const old = previous.find(r=>r.date===date && r.time===time && r.name===name);
    const grl = guideResult.value ? matchGuide(show,guideResult.value) : old?.grl;
    const matched = pressResult.value?.filter(r=>matchPress(show,r));
    const local = !matched ? old?.local : matched.length===1 ? matched[0].url.split('/')[4] : undefined;
    return {...show,grl,local};
  }).filter(row=>row.grl || row.local);
  if (!rows.length) throw Error('No matches. Keeping last verified file.');
  return rows;
}
if (require.main === module) {
  const previous = fs.existsSync(output) ? JSON.parse(fs.readFileSync(output,'utf8')) : [];
  build(read,chicagoDate(),previous).then(rows=>{
    fs.writeFileSync(output,JSON.stringify(rows,null,2)+'\n');
    console.log(rows.length,'shows,',rows.filter(r=>r.grl).length,'GRL listings,',rows.filter(r=>r.local).length,'Fort Worth listings.');
  }).catch(error=>{console.error(error.message);process.exitCode=1;});
}
module.exports = {concerts,matchGuide,matchPress,build};
