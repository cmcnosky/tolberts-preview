'use strict';
const fs=require('node:fs');
const path=require('node:path');
const calendar=require('../calendar-data.js');
const music=require('../music-model.js');
const root=path.join(__dirname,'..');
const service=fs.readFileSync(path.join(root,'shared-api.js'),'utf8').match(/const base = '([^']+)'/)[1];

// Exact identities, never a fuzzy match against another tribute act. X/Y are
// CSS object-position percentages, reviewed at the 3:2 size in the card.
const photos=new Map([
  // Grapevine Rocks Live, Gary's Rock Run, DbNA6WHtFmB, and GRL's Jackie Don Loe archive.
  ['the alternatives',['bill/the-alternatives.webp',50,37]],
  ['jackie don loe band',['bill/jackie-don-loe.webp',50,32]],
  ['jackie don loe',['bill/jackie-don-loe.webp',50,32]],
  // https://chicagotributeband.com/wp-content/uploads/waco05102024-scaled.jpg
  ['chicago tribute authority',['bill/chicago-tribute-authority.jpg',50,64]],
  // http://www.escaperocks.com/images/13_esc_lc.jpg
  ['escape',['bill/escape.jpg',36,50]],
  // Other return bookings in the GRL and restaurant photo archives.
  ['incognito',['bill/incognito.webp',50,30]],
  ['byron haynie',['artist-byron-haynie.jpg',50,9]],
  ['jade nickol',['artist-jade-nickol.jpg',50,50]],
  ['james hinds band',['artist-james-hinds-band.jpg',50,20]],
  ['jason elmore',['artist-jason-elmore.webp',50,50]],
  ['jordan whitmore',['artist-jordan-whitmore.webp',50,10]],
  ['mad world',['artist-mad-world.webp',50,50]],
  ['michael king band',['artist-michael-king-band.jpg',50,20]],
  ['trinity river ramblers',['artist-trinity-river-ramblers.webp',50,72]],
  ['zoe cimino band',['calendar-zoe-cimino-band.webp',50,5]],
  ['shaken not stirred',['calendar-shaken-not-stirred.jpg',50,50]],
  ['honkytwang',['calendar-honkytwang.jpg',50,0]],
  ['texas flood',['texas-flood-enhanced-artwork.webp',50,95]],
  ['tommy katona & texas flood',['texas-flood-enhanced-artwork.webp',50,95]],
  // Photographs in the restaurant's own event listings.
  ['david carr jr',['calendar-david-carr-jr.jpg',50,4]],
  ['zuriel merek',['calendar-5804.avif',50,14]],
  ['jet poets',['calendar-5805.jpg',50,33]],
  ['the brad thompson band',['calendar-5807.webp',50,1]],
  ['jerry don branch',['calendar-5812.jpeg',50,4]],
  ['cherry bomb',['cherry-bomb-stage-lights.png',50,50]],
  ['cherry bomb texas',['cherry-bomb-stage-lights.png',50,50]]
]);
const key=s=>music.normalizeText(s).replace(/\./g,'').replace(/\s+/g,' ').trim();
function toClock(value) {
  if(/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return calendar.clockValue(value);
  try { music.hour24(value); return value; } catch { return ''; }
}
function choose(feed,publicData,now=Date.now()){
  if(!Array.isArray(feed)||!Array.isArray(publicData?.events)||!Array.isArray(publicData.cancelledEvents))
    throw new Error('Invalid schedule');
  const date=music.chicagoDate(now);
  const owner=publicData.events.map(e=>({...e,start:toClock(e.start),end:toClock(e.end)}));
  const ignored=[...publicData.cancelledEvents,...owner.filter(e=>e.status==='Cancelled')];
  const clean=music.excludeCancelledEvents(feed,ignored).filter(e=>!owner.some(o=>
    o.id==='feed-'+e.id || (o.date===e.date && key(o.name)===key(e.name))));
  const shows=owner.length||ignored.length ? [...owner,...clean] : [];
  const today=shows.filter(e=>e.date===date && e.status!=='Cancelled');
  if(today.some(e=>/^closed\b/i.test(e.name)))return null;
  const acts=music.pendingEvents(today,now).filter(e=>e.name?.trim() && !/\b(cancelled|canceled|postponed|closed|private (event|party)|no (live )?music)\b/i.test(e.name));
  // Morning features the first set. Afternoon features the evening set if
  // there's a matinee too. A single later set still works at either refresh.
  const afternoon=+new Date(now)>=+music.zonedUtc(date,'2:00 pm');
  return (afternoon && acts.find(e=>music.hour24(e.start)[0]>=17)) || acts[0] || null;
}
async function retry(task){
  for(let n=0;;n++) {
    try { return await task(); }
    catch(error) { if(n===2) throw error; await new Promise(resolve=>setTimeout(resolve,1500*(n+1))); }
  }
}
function fromGuide(catalog,now=Date.now()){
  const date=music.chicagoDate(now);
  if(!Array.isArray(catalog?.shows))throw Error('Invalid guide');
  const rows=catalog.shows.filter(x=>x.venueId==='tolberts' && x.date===date);
  if(!rows.length)throw Error('No backup listing confirmed for '+date);
  return rows.map(row=>{
    const name=(row.artist||row.title||'').trim();
    const start=toClock(row.time),end=toClock(row.endTime);
    if(!name||!start||!end||!music.validDate(row.verifiedAt)||row.verifiedAt<music.addDays(date,-31)
      ||row.verifiedAt>date||/differ|recheck|unconfirmed|cancel|postpon|closed|tentative/i.test([row.sourceStatus,row.title,row.status].join(' ')))
      throw Error('Unconfirmed backup listing');
    const snapshot=require('../events.json').find(e=>e.date===date && key(e.name)===key(name));
    if(snapshot && music.eventStart(snapshot).getTime()!==music.eventStart({date,start}).getTime())
      throw Error('Start times disagree');
    return {...snapshot,date,name,start,end};
  });
}
async function lineup(){
  try {
    // A background build can wait longer for WordPress than a guest's phone.
    const events=await retry(()=>calendar.fetchEvents([],async (url,options)=>{
      const response=await fetch(url,{...options,signal:AbortSignal.timeout(17000),redirect:'error'});
      if(!response.ok)console.warn('Calendar service returned',response.status);
      return response;
    }));
    console.log('Schedule: restaurant calendar');
    return events;
  }catch(error){
    console.warn('Calendar unavailable, checking GRL.',error.message);
    const guide=await retry(async()=>{
      const r=await fetch('https://grapevine-rocks-live-publishing.cmcnosky.chatgpt.site/public/catalog.json',
        {cache:'no-store',redirect:'error',signal:AbortSignal.timeout(14000)});
      if(!r.ok)throw Error('GRL unavailable');
      return r.json();
    });
    const events=fromGuide(guide);
    console.log('Schedule: Grapevine Rocks Live, verified listing for Tolbert’s');
    return events;
  }
}
async function load(){
  const [feed,published]=await Promise.all([
    lineup(),
    retry(async()=>{
      const r=await fetch(service+'/api/v1/public',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
      if(!r.ok)throw new Error('Cannot check owner changes: '+r.status);
      return r.json();
    })
  ]);
  return choose(feed,published);
}
async function candidate(browser,event) {
  const reviewed=photos.get(key(event.name));
  const id=String(event.image||'').match(/^shared:([a-f0-9]{64}\.(?:webp|png|jpg))$/);
  const remote=id ? service+'/api/v1/images/'+id[1] : calendar.officialImage(event.image);
  const local=/^assets\/[\w-]+\.(?:jpe?g|png|webp|avif)$/i.test(event.image) && event.image!=='assets/stage.webp';
  const candidates=[
    ...(id?[{url:remote}]:[]),
    ...(reviewed?[{file:'assets/'+reviewed[0],position:reviewed[1]+'% '+reviewed[2]+'%',verified:true}]:[]),
    ...(remote&&!id?[{url:remote}]:[]),
    ...(local?[{file:event.image}]:[])
  ];
  for(const source of candidates){
    try {
      let bytes;
      if(source.url) {
        const r=await fetch(source.url,{redirect:'error',signal:AbortSignal.timeout(12000)});
        if(!r.ok || !/^image\/(jpeg|webp|png|avif)/i.test(r.headers.get('content-type')) || +r.headers.get('content-length')>10000000) continue;
        bytes=Buffer.from(await r.arrayBuffer());
      } else bytes=fs.readFileSync(path.join(root,source.file));
      if(bytes.length>10000000)continue;
      const type=bytes[0]===255?'jpeg':bytes[0]===137?'png':bytes.toString('ascii',8,12)==='WEBP'?'webp':'avif';
      const src='data:image/'+type+';base64,'+bytes.toString('base64');
      const page=await browser.newPage();
      let ok;
      try {
        ok=await page.evaluate(async ({src,verified})=>{
          const i=new Image();i.src=src;await i.decode();
          const w=i.naturalWidth,h=i.naturalHeight;
          if(w<400 || h<266 || w*h>32000000)return false;
          if(verified)return true;
          // Avoid tiny thumbnails, narrow flyers, flat logos and letterboxing.
          if(w<540 || h<360 || w/h<.83 || w/h>2.15)return false;
          const c=document.createElement('canvas').getContext('2d');
          c.drawImage(i,0,0,64,48);
          const px=c.getImageData(0,0,64,48).data,hist=new Map();
          for(let j=0;j<px.length;j+=4){
            const k=(px[j]>>4)*256+(px[j+1]>>4)*16+(px[j+2]>>4);
            hist.set(k,1+(hist.get(k)||0));
          }
          return Math.max(...hist.values())<1430 && hist.size>=44;
        },{src,verified:source.verified});
      } finally { await page.close(); }
      if(ok)return {src,shade:source.file==='assets/bill/the-alternatives.webp',position:source.position||'50% 33%',source:source.file||'listing photo'};
    } catch { console.warn('Could not decode a listing photo. Trying next source.'); }
  }
  return {source:'dining room'};
}
async function prepare(browser,event){
  if(!event)return null;
  const photo=await candidate(browser,event);
  const date=new Intl.DateTimeFormat('en-US',{timeZone:music.CHICAGO,month:'short',day:'numeric'}).format(music.eventStart(event));
  return {...photo,name:event.name.trim(),date,time:event.start.replace(':00','').toUpperCase()};
}
const reviewedPhotos=[...new Set([...photos.values()].map(([file])=>'assets/'+file))];
module.exports={service,choose,load,prepare,fromGuide,reviewedPhotos};
