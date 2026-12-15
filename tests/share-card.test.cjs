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
  const name = 'tolberts-storefront-pulse-v2.mp4';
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
