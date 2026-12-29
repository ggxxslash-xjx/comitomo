import {test} from 'node:test';
import assert from 'node:assert/strict';
import {exportBackup,importBackup,mergeBackup} from '../web/backup.js';
import {readZip,writeZip} from '../web/zip.js';

const coverBytes=Uint8Array.from([255,216,255,224,0,0]);
const cover=new Blob([coverBytes],{type:'image/jpeg'});
const goods={id:'quick-good',name:'新刊セット',kind:'set',qty:2,bought:1,price:1000,paid:980,stock:'sold',memo:'sample bag'};
const circle={id:'quick-circle',name:'Fixture Circle 01',booth:'ア-48a',hall:'东2',day:1,priority:'must',priorityEdited:true,products:[goods]};
const source={
  C109:{token:'private-team-token',memberId:'member',snapshot:{members:[{name:'another member'}]},day:1,local:{
    name:'Alex',circles:[circle,{...circle,id:'shared-circle',name:'Fixture Circle 16',shared:true,
      products:[{...goods,id:'shared-good',qty:3,bought:0,paid:null,shared:true}]}],
    activeDays:[1,3],tickets:{1:'early'},claims:{'member:shared-good':{qty:2,paid:802},'other:their-good':{qty:1,paid:44}},
    outings:{reservation:{'quick-circle':{item:'取り置き',deadline:'12:00',credential:'only on this device'}},
      later:{item1:{item:'通販',url:'https://example.test/list',done:true}}},
    catalogColors:{red:'must'},notices:[],checks:{'member:shared-good':true}
  }},
  C108:{day:1,local:{circles:[{...circle,id:'legacy-circle',products:[],hall:'南1'}]}}
};

test('backs up all editions, local artwork, exact purchase receipts and reminders without credentials',async()=>{
  const zip=await exportBackup(source,new Map([
    ['circle:quick-circle',cover],['menu:quick-circle',cover],['product:quick-good',cover],['circle:other-owned-circle',cover]
  ]));
  assert.equal(zip.type,'application/zip');
  const contents=await readZip(zip);
  assert.deepEqual([...contents.keys()],['comitomo-backup.json','artwork/circle/quick-circle.jpg','artwork/menu/quick-circle.jpg','artwork/product/quick-good.jpg']);
  const manifest=new TextDecoder().decode(contents.get('comitomo-backup.json'));
  assert.doesNotMatch(manifest,/private-team-token|another member|other:their-good|member:shared-good/);
  const backup=await importBackup(zip);
  const local=backup.editions.C109.local;
  assert.deepEqual(Object.keys(backup.editions),['C109','C108']);
  assert.equal(local.circles[0].priority,'must');
  assert.deepEqual([local.circles[0].products[0].bought,local.circles[0].products[0].paid],[1,980]);
  assert.deepEqual([local.circles[1].shared,local.circles[1].products[0].shared,local.circles[1].products[0].bought,local.circles[1].products[0].paid],
    [false,false,2,802]);
  assert.equal(local.outings.reservation['quick-circle'].credential,'only on this device');
  assert.deepEqual(local.claims,{});
  assert.equal(backup.artwork.get('menu:quick-circle').size,coverBytes.length);
  assert.deepEqual(backup.artwork.get('product:quick-good').size,coverBytes.length);
});

test('merges missing entries with the current device state and leaves cloud permissions and conflicts intact',async()=>{
  const {editions:{C109:incoming}}=await importBackup(await exportBackup(source,new Map()));
  const current={token:'current-session',day:2,local:{
    name:'Current alias',circles:[{...circle,shared:true,products:[{...goods,qty:6}]}],
    claims:{'current:abc':{qty:1}},outings:{gift:{'quick-circle':{item:'手紙'}}}
  }};
  const merged=mergeBackup(current,incoming);
  assert.equal(merged.token,'current-session');
  assert.equal(merged.local.circles[0].shared,true);
  assert.equal(merged.local.circles[0].products[0].qty,6);
  assert.equal(merged.local.circles[1].shared,false);
  assert.deepEqual(merged.local.claims,current.local.claims);
  assert.equal(merged.local.outings.gift['quick-circle'].item,'手紙');
  assert.equal(merged.local.outings.reservation['quick-circle'].item,'取り置き');
  assert.equal(merged.day,2);
  assert.deepEqual(mergeBackup(merged,incoming),merged);
});

