import {offlineWorker} from './offline-worker.mjs';
import {providerPaths,acceptsAI} from '../web/provider-keys.js';
import {createServer} from 'node:http';
import {mkdir,readdir,readFile,writeFile,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Readable} from 'node:stream';
import {DatabaseSync} from 'node:sqlite';
import {api} from '../worker/api.js';

const data = process.env.COMIKE_DATA_DIR ? resolve(process.env.COMIKE_DATA_DIR) : fileURLToPath(new URL('../.data/',import.meta.url));
await mkdir(data,{recursive:true});
const sqlite = new DatabaseSync(join(data,'team.sqlite'));
sqlite.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;');
const migrations = new URL('../drizzle/',import.meta.url);
sqlite.exec('CREATE TABLE IF NOT EXISTS local_migrations (file TEXT PRIMARY KEY)');
const applied = sqlite.prepare('SELECT file FROM local_migrations WHERE file=?');
const record = sqlite.prepare('INSERT INTO local_migrations(file) VALUES(?)');
for (const file of (await readdir(migrations)).filter(name=>name.endsWith('.sql')).sort()) {
  const sql=await readFile(new URL(file,migrations),'utf8');
  sqlite.exec('BEGIN IMMEDIATE');
  try {
    if (!applied.get(file)) {
      sqlite.exec(sql);
      record.run(file);
    }
    sqlite.exec('COMMIT');
  } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
}
const db = {
  prepare(sql) {
    const stmt = sqlite.prepare(sql);
    const wrap = args => ({first:()=>stmt.get(...args) ?? null,all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})});
    return {bind:(...args)=>wrap(args),...wrap([])};
  },
  async batch(commands) {
    sqlite.exec('BEGIN IMMEDIATE');
    try {
      const results = commands.map(cmd=>cmd.run());
      sqlite.exec('COMMIT');
      return results;
    } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
  }
};
// Local equivalent of the private preview bucket.
const previewDir=join(data,'team-previews');
await mkdir(previewDir,{recursive:true,mode:0o700});
const previewFile=key=>{
  if (!/^team-previews\/[a-f0-9-]{36}$/.test(key)) throw Error('Invalid preview key');
  return join(data,key);
};
const BUCKET={
  put:(key,value)=>writeFile(previewFile(key),value,{mode:0o600}),
  async get(key) {
    try {
      const value=await readFile(previewFile(key),'utf8');
      return {text:()=>value};
    } catch(error) { if(error.code!=='ENOENT') throw error; return null; }
  },
  delete:keys=>Promise.all(keys.map(key=>rm(previewFile(key),{force:true})))
};
const env = {...process.env,DB:db,BUCKET,COMITOMO_LOCAL_DEVELOPMENT:true};
const types = {html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',webmanifest:'application/manifest+json',svg:'image/svg+xml',png:'image/png'};
const host = process.env.COMIKE_HOST || '127.0.0.1';
const port = Number(process.env.COMIKE_PORT ?? 4173);
const loopbackBind=['127.0.0.1','localhost','::1'].includes(host);
const server=createServer(async (incoming,outgoing)=>{
  try {
    const address = 'http://' + incoming.headers.host;
    const portInUse=server.address().port;
    const loopback=loopbackBind &&
      ['127.0.0.1','::1'].includes(incoming.socket.localAddress) &&
      ['127.0.0.1','::1'].includes(incoming.socket.remoteAddress) &&
      ['127.0.0.1','localhost','[::1]'].some(name=>incoming.headers.host===name+':'+portInUse || (portInUse===80 && incoming.headers.host===name)) &&
      !Object.keys(incoming.headers).some(name=>name==='forwarded' || name.startsWith('x-forwarded-'));
    const headers=new Headers();
    for (const [name,value] of Object.entries(incoming.headers)) {
      if (!['x-comitomo-x-key','x-comitomo-ai-key'].includes(name)) headers.set(name,value);
    }
    const x=incoming.headers['x-comitomo-x-key'], ai=incoming.headers['x-comitomo-ai-key'];
    const path=new URL(incoming.url,address).pathname;
    if ((x!==undefined || ai!==undefined) && !(loopback && incoming.method==='POST' && incoming.headers.origin===address &&
        path.startsWith('/api/') && providerPaths.has(path.slice(5)) && (!ai || acceptsAI(path.slice(5))) &&
        [x,ai].every(value=>value===undefined || /^[!-~]{1,2048}$/.test(value)))) {
      outgoing.writeHead(403).end(); return;
    }
    if (loopback) {
      outgoing.setHeader('X-Frame-Options','DENY');
      outgoing.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self' https://pbs.twimg.com; img-src 'self' data: blob: https://pbs.twimg.com; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'");
    }
    const request = new Request(new URL(incoming.url,address),{
      headers,method:incoming.method,
      ...(incoming.method === 'GET' || incoming.method === 'HEAD' ? {} : {body:Readable.toWeb(incoming),duplex:'half'})
    });
    const pathname = new URL(request.url).pathname;
    if (pathname.startsWith('/api/')) {
      const response = await api(request,{...env,localProviderSetup:loopback,...(x?{X_BEARER_TOKEN:x}:{}),...(ai?{OPENAI_API_KEY:ai}:{})},pathname);
      outgoing.writeHead(response.status,Object.fromEntries(response.headers));
      outgoing.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    const name = pathname === '/' ? 'index.html' : pathname.slice(1);
    if (!/^[\w.-]+\.(?:html|js|css|webmanifest|svg|png)$/.test(name)) { outgoing.writeHead(404).end(); return; }
    let page = await readFile(new URL('../web/' + name,import.meta.url));
    if (name==='sw.js') page=offlineWorker(page.toString(),await readFile(new URL('../web/releases.js',import.meta.url)));
    outgoing.writeHead(200,{'Content-Type':types[name.split('.').pop()],'Cache-Control':'no-cache','Referrer-Policy':'no-referrer'});
    outgoing.end(incoming.method === 'HEAD' ? undefined : page);
  } catch (error) {
    outgoing.writeHead(error.code === 'ENOENT' ? 404 : 500).end('Request failed');
  }
});
server.listen(port,host,()=>process.stdout.write('Local http://' + host + ':' + server.address().port + '\n'));
