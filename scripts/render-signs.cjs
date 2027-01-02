// Render the sign lighting in isolation. All photos and unlit colors stay intact.
const {chromium} = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const os = require('node:os');
async function renderSigns(browser) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'tolberts-neon-'));
  const page = await browser.newPage();
  try {
    for (const name of ['main-street-tubes-v7','hanging-sign-tubes-v7','window-sign-tubes-v7','street-names-v1']) {
      const base = path.join(__dirname,'../assets',name);
      const svg = fs.readFileSync(base+'.svg','utf8');
      const [,w,h] = svg.match(/width="(\d+)" height="(\d+)"/);
      await page.setViewportSize({width:Number(w),height:Number(h)});
      await page.setContent('<style>body{margin:0}svg{display:block}</style>'+svg);
      const png=path.join(dir,name+'.png');
      await page.screenshot({path:png,omitBackground:true});
      execFileSync('cwebp',['-quiet','-lossless','-exact','-m','6',png,'-o',base+'.webp']);
    }
  } finally {
    fs.rmSync(dir,{recursive:true,force:true});
    await page.close();
  }
}
if(require.main===module) chromium.launch().then(async b=>{
  try { await renderSigns(b); } finally { await b.close(); }
});
module.exports=renderSigns;
