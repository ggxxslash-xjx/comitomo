import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {api} from '../worker/api.js';

test('reuses public X menus and cover posts across groups without reusing private instructions',async t=>{
  const sqlite=new DatabaseSync(':memory:');
  const migrations=new URL('../drizzle/',import.meta.url);
  for (const file of (await readdir(migrations)).filter(name=>name.endsWith('.sql')).sort()) {
    sqlite.exec(await readFile(new URL(file,migrations),'utf8'));
  }
  const db={
    prepare(sql) {
      const stmt=sqlite.prepare(sql);
      return {bind:(...args)=>({first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})})};
    },
    async batch(commands) {return commands.map(command=>command.run());}
  };
  let x=0, ai=0;
  let releasePost, reportStart;
  const started=new Promise(resolve=>{reportStart=resolve;});
  const hold=new Promise(resolve=>{releasePost=resolve;});
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    if (String(url).startsWith('https://api.x.com/')) {
      x++;
      const address=new URL(url);
      if (address.pathname.includes('/search/')) {
        const archive=address.pathname.endsWith('/all');
        assert.match(address.searchParams.get('query'),/^from:sample_artist /);
        if (archive) assert.equal(address.searchParams.get('end_time'),'2026-08-17T00:00:00Z');
        return Response.json({data:[
          {id:'98765432109',author_id:'other',text:'C109 お品書き'},
          {id:'98765432110',author_id:'artist',text:archive?'C108 お品書き':'C108 おしながき'},
          {id:'98765432111',author_id:'artist',text:'C109 12/30 東2 ア49a お品書き'}
        ],includes:{users:[{id:'artist',username:'sample_artist',name:'作家名'},{id:'other',username:'not_the_artist'}]}});
      }
      if (x===1) {reportStart();await hold;}
      if (address.pathname.endsWith('/67890123456')) return Response.json({
        data:{id:'67890123456',author_id:'artist',text:'C108 8/15 南1 a39ab お品書き'},
        includes:{users:[{id:'artist',username:'sample_artist'}]}
      });
      return Response.json({
        data:{id:'12345678901',author_id:'artist',text:'お品書き',attachments:{media_keys:['a']}},
        includes:{users:[{id:'artist',username:'sample_artist'}],
          media:[{media_key:'a',url:'https://pbs.twimg.com/media/test.jpg',width:1000,height:1500}]}
      });
    }
    ai++;
    const request=JSON.parse(options.body);
    assert.equal(request.model,'gpt-6.2-sol');
    assert.equal(request.reasoning.effort,'low');
    const items=[{name:'新刊',kind:'single',price:1200,stock:'unknown',evidence:'',purchasable:true,imageIndex:0,imageBox:[10,10,800,800]}];
    return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({items})}]}]});
  });
  const env={COMITOMO_LOCAL_DEVELOPMENT:true,DB:db,X_BEARER_TOKEN:'mock-x',OPENAI_API_KEY:'mock-openai'};
  const call=async(path,input,token,method='POST',status=200)=>{
    const address='https://example.test/api/'+path;
    const response=await api(new Request(address,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(input)}),env,'/api/'+path);
    assert.equal(response.status,status);
    return response.json();
  };
  async function group(name) {
    const {token,myId}=await call('team',{team:name,name},'', 'POST',201);
    const circleId=crypto.randomUUID(), privateId=crypto.randomUUID();
    const privateLine=myId+':'+privateId;
    const stamp=Date.now();
    const updated=await call('member',{revision:0,doc:{name,activeDays:[2],
      circles:[{id:circleId,name:'サークル',day:2,shared:true,x:'sample_artist',products:[{id:privateId,name:'Private item',shared:false}]}],
      completed:[{circleId,at:stamp,shared:true}],
      claims:{[privateLine]:{qty:1,paid:330,at:stamp}}}},token,'PUT');
    assert.deepEqual(updated.members[0].circles[0].products,[]);
    assert.deepEqual(updated.members[0].claims,{});
    assert.deepEqual(updated.members[0].completed,[]);
    return {token,circleId};
  }
  const a=await group('A'), b=await group('B');
  const source='https://x.com/i/web/status/12345678901';
  const pending=call('import-x',{circleId:a.circleId,source},a.token);
  await started;
  try {
    await call('import-x',{circleId:b.circleId,source},b.token,'POST',425);
  } finally {releasePost();}
  const first=await pending;
  assert.equal(first.cached,false);
  const second=await call('import-x',{circleId:b.circleId,source},b.token);
  assert.equal(second.cached,true);
  assert.deepEqual(second.items,first.items);
  assert.deepEqual([x,ai],[1,1]);
  const lookup=await call('public-catalog/lookup',{source},b.token);
  assert.deepEqual(lookup.items,first.items);
  await call('import-x',{circleId:a.circleId,source,description:'member-specific instructions'},a.token);
  assert.deepEqual([x,ai],[2,2]);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM public_catalog_cache').get().n,1);
  assert.equal((await call('public-catalog/cover',{circleId:a.circleId,source},a.token)).cached,false);
  assert.equal((await call('public-catalog/cover',{circleId:b.circleId,source},b.token)).cached,true);
  assert.equal((await call('public-catalog/cover',{circleId:b.circleId},b.token)).source,source);
  assert.deepEqual([x,ai],[3,2]);
  await call('import-x',{circleId:b.circleId,source},a.token,'POST',403);
  const cachedEntries=sqlite.prepare('SELECT count(*) AS n FROM public_catalog_cache');
  const beforeDiscovery=cachedEntries.get().n;
  const discover='public-catalog/discover';
  assert.deepEqual([x,ai],[3,2]);
  const cachedMenu=await call(discover,{account:'sample_artist',event:'C109',source});
  assert.equal(cachedMenu.cached,true);
  assert.deepEqual(cachedMenu.menuArt,{url:'https://pbs.twimg.com/media/test.jpg'});
  await call(discover,{account:'wrong_account',event:'C109',source},'','POST',400);
  const recent=await call(discover,{account:'sample_artist',event:'C109'});
  assert.equal(recent.circle.name,'作家名');
  assert.deepEqual([recent.circle.day,recent.circle.hall,recent.circle.booth],[2,'东2','ア-49a']);
  assert.ok(recent.source.endsWith('/98765432111'));
  const archive=await call(discover,{account:'sample_artist',event:'C108'});
  assert.ok(archive.source.endsWith('/98765432110'));
  assert.equal(cachedEntries.get().n,beforeDiscovery);
  assert.deepEqual([x,ai],[7,4]);
  const mismatch=await call(discover,{account:'sample_artist',event:'C109',source:'https://x.com/i/web/status/67890123456'},'','POST',400);
  assert.equal(mismatch.error,'This X post names a different edition.');
  assert.deepEqual([x,ai],[8,4]);
  const coverSearch='public-catalog/find-cover';
  const publicCover=await call(coverSearch,{account:'sample_artist',event:'C109',source});
  assert.deepEqual(publicCover.cover,{url:'https://pbs.twimg.com/media/test.jpg'});
  await call(coverSearch,{account:'wrong_account',event:'C109',source},'','POST',404);
  assert.equal(cachedEntries.get().n,beforeDiscovery);
  // The team endpoint obtains the account from the member's existing shared circle.
  sqlite.prepare('INSERT INTO public_catalog_cache(cache_key,payload,expires_at) VALUES(?,?,?)').run(
    'shared-placement:v1:C109:sample_artist',JSON.stringify({status:'missing'}),Date.now()+60000);
  const sharedPlacement=await call('team/placement',{circleId:a.circleId,account:'unrelated'},a.token);
  assert.equal(sharedPlacement.cached,true);
  await call('team/placement',{circleId:b.circleId},a.token,'POST',403);
  await call('team/placement',{account:'unrelated'},a.token,'POST',403);
  await call('team/placement',{circleId:a.circleId},'','POST',401);
  const oldKey='placement:v1:C109:former_lookup';
  sqlite.prepare('INSERT INTO public_catalog_cache(cache_key,payload) VALUES(?,?)').run(oldKey,'{}');
  sqlite.exec(await readFile(new URL('0009_clear_legacy_booth_cache.sql',migrations),'utf8'));
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM public_catalog_cache WHERE cache_key=?').get(oldKey).n,0);
  assert.equal(cachedEntries.get().n,beforeDiscovery+1);
  sqlite.close();
});

