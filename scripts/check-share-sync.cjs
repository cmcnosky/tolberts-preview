// Regenerate after a site change. A review of unrelated page copy can use
// --review-copy, but it cannot bless a change to the card or its source art.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const assert = require('node:assert/strict');
const root = path.join(__dirname,'..');
const file = name => path.join(root,name);
const read = name => fs.readFileSync(file(name),'utf8');
const recordFile = file('scripts/share-release.json');
function digest(files) {
  const hash = createHash('sha256');
  for(const f of [...new Set(files)].sort()){
    hash.update(f+'\0').update(createHash('sha256').update(fs.readFileSync(file(f))).digest());
  }
  return hash.digest('hex');
}
function snapshot(){
  const card = read('scripts/main-share-card.html');
  const layers = s=>[...s.matchAll(/<image href="(?:\.\.\/)?(assets\/[^"]+\.webp"[^>]*)\/>/g)].map(m=>m[1]);
  const mural = s=>s.match(/<g class="franklin-mural">[\s\S]*?<\/g>\s*<!-- end mural -->/)?.[0].replaceAll('../','').replace(/\s+/g,' ');
  assert.ok(mural(card)?.includes('assets/franklin-oak-grapevine.webp'), 'Missing Franklin Street mural');
  const blade = s=>s.match(/<g class="blade-light">[\s\S]*?<\/g>/)?.[0].replaceAll('../','').replace(/\s+/g,' ');
  assert.ok(blade(card)?.includes('main-street-lamp-v8.svg'), 'Keep the dimmer inside the vertical sign fade');
  const artwork=layers(card);
  assert.equal(artwork.length,4);
  assert(artwork[3].startsWith('assets/street-names-v3.webp'));
  for(const name of ['index.html']){
    const html = read(name);
    const sign=html.match(/<figure class="sign-print front-sign">[\s\S]+?<\/figure>/)[0];
    assert.equal(mural(sign),mural(card),'Keep mural placement and lighting in sync');
    assert.equal(blade(sign),blade(card),'Lamp and neon must fade together on '+name);
    assert.deepEqual(layers(sign),artwork,'Preview lights and their positions must match '+name);
    for(const photo of sign.matchAll(/(?:data-)?src="(assets\/[^"]+\.webp)"/g)) {
      assert(card.includes('../'+photo[1]),'Missing storefront source in preview: '+photo[1]);
    }
  }
  const publicFiles=fs.readdirSync(root).filter(f=>/\.(html|css|js)$/.test(f));
  publicFiles.push('share/index.html');
  const version=read('index.html').match(/\/share\/(storefront-neon-v\d+)\.jpg/)[1];
  const inputs=['performers.js',...require('../performers.js').reviewedPhotos,'scripts/daily-bill.cjs','scripts/daily-preview.cjs','scripts/main-share-card.html','scripts/render-signs.cjs','scripts/render-neon-share.cjs',
    'street-names.css','storefront-lights.js','storefront-sun.js','front-page.css','green-actions.css','parlor-sign.css',
    ...[...card.matchAll(/\.\.\/(assets\/[^"?]+)\??[^"]*"/g)].map(m=>m[1]),
    ...artwork.map(a=>a.split('"')[0].replace(/\.webp$/,'.svg'))];
  const outputs=['day','twilight','night'].flatMap(p=>['jpg','mp4'].map(ext=>'assets/'+version+'/'+p+'.'+ext));
  return {version,site:digest(publicFiles),sources:digest(inputs),exports:digest(outputs)};
}
function record(current=snapshot()){
  fs.writeFileSync(recordFile,JSON.stringify(current,null,2)+'\n');
}
function verify(copyOnly=false){
  const expected=JSON.parse(fs.readFileSync(recordFile,'utf8'));
  const now=snapshot();
  const message='Update the link image and animation with the website. See AGENTS.md before releasing.';
  for(const key of ['version','sources','exports']) assert.equal(now[key],expected[key],message);
  if(copyOnly) record(now);
  else assert.equal(now.site,expected.site,'Website changed. Review the shared preview alongside it. See AGENTS.md.');
}
if(require.main===module) verify(process.argv.includes('--review-copy'));
module.exports={record,verify};
