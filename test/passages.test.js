import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {passageMap,floor} from '../web/passage-map.js';
import {passageDay} from '../web/events.js';
import {passageRoute,passageOrigin} from '../web/passages.js';
import {passageFeed,passageBulletins} from '../worker/api.js';

test('C109 cosplay areas are reachable landmarks with daily JST schedules',()=>{
  for (const [id,level] of [['east8',1],['antenna',1],['garden',1],['roof',4]]) {
    assert.equal(floor(id),level);
    assert.equal(passageRoute('东1',id).at(-1),id);
    assert.equal(passageRoute(id,'西2').at(-1),'西2');
    assert.deepEqual(passageRoute('东1',id,new Set([id])),[]);
  }
  assert.deepEqual(passageRoute('antenna','east8'),['antenna','东7','link','east8']);
  assert.deepEqual(passageRoute('东1','garden',new Set(['dining'])),[]);
  assert.deepEqual(passageRoute('东3','antenna',new Set(['link'])),['东3','eastGate','east8','东7','antenna']);
  assert.deepEqual(passageRoute('东3','antenna',new Set(['link','eastGate'])),[]);
  for (const day of [1,2,3]) {
    const html=passageMap({day,end:'garden'},[],new Set(),id=>id,[]);
    const close=day===3?'16:00':'16:30';
    const times=[...html.matchAll(/data-area="(\w+)"[^<]*<span>[^<]*<\/span><small>([^<]+)/g)];
    assert.deepEqual(Object.fromEntries(times.map(([,id,hours])=>[id,hours])),{
      east8:'1F · 10:30–'+close,antenna:'1F · 13:00–16:00',roof:'4F · 12:00–'+close,garden:'1F · 10:30–'+close
    });
  }
});

const at=Date.parse('2026-12-29T02:00:00Z');
const sample={id:'11111',author_id:'12345',created_at:new Date(at-10000).toISOString(),text:'東西連絡通路は通行止めです'};
const feed={data:[sample],includes:{users:[{id:'12345',username:'ComiketOfficial',protected:false}]}};
test('C109 landmark routes exclude closed paths, renovations and re-entry shortcuts',()=>{
  assert.deepEqual(passageRoute('东7','南1'),['东7','link','gallery','bridge','central','concourse','atrium','西2','crossing','南1']);
  assert.deepEqual(passageRoute('西1','exit'),['西1','atrium','concourse','central','exit']);
  for (const gate of ['bridge','gallery','concourse','central']) {
    assert.deepEqual(passageRoute('南2','东3',new Set([gate])),[]);
  }
  assert.deepEqual(passageRoute('东5','exit'),[]);
  assert.deepEqual(passageRoute('东1','东2',new Set(['bridge'])),['东1','gallery','东2']);
  const spot={at:at-50000,hall:'东3'};
  assert.equal(passageOrigin('东',spot,at),'东3');
  assert.equal(passageOrigin('西',spot,at),'');
  assert.equal(passageOrigin('',spot,at+1200000),'');
  assert.equal(passageOrigin('南',null,at),'');
});
test('separate transport exits, upper floors and alternative transfers respect direction and closures',()=>{
  assert.deepEqual(passageRoute('east8','东7'),['east8','link','东7']);
  for (const id of ['taxi','bus','rinkai','yuri']) {
    assert.deepEqual(passageRoute('central',id),['central','exit',id]);
    assert.deepEqual(passageRoute(id,'central'),[]);
    assert.deepEqual(passageRoute('东1',id,new Set(['exit'])),[]);
    assert.deepEqual(passageRoute('东1',id,new Set(['bridge'])),[]);
  }
  assert.deepEqual(passageRoute('exit','central'),[]);
  assert.deepEqual(passageRoute('atrium','west4'),['atrium','roof','west4']);
  assert.deepEqual(passageRoute('west4','atrium'),['west4','upperWest','concourse','atrium']);
  assert.deepEqual(passageRoute('南1','upperSouth'),['南1','南2','far','south4','upperSouth']);
  assert.deepEqual(passageRoute('南1','upperSouth',new Set(['far'])),['南1','middle','upperSouth']);
  assert.deepEqual(passageRoute('南2','south4'),['南2','far','south4']);
  assert.deepEqual(passageRoute('near','exit'),['near','connector','event','exit']);
  assert.deepEqual(passageRoute('event','roof'),['event','roof']);
  assert.deepEqual(passageRoute('event','connector',new Set(['roof'])),[]);
  assert.deepEqual(passageRoute('atrium','南1',new Set(['crossing'])),['atrium','roof','upperSouth','near','南1']);
  assert.deepEqual(passageRoute('atrium','南1',new Set(['crossing','roof'])),[]);
  assert.deepEqual(passageRoute('南1','exit',new Set(['crossing','roof','connector'])),[]);
});
test('only recent original posts by the public organiser can restrict a passage',()=>{
  const notices=patch=>passageBulletins({...feed,data:[{...sample,...patch}]},at);
  assert.deepEqual(notices({}),[{id:sample.id,at:at-10000,kind:'closed',sections:['bridge']}]);
  for (const [name,key] of [['屋上展示場','roof'],['西南1階','crossing'],['イベントプラザ','event'],
    ['エントランスプラザ','exit'],['やぐら橋','rinkai'],['タクシー乗り場','taxi'],['バスターミナル','bus']]) {
    const [alert]=notices({text:name+'は通行止めです'});
    assert.deepEqual(alert.sections,[key]);
    assert.equal(alert.kind,'closed');
  }
  assert.equal(notices({text:'ガレリアは一方通行です'})[0].kind,'oneway');
  assert.equal(notices({text:'南コンコースが混雑'})[0].kind,'busy');
  for (const text of ['東西連絡通路の通行止め解除','北コンコースは閉鎖予定','ガレリアは混雑していません','南コンコースから北コンコースは一方通行']) {
    assert.equal(notices({text})[0].kind,'check');
  }
  for (const patch of [{author_id:'99999'},{possibly_sensitive:true},{referenced_tweets:[{type:'quoted'}]},
    {created_at:new Date(at-3600000).toISOString()},{created_at:new Date(at+1).toISOString()},{text:'C108 ガレリア閉鎖'}]) {
    assert.deepEqual(notices(patch),[]);
  }
  for (const user of [{username:'impostor'},{protected:true}]) {
    assert.deepEqual(passageBulletins({...feed,includes:{users:[{...feed.includes.users[0],...user}]}},at),[]);
  }
});
test('JST window, fixed query, shared lease and failure cooldown',async()=>{
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec(await readFile(new URL('../drizzle/0003_public_catalog_cache.sql',import.meta.url),'utf8'));
  const db={prepare(sql){const q=sqlite.prepare(sql);return {bind:(...a)=>({first:()=>q.get(...a),run:()=>({meta:q.run(...a)})})};}};
  const query={day:1,event:'C109'},calls=[];
  const env={xRead:{},X_BEARER_TOKEN:'fixture',providerTransport:async address=>{
    calls.push(address);return calls.length===1?Response.json(feed):new Response('',{status:503});
  }};
  for (const [time,day] of [['2026-12-28T21:59Z',0],['2026-12-28T22:00Z',1],['2026-12-29T09:00Z',0],['2026-12-31T08:59Z',3],['2027-01-01T02:00Z',0]]) {
    assert.equal(passageDay(Date.parse(time)),day);
  }
  for (const patch of [{day:2},{event:'C108'}]) assert.equal((await passageFeed(db,env,{...query,...patch},at)).inactive,true);
  assert.equal(calls.length,0);
  const results=await Promise.allSettled(Array.from({length:5},()=>passageFeed(db,env,query,at)));
  assert(results.some(r=>r.value?.notices?.length===1));
  assert.equal((await passageFeed(db,env,query,at)).cached,true);
  assert.equal(calls.length,1);
  assert.equal(calls[0].origin+calls[0].pathname,'https://api.x.com/2/tweets/search/recent');
  assert.equal(calls[0].searchParams.get('query'),'from:comiketofficial -is:retweet -is:reply');
  assert.equal(calls[0].searchParams.get('max_results'),'10');
  assert(!sqlite.prepare('SELECT payload FROM public_catalog_cache').get().payload.includes(sample.text));
  sqlite.exec('UPDATE public_catalog_cache SET expires_at=0');
  for (let i=0;i<2;i++) assert.equal((await passageFeed(db,env,query,at)).unavailable,true);
  assert.equal(calls.length,2);
  sqlite.close();
});

