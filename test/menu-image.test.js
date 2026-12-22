import test from 'node:test';
import assert from 'node:assert/strict';
import {api} from '../worker/api.js';
import {keyHeaders,saveKeys,lockKeys} from '../web/provider-keys.js';

const path='/api/personal/menu-image',origin='https://example.test';
const input={image:'data:image/jpeg;base64,/9j/2Q==',event:'C109',action:'scan'};
function fixture({paid=true,blocked=false,conflictingEvent=false}={}) {
  const calls=[],keys=[];
  const DB={prepare:()=>({bind:key=>({
    first:()=>({paid,id:'fixture'}),
    run:()=>{keys.push(key);return {meta:{changes:blocked?0:1}};}
  })})};
  const env={DB,OPENAI_API_KEY:'test',providerTransport:async(url,options)=>{
    calls.push({url,...JSON.parse(options.body)});
    const result={name:'架空書店',artist:'雨',handle:'@rain',day:1,hall:'東1',booth:'ア-14a',conflictingEvent,
      items:[{name:'A',price:500,purchasable:true,imageIndex:0,imageBox:[0,0,500,500]},
        {name:'B',price:null,purchasable:true,imageIndex:0,imageBox:[600,0,500,500]},
        {name:'付録',purchasable:false}]};
    return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(result)}]}]});
  }};
  const run=(data={},signed=true)=>api(new Request(origin+path,{method:'POST',headers:{
    Origin:origin,'Content-Type':'application/json',...(signed?{'oai-authenticated-user-id':'guest','oai-authenticated-user-email':'guest@example.test'}:{})
  },body:JSON.stringify({...input,...data})}),env,path);
  return {calls,keys,run};
}
test('sheet recognition sends only the image and event, never X or private records',async()=>{
  const {calls,keys,run}=fixture();
  const response=await run({notes:'private-note'});
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,'https://api.openai.com/v1/responses');
  assert.equal(calls[0].store,false);
  assert.equal(calls[0].input[0].content.at(-1).image_url,input.image);
  assert.ok(!JSON.stringify(calls).includes('private-note'));
  assert.ok(!JSON.stringify(data).includes(input.image));
  assert.equal(data.handle,'rain');
  assert.deepEqual(data.items.map(it=>[it.name,it.price,it.box]),[['A',500,[0,0,500,500]],['B',null,[]]]);
  assert.ok(keys.includes('site-wide:provider:ai:manual'));
});
test('invalid input, missing scan action, access and quota checks precede recognition',async()=>{
  const {calls,run}=fixture();
  assert.equal((await run({},false)).status,401);
  for (const patch of [{action:undefined},{action:'manual'},{event:'other'},{image:'https://example.test/file.jpg'}]) assert.equal((await run(patch)).status,400);
  assert.equal((await run({image:'X'.repeat(800001)})).status,413);
  assert.equal(calls.length,0);
  for(const [options,status] of [[{paid:false},403],[{blocked:true},429]]) {
    const env=fixture(options);
    assert.equal((await env.run()).status,status);
    assert.equal(env.calls.length,0);
  }
  assert.equal((await fixture({conflictingEvent:true}).run()).status,400);
});
test('local image recognition only needs the analysis credential',async()=>{
  try {
    await saveKeys('test-x','test-ai','',false,()=>true);
    assert.deepEqual(keyHeaders('personal/menu-image',{}),{'X-Comitomo-AI-Key':'test-ai'});
  } finally {lockKeys();}
});
