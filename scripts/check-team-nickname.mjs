// Two accounts, one on two devices, a local Worker and a fresh database.
import assert from 'node:assert/strict';
import {startReplay} from './replay/server.mjs';
import {act,dlg,form,field,submit,nav,close,sync} from './replay/ui.mjs';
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
    await nav(a,'team');await act(a,'create').click();
    const nickname=await field(a,'name').inputValue();
    assert.match(nickname,/^[A-Za-z]+-[0-9]{4}$/);
    await close(a);await a.reload();
    await nav(a,'team');await act(a,'create').click();
    assert.equal(await field(a,'name').inputValue(),nickname);
    await field(a,'team').fill('Shared fixture');
    await field(a,'name').fill('Owner');await submit(a,'create');
    const code=await field(a,'code').inputValue();await close(a);
    await nav(b,'team');await act(b,'join').click();await field(b,'invite').fill(code);
    assert.match(await field(b,'name').inputValue(),/^[A-Za-z]+-[0-9]{4}$/);
    await field(b,'name').fill('我');await submit(b,'join');await act(b,'leave').waitFor();

    const old=await browser.newPage({storageState:await b.context().storageState(),ignoreHTTPSErrors:true,serviceWorkers:'block'});
    old.setDefaultTimeout(8000);
    await old.goto(server.origin+'/?event=C109&lang=en');
    await nav(old,'team');await act(old,'profile').click();
    assert.equal(await field(old,'name').inputValue(),'我');
    const save=async page=>Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/member') && r.ok()),submit(page,'profile')]);
    const check=async name=>{
      await sync(a);await nav(a,'circles');
      assert.deepEqual((await a.locator('.member-line strong').allTextContents()).sort(),['Owner',name].sort());
    };
    await act(b,'profile').click();await field(b,'name').fill('星');await save(b);
    await check('星');
    await Promise.all([old.waitForResponse(r=>r.url().endsWith('/api/team') && r.ok()),
      old.evaluate(()=>window.dispatchEvent(new Event('online')))]);
    await old.waitForFunction(()=>Object.keys(localStorage).some(k=>k.endsWith(':team-cache') &&
      JSON.parse(localStorage[k])?.members?.some(m=>m.name==='星')));
    await field(old,'start2').selectOption({index:1});
    await save(old);await check('星');
    await old.reload();await nav(old,'team');await act(old,'profile').click();
    assert.equal(await field(old,'name').inputValue(),'星');
    await close(old);
    await b.context().setOffline(true);
    await act(b,'profile').click();await field(b,'name').fill('月');await submit(b,'profile');
    await nav(b,'circles');
    assert.deepEqual((await b.locator('.member-line strong').allTextContents()).sort(),['Owner','星'].sort());
    const accepted=b.waitForResponse(r=>r.url().endsWith('/api/member'));
    await b.context().setOffline(false);
    const response=await accepted;
    assert.equal(response.status(),200);
    assert.deepEqual(response.request().postDataJSON().rename,{from:'星',to:'月'});
    const next=await response.json();
    assert.ok(next.members.find(m=>m.id===next.myId).starts[2]);
    await check('月');
    await sync(old);await act(old,'profile').click();
    assert.equal(await field(old,'name').inputValue(),'月');
    await field(old,'name').fill('我');await save(old);
    await sync(b);await act(b,'profile').click();
    assert.equal(await field(b,'name').inputValue(),'我');
    await act(dlg(b),'previous-nickname').click();
    assert.equal(await field(b,'name').inputValue(),'月');
    await check('我');
    await save(b);await check('月');
    await sync(old);await act(old,'profile').click();
    await field(old,'name').fill('Cloud');
    await act(b,'profile').click();await field(b,'name').fill('Sky');await save(b);
    const [rejected]=await Promise.all([old.waitForResponse(r=>r.url().endsWith('/api/member')),submit(old,'profile')]);
    assert.equal(rejected.status(),409);
    await nav(old,'circles');
    await old.locator('.member-line strong').filter({hasText:'Sky'}).waitFor();
    await check('Sky');
    assert.deepEqual(errors,[]);assert.deepEqual(server.errors,[]);
    console.log(engine.name()+': nickname sync across devices, tickets, offline edits and peer display passed');
  } finally { await browser.close();await server.close(); }
}
