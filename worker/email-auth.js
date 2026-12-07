const codeLifetime=10*60000;
const sessionLifetime=14*86400000;
const emailCookie='__Host-comitomo-email';
const emailEncoder=new TextEncoder();
const emailHex=bytes=>Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
const emailHash=async text=>emailHex(await crypto.subtle.digest('SHA-256',emailEncoder.encode(text)));
const cookieToken=request=>request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-comitomo-email=([a-f\d]{64})(?:;|$)/)?.[1];
const sessionCookie=(token,maxAge)=>emailCookie+'='+token+'; Max-Age='+maxAge+'; Path=/; Secure; HttpOnly; SameSite=Lax';
const normalizedEmail=value=>{
  const address=String(value ?? '').trim().toLowerCase();
  return address.length<=254 && /^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;.]+$/.test(address)?address:'';
};
export const emailLoginConfigured=env=>!!(env.DB && env.COMITOMO_EMAIL_OTP_SECRET?.length>=32 && env.BREVO_API_KEY && normalizedEmail(env.COMITOMO_EMAIL_FROM));
export async function findEmailInvite(db,email) {
  if (!db || !normalizedEmail(email)) return null;
  return db.prepare('SELECT id,email,paid FROM email_beta_invites WHERE email=? AND revoked=0').bind(normalizedEmail(email)).first();
}
export const emailInviteViewer=invite=>({id:'email-'+invite.id,auth:'email',paid:!!invite.paid});
export async function activeEmailViewer(request,db) {
  const token=cookieToken(request);
  if (!db || !token) return null;
  const invite=await db.prepare(`SELECT i.id,i.paid FROM email_beta_sessions s JOIN email_beta_invites i ON i.id=s.invite_id
    WHERE s.token_hash=? AND s.expires_at>? AND i.revoked=0`).bind(await emailHash(token),Date.now()).first();
  return invite?emailInviteViewer(invite):null;
}
async function codeProof(secret,challenge,code) {
  const key=await crypto.subtle.importKey('raw',emailEncoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return emailHex(await crypto.subtle.sign('HMAC',key,emailEncoder.encode(challenge+':'+code)));
}
function generateCode() {
  const value=new Uint32Array(1);
  // Rejection sampling gives every six-digit code the same probability.
  do crypto.getRandomValues(value); while (value[0]>=4294000000);
  return String(value[0]%1000000).padStart(6,'0');
}
function proofMatches(left,right) {
  let difference=left.length^right.length;
  for (let i=0;i<left.length;i++) difference|=left.charCodeAt(i)^right.charCodeAt(i);
  return difference===0;
}
const codeEmails={
  ja:code=>['コミとも ログインコード',`ログインコードは ${code} です。10分間有効です。`],
  zh:code=>['コミとも 登录验证码',`你的登录验证码是 ${code}，10 分钟内有效。`],
  en:code=>['Your コミとも sign-in code',`Your sign-in code is ${code}. It expires in 10 minutes.`],
  'zh-TW':code=>['コミとも 登入驗證碼',`你的登入驗證碼是 ${code}，10 分鐘內有效。`],
  ko:code=>['コミとも 로그인 코드',`로그인 코드는 ${code}입니다. 10분 후 만료됩니다.`]
};

export async function sendSiteEmail(env,to,subject,text) {
  return fetch('https://api.brevo.com/v3/smtp/email',{
    method:'POST',signal:AbortSignal.timeout(9000),
    headers:{'api-key':env.BREVO_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({sender:{name:'コミとも',email:normalizedEmail(env.COMITOMO_EMAIL_FROM)},
      to:[{email:to}],subject,textContent:text})
  });
}

async function sendEmailVerificationCode(env,invite,lang,quota,defer) {
  const {DB:db}=env;
  const stamp=Date.now(), code=generateCode(), challenge=crypto.randomUUID();
  const proof=await codeProof(env.COMITOMO_EMAIL_OTP_SECRET,challenge,code);
  const change=await db.prepare(`INSERT INTO email_beta_codes(invite_id,challenge,proof,sent_at,expires_at)
    VALUES(?,?,?,?,?) ON CONFLICT(invite_id) DO UPDATE SET challenge=excluded.challenge,proof=excluded.proof,attempts=0,
    sent_at=excluded.sent_at,expires_at=excluded.expires_at WHERE email_beta_codes.sent_at<=?`)
    .bind(invite.id,challenge,proof,stamp,stamp+codeLifetime,stamp-60000).run();
  if (!change.meta.changes) return {result:'cooldown'};
  const deliver=async()=>{
    let delivery;
    try {
      await quota(db,{team_id:'email-beta-recipient:'+invite.id},'mail',8,86400000);
      await quota(db,{team_id:'email-beta'},'mail',75,86400000);
      const [subject,text]=(Object.hasOwn(codeEmails,lang)?codeEmails[lang]:codeEmails.en)(code);
      const response=await sendSiteEmail(env,invite.email,subject,text);
      if (response.ok) return {result:'accepted'};
      console.warn('Brevo rejected verification email',response.status);
      delivery={result:'rejected',providerStatus:response.status};
    } catch (error) {
      delivery={result:error.status===429?'quota':'unavailable'};
      if (delivery.result==='unavailable') console.warn('Verification email submission unavailable');
    }
    await db.prepare('UPDATE email_beta_codes SET expires_at=0 WHERE invite_id=? AND challenge=?').bind(invite.id,challenge).run();
    return delivery;
  };
  if (defer) {
    defer(deliver());
    return;
  }
  return deliver();
}

export async function emailAuthRoute(request,env,path,viewer,{json,bad,body,quota,defer}) {
  const {DB:db}=env;
  const method=request.method;
  if (path==='/api/email/sign-out' && method==='POST') {
    const token=cookieToken(request);
    if (token) await db.prepare('DELETE FROM email_beta_sessions WHERE token_hash=?').bind(await emailHash(token)).run();
    const res=json({ok:true});
    res.headers.set('Set-Cookie',sessionCookie('',0));
    return res;
  }
  if (path==='/api/email/invites') {
    if (!viewer?.managesBeta) throw bad('Only the site owner can manage beta invitations.',403);
    if (method==='GET') {
      const {results:invites}=await db.prepare('SELECT id,email,paid FROM email_beta_invites WHERE revoked=0 ORDER BY created_at DESC').all();
      return json({invites,sending:emailLoginConfigured(env)});
    }
    if (method!=='POST') throw bad('API endpoint not found.',404);
    const input=await body(request);
    if (input?.action==='send-code') {
      if (!emailLoginConfigured(env)) throw bad('Verification email delivery is not configured.',503);
      const invite=await db.prepare('SELECT id,email FROM email_beta_invites WHERE id=? AND revoked=0')
        .bind(typeof input.id==='string'?input.id:'').first();
      if (!invite) throw bad('This beta invitation is no longer active.',404);
      return json(await sendEmailVerificationCode(env,invite,input.lang,quota));
    }
    if (input?.action==='invite') {
      const email=normalizedEmail(input.email);
      if (!email) throw bad('Enter a valid email address.');
      const change=await db.prepare(`INSERT INTO email_beta_invites(id,email,paid,created_at)
        SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM email_beta_invites WHERE revoked=0)<50
          OR EXISTS(SELECT 1 FROM email_beta_invites WHERE email=? AND revoked=0)
        ON CONFLICT(email) DO UPDATE SET revoked=0,paid=excluded.paid`)
        .bind(crypto.randomUUID(),email,input.paid===true?1:0,Date.now(),email).run();
      if (!change.meta.changes) throw bad('The 50-person beta invitation limit has been reached.',409);
    } else if (input?.action==='revoke') {
      await db.batch([
        db.prepare('UPDATE email_beta_invites SET revoked=1,paid=0 WHERE id=?').bind(input.id || ''),
        db.prepare('DELETE FROM email_beta_sessions WHERE invite_id=?').bind(input.id || ''),
        db.prepare('DELETE FROM email_beta_codes WHERE invite_id=?').bind(input.id || '')
      ]);
    } else if (input?.action==='paid') {
      await db.prepare('UPDATE email_beta_invites SET paid=? WHERE id=? AND revoked=0').bind(input.paid===true?1:0,input.id || '').run();
    } else throw bad('Invalid beta invitation action.');
    return json({ok:true});
  }
  if (method!=='POST' || !['/api/email/request','/api/email/verify'].includes(path)) throw bad('API endpoint not found.',404);
  if (!emailLoginConfigured(env)) throw bad('Verification email delivery is not configured.',503);
  const input=await body(request);
  const email=normalizedEmail(input?.email);
  if (!email) throw bad('Enter a valid email address.');
  const invite=await findEmailInvite(db,email);
  if (path==='/api/email/request') {
    if (invite) await sendEmailVerificationCode(env,invite,input.lang,quota,defer);
    // Use the same response for invited, uninvited, throttled, and failed deliveries.
    return json({ok:true});
  }
  const failure=()=>bad('The code is incorrect, expired, or already used.',401);
  const stamp=Date.now();
  const code=String(input.code || '');
  if (!invite || !/^\d{6}$/.test(code)) throw failure();
  const current=await db.prepare(`UPDATE email_beta_codes SET attempts=attempts+1
    WHERE invite_id=? AND expires_at>? AND attempts<5 RETURNING challenge,proof`).bind(invite.id,stamp).first();
  if (!current || !proofMatches(current.proof,await codeProof(env.COMITOMO_EMAIL_OTP_SECRET,current.challenge,code))) throw failure();
  const token=emailHex(crypto.getRandomValues(new Uint8Array(32))), tokenHash=await emailHash(token);
  const results=await db.batch([
    db.prepare(`INSERT INTO email_beta_sessions(token_hash,invite_id,expires_at)
      SELECT ?,c.invite_id,? FROM email_beta_codes c JOIN email_beta_invites i ON i.id=c.invite_id
      WHERE c.invite_id=? AND c.challenge=? AND c.expires_at>? AND i.revoked=0`)
      .bind(tokenHash,stamp+sessionLifetime,invite.id,current.challenge,Date.now()),
    db.prepare(`UPDATE email_beta_codes SET expires_at=0,proof='' WHERE invite_id=? AND challenge=?
      AND EXISTS (SELECT 1 FROM email_beta_sessions WHERE token_hash=?)`).bind(invite.id,current.challenge,tokenHash),
    db.prepare('DELETE FROM email_beta_sessions WHERE expires_at<=?').bind(stamp)
  ]);
  if (!results[0].meta.changes) throw failure();
  const res=json({ok:true});
  res.headers.set('Set-Cookie',sessionCookie(token,sessionLifetime/1000));
  return res;
}
