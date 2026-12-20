// Exercise all user-initiated close paths with an isolated local Worker.
import assert from 'node:assert/strict';
import {startReplay} from './replay/server.mjs';
import {act,dlg,form,field,submit,close} from './replay/ui.mjs';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
for (const engine of [webkit,chromium]) {
  const server=await startReplay(), browser=await engine.launch(), errors=[];
  try {
    const p=await browser.newPage({ignoreHTTPSErrors:true,serviceWorkers:'block',
      viewport:{width:360,height:640},extraHTTPHeaders:{'x-replay-identity':'owner'}});
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(5000);
    await p.goto(server.origin+'/?event=C109&lang=en');
    const prompt=p.locator('#circle-confirm[open]');
    const choose=async value=>{
      await prompt.locator('button[value="'+value+'"]').click();
      await p.locator('#circle-confirm').waitFor({state:'detached'});
    };
    const closed=()=>dlg(p).waitFor({state:'hidden'});
    const edit=()=>act(p.locator('#rows .circle-entry').filter({hasText:'Test Atelier'}),'circle-open').click();
    await act(p,'circle-new').click();await close(p);await closed();
    await act(p,'circle-new').click();await field(p,'name').fill('Test Atelier');
    await close(p);await choose('save');await closed();
    await edit();
    await field(p,'artist').fill('Draft');await field(p,'artist').fill('');
    await close(p);await closed();
    await edit();await field(p,'memo').fill('Local draft');
    await close(p);await choose('edit');
    assert.equal(await field(p,'memo').inputValue(),'Local draft');
    await p.keyboard.press('Escape');await prompt.waitFor();
    await p.keyboard.press('Escape');await p.locator('#circle-confirm').waitFor({state:'detached'});
    assert.equal(await field(p,'memo').inputValue(),'Local draft');
    await p.mouse.click(2,2);await choose('discard');await closed();
    await edit();assert.equal(await field(p,'memo').inputValue(),'');
    await field(p,'priority').selectOption('must');
    await close(p);await choose('save');await closed();
    await edit();assert.equal(await field(p,'priority').inputValue(),'must');
    await field(p,'x').fill('@@ invalid account');await close(p);await choose('save');
    await form(p,'circle').locator('.form-error').waitFor();
    assert.equal(await field(p,'x').inputValue(),'@@ invalid account');
    await field(p,'x').fill('');await field(p,'name').fill('');
    await close(p);await choose('save');
    assert.equal(await field(p,'name').evaluate(n=>n.validity.valueMissing),true);
    await field(p,'name').fill('Test Atelier');
    await field(p,'cover').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from([1])});
    await close(p);await choose('edit');
    assert.equal(await field(p,'cover').evaluate(n=>n.files.length),1);
    await field(p,'cover').setInputFiles([]);await close(p);await closed();
    await edit();await field(p,'memo').fill('Saved draft');await submit(p,'circle');await closed();
    await edit();assert.equal(await field(p,'memo').inputValue(),'Saved draft');await close(p);await closed();
    await edit();await act(dlg(p),'product','new').click();
    await field(p,'name').fill('Sample item');
    await act(dlg(p),'circle-open').click();await choose('edit');
    assert.equal(await field(p,'name').inputValue(),'Sample item');
    await p.keyboard.press('Escape');await choose('save');
    await form(p,'circle').waitFor();
    assert.match(await dlg(p).innerText(),/Sample item/);
    await field(p,'artist').fill('Pending');
    await act(dlg(p),'plan-edit').click();await choose('edit');
    assert.equal(await field(p,'artist').inputValue(),'Pending');
    await field(p,'artist').fill('');
    await act(dlg(p),'product','new').click();
    await field(p,'name').fill('Unsaved item');
    await act(dlg(p),'circle-open').click();await choose('discard');
    await form(p,'circle').waitFor();assert.doesNotMatch(await dlg(p).innerText(),/Unsaved item/);
    await act(dlg(p),'circle-media').click();
    for (const name of ['menu','cover']) {
      const file=form(p,'circle-media').locator('[name="'+name+'"]');
      await file.setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from([1])});
      await p.mouse.click(2,2);await choose('edit');
      assert.equal(await file.evaluate(n=>n.files.length),1);
      await file.setInputFiles([]);
    }
    await close(p);await closed();
    await edit();await act(dlg(p),'x-import').click();
    await field(p,'description').fill('Paper 500円\nBook 600円');
    await close(p);await prompt.waitFor();
    assert.equal(await prompt.locator('[value=save]').count(),0);
    await choose('edit');await submit(p,'x-import');
    await field(p,'item0').uncheck();await close(p);await choose('edit');
    assert.equal(await field(p,'item0').isChecked(),false);
    await close(p);await choose('save');await form(p,'circle').waitFor();
    assert.match(await dlg(p).innerText(),/Book/);
    assert.doesNotMatch(await dlg(p).innerText(),/Paper/);
    await close(p);await closed();
    assert.deepEqual(errors,[]);assert.deepEqual(server.errors,[]);
    console.log(engine.name()+': close, backdrop, Esc, restore, save, discard, validation and file selection passed');
  } finally { await browser.close();await server.close(); }
}
