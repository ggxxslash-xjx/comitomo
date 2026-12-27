import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {execFileSync} from 'node:child_process';
import {xDisplayName,placementSource} from '../web/core.js';

test('personal booth lookups require sign-in, discard results and disable legacy background requests',async t=>{
  // Exercise the same bundled entry point that Sites deploys.
  execFileSync(process.execPath,['scripts/build.mjs'],{cwd:new URL('../',import.meta.url)});
  const {default:worker}=await import('../dist/server/index.js');
  t.mock.method(Date,'now',()=>Date.UTC(2026,11,6));
  const sqlite=new DatabaseSync(':memory:');
  t.after(()=>sqlite.close());
  const migrations=new URL('../drizzle/',import.meta.url);
  for (const file of (await readdir(migrations)).filter(name=>name.endsWith('.sql')).sort()) {
    sqlite.exec(await readFile(new URL(file,migrations),'utf8'));
  }
  for (const visitor of ['visitor-a','visitor-b','visitor-c']) {
    sqlite.prepare('INSERT INTO email_beta_invites(id,email,paid,created_at) VALUES(?,?,1,0)')
      .run(crypto.randomUUID(),visitor+'@example.test');
  }
  const env={X_BEARER_TOKEN:'mock',OPENAI_API_KEY:'never called',DB:{
    prepare(sql) {
      const stmt=sqlite.prepare(sql);
      return {bind:(...args)=>({first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)})})};
    }
  }};
  const fixture={
    contradiction:[['post','C109 3日目 西2 あ19a']],
    weekday:[['date','コミックマーケット109 木曜日にサークル参加します。']],
    numeral:[['day','C109 二日目に出展します']],
    dayonly:[['day','C109 3日目にサークル参加します！']],
    withdrawn:[['latest','C109 当サークルは欠席します'],['old','C109 3日目 南1 a-39ab']],
    helper:[['guest','C109 3日目 南1 a-39ab で売り子をします']],
    attendee:[['guest','C109 3日目に一般参加します']],
    good:[
      ['next','C110 2日目 東1 ア-41a'],
      ['neighbor','C109 12/29 東3 サ-14b','other'],
      ['found','コミックマーケット109にて「水曜日 東地区 “ア” ブロック－49a」に配置されました！'],
      ['consistent','C109 12/30 東2 ア49a お品書き']
    ],
    conflict:[['first','C109 1日目 南1 a-39ab'],['second','C109 2日目 東2 ア49a']],
    missing:[['old','C108 8/15 南1 a-39ab'],['guess','C109に参加予定です'],['guest','C109 2日目 東2 ア49a お手伝いします']]
  };
  const x=t.mock.method(globalThis,'fetch',async target=>{
    const address=new URL(target);
    assert.equal(address.origin,'https://api.x.com');
    if (address.pathname==='/2/users/by/username/fixture_profile') {
      return Response.json({data:{id:'1234',username:'FIXTURE_PROFILE',name:'架空ペン 水曜日 東地区 “Ａ”ブロック－37ab (東７ホール)'}});
    }
    if (address.pathname.startsWith('/2/users/by/username/')) {
      assert.equal(address.searchParams.get('expansions'),'pinned_tweet_id');
      return Response.json({data:{id:'artist',username:address.pathname.split('/').at(-1),name:''}});
    }
    assert.equal(address.pathname,'/2/tweets/search/all');
    if (address.searchParams.get('max_results')==='20') {
      assert.match(address.searchParams.get('query'),/^from:fixture_profile /);
      return new Response(null,{status:403});
    }
    assert.equal(address.searchParams.get('max_results'),'10');
    assert.ok(address.searchParams.has('start_time'));
    const query=address.searchParams.get('query');
    assert.match(query, /\bC109\b/);
    const account=query.match(/^from:(\w+) /)[1];
    const data=(fixture[account] || []).map((row,i)=>({id:String(12345678901+i),text:row[1],author_id:row[2] || 'artist'}));
    return Response.json({data,includes:{users:[{id:'artist',username:account,name:account==='contradiction'?'絵師＠C109水曜日 東7A37ab':''},{id:'other',username:'unrelated'}]}});
  });
  const path='/api/personal/placement';
  async function lookup(account,actor,status=200,extra={},route=path) {
    const request=new Request('https://example.test'+route,{method:'POST',headers:{
      'Content-Type':'application/json',...(actor?{'OAI-Authenticated-User-ID':actor,'OAI-Authenticated-User-Email':actor+'@example.test'}:{})
    },body:JSON.stringify({account,event:'C109',...extra})});
    const response=await worker.fetch(request,env);
    const result=await response.json();
    assert.equal(response.status,status,result.error);
    return result;
  }
  await lookup('good','',401);
  assert.equal(x.mock.callCount(),0);
  await lookup('good','visitor-a',410,{},'/api/public-catalog/placement');
  assert.equal(x.mock.callCount(),0);
  const result=await lookup('GOOD','visitor-a',200,{memo:'private text'});
  assert.equal(result.status,'found');
  assert.deepEqual(result.placement,{day:2,hall:'东2',booth:'ア-49a'});
  assert.equal(result.source,'https://x.com/i/web/status/12345678904');
  assert.equal((await lookup('good','visitor-b')).status,'found');
  assert.equal((await lookup('conflict','visitor-a')).status,'ambiguous');
  assert.equal((await lookup('missing','visitor-a')).status,'missing');
  assert.equal((await lookup('missing','visitor-b')).status,'missing');
  assert.equal(x.mock.callCount(),7);
  const publicRows=sqlite.prepare('SELECT cache_key,payload FROM public_catalog_cache').all();
  const dayOnly=await lookup('dayonly','visitor-a',200,{allowDayOnly:true});
  assert.equal(dayOnly.status,'found');
  assert.deepEqual(dayOnly.placement,{day:3});
  assert.ok(dayOnly.source);
  assert.equal((await lookup('weekday','visitor-a',200,{allowDayOnly:true})).placement.day,3);
  assert.equal((await lookup('numeral','visitor-a',200,{allowDayOnly:true})).placement.day,2);
  assert.equal((await lookup('attendee','visitor-a',200,{allowDayOnly:true})).status,'missing');
  assert.equal((await lookup('dayonly','visitor-a')).status,'missing');
  for (const account of ['withdrawn','helper']) assert.equal((await lookup(account,'visitor-b',200,{allowDayOnly:true})).status,'missing');
  assert.deepEqual(publicRows,[]);
  assert.ok(sqlite.prepare('SELECT key FROM ai_quota').all().every(row=>!/(?:good|conflict|missing|private text)/.test(row.key)));
  for (const route of [path,'/api/personal/artwork']) {
    const result=await lookup('fixture_profile','visitor-a',200,{profile:true,allowDayOnly:true},route);
    assert.deepEqual(result.placement,{day:2,hall:'东7',booth:'A-37ab'});
    assert.equal(result.artist,'架空ペン');
    assert.equal(result.source || result.placementSource,'https://x.com/fixture_profile');
  }
  const partial=await lookup('fixture_profile','visitor-a',200,{profile:true,menu:true,cover:true},'/api/personal/artwork');
  assert.deepEqual(partial.placement,{day:2,hall:'东7',booth:'A-37ab'});
  assert.equal(partial.artist,'架空ペン');
  assert.ok(partial.searchError);
  assert.equal((await lookup('contradiction','visitor-a')).status,'ambiguous');
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM public_catalog_cache').get().n,0);
  sqlite.prepare("UPDATE ai_quota SET count=120 WHERE key LIKE 'inherited-booth-user:%'").run();
  await lookup('otheruser','visitor-a',429);
  await lookup('good','visitor-a',429);
  sqlite.prepare("UPDATE ai_quota SET count=600 WHERE key='inherited-booth-lookup:search'").run();
  await lookup('otheruser','visitor-c',429);
  assert.equal(x.mock.callCount(),26);
});

