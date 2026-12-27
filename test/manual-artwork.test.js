import test from 'node:test';
import assert from 'node:assert/strict';
import {api,editionArtwork,findCircleCover} from '../worker/api.js';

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
  return {calls,env,run:extra=>editionArtwork(null,env,{...query,...extra})};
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

const notice={id:'92501',author_id:user.id,created_at:'2026-11-10T09:00:00Z',
  text:'◎貴方のサークル「雨の庭。」は、火曜日 東地区 東１ホール ア09ab に配置されました。\n\n当選感謝！',
  attachments:{media_keys:['a','b']}};
const cuts=['b','a'].map(media_key=>({media_key,type:'photo',url:'https://pbs.twimg.com/media/'+media_key+'.png'}));

test('untagged double-booth announcement keeps both cuts in post order with one media lookup',async t=>{
  const {calls,run}=fixture(t,url=>url.pathname.endsWith('/all')?{data:[notice],includes:{users:[user]}}:
    {data:notice,includes:{users:[user],media:cuts}});
  const result=await run({cover:true});
  assert.deepEqual(calls.map(c=>c.pathname),['/2/tweets/search/all','/2/tweets/92501']);
  assert.equal(result.placementImage,true);
  assert.deepEqual(result.coverPlacement,{day:1,hall:'东1',booth:'ア-09ab'});
  assert.equal(result.cover.url,cuts[1].url);
  assert.deepEqual(result.coverChoices.map(c=>c.url),[cuts[1].url,cuts[0].url]);
  assert.equal(result.menuArt,undefined);
});

test('do not expand unrelated, withdrawn, consignment or out-of-season allocation photos',async t=>{
  const data=['COMITIA','前回','C108','ゲスト参加','委託','今回は欠席','新刊表紙'].map(text=>({...notice,text:notice.text+text}));
  data.push({...notice,created_at:'2025-11-09T02:00:00Z'},{...notice,author_id:'other'});
  const {calls,run}=fixture(t,{data,includes:{users:[user]}});
  assert.equal((await run({cover:true})).cover,undefined);
  assert.equal(calls.length,1);
});

test('explicit cut wins over allocation images without reading both posts',async t=>{
  const cut={...notice,id:'92502',text:'C109 サクカ'};
  const {calls,run}=fixture(t,url=>url.pathname.endsWith('/all')?{data:[notice,cut],includes:{users:[user]}}:
    {data:cut,includes:{users:[user],media:cuts}});
  const result=await run({cover:true});
  assert.equal(result.coverSource,'https://x.com/i/web/status/92502');
  assert.equal(calls.length,2);
});

test('manual cover URL keeps the two photos and requires the same author and post ID',async t=>{
  const {calls,env}=fixture(t,{data:notice,includes:{users:[user],media:cuts}});
  const request={event,account,source:'https://x.com/i/web/status/'+notice.id};
  const result=await findCircleCover(null,env,request);
  assert.equal(result.source,request.source);
  assert.deepEqual(result.coverChoices.map(c=>c.url),[cuts[1].url,cuts[0].url]);
  assert.equal(calls.length,1);
  await assert.rejects(findCircleCover(null,env,{...request,account:'qa_other'}));
  await assert.rejects(findCircleCover(null,env,{...request,source:request.source+'1'}));
});

test('manual refresh recovers a seasonal attendance day when no menu has been posted',async t=>{
  const {calls,run}=fixture(t,url=>url.pathname.includes('/by/username/')?
    {data:{...user,name:'試作工房☆冬コミ三日目ス14'}}:{meta:{result_count:0}});
  const result=await run({cover:true,profile:true,refreshCircle:true,incremental:false});
  assert.deepEqual(result.placement,{day:3,booth:'ス-14'});
  assert.equal(result.artist,'試作工房☆');
  assert.equal(calls.filter(u=>u.pathname.includes('/by/username/')).length,1);
});

test('bulk repair keeps the cursor and checks a missing date even on an empty page',async t=>{
  const {calls,run}=fixture(t,url=>url.pathname.includes('/by/username/')?
    {data:{...user,name:'試作工房☆冬コミ三日目ス14'}}:{meta:{result_count:0}});
  const after=stamp-3600000;
  const result=await run({after,profile:true,checkDay:true});
  assert.deepEqual(result.placement,{day:3,booth:'ス-14'});
  assert.equal(result.noUpdates,true);
  assert.equal(calls.length,2);
  assert.equal(Date.parse(calls[0].searchParams.get('start_time')),after);
  assert.equal(calls[1].searchParams.has('expansions'),false);
  const complete=await run({after,profile:true});
  assert.equal(calls.length,3);
  assert.equal(complete.noUpdates,true);
});

