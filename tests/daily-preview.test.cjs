const test=require('node:test');
const assert=require('node:assert/strict');
const {choose,prepare}=require('../scripts/daily-bill.cjs');
const {zonedUtc}=require('../music-model.js');
const job=require('node:fs').readFileSync(require('node:path').join(__dirname,'../.github/workflows/daily-preview.yml'),'utf8');
const date='2027-01-02';
const early=zonedUtc(date,'6:00 am');
const late=zonedUtc(date,'2:00 pm');
const previous={name:'Yesterday',date:'2027-01-01',start:'7:00 pm',end:'9:00 pm'};
const owner={events:[previous],cancelledEvents:[]};
const opener={id:1,date,name:'Opener',start:'1:00 pm',end:'3:30 pm'};
const closer={id:2,date,name:'Closing band',start:'9:00 pm',end:'11:59 pm'};
const feed=[previous,closer,opener,{...closer,date:'2027-01-03'}];

test('6 and 14 in Grapevine through both time changes',()=>{
  assert.match(job,/cron: '0 6,14 \* \* \*'\s+timezone: 'America\/Chicago'/);
  for(const [day,offset] of [['2027-03-14',5],['2027-11-07',6]]){
    for(const [hour,expected] of [[6,opener],[14,closer]]){
      assert.equal(choose(feed.map(x=>x.date===date?{...x,date:day}:x),owner,Date.parse(day+'T'+(hour+offset)+':00:00Z')).name,expected.name);
    }
  }
  assert.equal(choose(feed,owner,early),opener);
  assert.equal(choose(feed,owner,late),closer);
  assert.equal(choose([closer],owner,Date.parse('2027-01-03T04:00:00Z')),closer);
  assert.equal(choose([closer],owner,Date.parse('2027-01-03T06:00:00Z')),null);
});
test('skip closed days, canceled events, yesterday and future bills',()=>{
  assert.equal(choose([],owner,early),null);
  assert.equal(choose([previous,feed[3]],owner,early),null);
  assert.equal(choose([...feed,{...opener,name:'Closed for New Year'}],owner,early),null);
  const removed={...owner,cancelledEvents:[{...closer,status:'Cancelled'}]};
  assert.equal(choose([closer],removed,late),null);
  assert.equal(choose([{...closer,name:'Show Canceled'}],owner,early),null);
  assert.equal(choose([closer],{events:[],cancelledEvents:[]},early),null);
  assert.throws(()=>choose(feed,{},late));
});
test('published corrections and reschedules win over the promoter',()=>{
  const corrected={...closer,id:'feed-2',name:'New band',start:'19:00',end:'21:00',status:'Scheduled'};
  assert.equal(choose(feed,{events:[corrected],cancelledEvents:[]},late).name,'New band');
  assert.equal(choose([closer],{events:[{...corrected,date:'2027-01-04'}],cancelledEvents:[]},early),null);
});
test('no usable photo keeps the date and showtime on the venue photo',async()=>{
  const bill=await prepare(null,{...closer,image:'https://invalid.example/photo.jpg'});
  assert.equal(bill.src,undefined);
  assert.equal(bill.time,'9 PM');
  assert.equal(bill.date,'Jan 2');
  assert.equal(bill.source,'dining room');
  assert.equal(await prepare(null,null),null);
});

test('backup is venue-specific, same-day and still subject to owner cancellations',()=>{
  const {fromGuide}=require('../scripts/daily-bill.cjs');
  const row={venueId:'tolberts',date,artist:'The Alternatives',time:'21:00',endTime:'00:00',verifiedAt:'2026-12-29'};
  const events=fromGuide({shows:[{...row,venueId:'another'},row]},early);
  assert.equal(events.length,1);
  assert.equal(choose(events,owner,early).name,'The Alternatives');
  assert.equal(choose(events,{...owner,cancelledEvents:[{date,name:row.artist,status:'Cancelled'}]},late),null);
  for (const change of [{date:'2027-01-01'},{venueId:'elsewhere'},{verifiedAt:'2025-01-01'},{time:'18:45'},{sourceStatus:'Times differ'}])
    assert.throws(()=>fromGuide({shows:[{...row,...change}]},early));
});
