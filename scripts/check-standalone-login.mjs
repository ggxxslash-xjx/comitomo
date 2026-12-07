// Run against scripts/dev.mjs. All identity responses are simulated locally.
import assert from 'node:assert/strict';
const {chromium,webkit,devices}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin='http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
const entry='/?event=C108&lang=en#team';
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    for (const mode of ['success','cancel','blocked','browser','isolated']) {
      const context=await browser.newContext({...devices['iPhone 13'],serviceWorkers:'block'});
      try {
        const page=await context.newPage();
        await page.addInitScript(mode=>{
          Object.defineProperty(navigator,'standalone',{value:mode!=='browser'});
          if (mode==='blocked') window.open=()=>null;
        },mode);
        let verified=false, checked=0;
        let callback;
        await context.route('**/api/capabilities',route=>{
          checked++;
          return route.fulfill({json:{viewer:verified?{id:'synthetic',auth:'chatgpt',name:'Test'}:null}});
        });
        await context.route('**/signin-with-chatgpt?*',route=>{
          callback=new URL(route.request().url()).searchParams.get('return_to');
          return route.fulfill({contentType:'text/html',body:'<title>Simulated login</title>'});
        });
        await page.goto(origin+entry);
        await page.locator('#chatgpt-sign-in').waitFor();
        const childPromise=['success','cancel','isolated'].includes(mode)?context.waitForEvent('page'):null;
        await page.locator('#chatgpt-sign-in').click();
        if (!childPromise) {
          await page.waitForURL('**/signin-with-chatgpt?*');
          assert.equal(callback,entry);
          assert.equal(context.pages().length,1);
          continue;
        }
        const child=await childPromise;
        await child.waitForURL('**/signin-with-chatgpt?*');
        assert.equal(await child.evaluate(()=>window.opener===null),true);
        assert.equal(page.url(),origin+entry);
        assert.equal(callback,'/app-login-return.html?lang=en');
        checked=0;
        if (mode==='cancel') await child.close();
        else {
          verified=mode==='success';
          const closed=child.waitForEvent('close');
          await child.evaluate(path=>{location.assign(path)},callback).catch(error=>{
            if (!child.isClosed()) throw error;
          });
          await closed;
        }
        if (verified) await page.locator('#app[data-view=workspace]').waitFor();
        else {
          const timeout=Date.now()+10000;
          while (!checked && Date.now()<timeout) await new Promise(resolve=>setTimeout(resolve,100));
          assert.ok(checked>0);
          await page.locator('#app[data-view=locked]').waitFor();
          await page.getByText('Still signed out? Continue in this window').click();
          await page.waitForURL('**/signin-with-chatgpt?*');
          assert.equal(callback,entry);
        }
        if (verified) assert.equal(page.url(),origin+entry);
      } finally { await context.close(); }
    }
    console.log(engine.name()+': passed');
  } finally { await browser.close(); }
}
