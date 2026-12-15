// Run from the project root with Playwright installed and FFMPEG set if needed.
// Keep the photographed storefront and the three sign timings from v1.
// The live logo's CSS supplies the light levels, easing and fade durations.
const {chromium} = require('playwright');
const {join} = require('node:path');
const {pathToFileURL} = require('node:url');
const {mkdtemp, rm, writeFile} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {execFileSync} = require('node:child_process');
const root = join(__dirname, '..');
const assets = join(root, 'assets');
const fps = 16, cycle = 3 * fps, frames = 5 * cycle;

// The static JPEG already matches the earlier card. Compensate for the
// difference in the video rendition in Messages. Neither the new concert
// panel nor the animated logo passes through this color transform.
const clamp = x => Math.max(0, Math.min(1,x));
function daylight(r,g,b) {
  // Recover the sky's blue and the warm adobe without tinting neutrals.
  const sky = clamp((b-r)/158) ** 7;
  return [1.08*r-.14*b+10-24*sky, 1.07*g-.074*r-.036*b+11.5,
    1.016*b-.108*r+15-6*sky];
}
function signPaint(r,g,b) {
  // Match the red paint and warm lettering inside the original 800px
  // storefront track. Green tubing and the orange pulses keep their hue.
  const red = clamp((r-g-74)/44)*clamp((100-g)/50);
  const cream = clamp((r-200)/39)*clamp((g-135)/76)*clamp((b-76)/60);
  return [r+17*red+6*cream, g-2*red-16*cream, b-15*red-26*cream];
}

async function colorTable(file, convert) {
  const size = 33;
  const lines = ['LUT_3D_SIZE ' + size];
  for (let b=0; b<size; b++) {
    for (let g=0; g<size; g++) {
      for (let r=0; r<size; r++) {
        const color = convert(...[r,g,b].map(c => 255*c/(size-1)));
        lines.push(color.map(c => clamp(c/255).toFixed(6)).join(' '));
      }
    }
  }
  await writeFile(file, lines.join('\n') + '\n');
}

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
    // Sample the real lettering and rim together, including the outer glow.
    // The second half of the site's easing mirrors the first.
    const orderSlot = {x:712,y:670,width:400,height:140};
    const orderFrames = [];
    for (let i=0; i<=cycle/2; ++i) {
      await page.evaluate(ms => {
        const sign = document.querySelector('.order-link');
        const animations = sign.getAnimations({subtree:true});
        if (animations.length !== 2) throw Error('Missing order sign animation');
        for (const animation of animations) {
          animation.pause();
          animation.currentTime = ms;
        }
      }, i*1000/fps);
      const path = join(work,'order-phase-'+i+'.png');
      await page.screenshot({clip:orderSlot, path});
      orderFrames.push(path);
    }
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
      const t = i % cycle;
      await link(orderFrames[Math.min(t,cycle-t)], join(work,'order-'+String(i).padStart(3,'0')+'.png'));
    }
    await colorTable(join(work,'day.cube'), daylight);
    await colorTable(join(work,'paint.cube'), signPaint);
    const filter = [
      // Hold the last resting frame for 12 frames to complete the fifth pulse.
      '[0:v]tpad=stop_mode=clone:stop=12,scale=in_range=full:out_range=full:in_color_matrix=bt601,format=gbrp,lut3d=file=day.cube,split[day][sign]',
      '[sign]crop=48:328:180:40,lut3d=file=paint.cube[paint]',
      '[day][paint]overlay=180:40:format=rgb,scale=in_range=full:out_range=tv:out_color_matrix=bt601,format=yuv420p[base]',
      '[1:v][2:v]overlay='+2*slot.x+':'+2*slot.y+':format=rgb:shortest=1[withLogo]',
      '[withLogo][3:v]overlay='+2*orderSlot.x+':'+2*orderSlot.y+':format=rgb:shortest=1,scale=800:582:flags=lanczos:out_range=tv,format=yuv420p,split[photo][brand]',
      '[photo]crop=390:262:402:222[stage]',
      '[brand]crop=800:96:0:486[logo]',
      '[base][stage]overlay=402:222:shortest=1[composite]',
      '[composite][logo]overlay=0:486:shortest=1,setsar=1[out]'
    ].join(';');
    execFileSync(process.env.FFMPEG || 'ffmpeg', [
      '-loglevel','error','-y','-i',join(assets,'tolberts-storefront-pulse-v1.mp4'),
      '-framerate',String(fps),'-loop','1','-i',join(work,'card.png'),
      '-framerate',String(fps),'-i',join(work,'logo-%03d.png'),
      '-framerate',String(fps),'-i',join(work,'order-%03d.png'),
      '-filter_complex',filter,'-map','[out]','-an','-frames:v',String(frames),
      '-c:v','libx264','-crf','14','-preset','slow','-pix_fmt','yuv420p',
      '-movflags','+faststart',join(assets,'tolberts-storefront-pulse-v4.mp4')
    ], {cwd:work});
  } finally {
    await browser.close();
    await rm(work,{recursive:true,force:true});
  }
}
render().catch(error=>{console.error(error);process.exitCode=1});
