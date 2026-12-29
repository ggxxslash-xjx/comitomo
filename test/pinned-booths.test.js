import {test} from 'node:test';
import assert from 'node:assert/strict';
import {api} from '../worker/api.js';
import {xDisplayName,compatiblePlacement,sameCircle} from '../web/core.js';

const notice='◎貴方のサークル「星の見本」は、火曜日 東地区 東３ホール ア63ab に配置されました。';
const path='/api/personal/placement';
const account='qa_pinned';
function setup(t) {
  t.mock.method(Date,'now',()=>Date.UTC(2026,11,17));
  const env={COMITOMO_LOCAL_DEVELOPMENT:true,X_BEARER_TOKEN:'fixture',
    DB:{prepare:()=>({bind:()=>({run:()=>({meta:{changes:1}})})})}};
  const calls=[];
  let search,pin,profile;
  t.mock.method(globalThis,'fetch',async target=>{
    const url=new URL(target);
    calls.push(url.pathname);
    const user={id:'12345',username:account.toUpperCase(),name:'星印'};
    if (url.pathname==='/2/tweets/search/all') {
      return typeof search==='number'?new Response(null,{status:search}):Response.json({
        data:search.map((text,i)=>({id:String(7654321+i),text,author_id:user.id})),includes:{users:[user]}});
    }
    assert.equal(url.pathname,'/2/users/by/username/'+account);
    assert.equal(url.searchParams.get('expansions'),'pinned_tweet_id');
    assert.match(url.searchParams.get('user.fields'),/pinned_tweet_id/);
    for (const field of ['created_at','author_id','note_tweet','referenced_tweets']) assert.ok(url.searchParams.get('tweet.fields').split(',').includes(field));
    if (typeof profile==='number') return new Response(null,{status:profile});
    return Response.json({data:{...user,pinned_tweet_id:'987654321',...profile},
      includes:{tweets:[{id:'987654321',author_id:user.id,text:notice,created_at:'2026-11-06T01:00:00Z',...pin}]}});
  });
  async function lookup(options={}) {
    ({search=[],pin={},profile={}}=options);
    calls.length=0;
    const response=await api(new Request('https://example.test'+path,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({event:'C109',account,allowDayOnly:true})}),env,path);
    assert.equal(response.status,options.code || 200);
    return response.json();
  }
  return {lookup,calls};
}

test('a formal pinned allocation without an edition fills the import even after unrelated or partial search results',async t=>{
  const {lookup,calls}=setup(t);
  for (const search of [[],['C109 新刊情報'],['C109 1日目にサークル参加します'],403]) {
    const result=await lookup({search,pin:{text:'…',note_tweet:{text:notice+'\n\n新刊は12/30から通販です。'}}});
    assert.equal(result.status,'found');
    assert.deepEqual(result.placement,{day:1,hall:'东3',booth:'ア-63ab'});
    assert.equal(result.source,'https://x.com/i/web/status/987654321');
    assert.equal(result.circleName,'星の見本');
    assert.equal(calls.length,2);
  }
  assert.equal((await lookup({pin:{text:notice.replace('貴方','あなた').replace('火曜日','水曜日')}})).placement.day,2);
  assert.equal((await lookup({search:['C109 2日目にサークル参加します']})).status,'ambiguous');
  assert.equal((await lookup({profile:{name:'星印 C109 水曜日 東2 ア49a'}})).status,'ambiguous');
  assert.equal((await lookup({search:['C109 欠席します']})).status,'missing');
  assert.equal(calls.length,1);
  assert.equal((await lookup({search:['C109 2日目 東2 ア49a']})).placement.day,2);
  assert.equal(calls.length,1);
  await lookup({search:429,code:429});
  assert.equal(calls.length,1);
  assert.equal((await lookup({search:['C109 2日目にサークル参加します'],profile:403})).placement.day,2);
});

