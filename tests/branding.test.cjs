const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

test('the footer repeats the header’s linked Tolbert’s artwork and tagline', () => {
  for (const file of ['index.html', 'menu.html', 'music.html', 'home-editorial.html', 'home-classic.html', 'proposal.html']) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    const markIn = section => {
      const area = html.match(new RegExp('<' + section + '\\b[^>]*>([\\s\\S]*?)</' + section + '>'))?.[1];
      const link = area?.match(/<a\b(?=[^>]*\bhref="[^"]+")(?=[^>]*class="(?:brand|wordmark)")[^>]*>([\s\S]*?)<\/a>/);
      assert.ok(link, file + ' needs a linked mark in the ' + section);
      assert.match(link[1], /<img\b/, file);
      assert.match(link[1], /<span\b/, file);
      return link[1].replace(/\s+/g, ' ').trim();
    };
    assert.equal(markIn('footer'), markIn('header'), file);
  }
});

test('the shared action styles, touch feedback, and sign lighting load once on every page', () => {
  for (const page of fs.readdirSync(root).filter(name => name.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    assert.equal(html.match(/href="green-actions\.css\b/g)?.length, 1, page);
    assert.equal(html.match(/src="green-actions\.js\b/g)?.length, 1, page);
    assert.equal(html.match(/src="storefront-lights\.js\?v=\d+\.\d+"/g)?.length, 1, page);
  }
});

test('The Main Street light follows the original photo in each homepage layout using that photograph', () => {
  const asset = 'assets/main-street-daylight-aligned.webp';
  const overlay = 'assets/main-street-neon-crisp-v3.svg';
  assert.match(fs.readFileSync(path.join(root,overlay),'utf8'), /viewBox="0 0 1277 1555"/);
  for (const page of ['index.html', 'home-editorial.html']) {
    const source = fs.readFileSync(path.join(root,page),'utf8');
    const photo = source.match(/<figure class="sign-print front-sign">([\s\S]*?)<\/figure>/)[1];
    assert.ok(photo.includes('src="' + asset + '"'));
    assert.match(photo, /class="sign-neon" viewBox="0 0 1277 1555" aria-hidden="true"/);
    const light = photo.match(/<image href="([^"]+)"/)[1];
    assert.equal(light.split('?')[0], overlay.replace('.svg', '.webp'));
  }
  assert.ok(fs.readFileSync(path.join(root,'front-page.css'),'utf8').includes('img:not([src$="' + asset + '"]) + .sign-neon'));
});

test('Each photographed sign has its own light, region, and matching artwork dimensions', () => {
  const positions = [
    ['main-street', 0, 0, 1277, 1555],
    ['hanging-sign', 20, 748, 196, 116],
    ['window-sign', 388, 1230, 98, 100]
  ];
  for (const file of ['index.html', 'home-editorial.html']) {
    const html = fs.readFileSync(path.join(root,file),'utf8');
    const svg = html.match(/<svg class="sign-neon"[^>]*>([\s\S]*?)<\/svg>/)[1];
    const pairs = [...svg.matchAll(/<path class="sign-hit"[^>]*\/>\s*<image ([^>]+)\/>/g)];
    assert.equal(pairs.length, positions.length, file);
    for (const [i,[name,x,y,w,h]] of positions.entries()) {
      const attrs = Object.fromEntries([...pairs[i][1].matchAll(/(\w+)="([^"]+)"/g)].map(([,k,v]) => [k,v]));
      const [artFile, version] = attrs.href.split('?');
      const hot = file === 'index.html' && i > 0;
      const suffix = i === 0 ? '-neon-crisp-v3' : hot ? '-red-orange' : '-neon';
      assert.equal(artFile, 'assets/' + name + suffix + '.webp');
      if (!hot) assert.match(version, /^v=\d+\.\d+$/);
      assert.deepEqual([+(attrs.x || 0), +(attrs.y || 0), +attrs.width, +attrs.height], [x,y,w,h]);
      // The browser fades lossless transparent layers. Nested SVG blurs
      // corrupted Android Chrome's paint tiles during these transitions.
      const raster = fs.readFileSync(path.join(root, artFile));
      assert.equal(raster.toString('ascii', 8, 16), 'WEBPVP8L');
      const dimensions = raster.readUInt32LE(21);
      assert.deepEqual([(dimensions & 0x3fff) + 1, ((dimensions >> 14) & 0x3fff) + 1], [w, h]);
      assert.ok(dimensions & (1 << 28), 'the neon layer needs transparency');
      if (hot) continue; // Existing red-orange assets are raster-only.
      const art = fs.readFileSync(path.join(root, artFile.replace('.webp', '.svg')), 'utf8');
      assert.ok(art.includes('viewBox="' + [x,y,w,h].join(' ') + '"'));
    }
  }
});

test('each linked logo opts in to hands-free lighting except the direct ordering tile', () => {
  for (const page of fs.readdirSync(root).filter(name => name.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const marks = [...html.matchAll(/<a\b([^>]*)>\s*<img src="assets\/logo-white\.png"/g)];
    assert.ok(marks.length > 0, page);
    for (const [, attrs] of marks) {
      assert.equal(attrs.includes('data-neon-logo'), !attrs.includes('data-order-direct'), page);
    }
  }
});

test('guest pages keep ordering and navigation in the header without a floating second bar', () => {
  for (const name of ['index.html', 'home-editorial.html', 'home-classic.html', 'menu.html', 'music.html']) {
    const html = fs.readFileSync(path.join(root, name), 'utf8');
    assert.doesNotMatch(html, /class="mobile-bottom"/, name);
    const menu = html.match(/<nav id="mobile-nav"[^>]*>(.*?)<\/nav>/s)?.[1];
    assert.ok(menu, name);
    for (const target of ['music.html','menu.html','#visit']) assert.ok(menu.includes(target), name + ' ' + target);
    assert.match(html, /<header [^>]*>.*?class="[^"]*order-link" href="[^"]*#order-options"/s, name);
  }
});
