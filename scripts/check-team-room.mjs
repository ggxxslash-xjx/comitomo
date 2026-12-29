// Run with an isolated scripts/dev.mjs database.
import assert from 'node:assert/strict';
import {act,nav,close,submit} from './replay/ui.mjs';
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
  const owner=await call('team',{team:'Test',name:'Owner',event:'C109',inviteMode:'reusable'});
  const browser=await engine.launch();
  try {
    const peer=await call('join',{event:'C109',invite:owner.invite,name:'Peer'});
    const day=2,circle=id(),product=id(),done=id();
    await call('member',{revision:0,doc:{name:'Peer',activeDays:[day],claims:{[peer.myId+':'+done]:{qty:1,paid:500,at:Date.now()},[peer.myId+':'+product]:{qty:1,paid:500,at:Date.now()}},circles:[{id:circle,shared:true,day,hall:'东1',booth:'ア-14a',name:'架空社团',
      products:[{id:product,name:'Sample',qty:4,price:500},
        {id:done,name:'Complete',qty:1,price:500},{id:id(),name:'Sold',qty:1,stock:'sold',stockAt:Date.now()}]}]}},peer,'PUT');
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
      if (url.origin!==origin || (url.pathname.startsWith('/api/') && !['/api/team','/api/team/chat','/api/purchase-task','/api/capabilities','/api/member'].includes(url.pathname))) return r.abort();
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
    assert.ok(await page.locator('.room-circle .has-content').count());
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
    await close(page);
    const rows=page.locator('#team-tasks .team-product'),partial=rows.filter({hasText:'Sample'});
    const filter=page.locator('.assignment-filter'),tag=partial.locator('.assignment-tag');
    assert.equal(await rows.count(),3);
    assert.equal(await rows.locator('.assignment-tag').count(),1);
    assert.equal(await tag.innerText(),'待分工');
    assert.match(await page.locator('.assignment-count').innerText(),/1/);
    await filter.click();
    assert.equal(await rows.count(),1);
    await snap('filter');
    await filter.click();
    assert.equal(await rows.count(),3);
    const mutate=async action=>{
      await act(partial,'task-'+action).click();
      await submit(page,'purchase-task');
      await page.locator('#dialog[open]').waitFor({state:'hidden'});
    };
    await mutate('claim');
    assert.equal(await tag.count(),0);
    const key=await partial.getAttribute('data-team-product');
    await call('purchase-task',{action:'ask',day,key,revision:1,buyer:owner.myId},peer);
    await act(page,'sync').click();
    assert.equal(await tag.innerText(),'待交接');
    await mutate('decline');
    assert.equal(await tag.count(),0);
    await mutate('release');
    assert.equal(await tag.innerText(),'待分工');
    const guests=[];
    for (const name of ['Guest','GuestB']) {
      const guest=await call('join',{event:'C109',invite:owner.invite,name});
      guests.push(guest);
      await call('member',{revision:0,doc:{name,activeDays:[day],circles:[{id:id(),shared:true,day,hall:'东1',booth:'ア-14a',name:'架空社团',
        products:[{id:id(),name:'Sample',qty:1,price:500}]}]}},guest,'PUT');
    }
    await act(page,'sync').click();
    await act(partial,'team-plus').click();
    await act(page,'sync').click();
    await act(partial,'task-claim').click();
    const picker=page.locator('[data-form="purchase-task"]');
    assert.match(await picker.innerText(),/Peer × 3/);
    assert.match(await picker.innerText(),/Owner \(自己\) × 1/);
    assert.deepEqual(await picker.locator('.claim-columns span').allTextContents(),['成员 · 待认领份数','我帮买几份']);
    assert.match(await picker.innerText(),/待买 × 6/);
    const qty=name=>picker.locator('.claim-list label').filter({hasText:name}).locator('select');
    const total=()=>picker.locator('output').innerText();
    const toggle=picker.locator('[data-claim-toggle]');
    assert.equal(await total(),'我领取 × 6');
    assert.deepEqual(await qty('Owner').locator('option').allTextContents(),['0','1']);
    assert.deepEqual(await qty('Peer').locator('option').allTextContents(),['0','1','2','3']);
    await qty('Owner').selectOption('0');
    assert.equal(await total(),'我领取 × 5');
    await toggle.click();
    assert.ok(await picker.locator('button[type=submit]').isDisabled());
    await toggle.click();
    assert.equal(await total(),'我领取 × 6');
    assert.equal(await qty('Owner').inputValue(),'1');
    await snap('full');
    await toggle.click();
    await qty('Peer').selectOption('2');
    assert.equal(await picker.locator('output').innerText(),'我领取 × 2');
    assert.ok(await picker.evaluate(node=>node.scrollWidth<=node.clientWidth+1));
    await snap('split');
    await submit(page,'purchase-task');
    await page.locator('#dialog[open]').waitFor({state:'hidden'});
    assert.equal(await tag.innerText(),'待分工');
    const assignments=()=>partial.locator('.team-demand').allTextContents();
    assert.ok((await assignments()).includes('Peer × 2 → Owner'));
    assert.ok((await assignments()).includes('Peer × 1 → 待分工'));
    await act(partial,'purchase-batch').click();
    const batch=page.locator('[data-form="purchase-batch"]');
    assert.equal(await batch.locator('[name=total]').inputValue(),'2');
    assert.equal(await batch.locator('.allocation-list input').inputValue(),'2');
    await batch.locator('[name=total]').fill('1');
    assert.equal(await batch.locator('.allocation-list input').inputValue(),'1');
    assert.equal(await batch.locator('label').filter({hasText:'Guest'}).count(),0);
    await batch.locator('[name=total]').fill('2');
    await submit(page,'purchase-batch');
    await page.locator('#dialog[open]').waitFor({state:'hidden'});
    await act(page,'sync').click();
    assert.match(await partial.innerText(),/待买 × 4/);
    await act(page,'mode','prep').click();await nav(page,'team');
    assert.equal(await tag.innerText(),'待分工');
    const state=await call('team',undefined,owner,'GET');
    const line=name=>{
      const member=state.members.find(m=>m.name===name);
      const item=member.circles.flatMap(c=>c.products).find(p=>p.name==='Sample');
      return {lineId:member.id+':'+item.id,qty:1};
    };
    const rev=state.tasks.find(t=>t.key===key).revision;
    await call('purchase-task',{action:'claim',day,key,revision:rev,buyer:'',allocations:[line('GuestB'),line('Owner')]},peer);
    await call('purchase-task',{action:'claim',day,key,revision:rev+1,buyer:'',allocations:[line('Peer'),line('Guest')]},guests[1]);
    await act(page,'sync').click();
    await act(partial,'task-ask').click();
    const target=picker.locator('[name=target]');
    await target.selectOption(guests[1].myId);
    assert.equal(await qty('Peer').count(),1);
    await target.selectOption(peer.myId);
    assert.equal(await qty('Peer').count(),0);
    await qty('GuestB').selectOption('1');
    assert.ok(await picker.evaluate(node=>node.scrollWidth<=node.clientWidth+1));
    await submit(page,'purchase-task');
    await page.locator('#dialog[open]').waitFor({state:'hidden'});
    assert.ok((await partial.locator('.handover-detail .team-demand').allTextContents()).includes('GuestB × 1 → Owner'));
    assert.ok((await assignments()).includes('GuestB × 1 → Peer'));
    await call('purchase-task',{action:'accept',day,key,revision:rev+3,buyer:''},peer);
    await act(page,'sync').click();
    await partial.locator('.handover-detail').waitFor({state:'hidden'});
    assert.ok((await assignments()).includes('GuestB × 1 → Owner'));
    assert.ok((await assignments()).includes('Owner × 1 → Peer'));
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'OK, synthetic PNG',original,'to',bytes,'bytes');
  } finally { await browser.close();await call('leave',{},owner); }
}
