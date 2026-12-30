// All user actions go through visible pages. No API seeding or storage writes.
import assert from 'node:assert/strict';
import {startReplay,circles,stockItem} from './replay/server.mjs';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const engines=process.env.REPLAY_ENGINE?[{chromium,webkit}[process.env.REPLAY_ENGINE]]:[webkit,chromium];
const names=['Aoi','Haru','Mio','Ren','Yuki'];
const email=name=>name.toLowerCase()+'@example.test';
import {act,dlg,form,submit,field,nav,day,close,sync,clickResponse,importCircles} from './replay/ui.mjs';
async function addProduct(p,c,item,qty,price,share=true){
  await nav(p,'circles');await day(p,c.day);
  await p.locator('#query').fill('@'+c.x);
  const row=p.locator('#rows .circle-entry').filter({hasText:c.name});
  await act(row,'circle-open').click();await act(dlg(p),'product','new').click();
  for(const [k,v] of Object.entries({name:item,qty,price,memo:'private-product-note'})) await field(p,k).fill(String(v));
  if(item===stockItem) await field(p,'kind').selectOption('set');
  if(share) await field(p,'product-shared').check();
  await submit(p,'product');await form(p,'circle').waitFor();await close(p);
  assert.match(await row.innerText(),new RegExp(item));
}
async function teamDay(p,d,mode='prep'){await sync(p);await day(p,d);await act(p,'mode',mode).click();await nav(p,'team');}
async function task(p,action,name){
  await act(p.locator('.team-product').filter({hasText:name}),'task-'+action).click();
  if(action==='take' && await dlg(p).locator('button[type=submit]').isDisabled()) await dlg(p).locator('[data-claim-toggle]').click();
  await submit(p,'purchase-task');await dlg(p).waitFor({state:'hidden'});
}
async function buy(p,item,recipient,count,reason){
  await act(p.locator('.team-product').filter({hasText:item}),'purchase-batch').click();
  await field(p,'total').fill(String(count));
  for(const label of await dlg(p).locator('.allocation-list label').all()){
    const input=label.locator('input');
    await input.fill((await label.innerText()).includes(recipient)?String(count):'0');
  }
  if(reason) await field(p,'reason').selectOption(reason);
  await submit(p,'purchase-batch');await dlg(p).waitFor({state:'hidden'});
}
for(const engine of engines){
  const server=await startReplay(),browser=await engine.launch();
  const url=server.origin+'/?event=C108&lang=en',errors=[],pages=[];
  const log=label=>console.log(engine.name()+': '+label);
  async function newPage(owner=false){
    const ctx=await browser.newContext({ignoreHTTPSErrors:true,serviceWorkers:'block',viewport:{width:390,height:844},
      ...(owner?{extraHTTPHeaders:{'x-replay-identity':'owner'}}:{})});
    // Keep fixture timestamps comparable with the time of the purchase plan.
    const page=await ctx.newPage();await page.clock.setFixedTime(new Date('2026-08-15T00:30:00Z'));
    page.setDefaultTimeout(7000);page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
    await page.goto(url);return page;
  }
  try{
    const owner=await newPage(true);pages.push(owner);
    await act(owner,'email-invites').click();
    let outsiderMember;
    for(const name of [...names.slice(1),'Sora']){
      await field(owner,'email').fill(email(name));await field(owner,'paid').check();await submit(owner,'email-invite');
      await dlg(owner).getByText(email(name),{exact:true}).waitFor();
      const p=await newPage();if(name==='Sora')outsiderMember=p;else pages.push(p);
      await form(p,'email-request').locator('[name=email]').fill(email(name));await submit(p,'email-request');
      const verify=form(p,'email-verify');await verify.waitFor();
      if(name==='Haru'){
        const valid=server.mailbox.get(email(name));
        await verify.locator('[name=code]').fill(valid==='000000'?'111111':'000000');await submit(p,'email-verify');
        await verify.locator('.form-error:visible').waitFor();
      }
      await verify.locator('[name=code]').fill(server.mailbox.get(email(name)));await submit(p,'email-verify');
      await p.locator('.edition-circle-tools').waitFor();
    }
    await close(owner);log('five email invitations and OTP logins, including a nonmember');
    const [a,h,m,r,y]=pages;
    const outsider=await newPage();
    assert.equal(await outsider.locator('#rows,.team-management').count(),0);
    await nav(a,'team');await act(a,'create').click();
    await field(a,'team').fill('C108 replay');await field(a,'name').fill('Aoi');await submit(a,'create');
    const firstCode=await field(a,'code').inputValue();
    assert.match(firstCode,/^[a-f0-9]{64}$/);
    const firstLink=await field(a,'url').inputValue();
    await close(a);
    for(let i=1;i<pages.length;i++){
      const p=pages[i];await nav(p,'team');await act(p,'join').click();
      await field(p,'name').fill(names[i]);
      await field(p,'invite').fill(i===1?firstLink:firstCode);await submit(p,'join');
      await p.locator('.team-management').getByText(/C108 replay/).waitFor();
      assert.equal(await act(p,'invite').count(),0);
    }
    await act(y,'leave').click();await act(y,'join').click();
    await field(y,'invite').fill(firstCode);await submit(y,'join');
    await act(y,'leave').waitFor();
    await a.reload();await nav(a,'team');
    for(const page of [a,h]){
      await act(page,'manage-group').click();
      await page.waitForFunction(()=>{
        const card=document.querySelector('.team-management');
        return card && card.contains(document.activeElement) &&
          card.getBoundingClientRect().top>=document.querySelector('.top').getBoundingClientRect().bottom-1 &&
          card.getBoundingClientRect().bottom<innerHeight;
      });
    }
    await act(a,'invite').click();
    assert.equal(await field(a,'code').inputValue(),firstCode);
    await act(a,'invite-issue').click();
    await a.waitForFunction(old=>document.querySelector('#copy-code')?.value!==old,firstCode);
    const secondCode=await field(a,'code').inputValue();
    await nav(outsiderMember,'team');await act(outsiderMember,'join').click();
    await field(outsiderMember,'invite').fill(firstCode);await field(outsiderMember,'name').fill('Sora');
    await submit(outsiderMember,'join');await form(outsiderMember,'join').getByText(/invalid or revoked/).waitFor();
    await close(outsiderMember);
    await act(a,'invite-revoke').click();await field(a,'code').waitFor({state:'detached'});
    await act(outsiderMember,'join').click();await field(outsiderMember,'invite').fill(secondCode);
    await field(outsiderMember,'name').fill('Sora');await submit(outsiderMember,'join');
    await form(outsiderMember,'join').getByText(/invalid or revoked/).waitFor();await close(outsiderMember);
    await act(a,'invite-issue').click();await field(a,'code').waitFor();await close(a);
    log('reusable invite, rejoin, management focus, replacement and revocation passed');
    await importCircles(a,circles);
    await importCircles(a,circles);
    for(const d of [1,2]){
      await day(a,d);
      const rows=a.locator('#active-day-content .circle-entry');
      assert.equal(await rows.count(),15);
      const titles=await rows.locator('.circle-open b').allTextContents();
      for(const c of circles.filter(c=>c.day===d))assert.ok(titles.includes(c.name),c.name);
      await nav(a,'route');await a.locator('.route-map').waitFor();
      const stops=await a.locator('[id^=route-stop-] .stop-content strong').allTextContents();
      for(const c of circles.filter(c=>c.day===d)) assert.ok(stops.includes(c.name),'route: '+c.name);
      await nav(a,'circles');
    }
    log('30 named C108 circles, all 30 rows checked by day after repeated import');
    const byX=x=>circles.find(c=>c.x===x);
    const sharedCircle=byX('fixture_26'),book='見本の本';
    for(const p of [h,m])await importCircles(p,[sharedCircle]);
    for(const [p,qty] of [[a,1],[h,1],[m,2]])await addProduct(p,sharedCircle,book,qty,500);
    await addProduct(a,byX('fixture_04'),'Private sample item',1,1300,false);
    await addProduct(a,byX('fixture_05'),stockItem,1,1000);
    for(const p of [a,h,m])await sync(p);
    await teamDay(a,2);
    const row=p=>p.locator('.team-product').filter({hasText:book});
    assert.match(await row(a).innerText(),/× 4/);
    await nav(outsiderMember,'team');assert.equal(await outsiderMember.locator('.team-product,.team-stop').count(),0);
    assert.ok(!(await outsiderMember.locator('.team-management').innerText()).includes('C108 replay'));
    await nav(outsiderMember,'circles');assert.equal(await outsiderMember.locator('#rows .circle-entry').count(),0);
    const secondDevice=await newPage(true);await nav(secondDevice,'team');await act(secondDevice,'resume-team').click();
    await day(secondDevice,2);assert.match(await row(secondDevice).innerText(),/× 4/);await secondDevice.context().close();
    await task(a,'claim',book);await teamDay(m,2,'day');await task(m,'take',book);
    await teamDay(a,2,'day');await task(a,'take',book);
    await teamDay(a,2,'day');await buy(a,book,'Haru',1,'cash');
    await teamDay(m,2,'day');assert.match(await row(m).innerText(),/To buy × 3/);
    await teamDay(r,2,'prep');
    if(await act(row(r),'task-claim').count())await task(r,'claim',book);
    else await task(r,'take',book);
    await teamDay(r,2,'day');
    await act(row(r),'purchase-batch').click();
    await field(r,'total').fill('3');await act(dlg(r),'purchase-proportional').click();await submit(r,'purchase-batch');await dlg(r).waitFor({state:'hidden'});
    await teamDay(h,2,'day');assert.match(await row(h).innerText(),/Bought × 4/);
    log('4 requested → 1 explicitly assigned to Haru, 3 recovered by Ren');
    await nav(h,'ledger');await h.locator('[data-action=handoff]').first().check();
    await sync(a);await nav(a,'ledger');await a.locator('[data-action=handoff]').first().check();
    const settle=async(p,action)=>{await act(p,'settlement-'+action).click();await submit(p,'settlement');await dlg(p).waitFor({state:'hidden'});};
    await sync(h);await nav(h,'ledger');
    assert.match(await h.locator('.settlement-pair').filter({hasText:'Aoi'}).innerText(),/500/);
    await settle(h,'send');await settle(h,'cancel');await settle(h,'send');await sync(a);await nav(a,'ledger');await settle(a,'confirm');
    await sync(h);await nav(h,'ledger');assert.equal(await h.locator('.settlement-pair').filter({hasText:'Aoi'}).getAttribute('data-settlement-status'),'settled');
    log('two-sided handoff, daily balance, payment and confirmed settlement');
    const purchases=[
      ['fixture_04','見本キーホルダー',h,m,'Mio',1300],['fixture_08','見本アクリル台',a,m,'Mio',1000],
      ['fixture_15','見本カード',m,r,'Ren',1800],['fixture_29','Sample Album',m,y,'Yuki',2000],
      ['fixture_25','見本ポスター',a,a,'Aoi',10000]
    ];
    for(const [x,item,buyer,recipient,name,amount] of purchases){
      const c=byX(x);
      if(recipient!==a) await importCircles(recipient,[c]);
      await addProduct(recipient,c,item,1,amount);
      await sync(recipient);await teamDay(buyer,c.day);
      await task(buyer,'claim',item);await teamDay(buyer,c.day,'day');await buy(buyer,item,name,1);
    }
    let paid=0;
    for (const p of pages){
      await sync(p);await nav(p,'ledger');
      for(const d of [1,2]){
        await day(p,d);
        paid+=Number((await p.locator('.daily-ledger .book-totals strong').nth(2).innerText()).replace(/[^0-9]/g,''));
      }
    }
    assert.equal(paid,18100);
    log('five fixture purchases plus the shortage replay: ¥18,100 paid across two days');

    await teamDay(a,2,'day');await nav(a,'route');await act(a,'support-report').click();
    await act(dlg(a),'support-zone','东7').click();await submit(a,'support-report');
    await act(a,'support-create').click();await field(a,'amount').fill('1500');await field(a,'zone').selectOption('东7');await field(a,'target').selectOption('');await submit(a,'support-create');await dlg(a).waitFor({state:'hidden'});
    async function step(p,op){
      await clickResponse(p,p.locator('[data-action=support-step][data-id^="'+op+':"]').first(),'/api/support');
    }
    await teamDay(m,2,'day');await act(m,'notices').click();await act(dlg(m),'support-day').click();await step(m,'accept');await step(m,'handed');
    await teamDay(a,2,'day');await nav(a,'ledger');
    await a.locator('.event-ledger .cash-entry [data-action=support-step]').waitFor();
    assert.equal(await a.locator('.daily-ledger .cash-entry').count(),0);
    await step(a,'receive');
    await a.locator('.settlement-pair .cash-entry').waitFor();
    assert.equal(await a.locator('.daily-ledger .cash-entry').count(),0);
    await day(a,1);
    assert.match(await a.locator('.daily-ledger').innerText(),/1,500/);
    const net=a.locator('.settlement-pair').filter({hasText:'Mio'});
    assert.match(await net.locator('.pair-balance').innerText(),/Aoi → Mio/);
    assert.match(await net.locator('.pair-balance .amount').innerText(),/¥500/);
    await net.locator('summary').click();
    assert.match(await net.locator('.book-details').innerText(),/¥500/);
    assert.match(await net.locator('.cash-entry').innerText(),/Cash received from Mio/);
    assert.match(await net.locator('.cash-entry').innerText(),/1,500/);
    await sync(m);await nav(m,'ledger');
    assert.match(await m.locator('.settlement-pair .cash-entry').innerText(),/Cash given to Aoi/);
    await sync(h);await nav(h,'ledger');
    assert.equal(await h.locator('.cash-entry').count(),0);
    await teamDay(y,1);await act(y,'outing-meet').click();await field(y,'time').fill('13:45');await field(y,'note').fill('東7入口');await submit(y,'outing-meet');
    await teamDay(r,1);await act(r,'outing-going').click();await act(r,'outing-arrived').click();
    await sync(y);assert.match(await y.locator('.outing-card').first().innerText(),/Ren/);await act(y,'outing-handoff').click();await y.locator('.daily-ledger').waitFor();
    log('cash request, map report, handover and confirmation; meeting and attendance');
    async function poll(page,phase,item,state) {
      server.replay.watch=phase;
      server.replay.advance+=120000;
      await act(page,'monitor').click();
      const response=page.waitForResponse(async response=>{
        if(!response.url().endsWith('/api/watch') || !response.ok()) return false;
        const result=await response.json();
        return result.events?.some(e=>e.name===item && e.stock===state);
      });
      await act(dlg(page),'poll-now').click();await response;
      await page.getByText('X booth and stock check complete.',{exact:true}).waitFor();
      await close(page);
    }
    await teamDay(a,1,'day');
    await task(a,'claim',stockItem);
    await poll(a,'low',stockItem,'low');
    await a.locator('#team-tasks').getByText('Low stock',{exact:true}).waitFor();
    await nav(a,'route');
    assert.match(await a.locator('[id^=route-stop-]').filter({hasText:stockItem}).innerText(),/Visit sooner/);
    await poll(a,'sold',stockItem,'sold');
    assert.ok(server.replay.analyzed>=2);
    await nav(a,'team');
    assert.equal(await act(a.locator('.team-product').filter({hasText:stockItem}),'purchase-batch').count(),0);
    await nav(a,'route');
    assert.equal(await a.locator('[id^=route-stop-]').filter({hasText:stockItem}).count(),0);
    assert.match(await a.locator('.route-checklist-date').innerText(),/Removed from route when sold out/);
    await act(a,'notices').click();await act(dlg(a),'stock-day').click();
    await a.locator('.route-map').waitFor();
    await act(a,'outing-later-add').first().click();
    if(await form(a,'outing-later').isVisible())await submit(a,'outing-later');
    await close(a);await nav(a,'route');await act(a,'outing-later').click();
    assert.match(await dlg(a).innerText(),new RegExp(stockItem));await act(dlg(a),'outing-later-done').click();
    assert.match(await dlg(a).innerText(),/Purchased after event/);await close(a);
    await addProduct(a,byX('fixture_23'),'新刊単品',4,500);
    await sync(a);await teamDay(a,2,'day');
    await poll(a,'limit','新刊単品','limited');
    const limited=a.locator('.team-product').filter({hasText:'新刊単品'});
    assert.match(await limited.innerText(),/Purchase limit/);assert.match(await limited.innerText(),/3/);
    log('simulated low → sold → aftermarket tracking, and Day 2 per-person limit');
    // A private purchase can be completed and used as the device's own route
    // origin, including after the owner syncs unrelated team purchases.
    await teamDay(a,1,'day');await nav(a,'route');
    const privateStop=a.locator('[id^=route-stop-]').filter({hasText:'Private sample item'});
    await act(privateStop,'buy').click();await field(a,'qty').fill('1');await submit(a,'buy');await close(a);
    const completed=a.locator('.payment').filter({hasText:'Fixture Circle 04'}).filter({has:a.locator('[data-action=complete-stop]')});
    await act(completed,'complete-stop').click();await sync(a);
    await teamDay(h,1);
    assert.equal(await h.locator('.team-management,.team-product').filter({hasText:'Private sample item'}).count(),0);

    await teamDay(a,2);
    const sharedStop=a.locator('.team-stop').filter({hasText:'Fixture Circle 26'});
    await act(sharedStop,'outing-circle').click();
    await dlg(a).getByRole('button',{name:'Queue status',exact:true}).click();
    await field(a,'status').selectOption('outside');await field(a,'note').fill('列最後尾');await field(a,'shared').check();
    await submit(a,'outing-edit');await dlg(a).waitFor({state:'hidden'});await teamDay(h,2);
    assert.match(await h.locator('.team-stop').filter({hasText:'Fixture Circle 26'}).innerText(),/列最後尾/);

    await nav(a,'circles');await day(a,1);
    await a.locator('#query').fill('@fixture_04');await act(a.locator('#rows'),'circle-open').click();
    await act(dlg(a),'x-import').click();await field(a,'source').fill('https://x.com/fixture_05/status/80000000100');
    await field(a,'description').fill('手元の追加商品 800円');await submit(a,'x-import');
    assert.match(await form(a,'x-confirm').innerText(),/800/);await submit(a,'x-confirm');await close(a);
    assert.match(await a.locator('#rows').innerText(),/手元の追加商品/);
    await sync(a);assert.ok(!JSON.stringify(server.writes).includes('手元の追加商品'));
    log('manual X-link purchase, private completed stop and shared queue visible to peer');

    await a.waitForLoadState('networkidle');await a.locator('#event-selection').selectOption('C109');
    await a.locator('.edition-circle-tools').getByText(/C109/).waitFor();
    await act(a.locator('.edition-circle-tools'),'list-edition').click();
    assert.equal(await a.locator('#rows .circle-entry').count(),30);
    const carried=a.locator('#rows .circle-entry').filter({hasText:'Fixture Circle 26'});
    assert.match(await carried.innerText(),/Must buy/);
    await act(carried,'circle-open').click();assert.equal(await field(a,'day').inputValue(),'0');
    assert.equal(await field(a,'booth').inputValue(),'');await close(a);
    await nav(a,'team');assert.equal(await act(a,'create').count(),0);
    await a.getByRole('link',{name:/Go to C108 group/}).waitFor();
    await act(y,'nav','team').click();await act(y,'leave').click();
    await act(y,'join').waitFor();await nav(y,'ledger');assert.equal(await y.locator('.settlement-pair').count(),0);
    await a.waitForLoadState('networkidle');await a.locator('#event-selection').selectOption('C108');
    await act(a,'email-invites').click();
    const invite=dlg(a).locator('.outing-item').filter({hasText:email('Yuki')});
    await act(invite,'email-disable-paid').click();await invite.getByText('Beta access',{exact:true}).waitFor();
    await y.waitForLoadState('networkidle');await y.reload();await act(y,'x-discover').click();
    assert.match(await dlg(y).innerText(),/not enabled/);await close(y);
    await act(invite,'email-enable-paid').click();await invite.getByText('Live API enabled',{exact:true}).waitFor();
    await y.waitForLoadState('networkidle');await y.reload();await y.waitForLoadState('networkidle');await act(y,'gallery-sign-out').click();await form(y,'email-request').waitFor();
    assert.equal(await y.locator('#rows').count(),0);
    await act(invite,'email-revoke').click();await invite.waitFor({state:'detached'});
    await close(a);await nav(a,'team');
    await act(a,'leave').click();await act(a,'create').waitFor();
    log('cross-edition identity/priority inheritance, fresh booth and single-team constraint, leave and disband');

    assert.ok(!JSON.stringify(server.writes).includes('private-catalog-note'));
    assert.ok(!JSON.stringify(server.writes).includes('private-product-note'));
    assert.ok(!JSON.stringify(server.writes).includes('Private sample item'));
    assert.deepEqual(server.errors,[]);assert.deepEqual(errors,[]);
    log('synthetic stock event processed by worker, private fields absent from all member sync writes');
  } catch(error){console.error('Watch',server.replay,'Team',await pages[0]?.locator('#team-tasks').allInnerTexts());console.error('UI state:',await Promise.all(pages.map(async p=>({dialog:(await dlg(p).allTextContents()).join('').slice(-350),toast:await p.locator('#toast').allTextContents()}))));throw error;}
  finally{await browser.close();await server.close();}
}
