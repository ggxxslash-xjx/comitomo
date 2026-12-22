import test from 'node:test';
import assert from 'node:assert/strict';
import {api,editionArtwork} from '../worker/api.js';

const event='C109',account='qa_rain',stamp=Date.UTC(2026,11,20);
const query={event,account,menu:true,incremental:true,manual:true,refresh:true};
const user={id:'33333',username:account,name:'雨'};
function fixture(t,data) {
  t.mock.method(Date,'now',()=>stamp);
  const calls=[];
  const env={COMITOMO_UNLIMITED_X_LOOKUPS:'1',X_BEARER_TOKEN:'fake',xRead:{},
    providerTransport:async url=>{
      calls.push(url);
      const result=typeof data==='function'?data(url):data;
      return Response.json(result);
    }};
  return {calls,run:extra=>editionArtwork(null,env,{...query,...extra})};
}

test('empty incremental artwork searches skip profiles, pins, photos and analysis',async t=>{
  const {calls,run}=fixture(t,{meta:{result_count:0}});
  const first=await run();
  assert.equal(first.through,stamp-120000);
  const result=await run({after:first.through,profile:true,refreshCircle:true});
  assert.equal(result.noUpdates,true);
  assert.equal(calls.length,2);
  assert.equal(calls[1].searchParams.get('start_time'),'2026-12-19T23:58:00Z');
  assert.equal(calls[1].searchParams.get('expansions'),'author_id');
  assert.equal(calls[1].searchParams.has('media.fields'),false);
  await run({after:stamp+1000});
  assert.equal(calls[2].searchParams.get('start_time'),calls[0].searchParams.get('start_time'));
});

test('only the newest matching menu expands media, retaining all sheets',async t=>{
  const row=(id,text)=>({id,text,author_id:user.id,attachments:{media_keys:['a','b']}});
  const newest=row('90003','C109 お品書き 修正版');
  const data=[row('90006','C109 新刊表紙'),row('90005','COMITIA お品書き'),row('90004','C108 お品書き'),newest,row('90002','C109 お品書き')];
  const media=['a','b'].map(media_key=>({media_key,type:'photo',url:'https://pbs.twimg.com/media/'+media_key+'.png'}));
  const {calls,run}=fixture(t,url=>url.pathname.endsWith('/all')?{data,includes:{users:[user]}}:
    {data:newest,includes:{users:[user],media}});
  const result=await run({cover:true,knownSource:'https://x.com/i/web/status/90003'});
  assert.deepEqual(calls.map(c=>c.pathname),['/2/tweets/search/all','/2/tweets/90003']);
  assert.equal(result.unchanged,true);
  assert.equal(result.menuArt.pages.length,1);
  const next=await run({after:result.through,knownSource:result.source});
  assert.equal(calls.length,3);
  assert.equal(next.menuArt,undefined);
});

test('incomplete, mismatched or failed responses never advance a checkpoint',async t=>{
  const row={id:'90003',author_id:user.id,text:'C109 お品書き',attachments:{media_keys:['a']}};
  let page={meta:{result_count:0,next_token:'more'}};
  const {run}=fixture(t,url=>url.pathname.endsWith('/all')?page:{data:{...row,text:'changed'},includes:{users:[user]}});
  assert.equal((await run()).through,undefined);
  page={data:[row],includes:{users:[user]}};
  assert.equal((await run()).through,undefined);
  page={errors:[{}]};
  await assert.rejects(run());
});

test('pre-v127 browser polling is rejected before X access',async()=>{
  const path='/api/personal/artwork',origin='https://example.test';
  let calls=0;
  const response=await api(new Request(origin+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
    body:JSON.stringify({event,account,menu:true})}),{COMITOMO_LOCAL_DEVELOPMENT:true,DB:{},X_BEARER_TOKEN:'fake',
    providerTransport:()=>{calls++;throw Error();}},path);
  assert.equal(response.status,410);
  assert.equal(calls,0);
});