test('an exhibitor sales sheet retains both pages and ignores mail-order promotions',async t=>{
  const row=(id,text)=>({id,text,author_id:user.id,attachments:{media_keys:['a','b']}});
  const sheet=row('92221','C109 西４ホール 企業ブース No.１２７１ 販売グッズ一覧');
  const data=[row('92224','C109 企業ブース 1271 通販専用お品書き'),
    row('92223','C109 企業ブース 1271 事後通販限定 グッズ一覧'),row('92222','C108 企業ブース 1271 お品書き'),sheet];
  const media=['a','b'].map(media_key=>({media_key,type:'photo',url:'https://pbs.twimg.com/media/'+media_key+'.png'}));
  const {calls,run}=fixture(t,url=>url.pathname.endsWith('/all')?{data,includes:{users:[user]}}:
    {data:sheet,includes:{users:[user],media}});
  const result=await run({knownSource:'https://x.com/i/web/status/92221'});
  assert.deepEqual(calls.map(c=>c.pathname),['/2/tweets/search/all','/2/tweets/92221']);
  assert.equal(result.menuArt.pages.length,1);
  assert.deepEqual(result.placement,{day:0,hall:'西4',booth:'1271'});
  assert.equal(result.circleName,user.name);
});

test('caption-only distribution menu titles qualify without a booth and keep all attached pages',async t=>{
  const row=(id,text)=>({id,text,author_id:user.id,attachments:{media_keys:['a','b']}});
  const sheet=row('93451','C109 Cloud Garden 頒布物MENUです');
  const data=[row('93458','C109 頒布物MENUは後日公開'),row('93457','C109 頒布物メニュー 準備中'),
    row('93456','C109 頒布物MENU 通販専用'),row('93455','C109 頒布物MENUは明日公開予定'),
    row('93454','COMITIA 頒布物MENU'),row('93453','C108 頒布物MENU'),row('93452','C109 Cafe MENU'),sheet];
  const media=['a','b'].map(media_key=>({media_key,type:'photo',url:'https://pbs.twimg.com/media/'+media_key+'.png'}));
  const {calls,run}=fixture(t,url=>url.pathname.endsWith('/all')?{data,includes:{users:[user]}}:
    {data:sheet,includes:{users:[user],media}});
  const knownSource='https://x.com/i/web/status/93451';
  for (const title of ['頒布物MENUです','頒布物 Ｍｅｎｕ','頒布物のメニュー','頒布品 menu']) {
    sheet.text='C109 Cloud Garden '+title;
    const result=await run({knownSource});
    assert.equal(result.source,knownSource,title);
    assert.equal(result.menuArt.pages.length,1);
    assert.equal(result.unchanged,true);
    assert.deepEqual(calls.splice(0).map(c=>c.pathname),['/2/tweets/search/all','/2/tweets/93451']);
  }
});

test('missing cover uses one recent original photo, without widening the menu cursor',async t=>{
  const picture={id:'95123',author_id:user.id,created_at:'2026-12-18T02:00:00Z',text:'冬の一枚',attachments:{media_keys:['a']}};
  const rows=[{...picture,text:'冬コミ お品書き',id:'96111'},{...picture,text:'C108 作品'},
    {...picture,text:'コミティア 新作'},{...picture,referenced_tweets:[{type:'quoted'}]},
    {...picture,created_at:'2026-10-02T04:00:00Z'},{...picture,possibly_sensitive:true},picture];
  const {run,calls}=fixture(t,url=>url.pathname.endsWith('/all')?
    {meta:{result_count:0}}:url.pathname.includes('/by/username/')?{data:user}:
    url.pathname.endsWith('/tweets')?{data:rows.slice(-5),includes:{users:[user]}}:
    {data:picture,includes:{users:[user],media:cuts}});
  const r=await run({after:stamp-800000,cover:true,recentCover:true});
  assert.equal(r.cover.url,'https://pbs.twimg.com/media/a.png');
  assert.equal(r.recentCover,true);
  assert.equal(r.menuArt,undefined);
  assert.equal(r.noUpdates,undefined);
  assert.equal(calls.length,4);
  assert.equal(Date.parse(calls[0].searchParams.get('start_time')),stamp-800000);
  assert.equal(calls[2].searchParams.get('max_results'),'5');
  assert.equal(calls[2].searchParams.get('expansions'),'author_id');
  assert.equal(calls[3].pathname,'/2/tweets/95123');
  rows.pop();
  assert.equal((await run({cover:true,recentCover:true})).cover,undefined);
  assert.equal(calls.length,7);
});

