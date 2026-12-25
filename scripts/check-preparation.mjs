// Exercise the personal planner and ZIP round trip using synthetic circles only.
import assert from 'node:assert/strict';
import {extraEntryTickets} from '../web/deployment.js';
import {readFile} from 'node:fs/promises';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const site='http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173)+'/?event=C109&lang=ja';
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(site);
    const dialog=page.locator('#dialog[open]');
    const submit=type=>dialog.locator('[data-form='+type+'] [type=submit]').click();
    for (const name of ['QA B','QA A']) {
      await page.locator('.edition-circle-tools [data-action=circle-new]').click();
      await dialog.locator('[name=name]').fill(name);
      await dialog.locator('[name=artist]').fill('テスト作家');
      await dialog.locator('[name=priority]').selectOption('must');
      await submit('circle');
    }
    const rows=page.locator('#rows .circle-entry');
    const sort=page.locator('[data-action=circle-sort][data-id=name]');
    await sort.click();
    assert.match(await rows.first().innerText(),/QA A/);
    await sort.click();
    assert.match(await rows.first().innerText(),/QA B/);
    await page.locator('#query').fill('QA A');
    assert.equal(await rows.count(),1);
    await rows.locator('[data-action=circle-open]').click();
    await dialog.locator('[data-action=product][data-id=new]').click();
    await dialog.locator('[name=name]').fill('新刊見本');
    await dialog.locator('[name=price]').fill('750');
    await dialog.locator('[name=qty]').fill('2');
    await dialog.locator('[name=memo]').fill('会場で確認');
    await submit('product');
    if (await dialog.count()) await dialog.locator('[data-action=close]').click();
    const qty=rows.locator('[data-plan-change=qty]');
    assert.equal(await qty.inputValue(),'2');
    await rows.locator('[data-action=plan-step][data-delta="1"]').click();
    assert.equal(await qty.inputValue(),'3');
    assert.match(await page.locator('#purchase-overview').innerText(),/新刊見本/);
    // Verify that unsupported ticket values in a saved device profile are ignored.
    await page.evaluate(() => {
      const key = 'comike-together-v1';
      const state = JSON.parse(localStorage.getItem(key));
      state.local.starts = {1:'西1',3:'东2'};
      state.local.tickets = {1:'pm', 2:'unknown-type'};
      localStorage.setItem(key, JSON.stringify(state));
    });
    await page.reload();
    await page.locator('.date-ticket [data-action=profile]').click();
    assert.equal(await dialog.locator('.entry-day').count(),3);
    const start=day=>dialog.locator('[name=start'+day+']');
    assert.equal(await start(1).inputValue(),'西1');
    assert.equal(await start(3).inputValue(),'东2');
    await start(2).selectOption('东7');
    await start(3).selectOption('');
    assert.equal(await dialog.locator('[name=ticket1]').inputValue(), 'pm');
    assert.equal(await dialog.locator('[name=ticket2]').inputValue(), '');
    const tickets = dialog.locator('[name=ticket2]');
    assert.deepEqual(await tickets.locator('option').evaluateAll(options => options.map(o => o.value)),
      ['', ...Object.keys(extraEntryTickets), 'early', 'am', 'pm']);
    await tickets.selectOption('early');
    await dialog.locator('[name=day3]').uncheck();
    await submit('profile');
    const saved=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local);
    assert.equal((await saved(page)).tickets[2],'early');
    const starts={1:'西1',2:'东7'};
    assert.deepEqual((await saved(page)).starts,starts);
    await page.locator('#day-tag-2').click();
    const settings=page.locator('.date-ticket [data-action=profile]');
    assert.match(await settings.innerText(),/東7/);
    await settings.click();
    await start(2).selectOption('西2');
    await dialog.locator('[data-action=close]').click();
    assert.deepEqual((await saved(page)).starts,starts);
    await page.locator('[data-action=backup-open]').click();
    assert.equal(await dialog.locator('.backup-day').count(),3);
    assert.match(await dialog.locator('.backup-day').nth(1).innerText(),/東7/);
    const exported=page.waitForEvent('download');
    await dialog.locator('[data-action=backup-download]').click();
    const zip=await exported;
    assert.match(zip.suggestedFilename(),/\.zip$/);
    const fresh=await browser.newPage({serviceWorkers:'block',viewport:{width:360,height:780}});
    fresh.on('pageerror',e=>errors.push(e.message));
    await fresh.goto(site);
    assert.equal(await fresh.locator('#rows .circle-entry').count(),0);
    await fresh.locator('#app [data-action=backup-open]').click();
    const modal=fresh.locator('#dialog[open]');
    const archive={name:'qa.zip',mimeType:'application/zip',buffer:await readFile(await zip.path())};
    const original=await fresh.evaluate(()=>localStorage.getItem('comike-together-v1'));
    assert.equal(await modal.locator('[type=file]').count(),0);
    await modal.locator('[data-action=backup-import]').click();
    assert.equal(await modal.locator('[data-action=backup-download]').count(),0);
    for (const cancel of [true,false]) {
      assert.match(await modal.locator('#backup-warning').innerText(),/上書き/);
      await modal.locator('[type=file]').setInputFiles(archive);
      await modal.locator('[data-form=backup-file] [type=submit]').click();
      assert.equal(await modal.locator('[name=plan-C109]').isChecked(),true);
      assert.match(await modal.locator('.backup-day').last().innerText(),/不参加/);
      assert.match(await modal.locator('#backup-warning').innerText(),/上書き/);
      assert.equal(await modal.locator('[name=acceptOverwrite]').isChecked(),false);
      if (cancel) {
        await modal.locator('[data-form=backup-restore] [type=submit]').click();
        assert.equal(await modal.locator('[name=acceptOverwrite]:invalid').count(),1);
        await modal.locator('[data-action=backup-import]').click();
        assert.equal(await fresh.evaluate(()=>localStorage.getItem('comike-together-v1')),original);
      }
    }
    await modal.locator('[name=acceptOverwrite]').check();
    await modal.locator('[data-form=backup-restore] [type=submit]').click();
    await fresh.locator('#rows .circle-entry').first().waitFor();
    const restored=await saved(fresh);
    assert.equal(restored.circles.length,2);
    assert.deepEqual(restored.activeDays,[1,2]);
    assert.deepEqual(restored.starts,starts);
    assert.equal(restored.tickets[2],'early');
    const product=restored.circles.find(c=>c.name==='QA A').products[0];
    assert.equal(product.qty,3);
    assert.equal(product.memo,'会場で確認');
    for (const [locale,tag] of [['zh','zh-CN'],['en','en'],['zh-TW','zh-TW'],['ko','ko'],['ja','ja']]) {
      await fresh.locator('#ui-language').selectOption(locale);
      await fresh.waitForFunction(tag=>document.documentElement.lang===tag,tag);
      assert.match(await fresh.locator('#rows').innerText(),/新刊見本/);
    }
    // Export a synthetic planner with a cached group. No account or provider calls.
    const buffer=Buffer.from(await page.evaluate(async()=>{
      const {exportBackup}=await import('./backup.js');
      const state=JSON.parse(localStorage.getItem('comike-together-v1'));
      const circle=state.local.circles.find(c=>c.name==='QA A');
      circle.shared=true;
      circle.products[0].shared=true;
      state.local.activeDays=[2,3];
      state.local.starts={2:'西2'};
      state.local.tickets={2:'pm'};
      state.token='synthetic-session';
      state.memberId='own';
      state.snapshot={team:{event:'C109',name:'Sample <b>team</b>'},myId:'own',members:[{id:'own',role:'owner'}]};
      const file=await exportBackup({C109:state},new Map());
      return [...new Uint8Array(await file.arrayBuffer())];
    }));
    for (const replace of [false,true]) {
      await fresh.locator('#app [data-action=backup-open]').click();
      await modal.locator('[data-action=backup-import]').click();
      await modal.locator('[type=file]').setInputFiles({name:'group.zip',mimeType:'application/zip',buffer});
      await modal.locator('[data-form=backup-file] [type=submit]').click();
      const plan=modal.locator('[name=plan-C109]');
      assert.equal(await plan.isChecked(),false);
      assert.match(await modal.locator('.backup-group').innerText(),/Sample <b>team/);
      if (replace) await plan.check();
      await modal.locator('[name=acceptOverwrite]').check();
      await modal.locator('[data-form=backup-restore] [type=submit]').click();
      await modal.waitFor({state:'hidden'});
      const profile=await saved(fresh);
      assert.equal(profile.circles.length,2);
      assert.ok(profile.circles.every(c=>!c.shared));
      assert.deepEqual(profile.activeDays,replace?[2,3]:[1,2]);
      assert.deepEqual(profile.starts,replace?{2:'西2'}:starts);
      assert.equal(profile.tickets[2],replace?'pm':'early');
    }
    await fresh.reload();
    await fresh.locator('[data-action=nav][data-id=team]').first().evaluate(el=>el.click());
    const record=fresh.locator('.backup-record');
    await record.locator('summary').click();
    assert.match(await record.innerText(),/新刊見本/);
    assert.equal(await record.locator('b').count(),0);
    assert.equal(await fresh.evaluate(()=>!!JSON.parse(localStorage.getItem('comike-together-v1')).token),false);
    assert.deepEqual(errors,[]);
    console.log(engine.name()+': manual add, priority, sorting, filtering, quantities, tickets, five languages and ZIP plan & private group record restore passed');
  } finally { await browser.close(); }
}
