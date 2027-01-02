// Render into a disposable directory. No daily commits or public write credentials.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chicagoDate,eventEnd,zonedUtc,addDays}=require('../music-model.js');
const {service,prepare,load}=require('./daily-bill.cjs');
const {version}=require('./share-release.json');
const endpoint=service+'/api/v1/share/'+version;
const names=['day','twilight','night'].flatMap(p=>[p+'.jpg',p+'.mp4']);
const read=(dir,f)=>fs.readFileSync(path.join(dir,f));
async function build(dir){
  const now=Date.now(),date=chicagoDate(now);
  let event,uncertain=false;
  try {event=await load();}
  catch(e) {uncertain=true;console.error('Could not verify the calendar.',e.message);}
  const midnight=+zonedUtc(addDays(date,1),'12:00 am');
  const until=event?Math.min(+eventEnd(event),midnight):midnight;
  fs.mkdirSync(dir,{recursive:true});
  let source='dining room';
  if(event){
    assert.equal(event.date,date);
    const {chromium}=require('playwright');
    const {render,phases}=require('./render-neon-share.cjs');
    const browser=await chromium.launch({executablePath:process.env.PREVIEW_CHROME||undefined});
    try {
      const bill=await prepare(browser,event);
      source=bill.source;
      for(const phase of phases) await render(browser,phase,dir,bill);
    }finally{await browser.close();}
  }else{
    for(const name of names)fs.copyFileSync(path.join(__dirname,'../assets',version,name),path.join(dir,name));
  }
  const summary={version,date,until,act:event?.name||null,start:event?.start||null,source,uncertain};
  fs.writeFileSync(path.join(dir,'summary.json'),JSON.stringify(summary));
  console.log(JSON.stringify(summary));
}
function bundle(dir){
  const info=JSON.parse(read(dir,'summary.json'));
  assert.equal(info.version,version);
  assert.equal(info.date,chicagoDate());
  assert(info.until>Date.now(),'This performance has ended');
  const files=names.map(name=>{
    const b=read(dir,name);
    assert(b.length>16000&&b.length<=3500000,name);
    if(name.endsWith('.jpg')) {
      assert.equal(b.readUInt16BE(),0xffd8);
      assert.equal(b.readUInt16BE(b.length-2),0xffd9);
    } else {
      assert.equal(b.toString('ascii',4,8),'ftyp');
      assert(b.includes('avc1')&&b.indexOf('moov')>0&&b.indexOf('moov')<b.indexOf('mdat')&&!b.includes('soun'),name);
    }
    return b;
  });
  return {body:Buffer.concat(files),sizes:files.map(b=>b.length).join(','),info};
}
async function check(dir){
  for(const ext of ['jpg','mp4']){
    const response=await fetch(endpoint+'.'+ext,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
    assert.equal(response.status,200);
    const tag=response.headers.get('etag');
    const phase=tag?.match(/-(day|twilight|night)-/)?.[1];
    assert(phase,tag);
    const bytes=Buffer.from(await response.arrayBuffer());
    assert(bytes.equals(read(dir,phase+'.'+ext)),ext+' did not match the new render');
    console.log('Verified',phase,ext,bytes.length,tag);
    if(ext==='mp4'){
      const first=await fetch(endpoint+'.mp4',{headers:{Range:'bytes=0-511','If-Range':tag},redirect:'error',signal:AbortSignal.timeout(15000)});
      assert.equal(first.status,206);
      assert(Buffer.from(await first.arrayBuffer()).equals(bytes.subarray(0,512)));
    }
  }
}
async function publish(dir){
  const {body,sizes,info}=bundle(dir);
  const token=process.env.PREVIEW_PUBLISH_TOKEN;
  assert(token?.length>=40,'Missing preview publisher secret');
  for(let attempt=0;;attempt++){
    try {
      const response=await fetch(endpoint,{method:'PUT',redirect:'error',headers:{
        'Content-Type':'application/octet-stream','Authorization':'Bearer '+token,
        'X-Preview-Date':info.date,'X-Preview-Until':String(info.until),'X-Preview-Sizes':sizes
      },body,signal:AbortSignal.timeout(45000)});
      assert.equal(response.status,204,'Upload failed with '+response.status);
      break;
    }catch(e){if(attempt>=2)throw e;await new Promise(r=>setTimeout(r,5000));}
  }
  for(let attempt=0;;attempt++){
    try {await check(dir);break;}
    catch(e){if(attempt>=3)throw e;await new Promise(r=>setTimeout(r,12000));}
  }
  if(info.uncertain)throw new Error('Venue fallback published. Retry after the calendar recovers.');
}
if(require.main===module){
  const [command,dir]=process.argv.slice(2);
  assert(['build','publish','check'].includes(command) && dir);
  ({build,publish,check})[command](dir).catch(error=>{console.error(error.message);process.exitCode=1;});
}
module.exports={bundle,build,check};
