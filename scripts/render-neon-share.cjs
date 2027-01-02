// Release the same three restaurant lights, street pulse and the same CSS in both link formats.
// node scripts/render-neon-share.cjs [--service /path/to/checked-out-backend]
const {chromium} = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const assert = require('node:assert/strict');
const renderSigns = require('./render-signs.cjs');
const root = path.resolve(__dirname,'..');
const html = fs.readFileSync(path.join(root,'index.html'),'utf8');
const version = html.match(/\/share\/(storefront-neon-v\d+)\.jpg/)[1];
const dest = path.join(root,'assets',version);
const fps = 16;
const phases = ['day','twilight','night'];

async function scene(browser, phase, dpr) {
  const page=await browser.newPage({viewport:{width:800,height:582},deviceScaleFactor:dpr});
  await page.goto(pathToFileURL(path.join(__dirname,'main-share-card.html')).href);
  await page.evaluate(async phase=>{
    const lights = [...document.querySelector('.neon').children];
    const layers = Array.from(document.querySelectorAll('.neon image, .franklin-mural image'), el=>{
      const i = new Image();
      i.src=el.getAttribute('href');
      return i;
    });
    const photos = [...document.images, ...layers];
    await Promise.all(photos.map(i=>i.decode()));
    await document.fonts.ready;
    if (lights.length!==4 || photos.length!==16 || !document.fonts.check('800 48px "Barlow Condensed"')) throw Error('Incomplete artwork');
    const card = document.querySelector('.cover');
    card.style.setProperty('--night', phase==='night'?'1':'0');
    card.style.setProperty('--twilight',phase==='twilight'?'1':'0');
    card.style.transformOrigin='0 0';
    card.style.transform='scale('+(800/1112)+','+(582/810)+')';
    document.body.style.overflow='hidden';
    const brand=card.querySelector('[data-neon-logo]');
    brand.removeAttribute('data-neon-managed');
    brand.removeAttribute('data-lit');
    const animations = document.getAnimations();
    if(animations.length!==6 || !animations.some(a=>a.animationName==='yucca-breathe') || !animations.some(a=>a.animationName==='street-pulse')) throw Error('Check the live logo and Order Online animations');
    // Capture each component on its own clock. All loops meet at the lit state.
    for(const a of animations) a.pause();
    window.draw = t=>{
      for (const a of animations) a.currentTime=1000*t+(a.animationName.startsWith('neon-')?3025:0);
      for (const [i,period] of [7.5,5,7.5].entries()) {
        const cyc = (t/period+[0,.09,.88][i])%1;
        const d = Math.min(cyc,1-cyc);
        const fade = Math.min(1,Math.max(0,(d-[.21,.16,.18][i])/.2));
        lights[i].style.opacity=String((1+Math.cos(Math.PI*fade))/2);
      }
    };
    window.draw(0);
  },phase);
  return page;
}
async function render(browser, phase) {
  const out = path.join(dest,phase);
  const still = await scene(browser,phase,2);
  await still.screenshot({path:out+'.jpg',type:'jpeg',quality:84});
  await still.close();
  // Render the fine lettering at poster resolution before scaling for phones.
  const page = await scene(browser,phase,2);
  const cdp=await page.context().newCDPSession(page);
  const ff=spawn(process.env.FFMPEG||'ffmpeg',[
    '-v','error','-y','-framerate',String(fps),'-f','image2pipe','-vcodec','png','-i','-',
    '-vf','scale=800:582:flags=lanczos:out_color_matrix=bt709,format=yuv420p',
    '-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
    '-c:v','libx264','-threads','2','-crf','18','-preset','slow','-g','240','-sc_threshold','0',
    '-an','-movflags','+faststart',out+'.mp4'
  ],{stdio:['pipe','ignore','inherit']});
  const ended = once(ff,'exit');
  try {
    for(let frame=0;frame<fps*15;frame++){
      await page.evaluate(t=>window.draw(t),frame/fps);
      const {data}=await cdp.send('Page.captureScreenshot',{format:'png',optimizeForSpeed:true});
      if (!ff.stdin.write(Buffer.from(data,'base64'))) await once(ff.stdin,'drain');
    }
    ff.stdin.end();
    assert.equal((await ended)[0],0,'ffmpeg failed');
  } finally {
    if(ff.exitCode===null) ff.kill();
    await page.close();
  }
  console.log(phase,fs.statSync(out+'.jpg').size,fs.statSync(out+'.mp4').size);
}
function packageForService(service) {
  const file=path.join(service,'worker','share-motion.js');
  assert(fs.readFileSync(file,'utf8').includes('/'+version+'.jpg'),'Update the share route version before packaging');
  const asset=name=>{
    const data=fs.readFileSync(path.join(dest,name));
    return [data.toString('base64'),data.length];
  };
  const entries=Object.fromEntries(phases.map(p=>[p,{clip:asset(p+'.mp4'),poster:asset(p+'.jpg')}]));
  fs.writeFileSync(path.join(service,'worker/share-motion-assets.js'),'export const assets = '+JSON.stringify(entries)+';\n');
}
async function main() {
  fs.mkdirSync(dest,{recursive:true});
  const browser=await chromium.launch();
  try {
    await renderSigns(browser);
    await Promise.all(phases.map(p=>render(browser,p)));
  } finally {
    await browser.close();
  }
  if(process.argv.includes('--service')) packageForService(process.argv[process.argv.indexOf('--service')+1]);
  require("./check-share-sync.cjs").record();
}
main().catch(e=>{console.error(e);process.exitCode=1;});
