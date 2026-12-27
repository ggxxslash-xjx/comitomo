// Run with an isolated scripts/dev.mjs database.
import assert from 'node:assert/strict';
import {act,nav,close} from './replay/ui.mjs';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin='http://127.0.0.1:'+Number(process.env.COMIKE_PORT);
const id=()=>crypto.randomUUID();
async function call(path,body,who,method='POST') {
  const resp=await fetch(origin+'/api/'+path,{method,headers:{Origin:origin,'Content-Type':'application/json',
    ...(who?{Authorization:'Bearer '+who.token}:{})},body:JSON.stringify(body)});
  const obj=await resp.json();
  assert.ok(resp.ok,obj.error);
  return obj;
}
for (const engine of [chromium,webkit]) {
  const owner=await call('team',{team:'Test',name:'Owner',event:'C109'});
  const browser=await engine.launch();
  try {
    const peer=await call('join',{event:'C109',invite:owner.invite,name:'Peer'});
    const day=2,circle=id(),product=id();
    await call('member',{revision:0,doc:{name:'Peer',activeDays:[day],claims:{[peer.myId+':'+product]:{qty:1,paid:500,at:Date.now()}},circles:[{id:circle,shared:true,day,hall:'东1',booth:'ア-14a',name:'架空社团',
      products:[{id:product,name:'Sample',qty:2,price:500}]}]}},peer,'PUT');
    await call('day-coordination',{action:'queue',circleId:circle,day,status:'queued',note:'West door'},peer);
    const sendPeer=(text,kind='circle')=>call('team/chat',{id:id(),kind,circle:kind==='circle'?circle:'',day,text},peer);
    await sendPeer('<img> hello');
    const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
    page.setDefaultTimeout(13000);
    const errors=[],sent=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    await page.route('**/*',r=>{
      const req=r.request(),url=new URL(req.url());
      if (url.protocol==='blob:' || url.protocol==='data:') return r.continue();
      if (url.origin!==origin || (url.pathname.startsWith('/api/') && !['/api/team','/api/team/chat','/api/capabilities','/api/member'].includes(url.pathname))) return r.abort();
      if (url.pathname==='/api/team/chat') sent.push(req.postDataJSON());
      return r.continue();
    });
    await page.addInitScript(({token,myId,day})=>{
      const key='comike-together-v1';
      if (localStorage.getItem(key)) return;
      const local={name:'Owner',circles:[],activeDays:[1,2,3],notices:[],checks:{},claims:{},tickets:{},starts:{},completed:[],currentSpot:{},visited:{},shortfalls:[]};
      localStorage.setItem(key,JSON.stringify({local,token,memberId:myId,day}));
    },{token:owner.token,myId:owner.myId,day});
    const enter=async()=>{
      await page.goto(origin+'/?event=C109&lang=zh');
      await page.waitForLoadState('networkidle');
      await act(page,'mode','day').click();
      await nav(page,'team');
      await page.locator('.room-bar').waitFor();
    };
    await enter();
    const badge=page.locator('.room-circle .room-count').first();
    assert.equal(await badge.innerText(),'1');
    const snap=async key=>{
      if (process.env.ROOM_SHOTS) await page.screenshot({path:process.env.ROOM_SHOTS+'/'+engine.name()+key+'.png'});
    };
    await snap('top');
    const open=async key=>act(page,'room',key).click();
    assert.ok((await page.locator('.room-news').boundingBox()).y>=55);
    await open('history');
    await page.locator('.room-log').getByText(/West door/).waitFor();
    await page.locator('.room-log').getByText(/Sample × 1/).waitFor();
    await close(page);
    await open(circle);
    const log=page.locator('.room-log'),draft=page.locator('.room-compose textarea');
    assert.match(await log.innerText(),/<img> hello/);
    await draft.fill('Draft');
    await sendPeer('Second');
    await log.getByText('Second').waitFor();
    assert.equal(await draft.inputValue(),'Draft');
    const original=await page.locator('.room-compose input').evaluate(async input=>{
      const canvas=document.createElement('canvas');
      canvas.width=1200;canvas.height=900;
      const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(canvas.width,canvas.height);
      for (let i=0;i<pixels.data.length;i+=4) pixels.data.set([Math.random()*255,Math.random()*255,Math.random()*255,255],i);
      ctx.putImageData(pixels,0,0);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      const transfer=new DataTransfer();
      transfer.items.add(new File([blob],'test.png',{type:'image/png'}));
      input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
      return blob.size;
    });
    await page.locator('[data-clear] img').waitFor();
    assert.ok(original>100000);
    assert.equal(sent.length,0);
    await page.locator('[data-send]').click();
    await log.locator('.mine img').waitFor();
    const bytes=Buffer.from(sent[0].photo,'base64').length;
    assert.ok(bytes>0 && bytes<=100000);
    assert.ok(Buffer.byteLength(JSON.stringify(sent[0]))<=100000);
    await snap('chat');
    await close(page);
    await enter();

    await page.waitForFunction(()=>document.querySelector('.room-news span')?.textContent.includes('Draft'));
    assert.equal(await badge.count(),0);
    assert.equal(sent.length,1);
    await open(circle);
    await log.locator('.mine img').waitFor();
    assert.equal(sent[1].read,sent[0].id);
    await close(page);
    for (const kind of ['chat','route','note']) {
      await open(kind);
      await draft.fill('Test '+kind);
      await page.locator('[data-send]').click();
      await log.getByText('Test '+kind).waitFor();
      await close(page);
    }
    await open('history');
    await log.getByText(/Test note/).click();
    await page.locator('.room-remove').waitFor();
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'OK, synthetic PNG',original,'to',bytes,'bytes');
  } finally { await browser.close();await call('leave',{},owner); }
}