test('rejects unrelated pins, old editions, non-owner posts and COMITIA before using any booth',async t=>{
  const {lookup}=setup(t);
  for (const pin of [
    {author_id:'54321'},{id:'9999999'},{created_at:null},{created_at:'2025-11-06T00:00:00Z'},
    {created_at:'2026-12-22T00:00:00Z'},{referenced_tweets:[{type:'retweeted',id:'1234567'}]},
    {entities:{urls:[{expanded_url:'https://www.comitia.co.jp/'}]}},
    ...['火曜日 東地区 東３ホール ア63ab','冬コミ 火曜日 東３ホール ア63ab',
      'C108 '+notice,'夏コミ '+notice,'去年の'+notice,'コミティア '+notice,notice+' #COMITIA158',
      notice+' ゲスト参加',notice+' 欠席します',notice.replace('火曜日','日曜日'),notice+'\n'+notice].map(text=>({text}))
  ]) assert.equal((await lookup({pin})).status,'missing',JSON.stringify(pin));
  for (const profile of [{protected:true},{pinned_tweet_id:null},{username:'qa_other'},{name:'星印@コミティア158'}])
    assert.equal((await lookup({profile})).status,'missing');
});

test('a bracketed booth in a display name works before creator promotions without a matching post',async t=>{
  const {lookup}=setup(t);
  const query=name=>lookup({profile:{name:'星の見本🍀'+name,pinned_tweet_id:null}});
  for (const suffix of [
    'C109・3日目【東1・ウ-29ab】🍀FANBOX・fantia更新',
    'Ｃ１０９・３日目【東１・ウ－２９ａｂ】',
    'C109 三日目 [東1 ウ29a/b]｜pixiv・BOOTH',
    'C109 12/31(木) 東1・ウ29ab',
    'C109 3日目 東1 ウ29ab🍀FANBOX更新中'
  ]) {
    const result=await query(suffix);
    assert.equal(result.status,'found',suffix);
    assert.deepEqual(result.placement,{day:3,hall:'东1',booth:'ウ-29ab'});
    assert.equal(result.artist,'星の見本🍀');
    assert.equal(result.source,'https://x.com/'+account);
  }
  for (const suffix of [
    'C108・1日目【東1・ウ-29ab】🍀FANBOX',
    'C109・3日目(火)【東1・ウ-29ab】',
    'C109・3日目【東1・ウ-29ab】🍀FANBOX・コミティア158',
    'C109・3日目【東1・ウ-29ab】欠席します',
    '1日目【東1・ウ-29ab】/3日目【西2・さ-31a】',
    'C109・3日目【東1・ウ-29ab】/東2・ア-49a',
    'C109・3日目【東1・ウ-29ab】🍀FANBOX・C110'
  ]) assert.equal((await query(suffix)).status,'missing',suffix);
  const multi=await query('C109・3日目【東1・ウ-29ab】🍀FANBOX・2日目【西2・さ-31a】');
  assert.equal(multi.status,'multiple');
  assert.deepEqual(multi.placements.map(e=>e.placement.day),[2,3]);
  const conflict=await lookup({profile:{name:'星の見本🍀C109・3日目【東1・ウ-29ab】🍀FANBOX更新'}});
  assert.equal(conflict.status,'ambiguous');
});

test('X import reads the circle beside a booth in a menu, including a pinned long post',async t=>{
  const {lookup,calls}=setup(t);
  const menu='●C109 お品書き●\n\n3日目　12/31(木)\n東1ホール　ク-56ab『見本屋さん』\n\n新刊「架空旅行記」';
  const other='C109 3日目 東1 ク56ab 参加します';
  for (const search of [[menu],[other,menu],[menu,other],[]]) {
    const result=await lookup({search,pin:{text:'…',note_tweet:{text:menu}}});
    assert.equal(result.circleName,'見本屋さん');
    assert.equal(result.artist,'星印');
    assert.deepEqual(result.placement,{day:3,hall:'东1',booth:'ク-56ab'});
    assert.equal(calls.length,search.length?1:2);
  }
  const full=await lookup({search:['Ｃ１０９　３日目 東１ ク－５６ａｂ 「ＱＡ工房」']});
  assert.equal(full.circleName,'ＱＡ工房');
  assert.equal((await lookup({search:[menu,menu.replace('見本屋さん','別の工房')]})).circleName,undefined);
});