test('separates placement suffixes from the original pen name without changing unrelated handles',()=>{
  const placement={day:2,hall:'东7',booth:'A-37ab'};
  for (const suffix of [' 水曜日 東地区 “Ａ”ブロック－37ab (東７ホール)','＠Ｃ１０９ ２日目（水）東７Ａ-３７ａｂ','｜12/30 東7ホール A37ab']) {
    const parsed=xDisplayName('架空ペン'+suffix,'C109');
    assert.equal(parsed.artist,'架空ペン');
    assert.deepEqual(parsed.placement,placement);
  }
  for (const artist of ['週末の水曜日','サンプル＠Home','A-37ab','東京喫茶','Studio C109']) {
    assert.deepEqual(xDisplayName(artist,'C109'),{artist});
  }
  assert.equal(xDisplayName('架空ペン 日曜日 東地区 Ｓ24ab','C109').placement,undefined);
  assert.deepEqual(xDisplayName('雨C109参加します！〖一日目南1ホールa-23ab 〗','C109').placement,{day:1,hall:'南1',booth:'a-23ab'});
  assert.equal(xDisplayName('雨C108参加します！〖一日目南1ホールa-23ab 〗','C109').placement,undefined);
  assert.equal(xDisplayName('作家@C108 1日目 東7A37ab','C109').placement,undefined);
  assert.equal(xDisplayName('作家 C109 2日目(木)東7A37ab','C109').placement,undefined);
  assert.equal(xDisplayName('作家 C109 1日目東2セ36a/3日目西2さ31a','C109').placement,undefined);
  assert.equal(placementSource('https://x.com/other','fixture_profile'),'');
});
