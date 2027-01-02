const {test} = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync,execFileSync} = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const {version}=require('../scripts/share-release.json');
const dir=path.join(__dirname,'../assets',version);
const ffmpeg=process.env.FFMPEG||'ffmpeg';

test('public pages and shared artwork are reviewed together',()=>{
  require('../scripts/check-share-sync.cjs').verify();
});

for (const phase of ['day','twilight','night']) {
  test(phase+' preview has the advertised dimensions, fast-start video and no audio',()=>{
    const jpg=fs.readFileSync(path.join(dir,phase+'.jpg'));
    const start=jpg.indexOf(Buffer.from([255,192]));
    assert.ok(start>0);
    assert.deepEqual([jpg.readUInt16BE(start+7),jpg.readUInt16BE(start+5)],[1600,1164]);
    const video=fs.readFileSync(path.join(dir,phase+'.mp4'));
    assert.ok(video.includes('avc1') && !video.includes('soun'));
    assert.ok(video.indexOf('moov')>0 && video.indexOf('moov')<video.indexOf('mdat'));
  });

  test(phase+' shows orange tubes and an independent fade on each sign without tinting food or stage', t=>{
    if(spawnSync(ffmpeg,['-version']).error?.code==='ENOENT') return t.skip('Needs FFMPEG');
    const frames=execFileSync(ffmpeg,['-v','error','-i',path.join(dir,phase+'.mp4'),'-vf',
      "select='eq(n,0)+eq(n,24)+eq(n,37)+eq(n,60)+eq(n,239)'",'-fps_mode','passthrough',
      '-pix_fmt','rgb24','-f','rawvideo','-'],{maxBuffer:800*582*3*6});
    assert.equal(frames.length,5*800*582*3);
    const mean=(x,y,w,h,channel)=>[0,1,2,3,4].map(i=>{
      let sum=0;
      for(let u=x;u<x+w;u++) for(let v=y;v<y+h;v++) sum+=frames[((i*582+v)*800+u)*3+channel];
      return sum/(w*h);
    });
    // Check the actual light at the shade, separate from the surrounding neon.
    const lamp = mean(207,36,22,7,1);
    if (phase!=='day') {
      assert.ok(lamp[0]+20<lamp[2] && lamp[2]+20<lamp[3], 'lamp must dim during the vertical sign fade');
      assert.ok(Math.abs(lamp[4]-lamp[0])<5, 'lamp must return smoothly');
    }
    const blade=[188,50,30,266];
    const r=mean(...blade,0),g=mean(...blade,1),b=mean(...blade,2);
    assert.ok(r[0]>g[0]+95 && g[0]>b[0]+40 && b[0]<40,'warm orange lettering');
    assert.ok(b[0]+10<b[2] && b[2]+10<b[3],'light fades back to paint');
    assert.ok(Math.abs(r[0]-r[4])<3,'loop ends on the opening frame');
    for(const [name,box,channel,dip] of [
      ['green trim',[180,60,5,280],1,3],['projecting sign lettering',[25,246,36,12],0,1],
      ['window',[134,389,17,18],0,3],['order letters',[556,515,192,26],0,1],
      ['order border',[540,498,222,6],1,1]
    ]) {
      const values=mean(...box,channel);
      assert.ok(values[0]>values[dip]+30, name+' must visibly change');
    }
    // Sample the wordmark and the two exposed edges separately. The two
    // colors cancel each other when averaged across the entire sign.
    const mark = [25,246,36,12];
    assert.ok(mean(...mark,0)[0] > mean(...mark,1)[0]+80 && mean(...mark,1)[0] > mean(...mark,2)[0]+40, 'orange projecting wordmark');
    for (const edge of [[21,244,2,15],[21,262,40,2]]) {
      const green = mean(...edge,1);
      assert.ok(green[0]>mean(...edge,0)[0]+40 && green[0]>mean(...edge,2)[0]+80, 'green projecting sign border');
      assert.ok(green[0]>green[1]+60 && Math.abs(green[0]-green[4])<6, 'green border fades with the wordmark');
    }
    for(const box of [[430,20,300,170],[409,227,374,248]]) for(let c=0;c<3;c++){
      const values=mean(...box,c);
      assert.ok(Math.max(...values)-Math.min(...values)<1,'only the signs should pulse');
    }
  });
}

test('the orange faces follow all eight original painted letters, including their cutouts', t=>{
  if(spawnSync(ffmpeg,['-version']).error?.code==='ENOENT') return t.skip('Needs FFMPEG');
  function raster(name){
    return execFileSync(ffmpeg,['-v','error','-i',path.join(dir,'..',name),'-frames:v','1',
      '-pix_fmt','rgba','-f','rawvideo','-'],{maxBuffer:1277*1555*4+10});
  }
  const base=raster('main-street-daylight-aligned.webp');
  const light=raster('main-street-tubes-v7.webp');
  const rows=[[135,234],[244,344],[351,455],[463,563],[572,675],[683,785],[796,896],[905,1014]];
  for(const [idx,[top,bottom]] of rows.entries()){
    let paint=0,lit=0,both=0;
    for(let y=top;y<=bottom;y++) for(let x=583;x<693;x++){
      const i=4*(y*1277+x);
      // Separate the cream paint from the maroon backing and the orange face
      // from its translucent halo. Allow for antialiasing at the perimeter.
      const original=base[i]>194 && base[i+1]>149;
      const orange=light[i+3]>238 && light[i]>237 && light[i+1]>94;
      paint+=Number(original);
      lit+=Number(orange);
      both+=Number(original && orange);
    }
    assert.ok(both/paint>.965 && both/lit>.965,'Letter '+(idx+1)+' in TOLBERTS changed shape');
  }
  for(const [x,y] of [[638,293],[636,494],[638,531],[638,716]]){
    assert.ok(light[4*(y*1277+x)+3]<235,'The lit face must leave the original interior open');
  }
});