test('unrelated quotes and other events cannot name a booth',async t=>{
  const {lookup}=setup(t);
  const booth='C109 3日目 東1 ク-56ab';
  for (const suffix of [' 新刊『見本』','\n「見本」','『見本』 500円',' 委託『見本』','『見本』と「別の名」']) {
    const r=await lookup({search:[booth+suffix,'C108 3日目 東1 ク-56ab『旧名』','COMITIA C109 3日目 東1 ク-56ab『他展』']});
    assert.equal(r.status,'found');
    assert.equal(r.circleName,undefined);
  }
});

test('single-circle refresh combines current menu and profile, checks the pin only if needed and rejects conflicts',async t=>{
  t.mock.method(Date,'now',()=>Date.UTC(2026,11,17));
  const env={COMITOMO_LOCAL_DEVELOPMENT:true,X_BEARER_TOKEN:'fixture',
    DB:{prepare:()=>({bind:()=>({run:()=>({meta:{changes:1}}),first:()=>null})})}};
  const path='/api/personal/artwork';
  const user={id:'11111',username:account,name:'星印'};
  const menu='C109 お品書き\n3日目 東１ ク-56ab『星の見本』';
  let texts=[menu,'C108 お品書き 1日目 西2 あ12b','COMITIA 東1 ク-07b'];
  let pins=0,hasPin=true;
  t.mock.method(globalThis,'fetch',async target=>{
    const url=new URL(target);
    if (url.pathname==='/2/tweets/search/all') return Response.json({
      data:texts.map((text,i)=>({id:String(8765432-i),text,author_id:user.id,attachments:{media_keys:['qa']}})),
      includes:{users:[user],media:[{media_key:'qa',type:'photo',url:'https://pbs.twimg.com/media/example.png'}]}});
    assert.equal(url.pathname,'/2/users/by/username/'+account);
    pins++;
    if (!hasPin) return Response.json({data:user});
    return Response.json({data:{...user,pinned_tweet_id:'912345'},includes:{
      tweets:[{author_id:user.id,id:'912345',text:notice,created_at:'2026-11-06T01:00:00Z'}]}});
  });
  const run=async()=>{
    const response=await api(new Request('https://example.test'+path,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({event:'C109',account,menu:true,profile:true,refresh:true,refreshCircle:true,
        knownSource:'https://x.com/i/web/status/8765432'})}),env,path);
    assert.equal(response.status,200);
    return response.json();
  };
  const current=await run();
  assert.deepEqual(current.placement,{day:3,hall:'东1',booth:'ク-56ab'});
  assert.equal(current.circleName,'星の見本');
  assert.equal(current.artist,'星印');
  assert.ok(current.unchanged);
  assert.equal(pins,0);
  texts=['C109 お品書き'];
  const pinned=await run();
  assert.deepEqual(pinned.placement,{day:1,hall:'东3',booth:'ア-63ab'});
  assert.equal(pinned.circleName,'星の見本');
  assert.equal(pins,1);
  texts=[menu,'C109 3日目 東1 ク03a'];
  const conflict=await run();
  assert.equal(conflict.placementConflict,true);
  assert.equal(conflict.items,undefined);
  assert.equal(pins,1);
  hasPin=false;
  user.name='星印☃️3日目西1-あ23ab';
  texts=['C109 お品書き'];
  const refreshed=await run();
  assert.deepEqual(refreshed.placement,{day:3,hall:'西1',booth:'あ-23ab'});
  assert.equal(refreshed.artist,'星印☃️');
});

