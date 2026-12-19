import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile,readdir} from 'node:fs/promises';
import {api} from '../worker/api.js';

test('only the server can lift menu limits for all authorized accounts, across every import path',async t=>{
  t.mock.method(Date,'now',()=>Date.UTC(2026,11,29,1,30));
  const sql=new DatabaseSync(':memory:');
  t.after(()=>sql.close());
  const migrations=new URL('../drizzle/',import.meta.url);
  for (const file of (await readdir(migrations)).filter(f=>f.endsWith('.sql')).sort()) {
    sql.exec(await readFile(new URL(file,migrations),'utf8'));
  }
  const db={prepare(query){
    const stmt=sql.prepare(query);
    return {bind:(...args)=>({first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)}),all:()=>({results:stmt.all(...args)})})};
  }};
  const env={DB:db,COMITOMO_LEGACY_OWNER_EMAIL:'owner@example.test',X_BEARER_TOKEN:'mock-x',OPENAI_API_KEY:'mock-ai'};
  for (const id of ['friend','limited']) {
    sql.prepare('INSERT INTO email_beta_invites(id,email,paid,created_at) VALUES(?,?,?,0)').run(id,id+'@example.test',Number(id==='friend'));
  }
  const team=crypto.randomUUID(),member=crypto.randomUUID(),circleId=crypto.randomUUID();
  sql.prepare("INSERT INTO teams(id,name,event,created_at) VALUES(?,'Test','C109',0)").run(team);
  sql.prepare("INSERT INTO members(id,team_id,role,token_hash,doc) VALUES(?,?,'owner','unused',?)")
    .run(member,team,JSON.stringify({circles:[{id:circleId,x:'mock_shop',shared:true,day:1,products:[]}]}));
  sql.prepare("INSERT INTO team_member_viewers(member_id,viewer_id) VALUES(?,'email-friend')").run(member);
  const slot=Math.floor(Date.now()/86400000);
  const fill=key=>sql.prepare('INSERT OR REPLACE INTO ai_quota(key,slot,count) VALUES(?,?,999)').run(key,slot);
  const keys=['public-catalog-discovery:menu-analysis','site-wide:provider:ai:manual','site-viewer:email-friend:provider:ai:manual',team+':import'];
  keys.forEach(fill);
  const source='https://x.com/i/web/status/778899';
  const input={event:'C109',account:'mock_shop',menu:true,refresh:true,retryMenu:true,source};
  let reads=0,analyses=0;
  t.mock.method(globalThis,'fetch',async address=>{
    const host=new URL(address).hostname;
    if (host==='api.x.com') {
      reads++;
      return Response.json({data:[{id:'778899',text:'C109 1日目 お品書き 新刊 500円 完売',author_id:'1',created_at:'2026-12-29T01:00:00Z',attachments:{media_keys:['p']}}],
        includes:{users:[{id:'1',username:'mock_shop'}],media:[{media_key:'p',url:'https://pbs.twimg.com/media/mock.jpg'}]}});
    }
    assert.equal(host,'api.openai.com');
    analyses++;
    const items=[{name:'架空本',kind:'single',purchasable:true,price:500,imageIndex:0,imageBox:[5,5,500,600]}];
    return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({items})}]}]});
  });
  async function call(user,path,body,status=200) {
    const route='/api/'+path;
    const headers={'Content-Type':'application/json',...(user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.test'}:{}),
      ...(['import-x','watch'].includes(path)?{Authorization:'Bearer account:'+member}:{})};
    const response=await api(new Request('https://example.test'+route,{method:body?'POST':'GET',headers,body:JSON.stringify(body)}),env,route);
    const data=await response.json();
    assert.equal(response.status,status,path+' '+JSON.stringify(data));
    return data;
  }
  assert.equal((await call('friend','personal/artwork',{...input,COMITOMO_UNLIMITED_MENU_ANALYSIS:'1',unlimitedMenuAnalysis:true})).analysisIssue,'daily');
  assert.equal((await call('friend','capabilities')).unlimitedMenuAnalysis,undefined);
  env.COMITOMO_UNLIMITED_MENU_ANALYSIS='1';
  await call('limited','personal/artwork',input,403);
  await call(null,'personal/artwork',input,401);
  assert.equal((await call('limited','capabilities')).unlimitedMenuAnalysis,undefined);
  assert.deepEqual([reads,analyses],[0,0]);
  for (const user of ['owner','friend']) {
    assert.equal((await call(user,'capabilities')).unlimitedMenuAnalysis,true);
    for (let n=0;n<5;n++) assert.equal((await call(user,'personal/artwork',input)).items[0].name,'架空本');
    assert.equal((await call(user,'personal/artwork',{event:'C109',account:'mock_shop',menu:true})).items.length,1);
    assert.equal((await call(user,'public-catalog/discover',{account:'mock_shop',source,event:'C109'})).items.length,1);
  }
  assert.equal((await call('friend','import-x',{circleId,description:'C109 お品書き 新刊 500円'})).items.length,1);
  assert.deepEqual([reads,analyses],[14,15]);
  for (const key of keys) assert.equal(sql.prepare('SELECT count FROM ai_quota WHERE key=?').get(key).count,999);
  fill('site-wide:provider:ai:watch');
  await call('friend','watch',{circleId},429);
  fill('site-wide:provider:x:manual');
  await call('friend','personal/artwork',input,429);
  assert.equal(analyses,15);
  const xKeys=['site-viewer:email-friend:provider:x:manual','site-wide:provider:x:manual','public-catalog-discovery:artwork-search'];
  xKeys.forEach(fill);
  await call('friend','personal/artwork',{...input,COMITOMO_UNLIMITED_X_LOOKUPS:'1',xManualDailyLimit:null},429);
  env.COMITOMO_UNLIMITED_X_LOOKUPS='1';
  assert.equal((await call('limited','capabilities')).xManualDailyLimit,undefined);
  await call('limited','personal/artwork',input,403);
  await call(null,'personal/artwork',input,401);
  for (const user of ['friend','owner']) {
    assert.equal((await call(user,'capabilities')).xManualDailyLimit,null);
    assert.equal((await call(user,'personal/artwork',input)).items.length,1);
    const data=await call(user,'personal/artwork',{event:'C109',account:'mock_shop',menu:true,cover:true});
    assert.equal(data.account,'mock_shop');
    assert.equal(data.searchError,undefined);
  }
  for (const key of xKeys) assert.equal(sql.prepare('SELECT count FROM ai_quota WHERE key=?').get(key).count,999);
  sql.exec('UPDATE watch SET run_at=0');
  fill('site-viewer:email-friend:provider:x:watch');
  const beforeWatch=reads;
  await call('friend','watch',{circleId},429);
  assert.equal(reads,beforeWatch);
  env.COMITOMO_UNLIMITED_X_LOOKUPS='0';
  await call('friend','personal/artwork',input,429);
  env.COMITOMO_UNLIMITED_MENU_ANALYSIS='0';
  assert.equal((await call('friend','personal/artwork',input)).analysisIssue,'daily');
});
