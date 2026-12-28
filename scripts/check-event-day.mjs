// Run against scripts/dev.mjs. Uses an isolated browser and newly created local test team.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer,request} from 'node:http';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin='http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
async function api(path,who,data,method=data?'POST':'GET',expected=200) {
  const response=await fetch(origin+'/api/'+path,{method,headers:{
    ...(who?{Authorization:'Bearer '+who.token}:{}),...(data?{'Content-Type':'application/json'}:{})
  },body:data?JSON.stringify(data):undefined});
  const result=await response.json();
  assert.equal(response.status,expected,result.error);
  return result;
}
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  const owner=await api('team',null,{team:'Offline QA',name:'Buyer',event:'C109'},'POST',201);
  const peer=await api('join',null,{invite:owner.invite,name:'Peer',event:'C109'},'POST',201);
  // WebKit's offline emulation can reject a navigation before its worker receives it.
  // Cut the HTTP connection at the origin so offline reload exercises the actual cache.
  let disconnected=false, loseReceipt=false, receiptLost;
  const lostResponse=new Promise(resolve=>receiptLost=resolve);
  const gateway=createServer((req,res)=>{
    if (disconnected) { res.destroy(); return; }
    const upstream=request(new URL(req.url,origin),{method:req.method,headers:req.headers},incoming=>{
      if (loseReceipt && req.url==='/api/member' && req.method==='PUT' && incoming.statusCode===200) {
        loseReceipt=false;
        incoming.resume();
        res.destroy();
        receiptLost();
        return;
      }
      res.writeHead(incoming.statusCode,incoming.headers);
      incoming.pipe(res);
    });
    upstream.on('error',()=>res.destroy());
    req.pipe(upstream);
  });
  await new Promise(resolve=>gateway.listen(0,'127.0.0.1',resolve));
  const site='http://127.0.0.1:'+gateway.address().port;
  try {
    const circle={id:crypto.randomUUID(),day:2,hall:'东2',booth:'ア-49a',name:'QA booth',shared:true,
      assignee:owner.myId,products:[{id:crypto.randomUUID(),kind:'single',name:'QA book',qty:2,price:500,stock:'available'}]};
    const coverUrl='https://pbs.twimg.com/media/qa-cover.png';
    const itemUrl='https://pbs.twimg.com/media/qa-menu.png';
    circle.cover={url:coverUrl};
    circle.products[0].art={url:itemUrl,width:64,height:64,box:[250,250,500,500]};
    circle.products[0].adult=true;
    const secret={...circle,id:crypto.randomUUID(),name:'device-only-qa',shared:false,products:[]};
    const peerDoc={name:'Peer',activeDays:[2],circles:[circle]};
    await api('member',peer,{revision:0,doc:peerDoc},'PUT');
    const snapshot=await api('team',owner);
    const context=await browser.newContext({viewport:{width:390,height:844}});
    const picture=await readFile(new URL('../web/hinata-64.png',import.meta.url));
    for (const url of [coverUrl,itemUrl]) await context.route(url,r=>r.fulfill({contentType:'image/png',body:picture}));
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    const errors=[],writes=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if (r.method()==='PUT' && r.url().endsWith('/api/member')) writes.push(r.postDataJSON());});
    const key='comike-together-v1',line=peer.myId+':'+circle.products[0].id;
    await page.addInitScript(({key,snapshot,token,secret})=>{
      Object.defineProperty(navigator,'onLine',{get:()=>sessionStorage.getItem('qa-offline')!=='1'});
      if (localStorage.getItem(key)) return;
      const local={name:'Buyer',circles:[secret],activeDays:[2],claims:{},checks:{},notices:[],starts:{},tickets:{2:'am'},completed:[],visited:{},currentSpot:{},shortfalls:[]};
      localStorage.setItem(key,JSON.stringify({local,token,day:2,memberId:snapshot.myId}));
      localStorage.setItem(key+':team-cache',JSON.stringify(snapshot));
    },{key,snapshot,token:owner.token,secret});
    const nav=tab=>page.locator('.mobile-nav [data-action=nav][data-id='+tab+']').click();
    await page.goto(site+'/?event=C109&lang=en');
    await page.locator('.edition-circle-tools').waitFor();
    await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const details=page.locator('#dialog[open]');
    await nav('team');
    const stop=page.locator('.team-stop').filter({hasText:circle.name});
    const lightbox=page.locator('#cover-preview[open]');
    await stop.locator('.cover-tile').click();
    assert.equal(await lightbox.locator('img').getAttribute('src'),coverUrl);
    await lightbox.locator('[type=submit]').click();
    const thumb=stop.locator('.team-product-thumb');
    assert.equal(await thumb.locator('image').getAttribute('href'),itemUrl);
    assert.equal(await thumb.locator('template').count(),0);
    await thumb.click();
    assert.equal(await lightbox.locator('image').getAttribute('href'),itemUrl);
    assert.equal(await lightbox.locator('.cover-canvas > svg').getAttribute('viewBox'),'0 0 32 32');
    await lightbox.locator('[type=submit]').click();
    await nav('circles');
    for (const [kind,item] of [['gift','local letter'],['reservation','local reservation']]) {
      await page.locator('#rows [data-action=circle-open]').click();
      await details.locator('[data-action=outing-circle]').click();
      await details.locator('[data-action=outing-edit]').filter({hasText:kind==='gift'?'letter':'reservation'}).first().click();
      const edit=details.locator('[data-form=outing-edit]');
      await edit.locator('[name=item]').fill(item);
      if (kind==='reservation') {
        await edit.locator('[name=deadline]').fill('14:30');
        await edit.locator('[name=credential]').fill('private-pickup-code');
      }
      await edit.locator('[type=submit]').click();
      if (await details.count()) await details.locator('[data-action=close]').click();
    }
    await nav('route');
    await page.locator('.route-checklist [data-action=outing-circle] .has-content').first().waitFor();
    const marker=page.locator('.venue-marker').first();
    await marker.evaluate(el=>el.scrollIntoView({block:'center',inline:'center'}));
    await marker.click();
    const back=page.locator('[data-action=route-map-return]');
    if (!(await back.count())) await page.locator('.venue-marker').first().click();
    await back.click();
    assert.equal(await back.count(),0);
    await page.locator('[data-action=purchase-batch]').first().waitFor();
    await page.locator('.purchase-group .team-product-thumb').first().click();
    await lightbox.locator('svg').first().waitFor();
    await lightbox.locator('[type=submit]').click();
    disconnected=true;
    await page.evaluate(()=>{sessionStorage.setItem('qa-offline','1');dispatchEvent(new Event('offline'));});
    await page.reload();
    await nav('route');
    const sharedStop=page.locator('.route-checklist .stop').filter({hasText:'QA book'});
    assert.equal(await sharedStop.locator('.stop-total').textContent(),'Remaining total ¥1,000');
    assert.equal(await sharedStop.locator('.route-item-price').textContent(),'¥500 × 2 = ¥1,000');
    await page.locator('[data-action=purchase-batch]').first().click();
    const form=page.locator('form[data-form=purchase-batch]');
    await form.locator('[name=total]').fill('1');
    await form.locator('[data-action=purchase-proportional]').click();
    await form.locator('[type=submit]').click();
    assert.match(await form.innerText(),/Reason for shortfall/);
    await form.locator('[name=reason]').selectOption('limited');
    await form.locator('[type=submit]').click();
    await form.waitFor({state:'hidden'});
    const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    assert.equal((await saved()).local.claims[line].qty,1);
    assert.equal((await saved()).pending,true);
    await page.reload();
    await page.locator('.edition-circle-tools').waitFor();
    assert.equal((await saved()).local.shortfalls[0].reason,'limited');
    assert.equal((await api('team',peer)).members.find(m=>m.id===owner.myId).claims[line],undefined);
    await page.locator('[data-action=outing-export]').first().click();
    const sheet=await page.locator('.outing-sheet').innerText();
    for (const label of ['device-only-qa','local letter','local reservation','14:30']) assert.ok(sheet.includes(label),label);
    assert.ok(!sheet.includes('private-pickup-code'));
    const download=page.waitForEvent('download');
    await page.locator('[data-action=outing-png]').click();
    const png=await download;
    assert.match(png.suggestedFilename(),/C109.*2\.png$/i);
    assert.equal((await readFile(await png.path())).subarray(1,4).toString(),'PNG');
    await page.locator('#dialog [data-action=close]').click();
    disconnected=false;
    await page.evaluate(()=>{sessionStorage.removeItem('qa-offline');dispatchEvent(new Event('online'));});
    await page.waitForFunction(k=>{
      const state=JSON.parse(localStorage.getItem(k));
      return state && !state.pending && !state.pendingSave;
    },key);
    const state=await api('team',peer), buyer=state.members.find(m=>m.id===owner.myId);
    assert.deepEqual(buyer.claims[line].qty,1);
    assert.equal(buyer.claims[line].paid,500);
    assert.equal(buyer.shortfalls.length,1);
    assert.ok(writes.length>=1);
    for (const label of [secret.name,'local letter','local reservation','private-pickup-code']) {
      assert.ok(!JSON.stringify([writes,state]).includes(label),label);
    }
    await nav('ledger');
    const check=page.locator('[data-action=handoff]').first();
    loseReceipt=true;
    await check.check();
    await page.waitForFunction(k=>Object.values(JSON.parse(localStorage.getItem(k)).local.checks).some(Boolean),key);
    await lostResponse;
    await page.evaluate(()=>dispatchEvent(new Event('online')));
    await page.waitForFunction(k=>{
      const s=JSON.parse(localStorage.getItem(k));
      return !s.pendingSave && !s.pending && !s.conflict;
    },key);
    const resolved=await api('team',peer);
    assert.equal(resolved.members.find(m=>m.id===owner.myId).rev,buyer.rev+1);
    assert.ok(Object.values((await api('team',peer)).members.find(m=>m.id===owner.myId).checks).some(Boolean));
    assert.deepEqual(errors,[]);
    console.log(engine.name()+': offline reload, map round trip, partial purchase, PNG, reconnect, handoff and member privacy passed');
  } finally {
    await browser.close();
    gateway.closeAllConnections();
    await new Promise(resolve=>gateway.close(resolve));
    await api('leave',peer,{});
    await api('leave',owner,{});
  }
}