test('multiple dates remain paired with their own booth, source and circle',async t=>{
  const {lookup}=setup(t);
  const first='C109 1日目 東1 ア14a「架空の森」';
  const last='C109 お品書き 12/31(木) 西め-57ab「架空の海」';
  for (const search of [[last,first,last],[first+' / '+last],[first+'\n12/31(木) 西め57ab「架空の海」']]) {
    const r=await lookup({search});
    assert.equal(r.status,'multiple');
    assert.deepEqual(r.placements.map(({placement,circleName})=>[placement.day,placement.hall,placement.booth,circleName]),
      [[1,'东1','ア-14a','架空の森'],[3,'西','め-57ab','架空の海']]);
    assert.ok(r.placements.every(p=>p.source.startsWith('https://x.com/i/web/status/')));
  }
  for(const search of [[first,first.replace('14a','13a')],[first,first.replace('14a','14ab'),first.replace('14a','14b')]]) {
    const r=await lookup({search});
    assert.equal(r.status,'ambiguous');
    assert.equal(r.placements,undefined);
  }
  for(const other of ['COMITIA '+last,'お手伝い '+last,last.replace('C109','C108')]){
    assert.equal((await lookup({search:[first,other]})).placement.day,1);
  }
});

test('refresh selects only the requested menu and can recover a pinned sheet outside the search page',async t=>{
  t.mock.method(Date,'now',()=>Date.UTC(2026,11,20));
  const env={COMITOMO_LOCAL_DEVELOPMENT:true,X_BEARER_TOKEN:'fixture',DB:{prepare:()=>({bind:()=>({run:()=>({meta:{changes:1}}),first:()=>null})})}};
  const user={id:'12345',username:account,name:'星印@C109 12/31西め-57a',pinned_tweet_id:'900001'};
  const sample=(id,text)=>({id,author_id:user.id,created_at:'2026-12-18T08:00:00Z',text,attachments:{media_keys:[id]}});
  const first=sample('900002','C109 お品書き 1日目 東1 ア14a「架空の森」');
  const last=sample('900001','❄️#C109 お品書き❄️\n12/31(木) 西め-57ab「架空の海」\n新刊セット ￥3,000');
  const includes={users:[user],media:[first,last].map(({id})=>({media_key:id,type:'photo',url:'https://pbs.twimg.com/media/'+id+'.jpg'}))};
  let posts=[first,last],pin=last;
  const calls=[];
  t.mock.method(globalThis,'fetch',async target=>{
    const {pathname}=new URL(target);
    calls.push(pathname);
    if (pathname==='/2/tweets/search/all') return Response.json({data:posts,includes});
    if (pathname==='/2/users/by/username/'+account) return Response.json({data:user,includes:{tweets:[pin]}});
    assert.equal(pathname,'/2/tweets/'+last.id);
    return Response.json({data:last,includes});
  });
  async function refresh(id) {
    calls.length=0;
    const route='/api/personal/artwork';
    const res=await api(new Request('https://example.test'+route,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({event:'C109',account,profile:true,menu:true,refresh:true,refreshCircle:true,knownSource:'https://x.com/i/web/status/'+id})}),env,route);
    assert.equal(res.status,200);
    return res.json();
  }
  for (const search of [[first,last],[last,first]]) {
    posts=search;
    const r=await refresh(first.id);
    assert.equal(r.menuDay,1);
    assert.equal(r.placementConflict,undefined);
    assert.equal(r.placements.length,2);
    assert.equal(r.unchanged,true);
    assert.ok(r.menuArt.url.includes(first.id));
    assert.deepEqual(r.otherMenus.map(m=>m.day),[3]);
    assert.ok(r.otherMenus[0].menuArt.url.includes(last.id));
    assert.equal(calls.length,1);
  }
  posts=[{...first,text:'C109 新刊のお知らせ'}];
  const result=await refresh(last.id);
  assert.equal(result.circleName,'架空の海');
  assert.equal(result.unchanged,true);
  assert.equal(calls.length,3);
  pin={...last,author_id:'987654'};
  assert.equal((await refresh(last.id)).menuArt,undefined);
  assert.equal(calls.length,2);
});

