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
