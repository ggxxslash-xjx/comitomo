import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {api} from '../worker/api.js';

test('invited email codes establish isolated sessions, with paid permissions granted separately',async t=>{
  const sqlite=new DatabaseSync(':memory:');
  t.after(()=>sqlite.close());
  sqlite.exec('PRAGMA foreign_keys=ON');
  const migrations=new URL('../drizzle/',import.meta.url);
  for (const file of (await readdir(migrations)).filter(name=>name.endsWith('.sql')).sort()) {
    sqlite.exec(await readFile(new URL(file,migrations),'utf8'));
  }
  const db={
    prepare(sql) {
      const stmt=sqlite.prepare(sql);
      const bind=(...args)=>({first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})});
      return {bind,...bind()};
    },
    async batch(commands) {
      sqlite.exec('BEGIN');
      try {
        const results=commands.map(command=>command.run());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    }
  };
  const env={DB:db,COMITOMO_LEGACY_OWNER_EMAIL:'owner@example.test',COMITOMO_EMAIL_OTP_SECRET:'q'.repeat(64),
    BREVO_API_KEY:'mock-mail',COMITOMO_EMAIL_FROM:'codes@example.test',X_BEARER_TOKEN:'mock-x',OPENAI_API_KEY:'mock-ai'};
  const OWNER={'oai-authenticated-user-id':'owner-site','oai-authenticated-user-email':'owner@example.test'};
  const mail=[], xCalls=[];
  let mailStatus=201;
  t.mock.method(globalThis,'fetch',async(address,options)=>{
    const url=new URL(address);
    if (url.hostname==='api.brevo.com') {
      assert.equal(url.pathname,'/v3/smtp/email');
      assert.equal(options.headers['api-key'],'mock-mail');
      if (mailStatus!==201) return Response.json({message:'Private provider detail'},{status:mailStatus});
      mail.push(JSON.parse(options.body));
      return Response.json({messageId:'mail-test'},{status:201});
    }
    assert.equal(url.hostname,'api.x.com');
    xCalls.push(url.pathname);
    return Response.json({data:[]});
  });
  async function call(path,input,headers={},status=200) {
    const route='/api/'+path;
    const response=await api(new Request('https://example.test'+route,{
      method:input===undefined?'GET':'POST',
      headers:{...(input===undefined?{}:{'Content-Type':'application/json'}),...headers},
      body:input===undefined?undefined:JSON.stringify(input)
    }),env,route);
    const data=await response.json();
    assert.equal(response.status,status,data.error);
    assert.equal(response.headers.get('Cache-Control'),'no-store');
    return {data,cookie:response.headers.get('Set-Cookie')};
  }
  const anonymous=(await call('capabilities')).data;
  assert.equal(anonymous.emailLogin,true);
  assert.equal(anonymous.viewer,null);
  for (const path of ['public-catalog/discover','personal/placement','team/placement','public-catalog/find-cover','watch','import-x','public-catalog/cover','team','join']) {
    await call(path,{}, {},401);
  }
  await call('email/invites',undefined,{},403);
  await call('email/request',{email:'nobody@example.test'});
  assert.equal(mail.length,0);
  await call('email/invites',{action:'invite',email:'Test-A@example.test'},OWNER);
  await call('email/invites',{action:'invite',email:'test-b@example.test'},OWNER);
  const listed=(await call('email/invites',undefined,OWNER)).data.invites;
  const first=listed.find(i=>i.email==='test-a@example.test');
  const second=listed.find(i=>i.email==='test-b@example.test');
  assert.equal(first.paid,0);
  assert.equal(mail.length,0);

  const request={email:'test-a@example.test',lang:'ja'};
  const send={action:'send-code',id:first.id,lang:'ja'};
  await call('email/invites',send,{},403);
  await call('email/invites',{...send,id:'unknown'},OWNER,404);
  assert.deepEqual((await call('email/invites',send,OWNER)).data,{result:'accepted'});
  assert.deepEqual((await call('email/invites',send,OWNER)).data,{result:'cooldown'});
  await call('email/request',request);
  assert.equal(mail.length,1);
  assert.equal(mail[0].to[0].email,request.email);
  assert.match(mail[0].subject,/ログインコード/);
  const codeFor=email=>mail.findLast(message=>message.to[0].email===email).textContent.match(/\b\d{6}\b/)[0];
  const code=codeFor(request.email);
  const stored=sqlite.prepare('SELECT * FROM email_beta_codes WHERE invite_id=?').get(first.id);
  assert.match(stored.proof,/^[a-f\d]{64}$/);
  assert.ok(!Object.values(stored).includes(code));
  mailStatus=401;
  assert.deepEqual((await call('email/invites',{...send,id:second.id},OWNER)).data,{result:'rejected',providerStatus:401});
  assert.equal(sqlite.prepare('SELECT expires_at FROM email_beta_codes WHERE invite_id=?').get(second.id).expires_at,0);
  sqlite.prepare('UPDATE email_beta_codes SET sent_at=0 WHERE invite_id=?').run(second.id);
  assert.deepEqual((await call('email/request',{email:second.email})).data,{ok:true});
  assert.equal(sqlite.prepare('SELECT expires_at FROM email_beta_codes WHERE invite_id=?').get(second.id).expires_at,0);
  mailStatus=201;
  const incorrect=code==='000000'?'111111':'000000';
  for (let tries=0;tries<5;tries++) await call('email/verify',{email:request.email,code:incorrect},{},401);
  await call('email/verify',{email:request.email,code},{},401);
  sqlite.prepare('UPDATE email_beta_codes SET sent_at=0,expires_at=0').run();
  await call('email/request',request);
  const fresh=codeFor(request.email);
  const signed=await call('email/verify',{email:request.email,code:fresh});
  assert.match(signed.cookie,/^__Host-comitomo-email=[a-f\d]{64}; Max-Age=1209600; Path=\/; Secure; HttpOnly; SameSite=Lax$/);
  await call('email/verify',{email:request.email,code:fresh},{},401);
  const headers={Cookie:signed.cookie.split(';')[0]};
  const alice=(await call('capabilities',undefined,headers)).data;
  assert.equal(alice.viewer.paid,false);
  assert.equal(alice.viewer.managesBeta,undefined);
  assert.equal(alice.x,false);
  assert.ok(!JSON.stringify(alice).includes(request.email));
  await call('email/invites',undefined,headers,403);
  for (const path of ['public-catalog/discover','personal/placement','team/placement','public-catalog/find-cover','watch','import-x','public-catalog/cover']) {
    await call(path,{},headers,403);
  }
  assert.equal(xCalls.length,0);

  const team=(await call('team',{team:'Friends',name:'Alice'},headers,201)).data;
  assert.match(team.invite,/^[a-f\d]{64}$/);
  const membership=(await call('capabilities',undefined,headers)).data.membership;
  assert.deepEqual(membership,{id:team.myId,event:'C109',name:'Friends'});
  await call('team',{team:'Other edition',name:'Alice',event:'C108'},headers,409);
  const bearer={Authorization:'Bearer '+team.token};
  const recovered={Authorization:'Bearer account:'+membership.id};
  assert.equal((await call('team',undefined,{...headers,...bearer})).data.myId,team.myId);
  assert.equal((await call('team',undefined,{...headers,...recovered})).data.myId,team.myId);
  await call('team',undefined,bearer,401);
  await call('team',undefined,{...OWNER,...bearer},403);
  await call('team',undefined,{...OWNER,...recovered},401);
  await call('email/request',{email:'test-b@example.test'});
  const bob=await call('email/verify',{email:'test-b@example.test',code:codeFor('test-b@example.test')});
  const bobCookie={Cookie:bob.cookie.split(';')[0]};
  const b=(await call('capabilities',undefined,bobCookie)).data;
  assert.notEqual(b.viewer.id,alice.viewer.id);
  await call('team',undefined,{...bobCookie,...bearer},403);
  const bobMembership=(await call('join',{invite:team.invite,name:'Bob'},bobCookie,201)).data;
  await call('join',{invite:team.invite,name:'Other'},OWNER,410);
  const other=(await call('team',{team:'Other',name:'Owner',event:'C108'},OWNER,201)).data;
  await call('join',{invite:other.invite,name:'Bob',event:'C108'},bobCookie,409);
  await call('team',{team:'Bob’s group',name:'Bob'},bobCookie,409);
  await call('leave',{}, {...bobCookie,Authorization:'Bearer '+bobMembership.token});
  assert.equal((await call('join',{invite:other.invite,name:'Bob',event:'C109'},bobCookie,409)).data.event,'C108');
  await call('join',{invite:other.invite,name:'Bob',event:'C108'},bobCookie,201);
  await call('team',undefined,{...bobCookie,Authorization:'Bearer account:'+bobMembership.myId},401);
  await call('email/sign-out',{},bobCookie);
  assert.equal((await call('capabilities',undefined,bobCookie)).data.viewer,null);

  await call('email/invites',{action:'paid',id:first.id,paid:true},OWNER);
  assert.equal((await call('capabilities',undefined,headers)).data.viewer.paid,true);
  await call('public-catalog/discover',{account:'artist_a',event:'C109'},headers);
  assert.equal(xCalls.length,1);
  const accountKey='site-viewer:'+alice.viewer.id+':provider:x:manual';
  const setCount=sqlite.prepare('UPDATE ai_quota SET count=? WHERE key=?');
  assert.equal((await call('capabilities',undefined,headers)).data.xManualDailyLimit,300);
  assert.equal((await call('capabilities',undefined,OWNER)).data.xManualDailyLimit,300);
  setCount.run(30,accountKey);
  setCount.run(90,'site-wide:provider:x:manual');
  await call('public-catalog/discover',{account:'artist_b',event:'C109'},headers);
  setCount.run(299,accountKey);
  setCount.run(899,'site-wide:provider:x:manual');
  await call('public-catalog/discover',{account:'artist_b',event:'C109'},headers);
  const accountLimit=await call('public-catalog/discover',{account:'artist_b',event:'C109'},headers,429);
  assert.equal(accountLimit.data.error,'This account has reached the site’s daily X allowance.');
  setCount.run(30,accountKey);
  const limited=await call('public-catalog/discover',{account:'artist_b',event:'C109'},headers,429);
  assert.equal(limited.data.error,'The site has reached its daily X allowance.');
  assert.ok(limited.data.retryAt>Date.now());
  assert.equal(xCalls.length,3);
  await call('email/invites',{action:'revoke',id:first.id},OWNER);
  assert.equal((await call('capabilities',undefined,headers)).data.viewer,null);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM email_beta_sessions WHERE invite_id=?').get(first.id).n,0);
  await call('team',undefined,{...headers,...bearer},401);
});
