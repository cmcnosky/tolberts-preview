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

test('the shared action styles and touch feedback load once on every page', () => {
  for (const page of fs.readdirSync(root).filter(name => name.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    assert.equal(html.match(/href="green-actions\.css\b/g)?.length, 1, page);
    assert.equal(html.match(/src="green-actions\.js\b/g)?.length, 1, page);
  }
});

test('The Main Street light follows the original photo in each homepage layout using that photograph', () => {
  const asset = 'assets/main-street-daylight-aligned.webp';
  const overlay = 'assets/main-street-neon.svg';
  assert.match(fs.readFileSync(path.join(root,overlay),'utf8'), /viewBox="0 0 1277 1555"/);
  for (const page of ['index.html', 'home-editorial.html']) {
    const source = fs.readFileSync(path.join(root,page),'utf8');
    const photo = source.match(/<figure class="sign-print front-sign">([\s\S]*?)<\/figure>/)[1];
    assert.ok(photo.includes('src="' + asset + '"'));
    assert.match(photo, /class="sign-neon" viewBox="0 0 1277 1555" aria-hidden="true"/);
    assert.ok(photo.includes('href="' + overlay + '"'));
  }
  assert.ok(fs.readFileSync(path.join(root,'front-page.css'),'utf8').includes('img:not([src$="' + asset + '"]) + .sign-neon'));
});