test('C109 exterior legs follow the reported direction and keep indoor choices separate',()=>{
  const trips=[
    ['东3','eastGate','east8','东7'],['东7','link','gallery','东1'],
    ['西1','westWalk','东1'],['西2','crossing','南1'],
    ['南2','far','southWalk','bridge','gallery','东2'],
    ['南1','南2','far','south4','upperSouth'],['south4','upperSouth','near','南1'],
    ['东7','temporary']
  ];
  for (const trip of trips) {
    for (let i=0;i<trip.length-1;i++) {
      const path=passageRoute(trip[i],trip.at(-1));
      assert.equal(path.at(-1),trip.at(-1));
      if (!i) assert.deepEqual(path,trip);
      assert.ok(path.every(id=>floor(id)));
    }
    const html=passageMap({day:2,start:trip[0],end:trip.at(-1)},trip,new Set(),id=>id,[]);
    assert.equal((html.match(/data-guide-segment=/g)||[]).length,trip.length-1);
    assert.doesNotMatch(html,/NaN|undefined|flow-map/);
  }
  const indoor=['东1','gallery','link','东7'];
  assert.deepEqual(passageRoute('东1','东7',new Set(),true),indoor);
  assert.deepEqual(passageRoute('东1','东7',new Set(['eastGate'])),indoor);
  assert.deepEqual(passageRoute('东1','东7',new Set(['eastGate','gallery'])),[]);
  assert.deepEqual(passageRoute('南2','东1',new Set(['southWalk'])),[]);
  assert.deepEqual(passageRoute('西1','东1',new Set(['westWalk'])),[]);
  assert.deepEqual(passageRoute('东7','temporary',new Set(['exit'])),[]);
  assert.deepEqual(passageRoute('temporary','东1'),[]);
});
