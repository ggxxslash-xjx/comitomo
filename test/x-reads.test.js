import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile,readdir} from 'node:fs/promises';
import {api} from '../worker/api.js';

test('shared artwork coalesces concurrent reads only for current group shares and records private owner totals',async t=>{
  let stamp=Date.UTC(2026,11,25,1),calls=0;
  t.mock.method(Date,'now',()=>stamp);
  const sql=new DatabaseSync(':memory:');
  t.after(()=>sql.close());
  const migrations=new URL('../drizzle/',import.meta.url);
  for (const file of (await readdir(migrations)).filter(f=>f.endsWith('.sql')).sort()) {
    sql.exec(await readFile(new URL(file,migrations),'utf8'));
  }
  const db={batch:stmts=>stmts.map(s=>s.run()),prepare(query){
    const stmt=sql.prepare(query);
    return {bind:(...args)=>({first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)}),all:()=>({results:stmt.all(...args)})})};
  }};
  const account='mock_shop',team=crypto.randomUUID();
  sql.prepare("INSERT INTO teams(id,name,event,created_at) VALUES(?,'Test','C109',0)").run(team);
  for (const id of ['first','second']) {
    sql.prepare('INSERT INTO email_beta_invites(id,email,paid,created_at) VALUES(?,?,1,0)').run(id,id+'@example.test');
    const member=crypto.randomUUID();
    sql.prepare("INSERT INTO members(id,team_id,role,token_hash,doc) VALUES(?,?,'member',?,?)")
      .run(member,team,id,JSON.stringify({circles:[{id:crypto.randomUUID(),x:account,shared:true}]}));
    sql.prepare('INSERT INTO team_member_viewers(member_id,viewer_id) VALUES(?,?)').run(member,'email-'+id);
  }
  const env={DB:db,COMITOMO_LEGACY_OWNER_EMAIL:'owner@example.test',X_BEARER_TOKEN:'mock-x',providerTransport:async url=>{
    calls++;
    assert.equal(url.pathname,'/2/tweets/search/all');
    await new Promise(resolve=>setTimeout(resolve,15));
    return Response.json({data:[{id:'99999',author_id:'12345',created_at:'2026-12-23T00:00:00Z',text:'C109 info'}],
      includes:{users:[{id:'12345',username:account,protected:false}]}});
  }};
  async function call(user,body,status=200){
    const route=body?'/api/personal/artwork':'/api/owner/x-reads';
    const headers={'Content-Type':'application/json',...(user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.test'}:{})};
    const response=await api(new Request('https://example.test'+route,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined}),env,route);
    const data=await response.json();
    assert.equal(response.status,status,JSON.stringify(data));
    return data;
  }
  const body={event:'C109',account,manual:true,incremental:true,groupLookup:true,trigger:'batch',menu:true};
  const results=await Promise.all(['first','second'].map(id=>call(id,body)));
  assert.ok(results.every(r=>r.through===stamp-120000),JSON.stringify(results));
  assert.equal(calls,1);
  stamp+=300000;
  assert.equal((await call('second',body)).through,stamp-420000);
  assert.equal(calls,1);
  await call(null,null,401);
  await call('first',null,403);
  const report=await call('owner');
  assert.equal(report.rows.length,2);
  assert.equal(report.rows.reduce((n,r)=>n+r.calls,0),1);
  assert.equal(report.rows.reduce((n,r)=>n+r.hits,0),2);
  assert.equal(report.rows.reduce((n,r)=>n+r.posts+r.users,0),2);
  assert.doesNotMatch(JSON.stringify(report),/mock_shop|example.test|first|second|99999/);
  await call('second',{...body,groupLookup:false});
  assert.equal(calls,2);
  sql.exec("UPDATE members SET doc='{}'");
  await call('first',body);
  assert.equal(calls,3);
  stamp+=600000;
  sql.prepare('UPDATE members SET doc=?').run(JSON.stringify({circles:[{x:account,shared:true}]}));
  await call('first',body);
  assert.equal(calls,4);
});
