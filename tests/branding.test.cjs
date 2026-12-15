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
