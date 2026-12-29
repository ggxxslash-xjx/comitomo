// Check the static artifact at a GitHub Pages-style mount with no API server.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:http';
import './build-demo.mjs';

const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = '/comitomo-demo/';
const output = new URL('../dist/demo/', import.meta.url);
const files = new Set(await readdir(output));
const mime = {
  html: 'text/html', js: 'text/javascript', css: 'text/css',
  webp: 'image/webp', png: 'image/png', svg: 'image/svg+xml', webmanifest: 'application/manifest+json',
};
const unexpected = [];
let disconnected = false;
const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  const name = pathname === base ? 'index.html' : pathname.slice(base.length);
  if (!pathname.startsWith(base) || !files.has(name)) {
    unexpected.push(pathname);
    response.writeHead(404).end();
    return;
  }
  // Disconnect at the origin so WebKit still gives the service worker the navigation.
  if (disconnected) { response.destroy(); return; }
  response.setHeader('Content-Type', mime[name.split('.').at(-1)]);
  response.setHeader('Cache-Control', 'no-store');
  response.end(await readFile(new URL(name, output)));
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const site = 'http://127.0.0.1:' + server.address().port + base;
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      page.setDefaultTimeout(10000);
      const errors = [];
      const outsideDemo = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => {
        if (!request.url().startsWith(site) && !request.url().startsWith('blob:')) outsideDemo.push(request.url());
      });
      const action = name => page.locator('[data-action='+name+']');
      const nav = tab => page.locator('.mobile-nav [data-action=nav][data-id='+tab+']').click();
      const modal = page.locator('#dialog[open]');
      const submit = form => modal.locator('[data-form='+form+'] [type=submit]').click();
      const rows = page.locator('#rows .circle-entry');
      const sample = rows.filter({hasText:'灯台ラムネ制作室'});

      await page.goto(site+'?lang=en#invite='+'a'.repeat(64));
      assert.match(await page.locator('.demo-notice').innerText(), /X search.*menu scans.*self-hosted server/s);
      assert.equal(await action('x-discover').isEnabled(), true);
      assert.equal(await action('batch-open').isDisabled(), true);
      assert.equal(await modal.count(), 0);
      await action('provider-settings').click();
      assert.equal(await modal.locator('input').count(),0);
      assert.match(await modal.innerText(), /node scripts.dev.mjs/);
      assert.equal(await modal.getByRole('link',{name:/GitHub/}).getAttribute('href'),'https://github.com/ggxxslash-xjx/comitomo');
      await modal.locator('[data-action=close]').click();
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      const saved = () => page.evaluate(() => {
        const key=Object.keys(localStorage).find(key=>key.startsWith('comike-together-v1:viewer:pages-demo:'));
        return JSON.parse(localStorage.getItem(key)).local;
      });
      assert.equal((await saved()).circles.length,36);
      const dayCount=await rows.count();
      assert.ok(dayCount>=10);
      const cover=sample.locator('[data-action=cover-preview]');
      await cover.click();
      const zoom=page.locator('#cover-preview[open]');
      assert.equal(await zoom.locator('image').getAttribute('href'),'./demo-covers.webp');
      await zoom.locator('[type=submit]').click();
      for (const [index,file] of ['demo-prints.webp','demo-postcards.webp'].entries()) {
        const product=sample.locator('[data-action=gallery-preview]').nth(index);
        assert.equal(await product.locator('image').getAttribute('href'),'./'+file);
        await product.click();
        assert.equal(await modal.locator('.gallery-art-preview image').getAttribute('href'),'./'+file);
        await modal.locator('[data-action=close]').click();
      }
      assert.equal(await action('demo-circles').count(), 0);
      async function exportZIP() {
        await action('backup-open').click();
        const downloading = page.waitForEvent('download');
        await modal.locator('[data-action=backup-download]').click();
        const download = await downloading;
        const bytes = await readFile(await download.path());
        assert.match(download.suggestedFilename(), /\.zip$/);
        await modal.locator('[data-action=close]').click();
        return bytes;
      }
      const sampleOnlyZIP=await exportZIP();
      await action('circle-new').click();
      await modal.locator('[name=name]').fill('Blue Lantern QA');
      await submit('circle');
      assert.equal(await rows.filter({hasText:'Blue Lantern QA'}).count(), 1);
      await sample.locator('[data-plan-change=qty]').first().fill('3');
      await sample.locator('[data-plan-change=qty]').first().press('Tab');

      await rows.filter({hasText:'紙ひこうき観測所'}).locator('[data-action=circle-open]').click();
      await modal.locator('[name=assignee]').selectOption('ren');
      await submit('circle');
      await nav('team');
      assert.match(await page.locator('.team-stop').filter({hasText:'紙ひこうき観測所'}).locator('.team-product .assignment-lines').first().innerText(), /レン/);
      assert.match(await page.locator('#team-tasks').innerText(), /ミオ|レン|ソラ/);
      assert.ok(await page.locator('.team-product').count()>0);
      for (const [selector,files] of [
        ['.team-stop .stop-content .cover-tile',['demo-covers.webp']],
        ['.team-circle-row .cover-tile',['demo-covers.webp']],
        ['.team-product-thumb',['demo-prints.webp','demo-postcards.webp']],
      ]) {
        for (const file of files) {
          const thumb=page.locator(selector).filter({has:page.locator('image[href="./'+file+'"]')}).first();
          const tile=await thumb.locator('svg').getAttribute('viewBox');
          await thumb.click();
          assert.equal(await zoom.locator('image').getAttribute('href'),'./'+file);
          assert.equal(await zoom.locator('.cover-canvas > svg').getAttribute('viewBox'),tile);
          await zoom.locator('[type=submit]').click();
        }
      }
      await nav('route');
      await page.locator('.date-ticket [data-action=profile]').click();
      for (const ticket of await modal.locator('select[name^=ticket]').all()) await ticket.selectOption('am');
      await submit('profile');
      await modal.waitFor({state:'hidden'});
      const picker=page.locator('#venue-hall');
      for (const hall of ['all','东1','东2','all']) {
        if (await picker.inputValue()===hall) continue;
        await picker.focus();
        await picker.selectOption(hall);
        assert.equal(await picker.inputValue(),hall);
        assert.equal(await picker.evaluate(el=>document.activeElement===el),false,
          'Do not refocus the hall picker when the map changes');
        if (hall==='all') assert.equal(await page.locator('.venue-overview').count(),1);
        else assert.equal(await page.locator('.venue-viewport').getAttribute('data-hall'),hall);
      }
      await picker.selectOption('东1');
      await action('outing-pick').click();
      const meeting=modal.locator('[data-form=outing-meet]');
      await meeting.locator('[name=time]').fill('12:15');
      await meeting.locator('[name=meetHall]').selectOption('all');
      const entrance=await meeting.locator('.venue-overview').evaluate(el=>{
        el.scrollIntoView({block:'center'});
        const {x,y}=new DOMPoint(408,214).matrixTransform(el.getScreenCTM());
        return {x,y};
      });
      await page.mouse.click(entrance.x,entrance.y);
      await meeting.locator('.meet-mark').waitFor();
      await submit('outing-meet');
      await modal.waitFor({state:'hidden'});
      await action('outing-map').click();
      await page.locator('.route-map .meet-mark').waitFor();
      await action('outing-cancel').click();
      assert.equal(await page.locator('.route-map .meet-mark').count(),0);
      await picker.selectOption('东1');
      const detours=page.locator('.aisle-controls');
      await detours.locator('summary').click();
      await detours.locator('select').selectOption('closed');
      const floor=page.locator('.venue-floor');
      await floor.scrollIntoViewIfNeeded();
      const pt=await floor.evaluate(el=>{
        const {x,y}=new DOMPoint(855,311).matrixTransform(el.getScreenCTM());
        return {x,y};
      });
      await page.mouse.click(pt.x,pt.y);
      assert.equal(await page.locator('.aisle-mark').count(),1);
      await picker.selectOption('东2');
      assert.equal(await page.locator('.aisle-mark').count(),0);
      await picker.selectOption('东1');
      assert.equal(await page.locator('.aisle-mark').count(),1);
      if (!await detours.evaluate(el=>el.open)) await detours.locator('summary').click();
      await detours.locator('[data-action=aisle-undo]').click();
      assert.equal(await page.locator('.aisle-mark').count(),0);
      await detours.locator('summary').click();
      await picker.selectOption('all');
      assert.equal(await page.locator('#buyer option').count(),4);
      await page.locator('#buyer').selectOption('sora');
      assert.equal(await page.locator('.route-checklist [data-action=outing-circle]').count(),0);
      await page.locator('#buyer').selectOption('self');
      const stop=page.locator('.route-checklist .stop').first();
      const notes=stop.locator('[data-action=outing-circle]');
      for (const width of [320,390,768]) {
        await page.setViewportSize({width,height:844});
        const layout=await stop.locator('.stop-content').evaluate(head=>{
          const notes=head.querySelector('[data-action=outing-circle]');
          const map=head.querySelector('[data-action=locate-stop]');
          const name=head.querySelector('strong').getBoundingClientRect();
          const details=head.querySelector('.stop-details').getBoundingClientRect();
          const visit=head.querySelector('[data-action=visit]').getBoundingClientRect();
          const a=notes.getBoundingClientRect(), b=map.getBoundingClientRect();
          return {
            besideName:name.right<=a.left && name.top<a.bottom && a.top<name.bottom && a.right<=b.left,
            compact:a.height===b.height && b.height<=34 && a.top===b.top && b.bottom<=details.top,
            clear:b.right<=visit.left || b.bottom<=visit.top,
            fits:head.scrollWidth<=head.clientWidth+1,
            matching:getComputedStyle(notes).backgroundColor===getComputedStyle(map).backgroundColor,
          };
        });
        for (const [check,ok] of Object.entries(layout)) assert.ok(ok,check+' at width '+width);
      }
      await page.setViewportSize({width:390,height:844});
      // Jump across halls, return to the same row, then try the reverse direction.
      const jumps=page.locator('.route-checklist [data-action=locate-stop]');
      const back=page.locator('[data-action=route-map-return]');
      const destinations=new Set();
      for (const origin of ['东1','西1']) {
        await picker.selectOption(origin);
        const jump=jumps.first();
        const row=jump.locator('xpath=ancestor::article[1]');
        const id=await row.getAttribute('id');
        const number=await row.locator('.stop-index').innerText();
        assert.ok((await jump.getAttribute('aria-label')).includes(number));
        await jump.click();
        const marker=page.locator('.venue-marker.located');
        assert.equal(await marker.getAttribute('data-id'),number);
        assert.equal(await marker.locator('text').textContent(),number);
        assert.equal(await marker.evaluate(el=>document.activeElement===el),true);
        assert.equal(await marker.evaluate(el=>el.getAnimations().length>0),true);
        const hall=await picker.inputValue();
        destinations.add(hall);
        assert.notEqual(hall,'all');
        assert.equal(await page.locator('.venue-viewport').getAttribute('data-hall'),hall);
        assert.ok((await back.innerText()).includes(number));
        assert.ok(await back.evaluate(el=>el.getBoundingClientRect().top>=60 && el.getBoundingClientRect().bottom<=document.querySelector('.venue-caption').getBoundingClientRect().top));
        await back.click();
        assert.equal(await back.count(),0);
        assert.equal(await page.evaluate(()=>document.activeElement.id),id);
        assert.ok((await row.boundingBox()).y>=60);
      }
      assert.equal(destinations.size,1);
      await page.emulateMedia({reducedMotion:'reduce'});
      await jumps.first().click();
      const selected=page.locator('.venue-marker.located');
      assert.equal(await selected.evaluate(el=>el.getAnimations({subtree:true}).length),0);
      await selected.click();
      assert.equal(await page.evaluate(()=>document.activeElement.id),await jumps.first().locator('xpath=ancestor::article[1]').getAttribute('id'));
      await back.click();
      assert.equal(await back.count(),0);
      await page.locator('.route-map .venue-floor.zoom-1').waitFor();
      assert.ok(await picker.locator('option').evaluateAll(options=>options.every(o=>/\(\d+\)$/.test(o.text))));
      const thumb=page.locator('.route-checklist .purchase-group .team-product-thumb').first();
      await thumb.click();
      await page.locator('#cover-preview[open] :is(img,svg)').first().waitFor();
      await page.keyboard.press('Escape');
      await page.emulateMedia({reducedMotion:'no-preference'});
      const circleName=await stop.locator('.stop-content strong').innerText();
      await notes.click();
      assert.ok((await modal.innerText()).includes(circleName));
      await modal.locator('[data-action=close]').click();
      await action('purchase-batch').first().click();
      await modal.locator('[data-action=purchase-proportional]').click();
      await submit('purchase-batch');
      await modal.waitFor({state:'hidden'});
      await nav('ledger');
      assert.ok(await page.locator('.settlement-pair').count()>0);
      const handoff=action('handoff').first();
      await handoff.check();
      assert.equal(await handoff.isChecked(),true);
      assert.equal(await action('create').count(), 0);
      await nav('route');
      await page.locator('.venue-marker').first().waitFor();
      assert.match(await page.locator('.venue-floor image').getAttribute('href'), /^\.\/c109-.*\.svg$/);
      assert.equal(await action('monitor').isDisabled(), true);
      assert.equal(await action('support-create').count(), 0);
      await page.locator('#event-selection').selectOption('C108');
      await page.waitForURL(site+'?event=C108&lang=en');
      assert.equal(await action('demo-circles').count(),0);
      await nav('route');
      await page.locator('.venue-marker').first().waitFor();
      assert.match(await page.locator('.venue-floor image').getAttribute('href'), /^\.\/c108-.*\.svg$/);

      disconnected = true;
      await page.goto(site+'index.html?event=C109&lang=en');
      assert.equal(await rows.count(), dayCount+1);
      assert.equal(await sample.locator('[data-plan-change=qty]').first().inputValue(), '3');
      await nav('route');
      await page.locator('.venue-marker').first().waitFor();
      await page.evaluate(()=>{
        const ctx=CanvasRenderingContext2D.prototype, original=ctx.fillText;
        window.mapNumbers=[];
        ctx.fillText=function(label,...args){
          if(this.canvas.width===1080 && /^\d+$/.test(label)) window.mapNumbers.push(Number(label));
          return original.call(this,label,...args);
        };
        window.restoreMapText=()=>{ctx.fillText=original;};
      });
      await action('outing-export').first().click();
      const floors=modal.locator('.outing-floor');
      await floors.first().waitFor();
      assert.ok(await floors.count()>1);
      // Offline routes use confirmed claims only, so compare the actual map
      // markers to their sheet cards, independently of online suggestions.
      const stops=(await modal.locator('.sheet-index').allTextContents()).map(Number).sort((a,b)=>a-b);
      assert.deepEqual(stops,Array.from({length:stops.length},(_,i)=>i+1));
      const mapped=await page.evaluate(()=>{window.restoreMapText();return window.mapNumbers.sort((a,b)=>a-b);});
      const markers=await modal.locator('section:has(.outing-floor) .sheet-index').allTextContents();
      assert.ok(mapped.length>1);
      assert.deepEqual(mapped,markers.map(Number).sort((a,b)=>a-b));
      assert.match(await modal.locator('section').filter({has:page.getByRole('heading',{name:'Unmapped stops'})}).innerText(),/Blue Lantern QA/);
      const shopping=modal.locator('section').filter({has:page.getByRole('heading',{name:'My remaining purchases'})});
      for (const selector of ['.sheet-cover','.sheet-thumb']) {
        const image=shopping.locator(selector).first();
        await image.evaluate(img=>img.decode());
        assert.match(await image.getAttribute('src'),/^data:image\/png;base64,/);
        assert.ok(await image.evaluate(img=>img.naturalWidth>0 && img.naturalWidth<=128));
      }
      await floors.evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
      assert.ok(await floors.evaluateAll(images=>images.every(img=>img.complete && img.naturalWidth===1080)));
      assert.match(await modal.locator('section:has(.outing-floor)').first().innerText(),/× [1-9]/);
      await page.evaluate(()=>{window.print=()=>{
        window.printedMaps=document.querySelectorAll('#printed-day-plan .outing-floor').length;
        window.printedSheet=document.querySelector('#printed-day-plan').textContent;
      };});
      await modal.locator('[data-action=outing-print]').click();
      await page.waitForFunction(()=>window.printedMaps>0);
      assert.equal(await page.evaluate(()=>window.printedMaps),await floors.count());
      assert.equal(await page.evaluate(()=>window.printedSheet),await modal.locator('.outing-sheet').textContent());
      const sheetDownload=page.waitForEvent('download');
      await modal.locator('[data-action=outing-png]').click();
      const sheetFile=await readFile(await (await sheetDownload).path());
      assert.equal(sheetFile.subarray(1,4).toString(),'PNG');
      assert.ok(sheetFile.readUInt32BE(20)>2000);
      await modal.locator('[data-action=close]').click();
      assert.ok(await page.locator('.purchase .demo-book image').count()>0);
      const cachedImages=await page.evaluate(async()=>{
        const files=['demo-covers.webp','demo-prints.webp','demo-postcards.webp'];
        return Promise.all(files.map(async file=>{
          const img=new Image();
          img.src='./'+file;
          await img.decode();
          return img.naturalWidth;
        }));
      });
      assert.ok(cachedImages.every(width=>width>=1000));
      await page.locator('.stop').filter({hasText:'灯台ラムネ制作室'}).locator('[data-action=buy]').first().click();
      await modal.locator('[name=qty]').fill('1');
      await submit('buy');
      await modal.waitFor({state:'hidden'});
      assert.match(await page.locator('.route-checklist').innerText(), /Recorded purchases/);

      const customId=(await saved()).circles.find(c=>c.name==='Blue Lantern QA').id;
      await page.evaluate(async id=>{
        const {saveArtwork}=await import('./artwork.js');
        const image=await (await fetch('./hinata-64.png')).blob();
        await saveArtwork('circle',id,image);
        await saveArtwork('product','demo-c109-1-item',image);
      },customId);
      const buffer=await exportZIP();
      disconnected = false;
      // Opening the same URL in a different browser may encounter a legacy
      // empty record, even though a first-time preview has no record at all.
      const legacy = await browser.newPage();
      const fresh = await browser.newPage();
      function installLegacyRecord(circles) {
        const key='comike-together-v1:viewer:pages-demo:'+location.pathname;
        if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({local:{
          name:'Tester',circles,starts:{},tickets:{},activeDays:[1,2,3],claims:{},checks:{},
          visited:{},currentSpot:{},notices:[],completed:[],shortfalls:[]},token:''}));
      }
      await legacy.addInitScript(installLegacyRecord,[]);
      await legacy.goto(site+'?lang=en');
      await legacy.locator('#rows .circle-entry').first().waitFor();
      assert.equal(await legacy.locator('#rows .circle-entry').count(),dayCount);
      await legacy.reload();
      assert.equal(await legacy.locator('#rows .circle-entry').count(),dayCount);
      await legacy.close();

      // A populated personal planner still opts in explicitly.
      await fresh.addInitScript(installLegacyRecord,[{id:'legacy-personal',name:'Personal circle',day:2,products:[]}]);
      await fresh.goto(site+'?lang=en');
      assert.equal(await fresh.locator('#rows .circle-entry').count(), 1);
      assert.match(await fresh.locator('#rows').innerText(),/Personal circle/);
      const restore=fresh.locator('#dialog[open]');
      async function previewZIP(bytes) {
        await fresh.locator('#app [data-action=backup-open]').click();
        await restore.locator('[data-action=backup-import]').click();
        await restore.locator('[type=file]').setInputFiles({name:'demo.zip',mimeType:'application/zip',buffer:bytes});
        await restore.locator('[data-form=backup-file] [type=submit]').click();
        await restore.locator('[data-form=backup-restore]').waitFor();
      }
      async function confirmZIP() {
        await restore.locator('[name=acceptOverwrite]').check();
        await restore.locator('[data-form=backup-restore] [type=submit]').click();
        await restore.waitFor({state:'hidden'});
      }
      await previewZIP(sampleOnlyZIP);
      assert.doesNotMatch(await restore.innerText(),/will remove/);
      await confirmZIP();
      assert.equal(await fresh.locator('[data-action=demo-clear]').count(),1);
      await previewZIP(buffer);
      assert.match(await restore.innerText(),/will remove the C108 and C109 demo data/);
      await confirmZIP();
      assert.match(await fresh.locator('#toast').innerText(),/Demo data removed/);
      assert.equal(await fresh.locator('[data-action=demo-clear]').count(),0);
      assert.deepEqual(await fresh.evaluate(()=>{
        const key=Object.keys(localStorage).find(key=>key.startsWith('comike-together-v1:viewer:pages-demo:'));
        return JSON.parse(localStorage.getItem(key)).local.circles.map(circle=>circle.name).sort();
      }),['Blue Lantern QA','Personal circle']);
      assert.deepEqual(await fresh.evaluate(async id=>{
        const {backupArtwork}=await import('./artwork.js');
        const keys=['circle:'+id,'product:demo-c109-1-item'];
        const pictures=await backupArtwork({id:'pages-demo:'+location.pathname},keys);
        return [...pictures.keys()];
      },customId),['circle:'+customId]);
      await fresh.locator('[data-action=demo-circles]').click();
      await fresh.reload();
      assert.equal(await fresh.locator('[data-action=demo-circles]').count(),0);
      assert.ok(await fresh.locator('#rows').getByText('Blue Lantern QA').count());
      await action('demo-clear').click();
      await action('demo-clear').waitFor({state:'detached'});
      assert.deepEqual((await saved()).circles.map(c=>c.name),['Blue Lantern QA']);
      await page.reload();
      assert.equal(await action('demo-clear').count(),0);
      assert.equal(await page.locator('#rows .circle-entry').filter({hasText:'Blue Lantern QA'}).count(),1);
      await page.locator('#event-selection').selectOption('C108');
      await page.waitForURL(site+'?event=C108&lang=en');
      assert.equal(await action('demo-clear').count(),0);
      assert.equal(await rows.count(),0);
      await action('demo-circles').click();
      assert.equal(await action('demo-clear').count(),1);
      await page.locator('.mode-btn[data-id=day]').click();
      await page.locator('[data-action=nav][data-id=team]:visible').first().click();
      await page.locator('.room-bar [data-id=chat]').click();
      await modal.locator('.room-compose textarea').fill('Demo hello');
      await modal.locator('[data-send]').click();
      await modal.locator('.room-log .mine').getByText('Demo hello').waitFor();
      await modal.locator('[data-action=close]').click();
      await page.locator('.mode-btn[data-id=prep]').click();
      // A real import may share a name and booth with a seeded circle.
      await page.locator('#event-selection').selectOption('C109');
      await page.waitForURL(site+'?event=C109&lang=en');
      await action('demo-circles').click();
      const csv='2日目 東2 ア-49a 灯台ラムネ制作室';
      async function previewCSV() {
        await action('import').click();
        await modal.locator('[name=text]').fill(csv);
        await submit('catalog');
      }
      await action('import').click();
      await submit('catalog');
      assert.match(await modal.locator('.form-error').innerText(),/Choose a file/);
      await modal.locator('[data-action=close]').click();
      await previewCSV();
      assert.match(await modal.innerText(),/will remove the C108 and C109 demo data/);
      await modal.locator('[data-action=close]').click();
      assert.equal((await saved()).circles.length,37);
      await previewCSV();
      // A failed write for the other edition rolls back the active list.
      await page.evaluate(()=>{
        const set=Storage.prototype.setItem;
        Storage.prototype.setItem=function(key,data) {
          if (key.startsWith('comike-together-v1:C108:viewer:pages-demo:')) {
            Storage.prototype.setItem=set;
            throw new DOMException('Storage full','QuotaExceededError');
          }
          return set.call(this,key,data);
        };
      });
      await submit('catalog-confirm');
      await modal.locator('.form-error:visible').waitFor();
      assert.equal((await saved()).circles.length,37);
      await submit('catalog-confirm');
      await modal.waitFor({state:'hidden'});
      assert.match(await page.locator('#toast').innerText(),/Demo data removed/);
      const personal=(await saved()).circles;
      assert.deepEqual(personal.map(c=>c.name).sort(),['Blue Lantern QA','灯台ラムネ制作室']);
      assert.ok(personal.every(c=>!c.id.startsWith('demo-')));
      await page.reload();
      assert.equal(await action('demo-clear').count(),0);
      await previewCSV();
      assert.doesNotMatch(await modal.innerText(),/will remove/);
      await submit('catalog-confirm');
      await modal.waitFor({state:'hidden'});
      assert.doesNotMatch(await page.locator('#toast').innerText(),/Demo data removed/);
      assert.equal((await saved()).circles.length,2);
      await page.locator('#event-selection').selectOption('C108');
      await page.waitForURL(site+'?event=C108&lang=en');
      assert.equal(await action('demo-clear').count(),0);
      assert.equal(await rows.count(),0);
      await action('demo-circles').click();
      const xImport=page.locator('#app [data-action=x-discover]');
      await xImport.click();
      await modal.locator('[name=account]').fill('https://example.org/invalid');
      await submit('x-discover');
      assert.match(await modal.locator('.form-error').innerText(),/valid X handle/);
      await modal.locator('[name=account]').fill('https://x.com/fixture_x_demo/status/12345678901');
      await submit('x-discover');
      assert.match(await modal.innerText(),/will remove the C108 and C109 demo data/);
      await modal.locator('[name=name]').fill('Draft studio');
      await modal.locator('[data-action=x-discover]').click();
      await page.locator('#circle-confirm [value=edit]').click();
      await page.locator('#circle-confirm').waitFor({state:'detached'});
      assert.equal(await modal.locator('[name=name]').inputValue(),'Draft studio');
      await modal.locator('[data-action=x-discover]').click();
      await page.locator('#circle-confirm [value=discard]').click();
      await modal.locator('[name=account]').waitFor();
      await modal.locator('[data-action=close]').click();
      assert.equal(await action('demo-clear').count(),1);
      await xImport.click();
      await modal.locator('[name=source]').fill('https://x.com/fixture_x_demo/status/12345678901');
      await submit('x-discover');
      await submit('x-discover-confirm');
      await modal.waitFor({state:'hidden'});
      assert.match(await page.locator('#toast').innerText(),/Demo data removed/);
      await page.reload();
      assert.equal(await action('demo-clear').count(),0);
      assert.equal(await rows.count(),1);
      assert.match(await rows.innerText(),/@fixture_x_demo/);
      assert.equal((await saved()).circles.length,2);
      assert.deepEqual(errors, []);
      assert.deepEqual(outsideDemo, []);
      const requestedAssets = unexpected.filter(path => path !== '/favicon.ico');
      assert.deepEqual(requestedAssets, []);
      console.log(engine.name()+': project path, maps, offline purchase, ZIP restore, automatic demo cleanup on import and disabled online features passed');
    } finally {
      disconnected = false;
      await browser.close();
    }
  }
} finally {
  server.close();
}
