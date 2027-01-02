const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const bill = fs.readFileSync(path.join(root,'index.html'),'utf8').match(/storefront-neon-v17\.jpg(\?bill=\d{8}-[a-f0-9]{12})"/)?.[1];
assert.ok(bill,'Keep a dated media URL on all Pages links');
const version = 'main-street-20261215-order';

test('public link cards use a route-appropriate poster and retain GitHub Pages destinations', () => {
  const host = fs.readFileSync(path.join(root, 'shared-api.js'), 'utf8').match(/const base = '([^']+)'/)[1];
  for (const name of fs.readdirSync(root).filter(x => x.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(root, name), 'utf8');
    function meta(key) {
      const tags = [...html.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]*)"/g)].filter(t => t[1] === key);
      assert.equal(tags.length, 1, name + ' ' + key);
      return tags[0][2];
    }
    assert.ok(meta('og:url').startsWith('https://cmcnosky.github.io/tolberts-preview/'), name);
    assert.equal(meta('og:image'), host + '/api/v1/share/' + 'storefront-neon-v17' + '.jpg' + bill, name);
    assert.equal(meta('twitter:image'), meta('og:image'), name);
    assert.equal(meta('og:image:alt'), meta('twitter:image:alt'), name);
    assert.match(meta('og:image:alt'), /live music at Tolbert’s/);
    assert.equal(meta('og:image:type'), 'image/jpeg');
    assert.deepEqual([meta('og:image:width'), meta('og:image:height')], ['1600','1164']);
  }
});

test('the legacy fallback for every exposure is a separate full-size JPEG', () => {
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

test('the main and share previews advertise one direct timed MP4; subpages remain image-only', () => {
  const pages = fs.readdirSync(root).filter(file => file.endsWith('.html'));
  for (const page of [...pages, 'share/index.html']) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const head = html.split('</head>')[0];
    const isMotion = page === 'index.html' || page === 'share/index.html';
    if (isMotion) {
      const host = fs.readFileSync(path.join(root, 'shared-api.js'), 'utf8').match(/const base = '([^']+)'/)[1];
      const meta = key => {
        const tags = [...head.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)"/g)].filter(t => t[1] === key);
        assert.equal(tags.length, 1, page + ' ' + key);
        return tags[0][2];
      };
      for (const key of ['og:video','og:video:url','og:video:secure_url','twitter:player:stream']) {
        assert.equal(meta(key), host + '/api/v1/share/storefront-neon-v17.mp4' + bill, key);
      }
      assert.deepEqual([meta('og:video:type'),meta('og:video:width'),meta('og:video:height')], ['video/mp4','800','582']);
      assert.equal(meta('twitter:player:stream:content_type'), 'video/mp4');
    } else {
      assert.doesNotMatch(head, /(?:og:video|twitter:player|video_src|video\/mp4|\.mp4\b)/i, page);
    }
    assert.match(head, /<meta name="twitter:card" content="summary_large_image"/, page);
    const dest = head.match(/<meta property="og:url" content="([^"]+)"/)?.[1];
    assert.ok(dest?.startsWith('https://cmcnosky.github.io/tolberts-preview/'), page);
    assert.match(new URL(dest).pathname, /(?:\/|\.html)$/, page);
  }
});

test('the standalone animation remains a silent, playable asset', () => {
  // The public backend also checks each exact live variant byte-for-byte.
  const name = 'tolberts-neon-cherry-bomb-close-up.mp4';
  const video = fs.readFileSync(path.join(root, 'assets', name));
  assert.equal(video.toString('ascii', 4, 8), 'ftyp');
  assert.ok(video.includes('avc1'));
  assert.ok(!video.includes('soun'));
  assert.ok(video.indexOf('moov') < video.indexOf('mdat'));
});

test('archived v4 retains its daylight color and Cherry Bomb framing', t => {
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
  const day = decode('v4', 'trim=end_frame=1,scale=530:386:flags=lanczos');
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
  const original = decode('v3', crop), current = decode('v4', crop);
  const size = 98*66*3;
  assert.equal(current.length, 240*size);
  assert.equal(original.length, 228*size);
  for (let i=0; i<current.length; i+=size) {
    let total = 0;
    const ref = Math.min(i, original.length-size);
    for (let j=0; j<size; j++) total += Math.abs(original[ref+j] - current[i+j]);
    assert.ok(total/size < 1, 'Cherry Bomb panel changed at frame ' + i/size + ' by ' + total/size);
  }

  // Read the lettering and top edge separately so a pulsing border alone fails.
  function samples(crop, channel) {
    const pixels = decode('v4', 'crop=' + crop + ',scale=64:8:flags=area');
    const stride = 64*8*3;
    return Array.from({length:240}, (_, frame) => {
      let total = 0;
      for (let i=channel; i<stride; i+=3) total += pixels[frame*stride+i];
      return total / (64*8);
    });
  }
  const letters = samples('192:24:554:518', 0);
  const rim = samples('222:6:540:498', 1);
  for (const series of [letters, rim]) {
    for (let i=0; i<240; i+=48) {
      assert.ok(series[i] > series[i+24]+20, 'Expected a visible pulse at frame ' + i);
      for (const mid of [i+12, i+36]) {
        assert.ok(series[i]>series[mid] && series[mid]>series[i+24], 'Expected a smooth fade');
      }
    }
    assert.ok(Math.abs(series[239]-series[0]) < 3, 'First and last frames should match');
  }
});

test('the Messages link preserves the original homepage artwork and destination', () => {
  const share = fs.readFileSync(path.join(root, 'share/index.html'), 'utf8');
  const main = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const og = html => new Map([...html.matchAll(/<meta property="og:([^"]+)" content="([^"]+)"/g)]
    .map(([,key,value]) => [key,value]));
  const card = og(share), home = og(main);
  assert.equal(card.get('url'), home.get('url') + 'share/');
  assert.ok(share.includes('<link rel="canonical" href="' + home.get('url') + '">'));
  for (const key of ['title','description','image','image:alt','image:width','image:height','image:type']) {
    assert.ok(card.has(key), key);
    assert.equal(card.get(key), home.get(key), key);
  }
  const twitterTags = html => html.match(/<meta name="twitter:[^"]+" content="[^"]+">/g);
  assert.deepEqual(twitterTags(share).sort(), twitterTags(main).sort());
  assert.equal(share.match(/property="og:image"/g).length, 1);
  assert.match(share, /<a href="\.\.\/">Open Tolbert/);
  assert.ok(share.includes("location.replace('../' + location.search + location.hash)"));
});
