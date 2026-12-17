// Exercise the Node adapter and the Worker together, with all upstream fetches replaced.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {test} from 'node:test';

function mockUpstream(url, options) {
  const {origin} = new URL(url);
  const headers = new Headers(options.headers);
  if (options.redirect !== 'manual' || headers.has('x-comitomo-x-key') || headers.has('x-comitomo-ai-key')) {
    throw Error('Unexpected provider request');
  }
  if (origin === 'https://api.x.com' && headers.get('authorization') === 'Bearer fixture-x') {
    return Response.json({data:{id:'12345678901',author_id:'123',text:'C109 お品書き'},
      includes:{users:[{id:'123',username:'fixture_artist'}]}});
  }
  if (origin === 'https://api.openai.com' && headers.get('authorization') === 'Bearer fixture-ai') {
    const body = JSON.parse(options.body);
    if (body.model !== 'gpt-6.2-sol' || body.reasoning.effort !== 'low' || body.store !== false) throw Error('Unexpected model request');
    const items = [{name:'Fixture book',price:500,purchasable:true}];
    return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({items})}]}]});
  }
  return Response.json({error:'private fixture diagnostic'},{status:401});
}

test('local credentials apply to one same-origin provider request', async t=>{
  const directory=await mkdtemp(join(tmpdir(),'comitomo-provider-'));
  const preload='data:text/javascript,'+encodeURIComponent('globalThis.fetch='+mockUpstream.toString());
  const child=spawn(process.execPath,['--import',preload,'scripts/dev.mjs'],{
    cwd:new URL('../',import.meta.url),
    env:{PATH:process.env.PATH,COMIKE_PORT:'0',COMIKE_DATA_DIR:directory},stdio:['ignore','pipe','inherit']
  });
  const exit=once(child,'exit');
  t.after(async()=>{child.kill(); await exit; await rm(directory,{recursive:true,force:true});});
  const lines=createInterface({input:child.stdout});
  const [line]=await once(lines,'line');
  lines.close();
  const origin=line.slice('Local '.length);
  const path='/api/public-catalog/discover';
  const post=(headers,route=path)=>fetch(origin+route,{method:'POST',
    headers:{'Content-Type':'application/json',...headers},
    body:JSON.stringify({event:'C109',account:'fixture_artist',source:'https://x.com/i/web/status/12345678901'})});
  const keys={'x-comitomo-x-key':'fixture-x','x-comitomo-ai-key':'fixture-ai'};
  const caps=await (await fetch(origin+'/api/capabilities')).json();
  assert.equal(caps.localProviderSetup,true);
  assert.equal(caps.x,false);
  assert.equal(caps.ai,false);
  const ok=await post({...keys,origin});
  assert.equal(ok.status,200);
  assert.equal((await ok.json()).items[0].name,'Fixture book');
  for (const headers of [keys,{...keys,origin:'https://example.test'},{...keys,origin,forwarded:'proto=https'}]) {
    assert.equal((await post(headers)).status,403);
  }
  assert.equal((await post({...keys,origin},'/api/team')).status,403);
  assert.equal((await post({...keys,origin},'/api/personal/placement')).status,403);
  const invalid=await post({...keys,origin,'x-comitomo-ai-key':'fixture-invalid'});
  assert.equal(invalid.status,502);
  assert.doesNotMatch(await invalid.text(),/fixture/);
  assert.equal((await post({origin})).status,503);
});