test('recent photo fallback never takes a menu, repost, protected account or changed attachment',async t=>{
  const photo={id:'94444',text:'冬の絵',author_id:user.id,created_at:'2026-12-18T02:00:00Z',attachments:{media_keys:['a']}};
  let full;
  const {run}=fixture(t,url=>url.pathname.endsWith('/all')?{data:[photo],includes:{users:[user]}}:full);
  for (const [changes,author=user,image={}] of [[{text:'おしながき'}],[{referenced_tweets:[{}]}],[{}, {...user,protected:true}],[{},user,{alt_text:'頒布物一覧'}],[{author_id:'00000'}]]) {
    full={data:{...photo,...changes},includes:{users:[author],media:[{...cuts[1],...image}]}};
    assert.equal((await run({cover:true,recentCover:true})).cover,undefined);
  }
});

test('a confirmed cut takes priority and needs no recent-photo query',async t=>{
  const {run,calls}=fixture(t,url=>({data:url.pathname.endsWith('/all')?[notice]:notice,includes:{users:[user],media:cuts}}));
  const result=await run({cover:true,recentCover:true});
  assert.equal(result.placementImage,true);
  assert.equal(result.recentCover,undefined);
  assert.equal(calls.length,1);
});

test('a complete recent page checkpoints active accounts even with earlier pages',async t=>{
  const page={meta:{next_token:'next'},includes:{users:[user]},data:Array.from({length:20},(_,i)=>({
    id:String(90000-i),author_id:user.id,created_at:new Date(stamp-600000-i*1000).toISOString(),text:'C109'}))};
  const {run,calls}=fixture(t,()=>page);
  const result=await run({});
  assert.equal(result.through,stamp-120000);
  page.data.pop();
  assert.equal((await run({after:result.through})).through,undefined);
  assert.equal(Date.parse(calls[1].searchParams.get('start_time')),result.through);
});

test('only verified public profile images qualify when no photos are available',async t=>{
  const profile={...user,protected:false,profile_image_url:'https://pbs.twimg.com/profile_images/12345/avatar_normal.jpg'};
  const {run,calls}=fixture(t,url=>url.pathname.includes('/by/username/')?{data:profile}:{meta:{result_count:0}});
  const check=()=>run({cover:true,recentCover:true});
  const found=await check();
  assert.equal(found.avatarCover,true);
  assert.equal(found.cover.url,profile.profile_image_url);
  assert.equal(calls.length,2);
  profile.protected=true;
  assert.equal((await check()).cover,undefined);
  profile.protected=false;
  profile.profile_image_url='https://example.test/profile_images/12345/avatar.jpg';
  assert.equal((await check()).cover,undefined);
});

test('a public avatar reuses author metadata without expanding unrelated photos or a timeline',async t=>{
  const profile={...user,protected:false,profile_image_url:'https://pbs.twimg.com/profile_images/12345/qa_normal.jpg'};
  const photo={id:'94321',author_id:profile.id,created_at:'2026-12-18T02:00:00Z',text:'C109 新刊',attachments:{media_keys:['a']}};
  const {calls,run}=fixture(t,{data:[photo],includes:{users:[profile]}});
  const after=stamp-600000;
  const found=await run({after,cover:true,recentCover:true});
  assert.equal(found.cover.url,profile.profile_image_url);
  assert.equal(found.avatarCover,true);
  assert.equal(calls.length,1);
  assert.equal(Date.parse(calls[0].searchParams.get('start_time')),after);
  const menuOnly=await run({incremental:false});
  assert.equal(menuOnly.avatarCover,true);
  assert.equal(calls.length,2);
});

test('a menu refresh keeps the official cut ahead of the public avatar with one search',async t=>{
  const profile={...user,protected:false,profile_image_url:'https://pbs.twimg.com/profile_images/12345/qa_normal.jpg'};
  const {calls,run}=fixture(t,{data:[notice],includes:{users:[profile],media:cuts}});
  const result=await run({incremental:false});
  assert.equal(result.cover.url,cuts[1].url);
  assert.equal(result.avatarCover,undefined);
  assert.equal(calls.length,1);
});