test('circle name recheck can match an exact menu caption and the creator beside a double booth',async t=>{
  const author={id:'12345',name:'架空ペン@C109 12/31西め-57ab',username:'fiction121'};
  const post={id:'987651',author_id:author.id,text:'❄️#C109 お品書き❄️\n12/31(木) 西め-57ab「QA STUDIO」\n・新刊セット ￥3,000\nカタログ表紙記念',attachments:{media_keys:['q']}};
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(new URL(url).pathname,'/2/tweets/search/all');
    return Response.json({data:[post],includes:{users:[author],media:[{media_key:'q',type:'photo',url:'https://pbs.twimg.com/media/test.png'}]}});
  });
  const env={COMITOMO_LOCAL_DEVELOPMENT:true,X_BEARER_TOKEN:'fixture',DB:{prepare:()=>({bind:()=>({run:()=>({meta:{changes:1}}),first:()=>null})})}};
  const route='/api/personal/artwork';
  const response=await api(new Request('https://example.test'+route,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({circleName:'QA STUDIO',event:'C109',menu:true,profile:true,refresh:true,refreshCircle:true,knownSource:'https://x.com/i/web/status/987651'})}),env,route);
  const m=await response.json();
  assert.equal(m.artist,'架空ペン');
  assert.equal(m.circleName,'QA STUDIO');
  assert.equal(m.account,author.username);
  assert.deepEqual(m.placement,{day:3,hall:'西',booth:'め-57ab'});
  assert.ok(m.unchanged);
  assert.ok(m.menuArt);
});

test('a spaced profile day resolves an otherwise undated booth without splitting a conflicting caption',async t=>{
  const {lookup,calls}=setup(t);
  const pin={text:'【C109お品書き】12/31（木）2日目 東2ホール ス-14ab「星の見本」'};
  const profile={name:'試作工房☆C109 3 日目東2ス14ab'};
  assert.equal((await lookup({pin})).status,'missing');
  const count=calls.length;
  const result=await lookup({pin,profile});
  assert.equal(result.status,'found');
  assert.equal(result.artist,'試作工房☆');
  assert.deepEqual(result.placement,{day:3,hall:'东2',booth:'ス-14ab'});
  assert.equal(result.placements,undefined);
  assert.equal(calls.length,count);
  for (const name of ['C109 ３　日目(水)東2ス14ab','C108 3 日目東2ス14ab','C109 3 日目東2ス14ab 欠席']) {
    assert.equal(xDisplayName('試作☆'+name,'C109').placement,undefined);
  }
});