test('edition artwork verifies the exhibitor and edition, reuses public analysis and never persists a private lookup',async t=>{
  const sqlite=new DatabaseSync(':memory:');
  t.after(()=>sqlite.close());
  const migrations=new URL('../drizzle/',import.meta.url);
  for (const file of (await readdir(migrations)).filter(f=>f.endsWith('.sql')).sort()) sqlite.exec(await readFile(new URL(file,migrations),'utf8'));
  const db={prepare(sql) {
    const statement=sqlite.prepare(sql);
    return {bind:(...args)=>({first:()=>statement.get(...args),run:()=>({meta:statement.run(...args)})})};
  }};
  const env={DB:db,COMITOMO_LOCAL_DEVELOPMENT:true,X_BEARER_TOKEN:'test'};
  const path='/api/personal/artwork';
  const call=async input=>{
    const res=await api(new Request('https://example.test'+path,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({event:'C109',...input})}),env,path);
    assert.equal(res.status,200);
    return res.json();
  };
  const photo=id=>'https://pbs.twimg.com/media/'+id+'.jpg';
  let searches=0, lateMenu=false;
  t.mock.method(globalThis,'fetch',async url=>{
    const target=new URL(url);
    assert.equal(target.origin,'https://api.x.com');
    searches++;
    const q=target.searchParams.get('query');
    assert.ok(target.searchParams.get('tweet.fields').split(',').includes('attachments'));
    if (q.startsWith('"仮名')) {
      const artist=q.split('"')[1];
      const text=(artist==='仮名旧'?'C108':artist==='仮名他'?'COMITIA':'C109')+' サークル「試験工房」で参加します サークルカット'+(artist==='仮名客'?' ゲスト':'');
      const users=(artist==='仮名重複'?['1','2']:['1']).map(id=>({id,username:'mock_artist'+id,name:artist==='仮名引用'?'第三者':artist+' C109 1日目 東1 ア-01a'}));
      return Response.json({data:users.map(u=>({id:'99900'+u.id,author_id:u.id,text:text+' '+artist,attachments:{media_keys:['cut']}})),
        includes:{users,media:[{media_key:'cut',type:'photo',url:photo('fixture_cut'),width:500,height:700}]}});
    }
    if (q.includes('季節工房') || q.startsWith('from:seasonal')) {
      const lookup=q.startsWith('"');
      const data=lookup?[{id:'100000',text:'貴方のサークル「季節工房」は木曜日 南地区 “え” ブロック－12a に配置されています。'}]:[
        {id:'100010',text:'冬コミ おしながき',attachments:{media_keys:['menu']}},
        {id:'100009',text:'あなたのサークル「季節工房」は木曜日 南地区 “え” ブロック－12a に配置されています。',attachments:{media_keys:['cut']}},
        {id:'100020',text:'C108 お品書き',attachments:{media_keys:['other']}},
        {id:'100030',text:'昨年の冬コミ お品書き',attachments:{media_keys:['other']}}];
      return Response.json({data:data.map(p=>({...p,created_at:'2026-11-18T12:00:00Z',author_id:'s'})),includes:{
        users:[{id:'s',username:'seasonal'}],media:['cut','menu','other'].map(id=>({media_key:id,type:'photo',width:600,height:900,url:photo(id).replace('.jpg','?format=jpg&name=large')}))}});
    }
    const posts=q.startsWith('"')?[['111111','artist','C109 サークル「仮工房」で参加します']]:
      [['222222','artist','C108 お品書き'],['333333','other','C109 お品書き'],['444444','artist','C109 サークルカット'],['555555','artist','C109 お品書き 3日目 東1 ク-56ab『見本屋さん』']];
    if (lateMenu && q.startsWith('from:')) posts.push(['666666','artist','C109 改訂版 お品書き']);
    return Response.json({data:posts.map(([id,author_id,text])=>({id,author_id,text,attachments:{media_keys:[id]}})),
      includes:{users:['artist','other'].map(id=>({id,username:id})),media:posts.map(([id])=>({media_key:id,url:photo(id),width:600,height:800}))}});
  });
  const first=await call({circleName:'仮工房',cover:true,menu:true});
  assert.deepEqual([first.account,first.cover.url,first.menuArt.url,first.analysisPending],['artist',photo('444444'),photo('555555'),true]);
  assert.equal((await call({circleName:'他の名',menu:true})).unresolved,true);
  assert.equal(searches,3);
  const byArtist=await call({artistName:'仮名画師',cover:true});
  assert.equal(byArtist.account,'mock_artist1');
  assert.deepEqual(byArtist.matchedCircleNames,['試験工房']);
  assert.equal(byArtist.cover.url,photo('fixture_cut'));
  for (const suffix of ['重複','旧','他','客','引用']) assert.equal((await call({artistName:'仮名'+suffix,cover:true})).unresolved,true);
  assert.equal(searches,9);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM public_catalog_cache').get().n,0);
  sqlite.prepare('INSERT INTO public_catalog_cache(cache_key,payload,expires_at) VALUES(?,?,?)').run('menu:v2:C109:555555',JSON.stringify({items:[{name:'新刊'}]}),Date.now()+60000);
  const cached=await call({account:'artist',menu:true});
  assert.deepEqual(cached.items,[{name:'新刊'}]);assert.equal(cached.cover,undefined);
  const same=await call({account:'artist',menu:true,refresh:true,knownSource:'https://x.com/i/web/status/555555'});
  assert.equal(same.unchanged,true);
  assert.equal(same.circleName,'見本屋さん');
  assert.deepEqual(same.menuPlacement,{day:3,hall:'东1',booth:'ク-56ab'});
  assert.equal(same.analysisPending,undefined);
  lateMenu=true;
  const revised=await call({account:'artist',menu:true,refresh:true,knownSource:same.source});
  assert.deepEqual([revised.source,revised.menuArt.url,revised.unchanged],['https://x.com/i/web/status/666666',photo('666666'),undefined]);
  const seasonal=await call({circleName:'季節工房',cover:true,menu:true});
  assert.deepEqual([seasonal.account,seasonal.cover.url,seasonal.placementImage,seasonal.menuArt.url],['seasonal',photo('cut'),true,photo('menu')]);

});

