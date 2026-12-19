// Two independent signed-in browsers, a local Worker and a fresh database.
import assert from 'node:assert/strict';
import {startReplay} from './replay/server.mjs';
import {act,dlg,form,field,submit,nav,day,close,sync} from './replay/ui.mjs';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
for (const engine of [webkit,chromium]) {
  const server=await startReplay(), browser=await engine.launch(), errors=[];
  async function open(owner=false) {
    const page=await browser.newPage({ignoreHTTPSErrors:true,serviceWorkers:'block',viewport:{width:375,height:812},
      ...(owner?{extraHTTPHeaders:{'x-replay-identity':'owner'}}:{})});
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(7000);
    await page.goto(server.origin+'/?event=C109&lang=en');
    return page;
  }
  try {
    const a=await open(true), b=await open(), email='peer@example.test';
    await act(a,'email-invites').click();await field(a,'email').fill(email);await submit(a,'email-invite');
    await dlg(a).getByText(email,{exact:true}).waitFor();await close(a);
    await form(b,'email-request').locator('[name=email]').fill(email);await submit(b,'email-request');
    await form(b,'email-verify').waitFor();await form(b,'email-verify').locator('[name=code]').fill(server.mailbox.get(email));
    await submit(b,'email-verify');
    await nav(a,'team');await act(a,'create').click();await field(a,'team').fill('Shared fixture');
    await field(a,'name').fill('Owner');await submit(a,'create');
    const code=await field(a,'code').inputValue();await close(a);
    await nav(b,'team');await act(b,'join').click();await field(b,'invite').fill(code);
    await field(b,'name').fill('Peer');await submit(b,'join');await act(b,'leave').waitFor();
    await nav(a,'circles');await day(a,3);
    await act(a,'circle-new').click();await field(a,'name').fill('Fixture Studio');
    await field(a,'memo').fill('secret-circle-note');await submit(a,'circle');
    const row=a.locator('#rows .circle-entry').filter({hasText:'Fixture Studio'});
    const edit=()=>act(row,'circle-open').click();
    await edit();await act(dlg(a),'x-import').click();
    const names=Array.from({length:8},(_,n)=>'Print '+String.fromCharCode(65+n));
    await field(a,'description').fill(names.map(n=>n+' 500円').join('\n'));await submit(a,'x-import');
    await submit(a,'x-confirm');await form(a,'circle').waitFor();await close(a);
    const cards=row.locator('.gallery-product'), item=n=>cards.nth(n).locator('[data-plan-change=select]');
    for (const n of [1,2,5,6]) await item(n).uncheck();
    await edit();await field(a,'shared').check();
    await field(a,'shared').uncheck();await close(a);await dlg(a).waitFor({state:'hidden'});
    await edit();await field(a,'shared').check();
    const choice=field(a,'request-item').first();
    await choice.uncheck();await close(a);
    await a.locator('#circle-confirm [value=edit]').click();
    assert.equal(await choice.isChecked(),false);await choice.check();
    assert.equal(await field(a,'request-item').count(),4);
    assert.equal(await dlg(a).locator('[name=request-item]:checked').count(),4);
    await close(a);await a.locator('#circle-confirm [value=save]').click();
    await dlg(a).waitFor({state:'hidden'});
    const team=p=>p.locator('#team-tasks .team-product');
    const check=async(p,n)=>{
      await sync(p);await day(p,3);
      await p.waitForFunction(n=>document.querySelectorAll('#team-tasks .team-product').length===n,n);
      assert.equal(await team(p).count(),n);
    };
    await check(a,4);await check(b,4);
    assert.match(await a.locator('.team-circle-row').innerText(),/Group total 4 · My requests 4/);
    assert.match(await b.locator('.team-circle-row').innerText(),/Group total 4 · My requests 0/);
    for (const n of [0,3,4,7]) assert.match(await team(b).filter({hasText:names[n]}).innerText(),/× 1/);
    await nav(a,'circles');await item(1).check();
    await act(row,'share-requests').click();await close(a);
    await check(a,4);await check(b,4);
    await act(a,'share-requests').click();await submit(a,'share-requests');await dlg(a).waitFor({state:'hidden'});
    await check(a,5);await check(b,5);
    await nav(a,'circles');await cards.nth(1).locator('[data-delta="1"]').click();
    await check(a,5);await check(b,5);
    assert.match(await team(b).filter({hasText:names[1]}).innerText(),/× 2/);
    await nav(a,'circles');await edit();await field(a,'shared').uncheck();
    await submit(a,'circle');await dlg(a).waitFor({state:'hidden'});
    await edit();await field(a,'shared').check();
    await field(a,'request-item').first().uncheck();
    await submit(a,'circle');await dlg(a).waitFor({state:'hidden'});
    await check(a,4);await check(b,4);
    await act(a,'share-requests').click();
    assert.equal(await field(a,'request-item').first().isChecked(),false);
    await close(a);
    // Following a circle copies its menu privately. The assigned buyer and
    // the members requesting copies are different roles.
    const book=(p,index=3)=>team(p).filter({hasText:names[index]});
    assert.match(await book(b).innerText(),/Suggested buyer (Owner|Peer)/);
    assert.deepEqual(await book(b).locator('.team-demand').allInnerTexts(),['Owner · To buy × 1']);
    await act(b.locator('.team-circle-row'),'circle-open').click();await act(dlg(b),'follow').click();
    for (const n of [3,4]) await dlg(b).locator('.plan-item').filter({hasText:names[n]}).locator('[data-plan-change=select]').check();
    await close(b);await check(b,4);
    const review=()=>act(book(b),'share-item').click();
    await review();assert.equal(await field(b,'request-item').count(),1);
    assert.match(await dlg(b).innerText(),/will also share this circle/);await close(b);
    await check(a,4);
    assert.equal(await team(a).locator('[data-action=share-item]').count(),0);
    assert.deepEqual(await book(a).locator('.team-demand').allInnerTexts(),['Owner · To buy × 1']);
    await review();await submit(b,'share-requests');await dlg(b).waitFor({state:'hidden'});
    await check(b,4);await check(a,4);
    for (const page of [a,b]) {
      assert.equal(await book(page).count(),1);
      assert.match(await book(page).innerText(),/Group total · To buy × 2/);
      assert.deepEqual((await book(page).locator('.team-demand').allInnerTexts()).sort(),['Owner · To buy × 1','Peer · To buy × 1']);
      assert.deepEqual(await book(page,4).locator('.team-demand').allInnerTexts(),['Owner · To buy × 1']);
    }
    assert.equal(await book(b).locator('[data-action=share-item]').count(),0);
    assert.equal(await book(b,4).locator('[data-action=share-item]').count(),1);
    const sent=JSON.stringify(server.writes);
    for(const text of ['secret-circle-note',names[2],names[5],names[6]]) assert.ok(!sent.includes(text));
    assert.deepEqual(errors,[]);assert.deepEqual(server.errors,[]);
    console.log(engine.name()+': C109 day 3, four of eight selected, peer counts, cancel, add, edit, same-item requests and private opt-in passed');
  } finally { await browser.close();await server.close(); }
}
