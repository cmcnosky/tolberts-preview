const test = require('node:test');
const assert = require('node:assert/strict');
const {build,concerts,matchPress,matchGuide}=require('../scripts/show-links.cjs');
const {render,showLinks}=require('../performers.js');
const show={name:'Example & Co.',date:'2027-07-03',time:'21:00'};
const grl={artist:show.name,venueId:'tolberts',id:'published-id',date:show.date,time:show.time,verifiedAt:'2027-07-01'};
const event={'@type':'MusicEvent',eventStatus:'https://schema.org/EventScheduled',name:show.name,
  startDate:'2027-07-04T02:00:00Z',location:{name:"Tolbert's Restaurant & Chili Parlor",
    address:{addressLocality:'Grapevine',streetAddress:'423 S Main St',addressRegion:'TX'}}};
const path='/events/real-slug-2027-07-03-tolbert-s-restaurant-chili-parlor';
const html=data=>'<script type="application/ld+json">'+JSON.stringify(data)+'</script>';
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');

test('future shows get only the published guide id and confirmed event URL, in Grapevine time',async()=>{
  const rows=await build(async url=>{
    if(url.includes('/calendar/'))return html([event]);
    if(url.endsWith('catalog.json'))return JSON.stringify({shows:[grl]});
    if(url.includes('/venues/'))return '<a href="'+path+'">Show</a>';
    assert.equal(url,'https://fortworthlivemusic.com'+path+'/');
    return html({...event,url});
  },show.date);
  assert.deepEqual(rows,[{...show,grl:'published-id',local:path.split('/').pop()}]);
  const links=showLinks(show,rows);
  assert.equal(links.length,2);
  assert.equal(links[0][1],'https://cmcnosky.github.io/grapevine-rocks-live/#show/published-id');
  assert.equal(links[1][1],'https://fortworthlivemusic.com'+path+'/');
  assert.equal(concerts(html({...event,startDate:'2027-01-03T03:00:00Z'}))[0].time,'21:00');
});

test('reject a moved gig, different billing, wrong venue, cancellations and ambiguous matches',()=>{
  for(const change of [{date:'2027-07-04'},{time:'21:30'},{name:'Tribute to Example & Co.'}]) {
    const moved={...show,...change};
    assert.equal(matchPress(show,moved),false);
    assert.deepEqual(showLinks(moved,[{...show,grl:'abc'}]),[]);
    assert.equal(matchGuide(moved,[grl]),undefined);
  }
  for(const change of [{venueId:'third-rail'},{sourceStatus:'Cancelled'},{id:'../../unknown'},{verifiedAt:null}]){
    assert.equal(matchGuide(show,[{...grl,...change}]),undefined);
  }
  for(const change of [{eventStatus:'https://schema.org/EventPostponed'},{location:{}},{startDate:'2027-07-03T21:00'}]){
    assert.deepEqual(concerts(html({...event,...change})),[]);
  }
  assert.equal(matchGuide(show,[grl,grl]),undefined);
  assert.deepEqual(showLinks(show,[{...show,grl:'a#b',local:'https://other.invalid'}]),[]);
  assert.deepEqual(showLinks(show,[{...show,grl:'abc'},{...show,grl:'def'}]),[]);
  assert.deepEqual(showLinks(show,[]),[]);
});

test('a repeated booking never reuses a dated link. Profiles and duplicate tracking URLs stay separate',()=>{
  const set={name:'Zuriel Merek',date:'2027-01-04',time:'19:00'};
  const listings=showLinks(set,[]);
  assert.equal(listings.length,2);
  const links=render(set.name,'https://zurielmerek.com/tour/?utm_source=site',escape,{listings});
  assert.equal(links.match(/zurielmerek.com\/tour/g).length,1);
  assert.equal(links.match(/music.apple.com/g).length,1);
  assert.match(links,/show-references/);
  assert.match(links,/data-platform="Instagram"/);
  assert.deepEqual(showLinks({...set,date:'2027-02-04'},[]),[]);
  assert.doesNotMatch(render('Unknown','https://example.org/',escape,{reserved:['https://example.org']}),/href=/);
  assert.doesNotMatch(render('Unknown','javascript:bad()',escape),/href=/);
  assert.equal(showLinks({name:'Jerry Don Branch',date:'2027-01-10',time:'19:15'},[]).length,0);
});

test('one failed provider cannot erase the other matches or carry old links to moved shows',async()=>{
  const previous = [{...show, local:path.split('/').pop()}];
  const get=async url=>{
    if(url.includes('/calendar/'))return html([event]);
    if(url.endsWith('catalog.json'))return JSON.stringify({shows:[grl]});
    throw Error('simulated outage');
  };
  assert.deepEqual(await build(get,show.date,previous),[{...previous[0],grl:grl.id}]);
  const changed=await build(get,show.date,[{...previous[0],time:'20:00'}]);
  assert.equal(changed[0].local,undefined);
  assert.equal(changed[0].grl,grl.id);
});