test('recovers a C109 menu, its new-book cover and item crop from a caption that also lists a C108 reprint',async t=>{
  const sqlite=new DatabaseSync(':memory:');
  t.after(()=>sqlite.close());
  const migrations=new URL('../drizzle/',import.meta.url);
  for (const file of (await readdir(migrations)).filter(f=>f.endsWith('.sql')).sort()) {
    sqlite.exec(await readFile(new URL(file,migrations),'utf8'));
  }
  const db={prepare(sql) {
    const stmt=sqlite.prepare(sql);
    return {bind:(...args)=>({first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)})})};
  }};
  const photo='https://pbs.twimg.com/media/example.jpg',box=[100,120,200,110];
  let ai=0, x=0;
  t.mock.method(globalThis,'fetch',async (address,init)=>{
    const endpoint=new URL(address);
    if (endpoint.hostname==='api.x.com') {
      x++;
      return Response.json({data:[{id:'123456789',author_id:'1',text:'Ｃ１０９コミケ１日目 お品書き 新刊「例示本」500円。C108の既刊もあります。',
        attachments:{media_keys:['m','b','c']}}],includes:{users:[{id:'1',username:'sample_artist'}],
        media:[{media_key:'b',type:'photo',url:'https://pbs.twimg.com/media/second.png'},
          {media_key:'m',type:'photo',url:photo},{media_key:'c',type:'photo',url:photo}]}});
    }
    assert.equal(endpoint.href,'https://api.openai.com/v1/responses');
    const input=JSON.parse(init.body);
    assert.equal(input.reasoning.effort,'low');assert.equal(input.model,'gpt-6.2-sol');
    assert.equal(input.store,false);ai++;
    const item={name:'例示本',kind:'single',price:500,purchasable:true,imageIndex:0,imageBox:box};
    const analysis={items:[item],newBookCover:{imageIndex:0,imageBox:box},conflictingEvent:false,
      pageEvents:['current_with_backlist','current','continuation']};
    return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(analysis)}]}]});
  });
  const path='/api/personal/artwork';
  const response=await api(new Request('https://example.test'+path,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({event:'C109',account:'sample_artist',cover:true,menu:true})}),
    {DB:db,COMITOMO_LOCAL_DEVELOPMENT:true,X_BEARER_TOKEN:'test',OPENAI_API_KEY:'test'},path);
  const result=await response.json();
  assert.equal(response.status,200);
  assert.deepEqual(result.menuArt,{url:photo,pages:['https://pbs.twimg.com/media/second.png']});
  assert.equal(result.bookCover,true);
  assert.deepEqual(result.cover,{url:photo,box});assert.deepEqual(result.items[0].art,{url:photo,box});
  assert.equal(result.menuDay,1);assert.equal(ai,1);assert.equal(x,1);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM public_catalog_cache').get().n,0);
});

