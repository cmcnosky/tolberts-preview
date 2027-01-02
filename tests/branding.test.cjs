const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
// Former homepage addresses. Each one only sends visitors to index.html.
const forwards = ['compare-homepages.html', 'home-classic.html', 'home-editorial.html'];
const sitePages = () => fs.readdirSync(root).filter(name => name.endsWith('.html') && !forwards.includes(name));

test('former homepage addresses only send visitors to the one homepage', () => {
  for (const file of forwards) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(html, /new URL\("\.\/", location\.href\)/, file);
    assert.match(html, /location\.replace\(destination\.href\)/, file);
    assert.match(html, /<noscript><meta http-equiv="refresh" content="0; url=\.\/"><\/noscript>/, file);
    assert.match(html, /<link rel="canonical" href="https:\/\/cmcnosky\.github\.io\/tolberts-preview\/">/, file);
    assert.match(html, /<meta name="robots" content="noindex,nofollow">/, file);
    assert.doesNotMatch(html, /<link rel="stylesheet"|<header|<main/, file);
  }
});

test('the footer repeats the header’s linked Tolbert’s artwork and tagline', () => {
  for (const file of ['index.html', 'menu.html', 'music.html', 'proposal.html']) {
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
  for (const page of sitePages()) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    assert.equal(html.match(/href="green-actions\.css\b/g)?.length, 1, page);
    assert.equal(html.match(/src="green-actions\.js\b/g)?.length, 1, page);
    assert.equal(html.match(/src="storefront-lights\.js\?v=\d+\.\d+"/g)?.length, 1, page);
  }
});

test('The Main Street light follows the original photo in each homepage layout using that photograph', () => {
  const asset = 'assets/main-street-daylight-aligned.webp';
  const overlay = 'assets/main-street-tubes-v7.webp';
  for (const page of ['index.html']) {
    const source = fs.readFileSync(path.join(root,page),'utf8');
    const photo = source.match(/<figure class="sign-print front-sign">([\s\S]*?)<\/figure>/)[1];
    assert.ok(photo.includes('src="' + asset + '"'));
    assert.match(photo, /class="sign-neon" viewBox="0 0 1277 1555" aria-hidden="true"/);
    const light = photo.match(/<image href="([^"]+\.webp)"/)[1];
    assert.equal(light.split('?')[0], overlay);
  }
  assert.ok(fs.readFileSync(path.join(root,'front-page.css'),'utf8').includes('img:not([src$="' + asset + '"]) + .sign-neon'));
});

test('Each photographed sign has its own light, region, and matching artwork dimensions', () => {
  const positions = [
    ['main-street', 0, 0, 1277, 1555],
    ['hanging-sign', 20, 748, 196, 116],
    ['window-sign', 388, 1230, 98, 100]
  ];
  for (const file of ['index.html']) {
    const html = fs.readFileSync(path.join(root,file),'utf8');
    const svg = html.match(/<svg class="sign-neon"[^>]*>([\s\S]*?)<\/svg>/)[1];
    const pairs = [...svg.replace(/<g class="blade-light">\s*<image [^>]*\/>/, "").matchAll(/<path class="sign-hit"[^>]*\/>\s*<image ([^>]+)\/>/g)];
    assert.equal(pairs.length, positions.length, file);
    for (const [i,[name,x,y,w,h]] of positions.entries()) {
      const attrs = Object.fromEntries([...pairs[i][1].matchAll(/(\w+)="([^"]+)"/g)].map(([,k,v]) => [k,v]));
      const artFile = attrs.href;
      assert.equal(artFile, 'assets/' + name + (name === 'hanging-sign' ? '-tubes-v8.webp' : '-tubes-v7.webp'));
      assert.equal(attrs.filter, undefined, 'Do not blur the finished lighting twice');
      assert.deepEqual([+(attrs.x || 0), +(attrs.y || 0), +attrs.width, +attrs.height], [x,y,w,h]);
      // The browser fades lossless transparent layers. Nested SVG blurs
      // corrupted Android Chrome's paint tiles during these transitions.
      const raster = fs.readFileSync(path.join(root, artFile));
      assert.equal(raster.toString('ascii', 8, 16), 'WEBPVP8L');
      const dimensions = raster.readUInt32LE(21);
      assert.deepEqual([(dimensions & 0x3fff) + 1, ((dimensions >> 14) & 0x3fff) + 1], [w, h]);
      assert.ok(dimensions & (1 << 28), 'the neon layer needs transparency');
      const art = fs.readFileSync(path.join(root, artFile.replace('.webp', '.svg')), 'utf8');
      assert.ok(art.includes('viewBox="' + [x,y,w,h].join(' ') + '"'));
    }
  }
});

test('each linked logo opts in to hands-free lighting except the direct ordering tile', () => {
  for (const page of sitePages()) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const marks = [...html.matchAll(/<a\b([^>]*)>\s*<img src="assets\/logo-white\.png"/g)];
    assert.ok(marks.length > 0, page);
    for (const [, attrs] of marks) {
      assert.equal(attrs.includes('data-neon-logo'), !attrs.includes('data-order-direct'), page);
    }
  }
});

test('guest pages keep ordering and navigation in the header without a floating second bar', () => {
  for (const name of ['index.html', 'menu.html', 'music.html']) {
    const html = fs.readFileSync(path.join(root, name), 'utf8');
    assert.doesNotMatch(html, /class="mobile-bottom"/, name);
    const menu = html.match(/<nav id="mobile-nav"[^>]*>(.*?)<\/nav>/s)?.[1];
    assert.ok(menu, name);
    for (const target of ['music.html','menu.html','#visit']) assert.ok(menu.includes(target), name + ' ' + target);
    assert.match(html, /<header [^>]*>.*?class="[^"]*order-link" href="[^"]*#order-options"/s, name);
  }
});

test('the After Dark panorama uses the hanging sign tube shapes and preserves the stage lettering', () => {
  const markup = ['index.html'].map(file =>
    fs.readFileSync(path.join(root,file),'utf8').match(/<figure class="tol-night__spread">[\s\S]*?<\/figure>/)[0]
  );
  assert.match(markup[0], /class="tol-night__scene">\s*<img class="tol-night__main" src="assets\/tolberts-after-dark-panorama.webp"[^>]+>\s*<span class="tol-night__sign" aria-hidden="true">/);
  assert.doesNotMatch(markup[0], /yellow|amber-wordmark/);
  const sign = markup[0].match(/<img src="([^"]+\.svg)" alt="" width="(\d+)" height="(\d+)"/);
  const artwork = fs.readFileSync(path.join(root,sign[1]),'utf8');
  assert.ok(artwork.includes('width="'+sign[2]+'" height="'+sign[3]+'"'));
  const tubes = text => text.match(/<g id="tubes">[\s\S]*?<\/g>/)[0];
  const exterior = fs.readFileSync(path.join(root,'assets/hanging-sign-tubes-v8.svg'),'utf8');
  assert.equal(tubes(artwork),tubes(exterior));
  const css = fs.readFileSync(path.join(root,'after-dark.css'),'utf8');
  const motion = css.match(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/)[0];
  for (const name of ['wall-neon','stage-tubes','stage-halo']) {
    assert.ok(motion.includes('animation: '+name));
    assert.ok(css.includes('@keyframes '+name));
  }
});
