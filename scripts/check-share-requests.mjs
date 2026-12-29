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
    await field(b,'name').fill('Peer');await submit(b,'join');await act(b,'leave').waitFor();
    await nav(a,'circles');await day(a,3);
    await act(a,'circle-new').click();await field(a,'name').fill('Fixture Studio');
    await field(a,'artist').fill('Fixture Artist');await field(a,'x').fill('fixture_03');
    await field(a,'memo').fill('secret-circle-note');await submit(a,'circle');
    const row=a.locator('#rows .circle-entry').filter({hasText:'Fixture Studio'});
    const edit=()=>act(row,'circle-open').click();
    await edit();await act(dlg(a),'x-import').click();
    const names=Array.from({length:8},(_,n)=>'Print '+String.fromCharCode(65+n));
    await field(a,'description').fill(names.map(n=>n+' 500円').join('\n'));await submit(a,'x-import');
    await submit(a,'x-confirm');await form(a,'circle').waitFor();await close(a);
    const cards=row.locator('.gallery-product'), item=n=>cards.nth(n).locator('[data-plan-change=select]');
    for (const n of [1,2,5,6]) await item(n).uncheck();
    // Simulate a previous version with local artwork but no server previews.
    await a.evaluate(async()=>{
      const {saveArtwork}=await import('./artwork.js');
      const art=await (await fetch('./hinata-64.png')).blob();
      const data=Object.keys(localStorage).map(k=>{try{return JSON.parse(localStorage[k]);}catch{return null;}})
        .find(v=>v?.local?.circles?.some(c=>c.name==='Fixture Studio'));
      const c=data.local.circles.find(c=>c.name==='Fixture Studio');
      await saveArtwork('circle',c.id,art);
      await saveArtwork('menu',c.id,art);
      for(const p of c.products) await saveArtwork('product',p.id,art);
    });
    await a.route('**/api/team/previews',r=>r.abort());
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
    assert.match(await b.locator('#team-tasks .team-stop').first().innerText(),/Fixture Artist · @fixture_03/);
    const uploads=[];
    const reloadAt=a.url();await a.goto('about:blank');
    await a.unroute('**/api/team/previews');
    a.on('request',r=>{
      if (r.url().endsWith('/api/team/previews')) uploads.push(...(r.postDataJSON().write || []));
    });
    const backfill=a.waitForResponse(r=>r.url().endsWith('/api/team/previews') && r.ok());
    await a.goto(reloadAt);await backfill;
    assert.equal(uploads.length,5);
    assert.equal(uploads.filter(row=>row.slot.startsWith('circle:')).length,1);
    assert.equal(uploads.filter(row=>row.slot.startsWith('product:')).length,4);
    await check(a,4);await check(b,4);
    await b.waitForFunction(()=>document.querySelectorAll('#team-tasks [data-team-image]').length>=5 &&
      [...document.querySelectorAll('#team-tasks [data-team-image]')].every(img=>img.naturalWidth>0));
    await act(team(b).first(),'cover-preview').click();
    await b.locator('#cover-preview[open] img').waitFor();
    await b.keyboard.press('Escape');
    // Load a fresh shell without access to preview storage on the server.
    let reads=0;
    const blocked=r=>{ reads++; return r.abort(); };
    await b.route('**/api/team/previews',blocked);
    await b.addInitScript(()=>{
      if (sessionStorage.getItem('fixture-offline')) Object.defineProperty(navigator,'onLine',{value:false});
    });
    await b.evaluate(()=>sessionStorage.setItem('fixture-offline','1'));
    await b.reload();await nav(b,'team');await day(b,3);
    await b.waitForFunction(()=>document.querySelectorAll('#team-tasks [data-team-image]').length>=5 &&
      [...document.querySelectorAll('#team-tasks [data-team-image]')].every(img=>img.naturalWidth>0));
    assert.equal(reads,0);
    await b.unroute('**/api/team/previews',blocked);
    await b.evaluate(()=>sessionStorage.removeItem('fixture-offline'));
    await b.reload();await check(b,4);
    await a.context().setOffline(true);
    await a.waitForFunction(()=>[...document.querySelectorAll('#team-tasks .team-product-thumb img')].some(img=>img.naturalWidth && !img.dataset.teamImage));
    await a.context().setOffline(false);
    await a.waitForFunction(()=>navigator.onLine);await check(a,4);
    assert.equal(uploads.length,5);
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
    assert.deepEqual(await book(b).locator('.team-demand').allTextContents(),['Owner × 1 → Unassigned']);
    // A member with no personal catalog can request one copy without claiming the task.
    const peerRow=b.locator('#rows .circle-entry').filter({hasText:'Fixture Studio'});
    await act(book(b),'team-plus').click();
    await check(b,4);await check(a,4);
    assert.deepEqual((await book(a).locator('.team-demand').allTextContents()).sort(),['Owner × 1 → Unassigned','Peer × 1 → Unassigned']);
    await b.reload();await nav(b,'circles');await day(b,3);
    await peerRow.waitFor();
    assert.equal(await peerRow.locator('.gallery-product').count(),4);
    assert.equal(await peerRow.locator('[data-plan-change=select]:checked').count(),1);
    await peerRow.locator('.cover-tile [data-team-image]').waitFor();
    await peerRow.locator('.gallery-product.selected .gallery-image').click();
    await dlg(b).locator('img[data-team-image]').waitFor();await close(b);
    await check(b,4);
    await act(book(b),'team-plus').click();await check(b,4);await check(a,4);
    assert.ok((await book(a).locator('.team-demand').allTextContents()).includes('Peer × 2 → Unassigned'));
    assert.match(await book(a).innerText(),/Group total · To buy × 3/);
    await act(book(b),'team-minus').click();await act(book(b),'team-minus').click();
    await check(b,4);await check(a,4);
    assert.deepEqual(await book(a).locator('.team-demand').allTextContents(),['Owner × 1 → Unassigned']);
    await nav(b,'circles');await day(b,3);await act(peerRow,'circle-open').click();
    b.once('dialog',prompt=>prompt.accept());
    await act(dlg(b),'circle-delete').click();await dlg(b).waitFor({state:'hidden'});
    await check(b,4);
    await act(b.locator('.team-circle-row'),'circle-open').click();await act(dlg(b),'follow').click();
    for (const n of [3,4]) await dlg(b).locator('.plan-item').filter({hasText:names[n]}).locator('[data-plan-change=select]').check();
    await close(b);await check(b,4);
    const review=()=>act(book(b),'share-item').click();
    await review();assert.equal(await field(b,'request-item').count(),1);
    assert.match(await dlg(b).innerText(),/will also share this circle/);await close(b);
    await check(a,4);
    assert.equal(await team(a).locator('[data-action=share-item]').count(),0);
    assert.deepEqual(await book(a).locator('.team-demand').allTextContents(),['Owner × 1 → Unassigned']);
    await review();await submit(b,'share-requests');await dlg(b).waitFor({state:'hidden'});
    await check(b,4);await check(a,4);
    for (const page of [a,b]) {
      assert.equal(await book(page).count(),1);
      assert.match(await book(page).innerText(),/Group total · To buy × 2/);
      assert.deepEqual((await book(page).locator('.team-demand').allTextContents()).sort(),['Owner × 1 → Unassigned','Peer × 1 → Unassigned']);
      assert.deepEqual(await book(page,4).locator('.team-demand').allTextContents(),['Owner × 1 → Unassigned']);
    }
    assert.equal(await book(b).locator('[data-action=share-item]').count(),0);
    assert.equal(await book(b,4).locator('[data-action=share-item]').count(),1);
    const hallItem=page=>dlg(page).locator('.sheet-card:has(.sheet-index) .sheet-item').filter({hasText:names[3]});
    await nav(b,'route');
    assert.equal(await b.locator('#buyer option').count(),1);
    await act(b,'outing-export').click();
    assert.equal(await hallItem(b).count(),0);
    await dlg(b).locator('.sheet-item').filter({hasText:names[3]}).waitFor();
    await close(b);
    for (const page of [a,b]) {
      await nav(page,'team');await act(page,'profile').click();
      assert.equal(await field(page,'name').inputValue(),page===a?'Owner':'Peer');
      await field(page,'ticket3').selectOption('am');await submit(page,'profile');
      await dlg(page).waitFor({state:'hidden'});await check(page,4);
    }
    await check(a,4);
    await nav(a,'route');assert.equal(await a.locator('#buyer option').count(),2);
    // Both people want this item, but neither has accepted the suggested assignment.
    for (const page of [a,b]) {
      await nav(page,'route');
      const own=page.locator('.route-checklist .purchase-group').filter({hasText:names[3]});
      assert.equal(await own.locator('.route-item-title strong').innerText(),names[3]+' × 1');
      assert.equal(await page.locator('[data-action=view-buyer-route]').count(),0);
      await act(own,'purchase-batch').click();
      assert.equal(await field(page,'total').getAttribute('max'),'1');
      assert.equal(await dlg(page).locator('input[name^=allocation-]').count(),1);
      await close(page);
      await act(page,'outing-export').click();
      const section=dlg(page).locator('section').filter({has:page.getByRole('heading',{name:'My remaining purchases'})});
      const item=section.locator('.sheet-item').filter({hasText:names[3]});
      await item.waitFor();assert.equal(await item.locator('small').count(),0);
      assert.deepEqual(await hallItem(page).locator('strong').allTextContents(),['× 1']);
      await close(page);
    }
    // A circle-level assignment alone does not mean the person has claimed a product.
    await nav(a,'circles');await edit();
    await field(a,'assignee').selectOption({label:'Peer'});await submit(a,'circle');await dlg(a).waitFor({state:'hidden'});
    await check(a,4);await check(b,4);
    const task=async action=>{
      await act(book(b),'task-'+action).click();await submit(b,'purchase-task');
      await dlg(b).waitFor({state:'hidden'});await check(a,4);
    };
    async function sheet(claimed) {
      await nav(a,'route');await act(a,'outing-export').click();
      const shopping=dlg(a).locator('section').filter({has:a.getByRole('heading',{name:'My remaining purchases'})});
      const item=shopping.locator('.sheet-item').filter({hasText:names[3]});
      await item.waitFor();
      assert.match(await item.innerText(),/× 1/);
      assert.deepEqual(await hallItem(a).locator('strong').allTextContents(),claimed?[]:['× 1']);
      assert.match(await dlg(a).innerText(),/Static copy/);
      assert.deepEqual(await shopping.locator('.sheet-item small').allTextContents(),claimed?['Peer buys for me × 1']:[]);
      await a.evaluate(()=>{
        window.print=()=>{
          window.floorItems=[...document.querySelectorAll('#printed-day-plan .sheet-card:has(.sheet-index) .sheet-item')].map(n=>n.querySelector('b').textContent+n.querySelector('strong').textContent);
          window.printed=[...document.querySelectorAll('#printed-day-plan .sheet-item small')].map(n=>n.textContent);};
        window.printed=null;
        window.drawn=[];
        const ctx=CanvasRenderingContext2D.prototype;
        window.originalText ??= ctx.fillText;
        ctx.fillText=function(text,...args){window.drawn.push(text);return window.originalText.call(this,text,...args);};
      });
      await act(dlg(a),'outing-print').click();await a.waitForFunction(()=>window.printed!==null);
      assert.deepEqual(await a.evaluate(()=>window.printed),claimed?['Peer buys for me × 1']:[]);
      assert.deepEqual((await a.evaluate(()=>window.floorItems)).filter(s=>s.startsWith(names[3])),claimed?[]:[names[3]+'× 1']);
      const download=a.waitForEvent('download');await act(dlg(a),'outing-png').click();
      assert.match((await download).suggestedFilename(),/\.png$/);
      const drawn=await a.evaluate(()=>{CanvasRenderingContext2D.prototype.fillText=window.originalText;return window.drawn;});
      assert.equal(drawn.filter(s=>s===names[3]).length,claimed?1:2);
      assert.ok(drawn.some(s=>s.includes('Static copy')));
      assert.ok(drawn.includes('¥500 × 1'));
      assert.equal(drawn.filter(text=>text==='Peer buys for me × 1').length,claimed?1:0);
      await close(a);
    }
    await sheet(false);
    await task('claim');await sheet(true);
    await a.locator('.payment').filter({hasText:names[3]}).locator('[data-action=view-buyer-route]').waitFor();
    await nav(b,'route');await act(b,'outing-export').click();
    await hallItem(b).waitFor();
    assert.deepEqual(await hallItem(b).locator('strong').allTextContents(),['× 2']);
    assert.match(await hallItem(b).innerText(),/I buy for Owner × 1/);
    assert.equal(await hallItem(b).locator('.sheet-price').innerText(),'¥500 × 2 = ¥1,000');
    await close(b);await nav(b,'team');
    await task('release');await sheet(false);
    // The first contributor converts one shared request and one private item.
    // A cover upload finishing during review must not invalidate the selections.
    await check(b,4);
    const peerImage=book(b).locator('[data-team-image]');
    await peerImage.waitFor();
    const oldTag=await peerImage.getAttribute('data-team-image');
    const ids=await a.evaluate(()=>{
      for (const key of Object.keys(localStorage)) {
        let data;
        try { data=JSON.parse(localStorage[key]); } catch { continue; }
        const c=data?.local?.circles?.find(c=>c.name==='Fixture Studio');
        if (!c) continue;
        c.avatarCover=c.recentCover=true;
        localStorage[key]=JSON.stringify(data);
        return {cover:'circle:'+c.id,product:'product:'+c.products[3].id};
      }
    });
    const png=await (await a.request.get(server.origin+'/hinata-512.png')).body();
    await a.route('https://pbs.twimg.com/**',r=>r.fulfill({body:png,contentType:'image/png'}));
    const url='https://pbs.twimg.com/media/fixture';
    let lookups=0;
    await a.route('**/api/personal/artwork',r=>{
      ++lookups;
      return r.fulfill({json:{account:'fixture_03',source:'https://x.com/i/web/status/34567',menuDay:3,menuArt:{url},
        recentCover:true,cover:{url:url+'cover'},coverSource:'https://x.com/i/web/status/34566',
        items:[3,2].map((n,i)=>({name:names[n],kind:'single',price:500,art:{url,box:[500*i,0,250,500]}}))}});
    });
    await a.reload();await nav(a,'circles');
    const uploaded=slot=>a.waitForResponse(r=>r.url().endsWith('/api/team/previews') && r.ok() &&
      r.request().postDataJSON().write?.some(row=>row.slot===slot));
    const before=uploads.length;
    await act(a,'convert-items').click();
    const coverUpload=uploaded(ids.cover);
    await submit(a,'convert-circles');
    const matches=form(a,'convert-review').locator('select');
    await matches.first().waitFor();
    assert.deepEqual(await matches.evaluateAll(rows=>rows.map(s=>s.value)),['3','2']);
    const coverTag=(await (await coverUpload).json()).tags[ids.cover];
    await a.waitForFunction(()=>Object.keys(localStorage).some(k=>{
      try { return JSON.parse(localStorage[k])?.local?.circles?.some(c=>c.recentCover && !c.avatarCover && !c.previewChange); }
      catch { return false; }
    }));
    // Interrupt only the preview transfer, after the membership document was saved.
    const fail=r=>r.request().postDataJSON().write?r.fulfill({status:503,json:{}}):r.continue();
    await a.route('**/api/team/previews',fail);
    const failed=a.waitForResponse(r=>r.url().endsWith('/api/team/previews') && r.status()===503);
    await submit(a,'convert-review');await dlg(a).waitFor({state:'hidden'});await failed;
    await a.context().setOffline(true);
    await a.unroute('**/api/team/previews',fail);
    const replacement=uploaded(ids.product);
    await a.context().setOffline(false);
    const newTag=(await (await replacement).json()).tags[ids.product];
    assert.notEqual(newTag,oldTag);
    assert.equal(lookups,1);
    assert.ok(uploads.slice(before).every(j=>Object.values(ids).includes(j.slot) && j.previous));
    await b.waitForFunction(tags=>tags.every(tag=>[...document.querySelectorAll('#team-tasks [data-team-image]')]
      .some(img=>img.dataset.teamImage===tag && img.naturalWidth>0)),[coverTag,newTag],{timeout:18000});
    assert.equal(await peerImage.getAttribute('data-team-image'),newTag);
    assert.match(await book(b).innerText(),/Group total · To buy × 2/);
    assert.equal(await team(b).count(),4);
    const sent=JSON.stringify(server.writes);
    for(const text of ['secret-circle-note',names[2],names[5],names[6]]) assert.ok(!sent.includes(text));
    assert.deepEqual(errors,[]);assert.deepEqual(server.errors,[]);
    console.log(engine.name()+': C109 day 3, four of eight selected, peer counts, cancel, add, edit, same-item requests, private opt-in confirmed offline buyers and shared crop recovery passed');
  } finally { await browser.close();await server.close(); }
}