test('seasonal attendance labels preserve a stated day without inventing a table half or hall',async t=>{
  const {lookup,calls}=setup(t);
  const query=(suffix,text)=>lookup({pin:{text},profile:{name:'試作工房☆'+suffix,pinned_tweet_id:text?'987654321':null}});
  for(const [suffix,place] of [
    ['3日目西1-あ23ab',{day:3,hall:'西1',booth:'あ-23ab'}],
    ['３日目西１－あ２３ａｂ',{day:3,hall:'西1',booth:'あ-23ab'}],
    ['冬コミ三日目 東２−ス14',{day:3,hall:'东2',booth:'ス-14'}],
    ['冬コミ3日目ス14',{day:3,booth:'ス-14'}],
    ['＠冬コミ・３日目【ス－１４ｂ】',{day:3,booth:'ス-14b'}],
    ['冬コミケ三日目 東２ス14',{day:3,hall:'东2',booth:'ス-14'}],
    ['冬コミ12/30(水)',{day:2}],['冬コミ 木曜日',{day:3}],
    ['冬コミ1日目',{day:1}],['C109・1日目ウ29ab',{day:1,booth:'ウ-29ab'}]
  ]) {
    const result=await query(suffix);
    assert.equal(result.status,'found',suffix);
    assert.deepEqual(result.placement,place);
    assert.equal(result.artist,'試作工房☆');
    assert.equal(calls.length,2);
  }
  for (const suffix of ['C108・3日目西1-あ23ab','3日目西1-あ23ab 欠席','冬コミ','冬コミ新刊','冬コミ3日目(火)ス14','冬コミ3日目ス14 欠席します',
    '夏コミ3日目東ス14a','昨年の冬コミ3日目ス14','2025年冬コミ3日目ス14','冬コミ3日目ス14 COMITIA160',
    '冬コミ3日目ス14/1日目ウ29a','冬コミ 売り子 3日目東2ス14a','冬コミ4日目ス14','C108 冬コミ3日目ス14']) {
    assert.equal((await query(suffix)).status,'missing',suffix);
  }
  const old=await query('冬コミ3日目ス14','C109 3日目 東2ス14b');
  assert.deepEqual(old.placement,{day:3,hall:'东2',booth:'ス-14b'});
  assert.equal((await query('冬コミ3日目ス14','C109 2日目 東2ス14b')).status,'ambiguous');
  assert.deepEqual(xDisplayName('試作☆夏コミ二日目ウ29','C108').placement,{day:2,booth:'ウ-29'});
  const partial={day:3,hall:'东2',booth:'ス-14',name:'A',x:'qa_alpha'};
  assert.ok(compatiblePlacement(partial,{booth:'ス-14b'}));
  assert.ok(!compatiblePlacement(partial,{booth:'ス-13b'}));
  assert.ok(!compatiblePlacement({booth:'ス-14a'},{booth:'ス-14b'}));
  assert.ok(!sameCircle(partial,{...partial,name:'B',x:'qa_beta'}));
});

test('an exhibitor announcement without a visit date keeps its numbered booth for review',async t=>{
  const {lookup}=setup(t);
  const result=await lookup({search:['コミックマーケット109 西4ホール 企業ブース番号 1271(星印販売部)']});
  assert.equal(result.status,'found');
  assert.deepEqual(result.placement,{day:0,hall:'西4',booth:'1271'});
  assert.equal(result.circleName,'星印販売部');
  const dated=await lookup({search:['C109 西4ホール 企業ブース番号 1271','C109 12/30 企業ブース番号1271 お品書き']});
  assert.deepEqual(dated.placement,{day:2,hall:'西4',booth:'1271'});
});

test('compact profile pairs are kept together and verified against same-day announcements',async t=>{
  const {lookup}=setup(t);
  const profile={name:'雲の標本@C109 2日目A31ab 3日目W46ab',pinned_tweet_id:null};
  for (const name of [profile.name,'雲の標本@C109 2 日目A31ab 3　日目W46ab','雲の標本＠Ｃ１０９ ２日目Ａ３１ａｂ／３日目Ｗ４６ａｂ']) {
    const r=await lookup({profile:{...profile,name}});
    assert.equal(r.status,'multiple');
    assert.equal(r.artist,'雲の標本');
    assert.deepEqual(r.placements.map(e=>[e.placement.day,e.placement.booth,e.source]),
      [[2,'A-31ab','https://x.com/'+account],[3,'W-46ab','https://x.com/'+account]]);
  }
  const pin={text:'冬コミ新刊情報 頒布場所は【2日目 東7 A31ab】と【3日目 東7 W46ab】です。'};
  const r=await lookup({profile:{name:profile.name},pin});
  assert.equal(r.status,'multiple');
  assert.ok(r.placements.every(e=>e.placement.hall==='东7' && e.source.endsWith('/987654321')));
  assert.equal((await lookup({profile:{name:profile.name},pin:{text:'C109 2日目 東7A32ab'}})).status,'ambiguous');
  for(const suffix of ['C108 2日目A31ab 3日目W46ab','C109 2日目A31ab 2日目W46ab',
    'C109 2日目A31ab 3日目W46ab 欠席','C109 2日目A31ab 3日目W46ab COMITIA','C109 2日目 3日目 A31ab W46ab']) {
    assert.equal((await lookup({profile:{...profile,name:'雲@'+suffix}})).placements,undefined);
  }
  for (const prefix of ['前回の','C108 ','COMITIA ','売り子 ','VketReal ']) {
    assert.equal((await lookup({pin:{text:prefix+pin.text}})).placements,undefined);
  }
});