test('rejects corrupt ZIP archives, unrelated files and unsafe paths',async()=>{
  await assert.rejects(()=>writeZip(new Map([['../unsafe.txt','x']])),/ZIP/);
  const clean=await exportBackup(source,new Map([['circle:quick-circle',cover]]));
  const contents=await clean.arrayBuffer();
  const bytes=new Uint8Array(contents);
  bytes[70]^=1;
  await assert.rejects(()=>importBackup(new Blob([bytes])),/ZIP/);
  const unknown=await writeZip(new Map([['differently-formatted.txt','hello']]));
  await assert.rejects(()=>importBackup(unknown),/コミとも/);
  const files=await readZip(clean);
  files.set('artwork/circle/other-owners-circle.jpg',cover);
  await assert.rejects(async()=>importBackup(await writeZip(files)),/コミとも/);
});

test('retains additional menu pages in order and recovers same-post pages from legacy crops',async()=>{
  const first='https://pbs.twimg.com/media/first.png',next='https://pbs.twimg.com/media/second.jpg';
  const post='https://x.com/i/web/status/1234567',prior='https://x.com/i/web/status/1234566';
  const sample=(id,url,source)=>({...goods,id,source,art:{url,width:500,height:700,box:[0,0,200,400]}});
  const products=[sample('a',first,post),sample('b',next,post),sample('c',next,post),sample('d','https://pbs.twimg.com/media/old.jpg',prior)];
  for (const menuArt of [{url:first},{url:first,pages:[next,next,'https://example.test/invalid.png']}]) {
    const event={day:1,local:{circles:[{...circle,menuArt,menuSource:post,products}]}};
    const images=new Map(['menu','menu_second','menu_old'].map(k=>[k+':'+circle.id,cover]));
    const restored=await importBackup(await exportBackup({C109:event},images));
    assert.deepEqual(restored.editions.C109.local.circles[0].menuArt,{url:first,pages:[next]});
    assert.deepEqual([...restored.artwork.keys()],['menu:'+circle.id,'menu_second:'+circle.id]);
  }
});

test('restores attendance by edition, fills blanks by default and never changes a connected plan',async()=>{
  const fixture=structuredClone(source);
  fixture.C109.local.starts={1:'西1',2:'东7',4:'西2'};
  fixture.C109.local.tickets={1:'early',2:'am',3:'unknown'};
  fixture.C108.local.activeDays=[2,3];
  const {editions}=await importBackup(await exportBackup(fixture,new Map()));
  const incoming=editions.C109;
  assert.deepEqual(editions.C108.local.activeDays,[2]);
  assert.deepEqual(incoming.local.starts,{1:'西1',2:'东7'});
  const local={activeDays:[1,2],tickets:{1:'pm',2:''},starts:{1:'东1',3:'西1'},circles:[]};
  const fill=mergeBackup({local},incoming).local;
  assert.deepEqual(fill.activeDays,[1,2]);
  assert.deepEqual(fill.tickets,{1:'pm',2:'am'});
  assert.deepEqual(fill.starts,{1:'东1',2:'东7',3:'西1'});
  const replace=mergeBackup({local},incoming,{replacePlan:true}).local;
  assert.deepEqual(replace.activeDays,[1,3]);
  assert.deepEqual(replace.tickets,{1:'early',2:'am'});
  assert.deepEqual(replace.starts,{1:'西1',2:'东7'});
  const connected=mergeBackup({token:'mock',local},incoming,{replacePlan:true}).local;
  for (const field of ['activeDays','starts','tickets']) assert.deepEqual(connected[field],local[field]);
});