test('serves public artwork on the same origin when a browser cannot read the CDN image',async t=>{
  const path='/api/personal/photo',env={COMITOMO_LOCAL_DEVELOPMENT:true,DB:{}};
  const request=url=>new Request('https://example.test'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url})});
  const calls=[];
  t.mock.method(globalThis,'fetch',async (remote,options)=>{
    calls.push(remote);
    assert.equal(options.redirect,'manual');
    return remote.endsWith('name=orig')?new Response(null,{status:503}):
      new Response(new Uint8Array([255,216,255]),{headers:{'Content-Type':'image/jpeg'}});
  });
  const remote='https://pbs.twimg.com/media/public-image.jpg';
  assert.equal((await api(request(remote),{DB:{}},path)).status,401);
  assert.equal((await api(request('https://example.test/not-an-image'),env,path)).status,400);
  assert.deepEqual(calls,[]);
  const response=await api(request(remote),env,path);
  assert.deepEqual(calls,['orig','large'].map(size=>'https://pbs.twimg.com/media/public-image?format=jpg&name='+size));
  assert.equal(response.headers.get('Content-Type'),'image/jpeg');
  assert.match(response.headers.get('Cache-Control'),/no-store/);
  assert.equal((await response.arrayBuffer()).byteLength,3);
});