test('one illustrated announcement can confirm two days with the same menu',async t=>{
  t.mock.method(Date,'now',()=>Date.UTC(2026,11,24));
  const author={id:'76543',username:account,name:'架空の庭'};
  const text='【庭園】#C109お品書き🌟\n💛1日目 西2ホール あ-12ab\n🩵2日目 東3ホール ア-32b\n冬コミ2日間参加しております！';
  const post={id:'987654',author_id:author.id,text,created_at:'2026-12-23T03:00:00Z',attachments:{media_keys:['q']}};
  const includes={users:[author],media:[{media_key:'q',type:'photo',url:'https://pbs.twimg.com/media/sample.png'}]};
  let analysis;
  t.mock.method(globalThis,'fetch',async (target,init)=>{
    if (new URL(target).pathname==='/v1/responses') {
      analysis=JSON.parse(init.body).text.format.schema;
      const items=[[],[1],[2]].map((days,i)=>({days,name:'Sample '+i,kind:'single',price:300,purchasable:true,imageIndex:0,imageBox:[0,0,400,400]}));
      return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({items})}]}]});
    }
    const {pathname}=new URL(target);
    if (pathname==='/2/users/by/username/'+account) return Response.json({data:author});
    assert.equal(pathname,'/2/tweets/search/all');
    return Response.json({data:[post],includes});
  });
  const env={COMITOMO_LOCAL_DEVELOPMENT:true,X_BEARER_TOKEN:'fixture',DB:{prepare:()=>({bind:()=>({run:()=>({meta:{changes:1}}),first:()=>null})})}};
  const route='/api/personal/artwork',source='https://x.com/i/web/status/'+post.id;
  const res=await api(new Request('https://example.test'+route,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({event:'C109',account,profile:true,menu:true,refresh:true,refreshCircle:true,knownSource:source})}),env,route);
  assert.equal(res.status,200);
  const r=await res.json();
  assert.deepEqual(r.placements.map(e=>[e.placement.day,e.placement.booth]),[[1,'あ-12ab'],[2,'ア-32b']]);
  assert.equal(r.menuDay,1);
  assert.equal(r.otherMenus[0].day,2);
  assert.equal(r.otherMenus[0].source,r.source);
  env.OPENAI_API_KEY='fixture';
  const parsed=await api(new Request('https://example.test'+route,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({event:'C109',account,profile:true,menu:true,refresh:true})}),env,route);
  const menu=await parsed.json();
  assert.deepEqual(analysis.properties.items.items.properties.days.items.enum,[1,2]);
  assert.deepEqual(menu.items.map(item=>item.days),[undefined,[1],[2]]);
});

