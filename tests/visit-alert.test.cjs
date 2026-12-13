const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function notice(time){
  const label={},banner={querySelector:()=>label},end={dataset:{until:'2026-12-14T06:00:00-06:00'}};
  const document={documentElement:{classList:{toggle(){}}},addEventListener(){},querySelector:()=>banner,querySelectorAll:()=>[end]};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../christmas-2026.js'),'utf8'),{Date:{parse: Date.parse,now:()=>Date.parse(time)},Intl,document,window:{addEventListener(){}},clearTimeout(){},setTimeout(){}});
  return [banner.hidden,label.textContent,end.hidden];
}
test('Main Street parking alerts start and stop at Central time even in another browser time zone',()=>{
  assert.equal(notice('2026-12-11T11:59:59Z')[0],true);
  assert.equal(notice('2026-12-11T12:00:00Z')[0],false);
  assert.match(notice('2026-12-14T11:59:59Z')[1],/Monday, Dec 14/);
  assert.deepEqual(notice('2026-12-14T12:00:00Z'),[true,undefined,true]);
  assert.equal(notice('2026-12-18T11:59:59Z')[0],true);
  assert.match(notice('2026-12-18T12:00:00Z')[1],/Monday, Dec 28/);
  assert.equal(notice('2026-12-28T12:00:00Z')[0],true);
  assert.equal(notice('2027-01-07T10:05:00Z')[0],true);
});