test('X billing alerts are deduplicated across lookups and omit every private search identifier',async t=>{
  const sqlite=new DatabaseSync(':memory:');
  t.after(()=>sqlite.close());
  for (const file of (await readdir(new URL('../drizzle/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort()) {
    sqlite.exec(await readFile(new URL('../drizzle/'+file,import.meta.url),'utf8'));
  }
  const db={prepare(sql) {
    const stmt=sqlite.prepare(sql);
    return {bind:(...args)=>({first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)})})};
  }};
  const env={DB:db,COMITOMO_LOCAL_DEVELOPMENT:true,X_BEARER_TOKEN:'fake',BREVO_API_KEY:'fake',
    COMITOMO_LEGACY_OWNER_EMAIL:'owner@example.test',COMITOMO_EMAIL_FROM:'alerts@example.test'};
  const path='/api/personal/artwork',sent=[];
  let code=429,reason='Too Many Requests',mailCode=503;
  t.mock.method(globalThis,'fetch',async (address,init)=>{
    if (new URL(address).hostname==='api.x.com') return Response.json(code===200?{meta:{result_count:0}}:{title:reason},{status:code});
    assert.equal(address,'https://api.brevo.com/v3/smtp/email');
    sent.push(JSON.parse(init.body));
    return new Response(null,{status:mailCode});
  });
  async function call(account) {
    const res=await api(new Request('https://example.test'+path,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({event:'C109',account,menu:true})}),env,path);
    return [res.status,await res.json(),res.headers.get('X-Comitomo-X-Read')];
  }
  const rate=await call('private_artist');
  assert.equal(rate[0],429);assert.equal(rate[1].providerIssue,undefined);assert.deepEqual(sent,[]);
  code=403;reason='Forbidden';
  assert.equal((await call('private_artist'))[0],502);assert.deepEqual(sent,[]);
  code=402;reason='CreditsDepleted';
  const credit=await call('private_artist');
  assert.equal(rate[2],null);assert.equal(credit[2],'depleted');
  assert.equal(credit[0],402);assert.equal(credit[1].providerIssue,'x-credits');
  assert.ok(credit[1].retryAt>Date.now());assert.equal(sent.length,1);
  mailCode=201;
  await call('private_artist');assert.equal(sent.length,1);
  sqlite.prepare("DELETE FROM ai_quota WHERE key='x-credit-alert:attempt'").run();
  code=429;reason='UsageCapExceeded';
  await Promise.all([call('private_artist'),call('other_artist')]);
  assert.equal(sent.length,2);
  sqlite.prepare("DELETE FROM ai_quota WHERE key='x-credit-alert:attempt'").run();
  await call('other_artist');assert.equal(sent.length,2);
  assert.deepEqual(sent[1].to,[{email:'owner@example.test'}]);
  assert.doesNotMatch(JSON.stringify(sent),/private_artist|other_artist/);
  code=200;
  const restored=await call('private_artist');
  assert.equal(restored[0],200);assert.equal(restored[2],'ok');
  assert.equal(sent.length,2);
  const capabilities=new Request('https://example.test/api/capabilities');
  const admin=await api(capabilities,env,'/api/capabilities');
  assert.equal((await admin.json()).creditAlertWindow,Math.floor(Date.now()/900000)*900000);
  const guest=await api(capabilities,{...env,COMITOMO_LOCAL_DEVELOPMENT:false},'/api/capabilities');
  assert.equal((await guest.json()).creditAlertWindow,undefined);
});

test('X discovery rejects COMITIA metadata before AI and rejects a conflicting poster read by AI',async t=>{
  const db={prepare:()=>({bind:()=>({first:async()=>null,run:async()=>({meta:{changes:1}})})})};
  const env={DB:db,COMITOMO_LOCAL_DEVELOPMENT:true,X_BEARER_TOKEN:'mock',OPENAI_API_KEY:'mock'};
  const source='https://x.com/i/web/status/12345678901';
  let text='C109とコミティアのお品書き',alt='',ai=0;
  t.mock.method(globalThis,'fetch',async url=>{
    if (new URL(url).hostname==='api.x.com') return Response.json({
      data:{id:'12345678901',author_id:'1',text,attachments:{media_keys:['photo']}},
      includes:{users:[{id:'1',username:'fixture_dual'}],media:[{media_key:'photo',type:'photo',url:'https://pbs.twimg.com/media/example.jpg',alt_text:alt}]}});
    ai++;
    return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({items:[],newBookCover:null,conflictingEvent:true})}]}]});
  });
  const call=async (path,extra={})=>api(new Request('https://example.test'+path,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({event:'C109',account:'fixture_dual',source,...extra})}),env,path);
  for (const pair of [['C109とコミティアのお品書き',''],['C109 お品書き','ＣＯＭＩＴＩＡ１５８']]) {
    [text,alt]=pair;
    assert.equal((await call('/api/public-catalog/discover')).status,400);
    assert.equal((await call('/api/public-catalog/find-cover')).status,404);
    assert.equal(ai,0);
  }
  text='C109 お品書き'; alt='';
  for (const [path,extra] of [['/api/public-catalog/discover',{}],['/api/personal/artwork',{menu:true}]]) {
    const response=await call(path,extra);
    assert.equal(response.status,400);
    assert.deepEqual(await response.json(),{error:'Could not confirm the event on the menu images. Nothing was imported. Check the original post.',
      ...(path==='/api/personal/artwork'?{reviewSource:source}:{})});
  }
  assert.equal(ai,2);
});