test('a common menu can name its dates in prose and keep the booth pairs in the profile',async t=>{
  t.mock.method(Date,'now',()=>Date.UTC(2026,11,26));
  const author={id:'76543',username:account,name:'見本@C109 1日目東キ22a3日目東Ｒ47b'};
  const post={id:'987655',author_id:author.id,created_at:'2026-12-24T12:00:00Z',attachments:{media_keys:['q']}};
  const includes={users:[author],media:[{media_key:'q',type:'photo',url:'https://pbs.twimg.com/media/fiction.png'}]};
  const calls=[];
  let schema;
  t.mock.method(globalThis,'fetch',async (target,init)=>{
    const {pathname}=new URL(target);
    calls.push(pathname);
    if (pathname==='/2/tweets/search/all') return Response.json({data:[post],includes:{users:[author]}});
    if (pathname==='/2/tweets/'+post.id) return Response.json({data:post,includes});
    assert.equal(pathname,'/v1/responses');
    schema=JSON.parse(init.body).text.format.schema;
    const items=[[],[3]].map((days,i)=>({days,name:i?'カード':'本',kind:'single',price:300,purchasable:true,imageIndex:0,imageBox:[0,0,400,400]}));
    return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({items,conflictingEvent:false})}]}]});
  });
  const env={COMITOMO_LOCAL_DEVELOPMENT:true,X_BEARER_TOKEN:'fixture',OPENAI_API_KEY:'fixture',DB:{prepare:()=>({bind:()=>({run:()=>({meta:{changes:1}}),first:()=>null})})}};
  const path='/api/personal/artwork';
  for (const text of ['C109のお品書き！１日目も３日目も同じ内容です。カードは３日目のみ頒布。','COMIC MARKET109 お品書き 2026/12/29、31 キ22a & R47b']) {
    post.text=text;
    calls.length=0;
    const res=await api(new Request('https://example.test'+path,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({event:'C109',account,menu:true,profile:true,refresh:true,refreshCircle:true,incremental:true})}),env,path);
    const result=await res.json();
    assert.equal(res.status,200,JSON.stringify(result));
    assert.deepEqual(calls,['/2/tweets/search/all','/2/tweets/'+post.id,'/v1/responses']);
    assert.equal(result.menuDay,1);
    assert.deepEqual(result.menuPlacement,{day:1});
    assert.deepEqual(result.otherMenus.map(m=>[m.day,m.source]),[[3,result.source]]);
    assert.deepEqual(result.placements.map(p=>p.placement.booth),['キ-22a','R-47b']);
    assert.deepEqual(schema.properties.items.items.properties.days.items.enum,[1,3]);
    assert.deepEqual(result.items.map(item=>item.days),[undefined,[3]]);
  }
});

test('a pinned two-page menu lists date, booth and quoted circle on separate bullet lines',async t=>{
  t.mock.method(Date,'now',()=>Date.UTC(2026,11,29));
  const env={COMITOMO_LOCAL_DEVELOPMENT:true,X_BEARER_TOKEN:'fixture',DB:{prepare:()=>({bind:()=>({run:()=>({meta:{changes:1}}),first:()=>null})})}};
  const user={id:'12345',username:account,name:'見本@C109_2日目【東ア26ab】',pinned_tweet_id:'901002'};
  const pin={id:user.pinned_tweet_id,author_id:user.id,created_at:'2026-12-20T10:00:00Z',
    text:'【C109 冬コミ お品書き】\n◆12月30日（水）2日目\n◆東ア26ab\n◆サークル「架空×NOTE」\n新刊『架空の本』 B5/140P/フルカラー￥3,000',
    attachments:{media_keys:['front','back']}};
  const media=pin.attachments.media_keys.map(key=>({media_key:key,type:'photo',url:'https://pbs.twimg.com/media/'+key+'.jpg'}));
  const calls=[];
  t.mock.method(globalThis,'fetch',async target=>{
    const {pathname}=new URL(target);
    calls.push(pathname);
    if (pathname==='/2/tweets/search/all') return Response.json({data:[],meta:{result_count:0}});
    if (pathname==='/2/users/by/username/'+account) return Response.json({data:user,includes:{tweets:[pin]}});
    assert.equal(pathname,'/2/tweets/'+pin.id);
    return Response.json({data:pin,includes:{users:[user],media}});
  });
  const route='/api/personal/artwork';
  const res=await api(new Request('https://example.test'+route,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({event:'C109',account,profile:true,menu:true,refresh:true,refreshCircle:true})}),env,route);
  assert.equal(res.status,200);
  const result=await res.json();
  assert.deepEqual(result.placement,{day:2,hall:'东',booth:'ア-26ab'});
  assert.equal(result.menuDay,2);
  assert.equal(result.circleName,'架空×NOTE');
  assert.deepEqual(result.menuArt,{url:media[0].url,pages:[media[1].url]});
  assert.equal(calls.length,3);
});
