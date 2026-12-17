import {test} from 'node:test';
import assert from 'node:assert/strict';
import {api} from '../worker/api.js';

test('distinguishes OpenAI billing errors from temporary throttling',async t=>{
  const member = {id:'member',team_id:'team',doc:JSON.stringify({circles:[{id:'shared-circle',shared:true}]})};
  const db = {prepare:()=>({bind:()=>({first:async()=>member,run:async()=>({meta:{changes:1}})})})};
  const env = {COMITOMO_LOCAL_DEVELOPMENT:true,COMITOMO_LOCAL_DEVELOPMENT:true,DB:db,OPENAI_API_KEY:'mock-key'};
  const cases = [
    [{code:'credit_balance_exhausted',type:'insufficient_quota'},502,'credit_balance_exhausted'],
    [{code:'organization_usage_limit_exceeded',type:'insufficient_quota'},502,'organization_usage_limit_exceeded'],
    [{code:null,type:'insufficient_quota'},502,'insufficient_quota'],
    [{code:'rate_limit_exceeded'},429,'rate_limit_exceeded'],
    [{code:'unrecognized_upstream_code'},429,'429']
  ];
  let error;
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(options.redirect,'manual');
    assert.equal(url,'https://api.openai.com/v1/responses');
    return Response.json({error:{...error,message:'mock upstream detail'}},{status:429});
  });
  for (const [providerError,status,reason] of cases) {
    error=providerError;
    const request = new Request('https://example.test/api/import-x',{
      method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+'f'.repeat(64)},
      body:JSON.stringify({circleId:'shared-circle',description:'新刊セット 1500円'})
    });
    const result=await api(request,env,'/api/import-x');
    assert.equal(result.status,status);
    const {error:message}=await result.json();
    assert.ok(message.includes(reason));
    assert.ok(!message.includes('mock upstream detail'));
  }
});