test('X lookup works on manual-only Workers and refuses redirects without a second paid call',async t=>{
  const path='/api/personal/placement';
  const env={DB:{prepare:()=>({bind:()=>({run:()=>({meta:{changes:1}})})})},
    COMITOMO_LOCAL_DEVELOPMENT:true,X_BEARER_TOKEN:'example-token'};
  const query=()=>api(new Request('https://example.test'+path,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({event:'C109',account:'qa_artist',allowDayOnly:true})
  }),env,path);
  t.mock.method(Date,'now',()=>Date.UTC(2026,11,17));
  let reply=()=>Response.json({data:[{id:'9876543210',text:'C109 2日目 東2 ア49a にサークル参加します',author_id:'qa'}],
    includes:{users:[{id:'qa',username:'qa_artist',name:'作家'}]}});
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    if (options.redirect==='error') throw TypeError('Unsupported redirect mode');
    calls.push([new URL(url).hostname,options.redirect]);
    return reply();
  });
  const good=await query();
  assert.equal(good.status,200);
  assert.equal((await good.json()).placement.day,2);
  for (const [mock,expected] of [
    [()=>Response.redirect('https://unrelated.invalid/secret',307),/redirect/],
    [()=>{throw new TypeError('private upstream detail');},/connect/],
    [()=>{throw new DOMException('private upstream detail','TimeoutError');},/timed out/],
    [()=>new Response('<html>private upstream detail</html>'),/unreadable/],
    [()=>Response.json({data:[null]}),/unreadable/]
  ]) {
    reply=mock;
    const result=await query();
    assert.equal(result.status,503);
    const {error}=await result.json();
    assert.match(error,expected);
    assert.doesNotMatch(error,/qa_artist|example-token|unrelated|private upstream detail/);
  }
  assert.deepEqual(calls,Array(6).fill(['api.x.com','manual']));
});

test('retry verifies only the saved post and distinguishes no items, timeouts and daily limits',async t=>{
  const sqlite=new DatabaseSync(':memory:');
  t.after(()=>sqlite.close());
  const migrations=new URL('../drizzle/',import.meta.url);
  for (const file of (await readdir(migrations)).filter(f=>f.endsWith('.sql')).sort()) {
    sqlite.exec(await readFile(new URL(file,migrations),'utf8'));
  }
  const db={prepare(query){
    const stmt=sqlite.prepare(query);
    return {bind:(...args)=>({first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)})})};
  }};
  const email='owner@example.invalid',path='/api/personal/artwork';
  const env={DB:db,COMITOMO_LEGACY_OWNER_EMAIL:email,X_BEARER_TOKEN:'test',OPENAI_API_KEY:'test'};
  const source='https://x.com/i/web/status/778899';
  const call=async()=>{
    const response=await api(new Request('https://example.test'+path,{method:'POST',
      headers:{'Content-Type':'application/json','oai-authenticated-user-id':'qa','oai-authenticated-user-email':email},
      body:JSON.stringify({event:'C109',account:'mock_shop',menu:true,refresh:true,retryMenu:true,source,knownSource:source})}),env,path);
    assert.equal(response.status,200);
    return response.json();
  };
  let mode='other',ai=0;
  const reads=[];
  sqlite.prepare('INSERT INTO public_catalog_cache(cache_key,payload,expires_at) VALUES(?,?,?)')
    .run('menu:v2:C109:778899',JSON.stringify({items:[{name:'old'}]}),Date.now()+60000);
  t.mock.method(globalThis,'fetch',async address=>{
    const target=new URL(address);
    if (target.hostname==='api.x.com') {
      reads.push(target.pathname);
      return Response.json({data:{id:'778899',text:mode==='wrong'?'COMITIA お品書き':'C109 お品書き',author_id:'5',attachments:{media_keys:['m']}},
        includes:{users:[{id:'5',username:mode==='other'?'someone':'mock_shop'}],media:[{media_key:'m',url:'https://pbs.twimg.com/media/demo.jpg'}]}});
    }
    ai++;
    if (mode==='timeout') throw new DOMException('private details','TimeoutError');
    const items=mode==='empty'?[]:[{name:'架空本',purchasable:true,price:500,kind:'single',imageIndex:0,imageBox:[40,50,200,300]}];
    return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({items})}]}]});
  });
  assert.equal((await call()).analysisIssue,'source');
  mode='wrong';
  assert.equal((await call()).analysisIssue,'source');
  assert.equal(ai,0);
  mode='timeout';
  const timeout=await call();
  assert.equal(timeout.analysisIssue,'timeout');
  assert.ok(timeout.menuArt && timeout.analysisPending);
  assert.doesNotMatch(JSON.stringify(timeout),/private details/);
  mode='empty';
  assert.equal((await call()).analysisIssue,'empty');
  mode='ok';
  const result=await call();
  assert.equal(result.items[0].name,'架空本');
  assert.deepEqual(result.items[0].art.box,[40,50,200,300]);
  const limit=await call();
  assert.equal(limit.analysisIssue,'daily');
  assert.ok(limit.analysisRetryAt>Date.now());
  assert.equal(ai,3);
  assert.deepEqual(reads,Array(5).fill('/2/tweets/778899'));
});

