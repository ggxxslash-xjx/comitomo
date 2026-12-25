// Loopback-only test origin. The browser talks to the built worker and a fresh
// SQLite database. Only the site's external identity, email and media providers
// are replaced. Never load credentials or a database from the environment.
import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'node:https';
import {execFileSync} from 'node:child_process';
import {readFile,readdir,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import assert from 'node:assert/strict';

const root=new URL('../../',import.meta.url);
// Generate unrelated, deterministic identities for each test run. No catalog export is bundled.
export const circles = Array.from({length: 30}, (_, index) => {
  const serial = String(index + 1).padStart(2, '0');
  return {
    day: index < 15 ? 1 : 2,
    name: 'Fixture Circle ' + serial,
    x: 'fixture_' + serial,
    hall: '東7',
    booth: 'A-' + String(index % 15 + 1).padStart(2, '0') + 'b'
  };
});
export const stockPost={id:'80000000100',text:'見本グッズセット完売。',created_at:'2026-08-15T02:55:18Z',author_id:'artist'};
export const lowPost={id:'80000000099',text:'見本グッズセット残り少量。',created_at:'2026-08-15T02:41:00Z',author_id:'artist'};
export const limitPost={id:'80000000101',text:'新刊セット2限、新刊単品3限です。',created_at:'2026-08-16T02:49:00Z',author_id:'artist'};
export const menuId='80000000105';
export const stockItem='見本グッズセット';
export async function startReplay() {
  execFileSync(process.execPath,['scripts/build.mjs'],{cwd:root});
  const {default:worker}=await import('../../dist/server/index.js');
  const tmp=await mkdtemp(join(tmpdir(),'comitomo-browser-'));
  execFileSync('openssl',['req','-x509','-nodes','-newkey','rsa:2048','-days','1','-subj','/CN=localhost','-keyout',join(tmp,'key'),'-out',join(tmp,'cert')],{stdio:'ignore'});
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys=ON');
  for (const f of (await readdir(new URL('drizzle/',root))).filter(f=>f.endsWith('.sql')).sort()) sqlite.exec(await readFile(new URL('drizzle/'+f,root),'utf8'));
  const DB={
    prepare(sql) {
      const stmt=sqlite.prepare(sql);
      const bind=(...args)=>({first:()=>stmt.get(...args)??null,all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})});
      return {...bind(),bind};
    },
    async batch(stmts) {
      sqlite.exec('BEGIN');
      try {const result=stmts.map(s=>s.run()); sqlite.exec('COMMIT'); return result;}
      catch(error){sqlite.exec('ROLLBACK'); throw error;}
    }
  };
  const previews=new Map();
  const BUCKET={put:async(k,v)=>previews.set(k,v),get:async k=>previews.has(k)?{text:()=>previews.get(k)}:null,
    delete:async keys=>keys.forEach(k=>previews.delete(k))};
  const env={DB,BUCKET,COMITOMO_LEGACY_OWNER_EMAIL:'aoi@example.test',COMITOMO_EMAIL_OTP_SECRET:'fixture'.repeat(8),
    BREVO_API_KEY:'fixture',COMITOMO_EMAIL_FROM:'test@example.test',OPENAI_API_KEY:'fixture',X_BEARER_TOKEN:'fixture'};
  const mailbox=new Map(), errors=[],writes=[];
  const replay={watch:'',advance:0,analyzed:0,menuReads:0,menuAnalyses:0};
  const realNow=Date.now, offset=realNow()-Date.parse('2026-08-15T03:00:00Z');
  Date.now=()=>realNow()-offset+replay.advance;
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async (url,opt)=>{
    const address=new URL(url);
    if (address.hostname==='api.brevo.com') {
      const mail=JSON.parse(opt.body);
      mailbox.set(mail.to[0].email,mail.textContent.match(/\b\d{6}\b/)?.[0]);
      return Response.json({messageId:'local'},{status:201});
    }
    if (address.hostname==='api.x.com') {
      if(address.pathname==='/2/tweets/'+menuId){
        replay.menuReads++;
        return Response.json({data:{id:menuId,author_id:'artist',text:'C108 お品書き 見本グッズセット Sample Print',attachments:{media_keys:['menu']}},includes:{users:[{id:'artist',username:'fixture_05'}],media:[{media_key:'menu',type:'photo',url:'https://pbs.twimg.com/media/replay-cover.png',width:64,height:64}]}});
      }
      const query=address.searchParams.get('query') || '';
      if (address.pathname.endsWith('search/recent') && replay.watch) {
        const account=query.match(/^from:(\w+) -is:retweet$/)?.[1];
        let post;
        if(account==='fixture_05') post=replay.watch==='low'?lowPost:stockPost;
        if(account==='fixture_23' && replay.watch==='limit') post=limitPost;
        if(post) return Response.json({data:[post],includes:{users:[{id:'artist',username:account}]}});
      }
      if (address.pathname.includes('/users/by/username/')) {
        const account=address.pathname.split('/').at(-1), c=circles.find(c=>c.x===account);
        return Response.json({data:{id:'artist',username:account,name:c?c.name+' C108 '+c.day+'日目 '+c.hall+c.booth:account}});
      }
      return Response.json({data:[]});
    }
    if (address.hostname==='api.openai.com') {
      const input=JSON.parse(opt.body);
      assert.equal(input.model,'gpt-6.2-sol'); assert.equal(input.reasoning.effort,'low');
      const {posts}=JSON.parse(input.input[0].content[0].text);
      if(posts.some(p=>p.id===menuId)){
        replay.menuAnalyses++;
        // Test prices intentionally differ from the on-device price.
        const items=[{name:stockItem,price:1000,kind:'set'},{name:'Sample Print',price:3000,kind:'single'}]
          .map(item=>({...item,stock:'unknown',purchasable:true,evidence:item.name}));
        return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({items})}]}]});
      }
      const stock=posts.find(p=>p.id===stockPost.id || p.id===lowPost.id);
      if(stock) replay.analyzed++;
      const items=stock?[{name:stockItem,kind:'set',stock:stock.id===lowPost.id?'low':'sold',postId:stock.id,evidence:stock.text}]:[];
      return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({items,booth:[]})}]}]});
    }
    // Optional public artwork/network enrichments use a deterministic missing response.
    if (['pbs.twimg.com','webcatalog.circle.ms','www.melonbooks.co.jp','ecs.toranoana.jp'].includes(address.hostname)) return new Response(null,{status:404});
    errors.push('Unexpected outbound provider '+address.hostname);
    throw Error(errors.at(-1));
  };
  const server=createServer({cert:await readFile(join(tmp,'cert')),key:await readFile(join(tmp,'key'))},async(incoming,out)=>{
    try {
      const headers=new Headers(incoming.headers);
      if (headers.get('x-replay-identity')==='owner') {
        headers.set('oai-authenticated-user-id','fixture-owner');headers.set('oai-authenticated-user-email',env.COMITOMO_LEGACY_OWNER_EMAIL);
      }
      const url='https://127.0.0.1:'+server.address().port+incoming.url;
      const request=new Request(url,{method:incoming.method,headers,...(!['HEAD','GET'].includes(incoming.method)?{body:Readable.toWeb(incoming),duplex:'half'}:{})});
      if (incoming.method==='PUT' && incoming.url==='/api/member') writes.push(await request.clone().json());
      const response=await worker.fetch(request,env);
      out.writeHead(response.status,Object.fromEntries(response.headers));
      out.end(Buffer.from(await response.arrayBuffer()));
    } catch(error){errors.push(error.message);out.writeHead(500).end();}
  });
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
  return {origin:'https://127.0.0.1:'+server.address().port,mailbox,errors,writes,replay,async close(){
    server.closeAllConnections(); await new Promise(ok=>server.close(ok));
    Date.now=realNow;globalThis.fetch=originalFetch;sqlite.close();await rm(tmp,{recursive:true,force:true});
  }};
}
