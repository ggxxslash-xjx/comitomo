import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clearXCreditAlert,xCreditNotice,updateArtworkAllowance} from '../web/artwork.js';
import {api} from '../worker/api.js';

test('imports cropped X art for purchase options while excluding bundle components',async t=>{
  const circle={id:'shared-circle',shared:true};
  const member={id:'member',team_id:'team',doc:JSON.stringify({circles:[circle]})};
  const db={prepare:()=>({bind:()=>({first:async()=>member,run:async()=>({meta:{changes:1}})})})};
  const source='https://x.com/i/web/status/0123456789';
  const photo='https://pbs.twimg.com/media/menu.jpg';
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    if (String(url).startsWith('https://api.x.com/')) {
      return Response.json({
        data:{id:'0123456789',text:'お品書き',attachments:{media_keys:['a']}},
        includes:{media:[{media_key:'a',url:photo,width:1000,height:2000}]}
      });
    }
    assert.equal(url,'https://api.openai.com/v1/responses');
    const payload=JSON.parse(options.body);
    assert.equal(payload.model,'gpt-6.2-sol');
    assert.deepEqual(payload.reasoning,{effort:'low'});
    assert.equal(payload.input[0].content.at(-1).image_url,photo);
    assert.equal(payload.input[0].content.at(-1).detail,'high');
    const items=[
      {name:'新刊セット',kind:'set',price:1500,stock:'unknown',evidence:'',adult:true,purchasable:true,imageIndex:0,imageBox:[50,70,700,500]},
      {name:'セット内のしおり',kind:'single',price:null,stock:'unknown',evidence:'',purchasable:false,imageIndex:0,imageBox:[55,72,150,240]}
    ];
    return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({items})}]}],
      usage:{input_tokens:2200,output_tokens:450,input_tokens_details:{cached_tokens:256,cache_write_tokens:1024}}});
  });
  const request = new Request('https://example.test/api/import-x',{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+'f'.repeat(64)},
    body:JSON.stringify({circleId:circle.id,source})
  });
  const response=await api(request,{COMITOMO_LOCAL_DEVELOPMENT:true,DB:db,X_BEARER_TOKEN:'mock-x',OPENAI_API_KEY:'mock-key'},'/api/import-x');
  assert.equal(response.status,200);
  const output=await response.json();
  assert.deepEqual(output.items,[{name:'新刊セット',kind:'set',price:1500,stock:'unknown',adult:true,evidence:'',
    art:{url:photo,width:1000,height:2000,box:[50,70,700,500]},source}]);
  assert.deepEqual(output.usage,{inputTokens:2200,outputTokens:450,cachedTokens:256,writtenTokens:1024,estimatedUsd:0.0089256});
});

test('releases a saved daily X pause exactly once when the server raises the allowance',()=>{
  for (const message of ['本站为此账号设置的每日 X 调用次数已用完。','このアカウントのサイト内X利用枠（1日分）に達しました。']) {
    const local={mediaError:message,mediaRetryAt:12345};
    assert.equal(updateArtworkAllowance(local,300),true);
    assert.equal(local.mediaRetryAt,undefined);
    Object.assign(local,{mediaError:message,mediaRetryAt:45678});
    assert.equal(updateArtworkAllowance(local,300),false);
    assert.equal(local.mediaRetryAt,45678);
  }
  const upstream={mediaError:'X API 返回 429，请检查余额或频率限制。',mediaRetryAt:12345};
  updateArtworkAllowance(upstream,300);
  assert.equal(upstream.mediaRetryAt,12345);
});

test('a successful live X read resolves historical credit alerts, preserving other limits and notices',()=>{
  const purchase={type:'shortfall'};
  for (const message of [xCreditNotice,'X API の利用枠が不足しているため、リアルタイム検索を一時停止しました。','本站今日的 X 调用次数已用完。']) {
    const local={notices:[purchase,{type:'x-credits'}],xCreditRetryAt:12345,mediaRetryAt:54321,mediaError:message};
    assert.equal(clearXCreditAlert(local,54322),true);
    assert.deepEqual(local.notices,[purchase,{type:'x-credits',resolvedAt:54322}]);
    assert.equal(local.xCreditRetryAt,undefined);
    assert.equal(local.mediaRetryAt,message.startsWith('本站')?54321:undefined);
    assert.equal(clearXCreditAlert(local),false);
  }
});

test('an unlimited lookup policy clears only the saved site X pause and keeps upstream errors',()=>{
  const local={mediaXDailyLimit:300,mediaError:'本站为此账号设置的每日 X 调用次数已用完。',mediaRetryAt:Date.now()+60000,
    notices:[{type:'x-site-limit',retryAt:Date.now()+60000},{type:'x-credits'}]};
  assert.equal(updateArtworkAllowance(local,undefined),false);
  assert.equal(updateArtworkAllowance(local,null),true);
  assert.equal(local.mediaRetryAt,undefined);
  assert.equal(local.mediaError,undefined);
  assert.ok(local.notices[0].resolvedAt && local.notices[0].read);
  assert.equal(local.notices[1].resolvedAt,undefined);
  assert.equal(updateArtworkAllowance(local,null),false);
  const upstream={mediaError:xCreditNotice,mediaRetryAt:12345};
  updateArtworkAllowance(upstream,null);
  assert.equal(upstream.mediaRetryAt,12345);
  assert.equal(updateArtworkAllowance(local,300),true);
});