test('two-page import distinguishes older books from conflicting poster headings in a single pass',async t=>{
  t.mock.method(Date,'now',()=>Date.UTC(2026,11,27));
  const account='qa_winter',source='https://x.com/i/web/status/99001';
  const data={id:'99001',author_id:'42',created_at:'2026-12-24T10:00:00Z',
    text:'C109のお品書きです！\n架空文庫の新刊と既刊です！\n#C109お品書き',attachments:{media_keys:['a','b']}};
  const media=['a','b'].map(media_key=>({media_key,type:'photo',url:'https://pbs.twimg.com/media/'+media_key+'.jpg'}));
  const items=media.map((m,i)=>({name:'架空本'+i,price:500,purchasable:true,imageIndex:i,imageBox:[0,0,250,400]}));
  const db={prepare:()=>({bind:()=>({first:()=>null,run:()=>({meta:{changes:1}})})})};
  let calls=0,result,authorName='架空書店';
  const env={DB:db,COMITOMO_LOCAL_DEVELOPMENT:true,X_BEARER_TOKEN:'mock',OPENAI_API_KEY:'mock'};
  t.mock.method(globalThis,'fetch',async (target,init)=>{
    if (new URL(target).hostname==='api.x.com') {
      const lookup=new URL(target).pathname.endsWith('/search/all');
      return Response.json({data:lookup?[data]:data,includes:{users:[{id:'42',username:account,name:authorName}],media:lookup?[]:media}});
    }
    calls++;
    const req=JSON.parse(init.body);
    assert.match(req.instructions,/earlier releases/);
    assert.deepEqual(req.text.format.schema.required,['header0','header1','items','newBookCover']);
    assert.doesNotMatch(req.instructions,/conflictingEvent/);
    assert.equal(req.text.format.schema.properties.header0.type,typeof result.header0);
    assert.equal(req.input[0].content.filter(c=>c.type==='input_image').length,2);
    return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({items,...result})}]}]});
  });
  for (const path of ['/api/public-catalog/discover','/api/personal/artwork']) {
    const call=()=>api(new Request('https://example.test'+path,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({event:'C109',account,menu:true,source,refresh:true})}),env,path);
    const current={edition:109,year:2026,month:12,day:29,otherEvent:''};
    const continuation={edition:null,year:null,month:null,day:null,otherEvent:''};
    result={header0:current,header1:continuation};
    const success=await call();
    assert.equal(success.status,200);
    const menu=await success.json();
    assert.equal(menu.menuArt.pages.length,1);
    assert.equal(menu.items.length,2);
    assert.deepEqual(menu.items.map(i=>i.art.url),media.map(m=>m.url));
    result={header0:current,header1:current};
    assert.equal((await call()).status,200);
    const mismatches=[{edition:108},{month:8,day:15},{year:2025},{day:28},{otherEvent:'COMITIA'},null];
    for (const bad of mismatches) {
      result={header0:current,header1:bad && {...continuation,...bad}};
      const blocked=await call();
      assert.equal(blocked.status,400);
      const body=await blocked.json();
      assert.match(body.error,/menu images/);
      assert.equal(body.items,undefined);
      assert.equal(body.menuArt,undefined);
      if (path==='/api/personal/artwork') {
        assert.equal(body.reviewSource,source);
        assert.deepEqual(body.reviewMenu.disputed,[2]);
        assert.deepEqual(body.reviewMenu.issues,[null,!bad || bad.otherEvent?'mixed':bad.edition?'edition':'date']);
        assert.equal(body.reviewMenu.menuArt.pages.length,1);
        assert.equal(body.reviewMenu.items.length,2);
        assert.equal(body.reviewMenu.items[0].evidence,undefined);
      } else assert.equal(body.reviewMenu,undefined);
    }
    assert.equal(calls,2+mismatches.length);
    calls=0;
  }
  const path='/api/personal/artwork';
  authorName='🌱架空C109参加します！【一日目南1ホールa-23ab 】';
  result={header0:'COMIC MARKET 109',header1:'Ｃ１０９ １日目'};
  const update=()=>api(new Request('https://example.test'+path,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({event:'C109',account,menu:true,refresh:true,refreshCircle:true,profile:true,incremental:true,manual:true})}),env,path);
  const swipe=await update();
  assert.equal(swipe.status,200);
  const body=await swipe.json();
  assert.equal(body.items?.length,2);
  assert.equal(body.menuArt?.pages?.length,1);
  assert.equal(calls,1);
  for (const title of ['', 'お品書き', '頒布物一覧', '1日目', '2026.12.28', 'コミックマーケット１０９', 'C109 限定グッズ']) {
    result.header1=title;
    assert.equal((await update()).status,200,title);
  }
  for (const title of ['COMIC MARKET 108','Ｃ１０８','C109 / C108','コミティア','別の展示即売会']) {
    result.header1=title;
    const conflict=await update();
    assert.equal(conflict.status,400,title);
    assert.deepEqual((await conflict.json()).reviewMenu.disputed,[2]);
  }
  result={header0:{edition:109,year:2026,month:12,day:29,otherEvent:''},
    header1:{edition:108,year:null,month:null,day:null,otherEvent:''}};
  data.created_at='2026-10-01T05:00:00Z';
  assert.equal((await update()).status,400);
});

