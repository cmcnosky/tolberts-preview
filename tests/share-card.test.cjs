const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const version = 'main-street-20261215-lights';

test('all public link cards use the time-aware image, with GitHub Pages as the shared URL', () => {
  const host = fs.readFileSync(path.join(root, 'shared-api.js'), 'utf8').match(/const base = '([^']+)'/)[1];
  for (const name of fs.readdirSync(root).filter(x => x.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(root, name), 'utf8');
    function meta(key) {
      const tags = [...html.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]*)"/g)].filter(t => t[1] === key);
      assert.equal(tags.length, 1, name + ' ' + key);
      return tags[0][2];
    }
    assert.ok(meta('og:url').startsWith('https://cmcnosky.github.io/tolberts-preview/'), name);
    assert.equal(meta('og:image'), host + '/api/v1/share/' + version + '.jpg', name);
    assert.equal(meta('twitter:image'), meta('og:image'), name);
    assert.equal(meta('og:image:alt'), meta('twitter:image:alt'), name);
    assert.match(meta('og:image:alt'), /Cherry Bomb/);
    assert.equal(meta('og:image:type'), 'image/jpeg');
    assert.deepEqual([meta('og:image:width'), meta('og:image:height')], ['2224','1620']);
  }
});

test('the fallback for every exposure is a separate full-size JPEG', () => {
  const fingerprints = new Set();
  for (let i = 0; i <= 16; i++) {
    const img = fs.readFileSync(path.join(root, 'assets', version, String(i).padStart(2,'0') + '.jpg'));
    assert.equal(img.readUInt16BE(), 0xffd8);
    assert.equal(img.readUInt16BE(img.length - 2), 0xffd9);
    const sof = img.indexOf(Buffer.from([0xff, 0xc0]));
    assert.ok(sof > 0);
    assert.deepEqual([img.readUInt16BE(sof+7), img.readUInt16BE(sof+5)], [2224,1620]);
    fingerprints.add(require('node:crypto').createHash('sha256').update(img).digest('hex'));
  }
  assert.equal(fingerprints.size,17);
});

test('both homepage URLs offer the local, silent animated card and a still fallback', () => {
  const name = 'tolberts-storefront-pulse-v3.mp4';
  const video = fs.readFileSync(path.join(root, 'assets', name));
  assert.equal(video.toString('ascii', 4, 8), 'ftyp');
  assert.ok(video.includes('avc1'));
  assert.ok(!video.includes('soun'));
  assert.ok(video.indexOf('moov') < video.indexOf('mdat'));
  for (const page of ['index.html', 'home-editorial.html']) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const properties = new Map([...html.matchAll(/<meta property="(og:video[^"]*)" content="([^"]*)"/g)]
      .map(([, key, content]) => [key, content]));
    for (const key of ['og:video', 'og:video:url', 'og:video:secure_url']) {
      assert.equal(properties.get(key), 'https://cmcnosky.github.io/tolberts-preview/assets/' + name);
    }
    assert.equal(properties.get('og:video:type'), 'video/mp4');
    assert.equal(properties.get('og:video:width'), '800');
    assert.equal(properties.get('og:video:height'), '582');
  }
});

test('daylight color and Cherry Bomb framing survive the animated preview encode', t => {
  const {execFileSync, spawnSync} = require('node:child_process');
  const ffmpeg = process.env.FFMPEG || 'ffmpeg';
  if (!process.env.FFMPEG && spawnSync(ffmpeg, ['-version']).error?.code === 'ENOENT') {
    return t.skip('Set FFMPEG to run the decoded video check');
  }
  function decode(version, filters) {
    const mp4 = path.join(root, 'assets', 'tolberts-storefront-pulse-' + version + '.mp4');
    return execFileSync(ffmpeg, ['-loglevel', 'error', '-i', mp4, '-vf', filters,
      '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], {maxBuffer: 12_000_000});
  }
  // Sample the resting frame at message size. Targets are sRGB region
  // averages of the approved daylight card, allowing for codec rounding.
  const day = decode('v3', 'trim=end_frame=1,scale=530:386:flags=lanczos');
  assert.equal(day.length, 530*386*3);
  for (const [name,x,y,w,h,target] of [
    ['sky', 179,16,59,24, [0,125,214]],
    ['wall', 162,72,82,55, [198,124,62]],
    ['unlit sign', 124,139,22,9, [206,99,64]],
    ['chili', 288,22,212,96, [172,117,68]]
  ]) {
    const sum = [0,0,0];
    for (let row=y; row<y+h; row++) {
      for (let col=x; col<x+w; col++) {
        for (let c=0; c<3; c++) sum[c] += day[(row*530+col)*3+c];
      }
    }
    const mean = sum.map(v => v/(w*h));
    assert.ok(mean.every((v,c) => Math.abs(v-target[c]) < 6), name + ' color changed: ' + mean);
  }
  // Compare every frame to the original close-up. Do not grade this panel.
  const crop = 'crop=390:262:402:222,scale=98:66:flags=area';
  const original = decode('v2', crop), current = decode('v3', crop);
  const size = 98*66*3;
  assert.equal(current.length, 228*size);
  assert.equal(original.length, current.length);
  for (let i=0; i<current.length; i+=size) {
    let total = 0;
    for (let j=i; j<i+size; j++) total += Math.abs(original[j] - current[j]);
    assert.ok(total/size < 1, 'Cherry Bomb panel changed at frame ' + i/size + ' by ' + total/size);
  }
});