test('group record includes only personal demand, confirmed tasks and purchases, without membership capabilities',async()=>{
  const state=structuredClone(source.C109);
  const peer={id:'peer-id',name:'hidden-peer',claims:{'member:shared-good':{qty:1,part:true}},circles:[
    {...state.local.circles[1],id:'peer-circle',products:[{...goods,id:'peer-good',qty:4},{...goods,id:'peer-private',name:'unrelated request'}]}]};
  state.snapshot={myId:'member',team:{event:'C109',name:'Sample group',invite:'private-invite'},
    members:[{id:'member',role:'owner'},peer],payments:[{name:'private-transfer'}]};
  state.local.claims['peer-id:peer-good']={qty:1};
  const {buildBoard,purchaseTaskKey}=await import('../web/core.js');
  const group=buildBoard(state.local,state.snapshot.members,'member',1).groups.find(g=>g.shared);
  const roundTrip=async()=>importBackup(await exportBackup({C109:state},new Map()));
  const first=(await roundTrip()).editions.C109.local.groupArchive;
  assert.equal(first.items[0].remaining,0);
  assert.equal(first.items[0].assigned,false);
  state.snapshot.tasks=[{day:1,key:purchaseTaskKey(group,group.products[0]),buyer:'member'}];
  const zip=await exportBackup({C109:state},new Map());
  const manifest=new TextDecoder().decode((await readZip(zip)).get('comitomo-backup.json'));
  assert.doesNotMatch(manifest,/hidden-peer|private-invite|private-team-token|peer-id|unrelated request|private-transfer|peer-good|member:shared-good/);
  const restored=await importBackup(zip);
  const data=restored.editions.C109,record=data.local.groupArchive;
  assert.deepEqual([record.name,record.owner,record.members,record.shared],['Sample group',true,2,1]);
  assert.deepEqual(record.items,[{day:1,circle:'Fixture Circle 16',item:goods.name,wanted:3,bought:3,helped:1,remaining:3,assigned:true}]);
  assert.equal(data.token,undefined);
  assert.ok(data.local.circles.every(c=>!c.shared));
  assert.deepEqual(data.local.claims,{});
  const again=await importBackup(await exportBackup(restored.editions,new Map()));
  assert.deepEqual(again.editions.C109.local.groupArchive,record);
  for (const input of [restored.editions,{C109:state}]) {
    const noGroup=await importBackup(await exportBackup(input,new Map(),{includeGroup:false}));
    assert.equal(noGroup.editions.C109.local.groupArchive,undefined);
  }
  state.snapshot.myId='someone-else';
  assert.equal((await roundTrip()).editions.C109.local.groupArchive.members,0);
});

test('old ZIP files and untrusted archive fields cannot restore credentials or live permissions',async()=>{
  const files=await readZip(await exportBackup(source,new Map(),{includeGroup:false}));
  const key='comitomo-backup.json';
  const data=JSON.parse(new TextDecoder().decode(files.get(key)));
  const incoming=data.editions.C109;
  incoming.token='bad';
  incoming.local.groupArchive={at:5,token:'bad',items:[{day:1,circle:'circle',item:'card',qty:8,buyer:'bad',wanted:1,bought:3}]};
  incoming.local.circles[0].shared=true;
  files.set(key,new TextEncoder().encode(JSON.stringify(data)));
  const result=(await importBackup(await writeZip(files))).editions;
  assert.equal(result.C108.local.groupArchive,undefined);
  assert.doesNotMatch(JSON.stringify(result),/bad/);
  assert.equal(result.C109.local.circles[0].shared,false);
  assert.equal(result.C109.local.groupArchive.items[0].bought,1);
  const current={local:{circles:[],groupArchive:{at:9}}};
  assert.equal(mergeBackup(current,result.C109).local.groupArchive.at,9);
});

test('large ZIP round trip with over 5000 images, a 5 MiB+ list and 100 MiB+ of artwork',async()=>{
  const products=Array.from({length:5001},(_,i)=>({...goods,id:'p'+i,memo:'絵'.repeat(400)}));
  const pictures=new Map(products.map(p=>['product:'+p.id,cover]));
  const sheet=new Blob([cover,new Uint8Array(21*1024*1024)],{type:'image/jpeg'});
  for (let i=0;i<5;i++) pictures.set('product:p'+i,sheet);
  const backup=await exportBackup({C109:{local:{circles:[{...circle,products}]}}},pictures);
  assert.ok(backup.size>100*1024*1024);
  backup.arrayBuffer=()=>assert.fail('must not read the whole archive into memory');
  const result=await importBackup(backup);
  assert.equal(result.artwork.size,5001);
  assert.equal(result.artwork.get('product:p4').size,sheet.size);
  assert.equal(result.artwork.get('product:p5000').type,'image/jpeg');
  assert.equal(result.editions.C109.local.circles[0].products.at(-1).memo,products.at(-1).memo);
});

test('ZIP keeps mixed prices and actual contents on personal copies without copying other requests',async()=>{
  const state=structuredClone(source);
  const lots=[{qty:1,paid:1200},{qty:1,paid:400,partialSet:true,actualItems:'Book only'}];
  const claims=state.C109.local.claims;
  claims['member:shared-good']={qty:2,paid:null,lots};
  claims['other:their-good']={qty:1,paid:100,partialSet:true,actualItems:'Another request'};
  const zip=await exportBackup(state,new Map());
  const restored=(await importBackup(zip)).editions.C109.local;
  const item=restored.circles[1].products[0];
  assert.deepEqual(item.lots,lots);
  assert.equal(item.bought,2);
  assert.equal(item.price,1000);
  assert.doesNotMatch(JSON.stringify(restored),/Another request/);
});
