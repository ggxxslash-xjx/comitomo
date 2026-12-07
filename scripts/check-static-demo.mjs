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
  png: 'image/png', svg: 'image/svg+xml', webmanifest: 'application/manifest+json',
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
      assert.match(await page.locator('.demo-notice').innerText(), /X_BEARER_TOKEN.*OPENAI_API_KEY.*self-hosted server/s);
      assert.equal(await action('x-discover').isDisabled(), true);
      assert.equal(await action('batch-open').isDisabled(), true);
      assert.equal(await modal.count(), 0);
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      await action('demo-circles').click();
      assert.equal(await rows.count(), 2);
      assert.equal(await action('demo-circles').count(), 0);
      await action('circle-new').click();
      await modal.locator('[name=name]').fill('Blue Lantern QA');
      await submit('circle');
      assert.equal(await rows.filter({hasText:'Blue Lantern QA'}).count(), 1);
      await sample.locator('[data-plan-change=qty]').fill('3');
      await sample.locator('[data-plan-change=qty]').press('Tab');

      await nav('team');
      assert.match(await page.locator('#active-day-content').innerText(), /self-hosted server/);
      assert.equal(await action('create').count(), 0);
      await nav('route');
      await page.locator('.venue-marker').first().waitFor();
      assert.match(await page.locator('.venue-floor image').getAttribute('href'), /^\.\/c109-.*\.svg$/);
      assert.equal(await action('monitor').isDisabled(), true);
      assert.equal(await action('support-create').count(), 0);
      await page.locator('#event-selection').selectOption('C108');
      await page.waitForURL(site+'?event=C108&lang=en');
      await action('demo-circles').click();
      await nav('route');
      await page.locator('.venue-marker').first().waitFor();
      assert.match(await page.locator('.venue-floor image').getAttribute('href'), /^\.\/c108-.*\.svg$/);

      disconnected = true;
      await page.goto(site+'index.html?event=C109&lang=en');
      assert.equal(await rows.count(), 3);
      assert.equal(await sample.locator('[data-plan-change=qty]').inputValue(), '3');
      await nav('route');
      await page.locator('.venue-marker').first().waitFor();
      await page.locator('.stop').filter({hasText:'灯台ラムネ制作室'}).locator('[data-action=buy]').click();
      await modal.locator('[name=qty]').fill('1');
      await submit('buy');
      await modal.waitFor({state:'hidden'});
      assert.match(await page.locator('.route-checklist').innerText(), /Recorded purchases/);

      await action('backup-open').click();
      const downloading = page.waitForEvent('download');
      await modal.locator('[data-action=backup-download]').click();
      const download = await downloading;
      const buffer = await readFile(await download.path());
      assert.match(download.suggestedFilename(), /\.zip$/);
      disconnected = false;
      const fresh = await browser.newPage();
      await fresh.goto(site+'?lang=en');
      assert.equal(await fresh.locator('#rows .circle-entry').count(), 0);
      await fresh.locator('[data-action=backup-open]').click();
      const restore = fresh.locator('#dialog[open]');
      await restore.locator('[type=file]').setInputFiles({name:'demo.zip',mimeType:'application/zip',buffer});
      await restore.locator('[data-form=backup-file] [type=submit]').click();
      await restore.locator('[data-form=backup-restore] [type=submit]').click();
      await fresh.locator('#rows .circle-entry').first().waitFor();
      const bought = await fresh.evaluate(() => {
        const key = Object.keys(localStorage).find(key => key.startsWith('comike-together-v1:viewer:pages-demo:'));
        return JSON.parse(localStorage.getItem(key)).local.circles.find(circle => circle.id === 'demo-c109-1').products[0].bought;
      });
      assert.equal(bought, 1);
      assert.deepEqual(errors, []);
      assert.deepEqual(outsideDemo, []);
      const requestedAssets = unexpected.filter(path => path !== '/favicon.ico');
      assert.deepEqual(requestedAssets, []);
      console.log(engine.name()+': project path, maps, offline purchase, ZIP restore and disabled online features passed');
    } finally {
      disconnected = false;
      await browser.close();
    }
  }
} finally {
  server.close();
}
