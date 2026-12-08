import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {api} from '../worker/api.js';
import {observedStock} from '../web/core.js';

test('accepts sourced stock alerts from X and leaves an unrelated announcement out of the route state',async t=>{
  const sqlite=new DatabaseSync(':memory:');
  t.after(()=>sqlite.close());
  const directory=new URL('../drizzle/',import.meta.url);
  for (const file of (await readdir(directory)).filter(path=>path.endsWith('.sql')).sort()) {
    sqlite.exec(await readFile(new URL(file,directory),'utf8'));
  }
  const db={
    prepare(sql) {
      const stmt=sqlite.prepare(sql);
      return {bind:(...args)=>({first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})})};
    },
    batch:async commands=>commands.map(command=>command.run())
  };
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-30T11:00:00+09:00')});
  const stamp=Date.now();
  const posts=[
    {id:'12345678901',text:'新刊セットはお一人様２セットまでです。',created_at:new Date(stamp-600).toISOString()},
    {id:'12345678902',text:'アクスタは残りわずかです。',created_at:new Date(stamp-500).toISOString()},
    {id:'12345678903',text:'新刊は完売しました。',created_at:new Date(stamp-400).toISOString()},
    {id:'12345678904',text:'ポストカードの価格は100円です。',created_at:new Date(stamp-300).toISOString()},
    {id:'12345678905',text:'クリアファイルは完売間近です。',created_at:new Date(stamp-200).toISOString()},
    {id:'12345678906',text:'C109の2日目は14:00に撤収します。',created_at:new Date(stamp-100).toISOString()},
    {id:'12345678907',text:'差し入れはお手紙のみ受け取ります。',created_at:new Date(stamp-90).toISOString()},
    {id:'12345678908',text:'C109の1日目は欠席します。',created_at:new Date(stamp-80).toISOString()},
    {id:'12345678909',text:'差し入れについてお尋ねがありました。',created_at:new Date(stamp-70).toISOString()},
    {id:'12345678911',text:'見本ステッカー3限',created_at:new Date(stamp-50).toISOString()},
    {id:'12345678910',text:'販売開始が遅れます。',created_at:new Date(stamp-60).toISOString()}
  ];
  const suggestions=[
    {name:'新刊セット',kind:'set',stock:'limited',limit:2},
    {name:'アクスタ',kind:'single',stock:'low',limit:null},
    {name:'新刊',kind:'single',stock:'sold',limit:null},
    {name:'ポストカード',kind:'single',stock:'sold',limit:null},
    {name:'クリアファイル',kind:'single',stock:'sold',limit:null}
  ];
  const fetch=t.mock.method(globalThis,'fetch',async (url,options)=>{
    const endpoint=new URL(url);
    if (endpoint.hostname==='api.x.com') {
      assert.equal(endpoint.searchParams.get('query'),'from:test_circle -is:retweet');
      return Response.json({data:posts.map(p=>({...p,author_id:'artist'})),includes:{users:[{id:'artist',username:'test_circle'}]}});
    }
    const payload=JSON.parse(options.body);
    assert.equal(payload.model,'gpt-6.2-sol');
    assert.equal(payload.reasoning.effort,'low');
    assert.match(payload.input[0].content[0].text,/C109 day 2/);
    const items=suggestions.map((item,i)=>({...item,price:null,evidence:posts[i].text}));
    const booth=[
      {status:'closes',time:'14:00',evidence:posts[5].text},
      {status:'letters',time:null,evidence:posts[6].text},
      {status:'absent',time:null,evidence:posts[7].text},
      {status:'accept',time:null,evidence:posts[8].text},
      {status:'opens',time:'13:00',evidence:posts[9].text}
    ];
    return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({items,booth,excludedPostIds:['12345678911']})}]}]});
  });
  const call=async (path,input,token,method=input?'POST':'GET',expected=200)=>{
    const route='/api/'+path;
    const request=new Request('https://test.example'+route,{method,headers:{
      ...(input?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})
    },body:input?JSON.stringify(input):undefined});
    const response=await api(request,{COMITOMO_LOCAL_DEVELOPMENT:true,DB:db,X_BEARER_TOKEN:'mock',OPENAI_API_KEY:'mock'},route);
    const result=await response.json();
    assert.equal(response.status,expected,result.error);
    return result;
  };
  const account=await call('team',{event:'C109',team:'test',name:'owner'},null,'POST',201);
  const circle={id:crypto.randomUUID(),name:'テスト',day:2,shared:true,x:'test_circle',products:suggestions.map(p=>({
    id:crypto.randomUUID(),name:p.name,kind:p.kind,stock:'available',qty:1
  }))};
  await call('member',{revision:0,doc:{name:'owner',activeDays:[2],circles:[circle]}},account.token,'PUT');
  const {events}=await call('watch',{circleId:circle.id},account.token);
  assert.deepEqual(events.filter(e=>!e.type).map(e=>[e.name,e.stock,e.limit]),[['新刊','sold',null],['アクスタ','low',null],['新刊セット','limited',2]]);
  assert.deepEqual(events.filter(e=>e.type).map(e=>[e.type,e.status || e.policy,e.time || null]),[
    ['gift','letters',null],['timing','closes','14:00']
  ]);
  const state=await call('team',null,account.token);
  assert.deepEqual(state.watches[circle.id],events);
  assert.deepEqual(observedStock(circle,events).products.map(p=>p.stock),['limited','low','sold','available','available']);
  await call('watch',{circleId:circle.id},account.token);
  assert.equal(fetch.mock.callCount(),2);
});