test('a booth badge can disambiguate legacy fine print on a single menu',async t=>{
  t.mock.method(Date,'now',()=>Date.UTC(2026,11,27));
  const account='qa_joint',source='https://x.com/i/web/status/99003';
  const data={id:'99003',author_id:'42',created_at:'2026-12-21T10:00:00Z',
    text:'❄#C109 お品書き❄\n\n【3日目東キ18ab 架空文庫】で頒布します！\n新刊と既刊です！',attachments:{media_keys:['a']}};
  const media=[{media_key:'a',type:'photo',url:'https://pbs.twimg.com/media/mock.jpg'}];
  const db={prepare:()=>({bind:()=>({first:()=>null,run:()=>({meta:{changes:1}})})})};
  const env={DB:db,COMITOMO_LOCAL_DEVELOPMENT:true,X_BEARER_TOKEN:'mock',OPENAI_API_KEY:'mock'};
  const badge={title:'Ｃ１０９',stall:'東キ18ab',secondary:true,separate:false};
  let calls=0,header0=badge,display='仮名🍀3日目東キ18ab';
  t.mock.method(globalThis,'fetch',async (target,init)=>{
    if (new URL(target).hostname==='api.x.com') {
      const lookup=new URL(target).pathname.endsWith('/search/all');
      return Response.json({data:lookup?[data]:data,includes:{users:[{id:'42',username:account,name:display}],media:lookup?[]:media}});
    }
    calls++;
    const req=JSON.parse(init.body);
    assert.deepEqual(req.text.format.schema.properties.header0.required,['title','stall','secondary','separate']);
    const typo=display.includes('3 日目');
    if (typo) assert.match(req.instructions,/matching calendar date 12\/31/);
    const items=Array.from({length:typo?4:1},(_,i)=>({name:'架空本'+i,price:500,purchasable:true,imageIndex:0,imageBox:[250*i,0,250,400]}));
    return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({header0,items,newBookCover:null})}]}]});
  });
  const call=(path,extra)=>api(new Request('https://example.test'+path,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({event:'C109',account,menu:true,refresh:true,...extra})}),env,path);
  const path='/api/personal/artwork';
  for (const [route,extra] of [[path,{source}],[path,{refreshCircle:true,profile:true,manual:true,incremental:true}],['/api/public-catalog/discover',{source}]]) {
    const response=await call(route,extra);
    assert.equal(response.status,200);
    const menu=await response.json();
    assert.equal(menu.items?.[0]?.price,500);
    if (route===path) {
      assert.equal(menu.circleName,'架空文庫');
      assert.equal(menu.menuDay,3);
      assert.equal(menu.menuPlacement.booth,'キ-18ab');
    }
  }
  assert.equal(calls,3);
  for (const title of ['COMIC MARKET 109','Comiket 109','コミケット１０９']) {
    header0={...badge,title};
    assert.equal((await call(path,{source})).status,200,title);
  }
  for (const mismatch of [{title:'COMIC MARKET 108'},{title:'C109 / C108'},{title:''},{stall:''},{stall:'東キ18a'},{stall:'西キ18ab'},{separate:true}]) {
    header0={...badge,...mismatch};
    const response=await call(path,{source});
    assert.equal(response.status,400,JSON.stringify(mismatch));
    const body=await response.json();
    assert.equal(body.reviewSource,source);
    assert.deepEqual(body.reviewMenu.disputed,[1]);
    assert.equal(body.reviewMenu.issues[0],mismatch.separate?'mixed':mismatch.title?'edition':mismatch.stall?'booth':'date');
    assert.equal(body.reviewMenu.items.length,1);
  }
  data.text='【C109お品書き】12/31（木）2日目 東2ホール キ-18ab「架空文庫」をよろしくお願いします\n#C109おしながき #コミケ１０９';
  display='仮名☆C109 3 日目東2キ18ab';
  header0={...badge,stall:'東2キ18ab',secondary:false};
  for (const extra of [{source,retryMenu:true},{refreshCircle:true,profile:true,manual:true,incremental:true}]) {
    const response=await call(path,extra);
    assert.equal(response.status,200);
    const menu=await response.json();
    assert.equal(menu.menuDay,3);
    assert.equal(menu.menuPlacement.booth,'キ-18ab');
    assert.deepEqual(menu.otherMenus,[]);
    assert.deepEqual(menu.items.map(item=>item.art.box),[0,250,500,750].map(x=>[x,0,250,400]));
  }
  for (const mismatch of [{title:'C108'},{stall:'東2キ19ab'},{separate:true}]) {
    header0={...badge,...mismatch};
    assert.equal((await call(path,{source})).status,400);
  }
});
