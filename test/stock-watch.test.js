import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {api,observeCircle} from '../worker/api.js';
import {observedStock,visitEnded} from '../web/core.js';

test('sales cutoff uses the Tokyo visit date and the final-day corporate closing time',()=>{
  const first=Date.parse('2026-12-29T16:00:00+09:00');
  const last=Date.parse('2026-12-31T16:00:00+09:00');
  const visit={day:1,x:'test_circle',hall:'东1'};
  assert.equal(visitEnded(visit,'C109',first-1),false);
  assert.equal(visitEnded(visit,'C109',first),true);
  assert.equal(visitEnded({...visit,day:3},'C109',first),false);
  assert.equal(visitEnded({day:1,hall:'西3'},'C109',first),false);
  assert.equal(visitEnded({day:1,booth:'2121'},'C109',first+3600000),true);
  assert.equal(visitEnded({day:3,hall:'西3'},'C109',last),true);
  assert.equal(visitEnded({day:0},'C109',first),false);
  assert.equal(visitEnded({day:0},'C109',last),true);
  assert.equal(visitEnded({day:1},'C108',Date.parse('2026-08-15T07:00Z')),true);
});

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
  t.mock.timers.tick(5*3600000);
  assert.deepEqual((await call('watch',{circleId:circle.id,initial:true},account.token)).events,events);
  assert.equal(fetch.mock.callCount(),2);
  assert.equal(sqlite.prepare('SELECT run_at FROM watch').get().run_at,stamp);
});

test('a same-day sellout followed by a later-day restock only affects new books today',async t=>{
  const at='2026-12-29T03:10:00Z';
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-29T07:00:00Z')});
  const env={xRead:{},X_BEARER_TOKEN:'mock'},circle={x:'test_circle',day:1};
  const cursor='12345678903', urls=[];
  t.mock.method(globalThis,'fetch',async url=>{
    const u=new URL(url);
    assert.equal(u.hostname,'api.x.com');
    urls.push(u.searchParams);
    const texts=['新刊全部無くなりました！！！！すみません！！！！\n3日目に少しあります！！！！','3日目は完売しました','C108 新刊全部完売！'];
    return Response.json({data:texts.map((text,i)=>({id:String(12345678901+i),text,created_at:at,author_id:'p'})),
      includes:{users:[{id:'p',username:'test_circle'}]}});
  });
  const known=[{name:'新刊 A',kind:'single'},{name:'新刊セット',kind:'set'},{name:'既刊',kind:'single'}];
  const result=await observeCircle(env,circle,'C109',known,'12345678909',true);
  assert.equal(result.cursor,'12345678909');
  assert.equal(urls[0].get('start_time'),'2026-12-28T15:00:00Z');
  assert.deepEqual(result.events.map(e=>[e.name,e.stock]),[['新刊 A','sold']]);
  const fallback=await observeCircle(env,circle,'C109',known.slice(1),cursor,false);
  assert.equal(urls[1].get('since_id'),cursor);
  assert.equal(fallback.events[0].unlisted,true);
  assert.equal(fallback.events[0].name,'新刊');
  const later=await observeCircle(env,{...circle,day:3},'C109',known,null,false);
  assert.deepEqual(later.events,[]);
  assert.equal(urls.length,3);
});
