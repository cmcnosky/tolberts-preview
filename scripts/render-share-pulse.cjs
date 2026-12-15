// Run from the project root with Playwright installed and FFMPEG set if needed.
// Preserve the photographed storefront and all three sign tracks from v1.
// The live logo's CSS supplies the light levels, easing and fade durations.
const {chromium} = require('playwright');
const {join} = require('node:path');
const {pathToFileURL} = require('node:url');
const {mkdtemp, rm} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {execFileSync} = require('node:child_process');
const root = join(__dirname, '..');
const assets = join(root, 'assets');
const fps = 16, frames = 228;

async function render() {
  const work = await mkdtemp(join(tmpdir(), 'tolberts-pulse-'));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport:{width:1112, height:810}, deviceScaleFactor:2, reducedMotion:'no-preference'
    });
    await page.goto(pathToFileURL(join(__dirname, 'main-share-card.html')).href);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(img => img.decode()));
      const brand = document.querySelector('[data-neon-logo]');
      const caption = brand.querySelector('span');
      if (getComputedStyle(caption).color !== 'rgb(166, 255, 49)') throw Error('Missing live neon styles');
    });
    await page.screenshot({path:join(work,'card.png')});
    const slot = await page.evaluate(() => {
      const brand = document.querySelector('[data-neon-logo]');
      brand.removeAttribute('data-lit');
      // Start from the resting state and pause each CSS transition at its
      // actual time. No headless clock drift between captures.
      const bounds = brand.getBoundingClientRect();
      brand.setAttribute('data-ambient','');
      return {x:Math.floor(bounds.left)-6, y:Math.floor(bounds.top)-5,
              width:Math.ceil(bounds.width)+12, height:Math.ceil(bounds.height)+10};
    });
    const paths = [];
    for (const on of [true,false]) {
      const ms = await page.evaluate(lit => {
        const brand = document.querySelector('[data-neon-logo]');
        brand.toggleAttribute('data-lit',lit);
        const fades = brand.getAnimations({subtree:true});
        if (!fades.length) throw Error('Missing logo fade');
        for (const fade of fades) { fade.pause(); fade.currentTime = 0; }
        return Math.max(...fades.map(a => a.effect.getTiming().duration));
      },on);
      const steps = Math.round(ms * fps / 1000);
      const sequence = [];
      for (let i=0; i<=steps; i++) {
        await page.evaluate(fraction => {
          const brand = document.querySelector('[data-neon-logo]');
          for (const fade of brand.getAnimations({subtree:true})) {
            fade.currentTime = fade.effect.getTiming().duration * fraction;
          }
        }, i/steps);
        const path = join(work,(on?'rise':'fall') + i + '.png');
        await page.screenshot({clip:slot, path});
        sequence.push(path);
      }
      await page.evaluate(() => {
        for (const a of document.querySelector('[data-neon-logo]').getAnimations({subtree:true})) a.finish();
      });
      paths.push(sequence);
    }

    // Two different on-times in a seamless loop, within the site's timing range.
    const [up,down] = paths;
    const fileAt = frame => {
      for (const [start,end] of [[9,56],[121,175]]) {
        if (frame>=start && frame<end) return up[Math.min(frame-start, up.length-1)];
        if (frame>=end && frame<end+down.length) return down[frame-end];
      }
      return up[0];
    };
    const {link} = require('node:fs/promises');
    for (let i=0; i<frames; ++i) {
      await link(fileAt(i), join(work,'logo-'+String(i).padStart(3,'0')+'.png'));
    }
    const filter = [
      '[0:v]scale=800:582:in_range=full:out_range=tv,format=yuv420p[base]',
      '[1:v][2:v]overlay='+2*slot.x+':'+2*slot.y+':format=rgb:shortest=1,scale=800:582:flags=lanczos:out_range=tv,format=yuv420p,split[photo][brand]',
      '[photo]crop=390:262:402:222[stage]',
      '[brand]crop=350:80:30:490[logo]',
      '[base][stage]overlay=402:222:shortest=1[composite]',
      '[composite][logo]overlay=30:490:shortest=1,setsar=1[out]'
    ].join(';');
    execFileSync(process.env.FFMPEG || 'ffmpeg', [
      '-loglevel','error','-y','-i',join(assets,'tolberts-storefront-pulse-v1.mp4'),
      '-framerate',String(fps),'-loop','1','-i',join(work,'card.png'),
      '-framerate',String(fps),'-i',join(work,'logo-%03d.png'),
      '-filter_complex',filter,'-map','[out]','-an','-frames:v',String(frames),
      '-c:v','libx264','-crf','14','-preset','slow','-pix_fmt','yuv420p',
      '-movflags','+faststart',join(assets,'tolberts-storefront-pulse-v2.mp4')
    ]);
  } finally {
    await browser.close();
    await rm(work,{recursive:true,force:true});
  }
}
render().catch(error=>{console.error(error);process.exitCode=1});