test('Franklin and Main use the same clock on the storefront and its animated preview',()=>{
  for (const file of ['index.html','scripts/main-share-card.html']){
    const html=fs.readFileSync(path.join(dir,'../..',file),'utf8');
    assert.match(html,/href="(?:\.\.\/)?street-names\.css\?v=\d+"/);
    assert.match(html,/street-names-v3\.webp" x="919" y="671" width="360" height="234" class="street-names"/);
    assert.doesNotMatch(html,/franklin-mural-v1|class="wall-corner"/);
    assert.match(html,/class="wall-yucca"[^>]+mask="url\(#lower-wall\)"/);
    assert.match(html,/class="wall-grain"[^>]+mask="url\(#vine-stucco\)"/);
    for (const view of ['oak-grapevine','west-detail','yucca-v1','paint-restoration-v1']) assert.ok(html.includes('franklin-'+view+'.webp'));
  }
  const css=fs.readFileSync(path.join(dir,'../../street-names.css'),'utf8');
  assert.match(css,/prefers-reduced-motion: no-preference[^}]+street-pulse 2\.5s ease-in-out infinite/);
});

for(const phase of ['day','twilight','night']){
  test(phase+' clip pulses both orange street names and green rims back to paint and back without a seam', t=>{
    if(spawnSync(ffmpeg,['-version']).error?.code==='ENOENT') return t.skip('Needs FFMPEG');
    const stride=800*582*3;
    const frames=execFileSync(ffmpeg,['-v','error','-i',path.join(dir,phase+'.mp4'),'-vf',
      "select='eq(n,0)+eq(n,10)+eq(n,20)+eq(n,40)+eq(n,239)'",'-fps_mode','passthrough',
      '-pix_fmt','rgb24','-f','rawvideo','-'],{maxBuffer:stride*6});
    assert.equal(frames.length,stride*5);
    for (const [name,x,y,w,h] of [
      ['Franklin',316,229,57,14], ['Main',333,256,19,13],
      ['Franklin rim',296,221,2,21], ['Main rim',322,261,2,13]
    ]){
      const mean=(frame,c)=>{
        let sum=0;
        for(let u=x;u<x+w;u++)for(let v=y;v<y+h;v++)sum+=frames[frame*stride+(v*800+u)*3+c];
        return sum/(w*h);
      };
      const green = name.endsWith('rim');
      const [lit,mid,dim,repeat,last]=[0,1,2,3,4].map(i=>mean(i,green?1:0));
      if (green) assert.ok(lit>mean(0,0)+40 && lit>mean(0,2)+80, name+' glows green');
      else assert.ok(lit>mean(0,1)+85 && mean(0,1)>mean(0,2)+30, name+' glows orange');
      assert.ok(lit>mid+20 && mid>dim+20,name+' visibly dims');
      assert.ok(Math.abs(lit-repeat)<9 && Math.abs(lit-last)<9,name+' pulse loops');
    }
  });

  test(phase+' yucca glows gently over five seconds without lighting the grapes', t=>{
    if(spawnSync(ffmpeg,['-version']).error?.code==='ENOENT') return t.skip('Needs FFMPEG');
    const stride=800*582*3;
    const frames=execFileSync(ffmpeg,['-v','error','-i',path.join(dir,phase+'.mp4'),'-vf',
      "select='eq(n,0)+eq(n,20)+eq(n,40)+eq(n,80)+eq(n,239)'",'-fps_mode','passthrough',
      '-pix_fmt','rgb24','-f','rawvideo','-'],{maxBuffer:stride*6});
    const greens=(x,y,w,h)=>[0,1,2,3,4].map(n=>{
      let sum=0;
      for(let u=x;u<x+w;u++)for(let v=y;v<y+h;v++)sum+=frames[n*stride+(v*800+u)*3+1];
      return sum/(w*h);
    });
    for(const area of [[289,348,41,61],[356,348,27,60]]){
      const [peak,mid,low,repeat,last]=greens(...area);
      assert.ok(peak-mid>2 && mid-low>2 && peak-low<23,'small rhythmic change across the leaves');
      assert.ok(Math.abs(peak-repeat)<3 && Math.abs(peak-last)<3,'smooth five-second loop');
    }
    const vine=greens(237,352,22,73);
    assert.ok(Math.max(...vine)-Math.min(...vine)<1.5,'vine stays still');
  });
}
