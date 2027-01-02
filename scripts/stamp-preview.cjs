// Keep the shared Pages destination stable. Change the media cache key only
// when a new day's assets or a correction has actually been published.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {bundle}=require('./daily-preview.cjs');
const review=require('./check-share-sync.cjs');
const root=path.join(__dirname,'..');
const {body,info}=bundle(process.argv[2]);
const stamp=info.date.replaceAll('-','')+'-'+createHash('sha256').update(body).digest('hex').slice(0,12);
const urls=/\/share\/(storefront-neon-v\d+)\.(jpg|mp4)(?:\?bill=[0-9]{8}-[a-f0-9]{12})?(?=")/g;
review.verify();
const files=fs.readdirSync(root).filter(f=>f.endsWith('.html')).concat('share/index.html');
for(const name of files){
  const file=path.join(root,name),s=fs.readFileSync(file,'utf8');
  const next=s.replace(urls,(old,version,ext)=>{
    if(version!==info.version)throw Error('Preview changed during build');
    return '/share/'+version+'.'+ext+'?bill='+stamp;
  });
  if(next!==s)fs.writeFileSync(file,next);
}
review.verify(true);
console.log('Preview release',stamp);
