// Run against the local dev server. PLAYWRIGHT_MODULE can point to an existing install.
import assert from 'node:assert/strict';

const {chromium,webkit,devices}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const address='http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173)+'/?event=C109';
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({...devices['iPhone 13'],serviceWorkers:'block'});
    await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
    await page.goto(address);
    const main=page.locator('main.page');
    const nav=page.locator('.mobile-nav');
    await nav.waitFor();
    const fitMeta=page.locator('meta[name=viewport]');
    assert.ok((await fitMeta.getAttribute('content')).includes('viewport-fit=auto'));
    assert.equal(await page.evaluate(()=>localStorage.getItem('comitomo-screen-fit')),null);

    async function checkDock(inset=0) {
      const geometry=await nav.evaluate(bar=>{
        const bounds=bar.getBoundingClientRect();
        const active=bar.querySelector('.nav-btn.active');
        const button=active.getBoundingClientRect();
        const label=document.createRange();
        label.selectNodeContents(active);
        return {buttonBottom:button.bottom,buttonHeight:button.height,labelBottom:label.getBoundingClientRect().bottom,
          hit:document.elementFromPoint(button.x+button.width/2,bounds.bottom-1)?.closest('button')===active,
          bottom:bounds.bottom,top:bounds.top,height:bounds.height,screen:visualViewport.height,
          contentBottom:document.querySelector('main').getBoundingClientRect().bottom,documentScroll:window.scrollY};
      });
      assert.ok(geometry.height>=55);
      assert.ok(Math.abs(geometry.bottom-geometry.screen)<2);
      assert.ok(Math.abs(geometry.top-geometry.contentBottom)<2);
      assert.equal(geometry.documentScroll,0);
      assert.ok(Math.abs(geometry.buttonBottom-geometry.screen)<2);
      assert.ok(geometry.buttonHeight-inset>=44 && geometry.hit);
      assert.ok(geometry.labelBottom<=geometry.screen-inset+1);
    }

    await main.evaluate(el=>el.scrollTop=el.scrollHeight);
    assert.ok(await main.evaluate(el=>el.scrollTop>0));
    await checkDock();
    await page.locator('#query').focus();
    for (const [width,height] of [[390,480],[390,844],[740,390],[390,844]]) {
      await page.setViewportSize({width,height});
      await checkDock();
    }
    await page.locator('#query').blur();
    // Model a root offset left behind by the keyboard or the OS when resuming.
    // The list intentionally scrolls inside main; its position must survive recovery.
    const listPosition=await main.evaluate(el=>{ el.scrollTop=180; return el.scrollTop; });
    const offsets=await page.evaluate(async ()=>{
      const spacer=document.createElement('div');
      spacer.id='viewport-test-spacer';
      spacer.style.cssText='position:absolute;top:calc(100% + 80px);height:1px;width:1px;pointer-events:none';
      document.documentElement.append(spacer);
      // Keep the simulated keyboard/zoom active before scroll or focusout can
      // schedule a normal-viewport reset between Playwright calls.
      const offsets=[];
      for (const [field,value] of [['height',480],['scale',1.5]]) {
        Object.defineProperty(visualViewport,field,{value,configurable:true});
        window.scrollTo(0,54);
        offsets.push(window.scrollY);
        visualViewport.dispatchEvent(new Event('resize'));
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        offsets.push(window.scrollY);
        delete visualViewport[field];
      }
      window.dispatchEvent(new Event('pageshow'));
      return offsets;
    });
    assert.deepEqual(offsets,[54,54,54,54],'keyboard and zoom preserve the independently displaced root');
    await page.waitForFunction(()=>window.scrollY===0,null,{timeout:2000});
    assert.equal(await main.evaluate(el=>el.scrollTop),listPosition);
    await page.evaluate(()=>document.querySelector('#viewport-test-spacer').remove());
    const scroller=await main.elementHandle();
    await nav.locator('[data-id=ledger]').click();
    assert.ok(await scroller.evaluate(el=>el===document.querySelector('main')));
    await checkDock();
    // Duo-sized viewports. The hardware insets here are test values.
    for (const [width,height,top,left,right,bottom] of [
      [382,618,24,0,36,21],[594,368,0,32,0,12],[669,870,82,0,0,34],[669,952,0,0,32,34],[951,620,0,28,0,0],[385,571,20,0,0,0]
    ]) {
      await page.setViewportSize({width,height});
      await page.evaluate(([top,left,right,bottom])=>{
        const style=document.documentElement.style;
        style.setProperty('--edge-top',top+'px');
        style.setProperty('--edge-bottom',bottom+'px');
        style.setProperty('--edge-left',left+'px');
        style.setProperty('--edge-right',right+'px');
      },[top,left,right,bottom]);
      const geometry=await page.evaluate(()=>{
        const rect=s=>document.querySelector(s).getBoundingClientRect();
        return {header:rect('.top').toJSON(),logo:rect('.brand').toJSON(),bell:rect('.head-actions .icon-btn').toJSON()};
      });
      assert.equal(geometry.header.top,0);
      assert.equal(geometry.header.width,width);
      if (width===669) assert.ok(geometry.header.height-top<=52);
      assert.ok(geometry.logo.top>=top && geometry.logo.left>=left && geometry.bell.right<=width-right);
      await page.locator('[data-action=changelog]').click();
      const bounds=await page.locator('#dialog').boundingBox();
      assert.ok(bounds.x>=left && bounds.x+bounds.width<=width-right+1 && bounds.y>=top);
      await page.locator('#dialog [data-action=close]').click();
      if (await nav.isVisible()) await checkDock(bottom);
    }
    // The installed window can be shorter than the physical display.
    await page.setViewportSize({width:669,height:902});
    await page.evaluate(()=>{
      Object.defineProperties(screen,{width:{configurable:true,value:669},height:{configurable:true,value:984}});
      window.dispatchEvent(new Event('resize'));
    });
    await checkDock();
    assert.equal(await page.locator('#app').evaluate(el=>el.style.height),'');
    await page.locator('[data-action=changelog]').click();
    await page.locator('.screen-fit summary').click();
    await page.locator('[name=screen-fit]').selectOption('auto');
    await page.waitForFunction(()=>document.querySelector('[data-screen-metrics]')?.textContent.split(' / ').length===3);
    await page.reload();
    assert.ok((await page.locator('meta[name=viewport]').getAttribute('content')).includes('viewport-fit=auto'));
    await page.locator('[data-action=changelog]').click();
    await page.locator('.screen-fit summary').click();
    await page.locator('[name=screen-fit]').selectOption('cover');
    assert.ok((await page.locator('meta[name=viewport]').getAttribute('content')).includes('viewport-fit=cover'));
    await page.locator('#dialog [data-action=close]').click();
    await page.reload();
    await nav.waitFor();
    assert.ok((await fitMeta.getAttribute('content')).includes('viewport-fit=cover'));
    // A non-interactive strip outside the window must never displace the buttons.
    await page.evaluate(()=>{
      Object.defineProperties(screen,{width:{configurable:true,value:innerWidth},height:{configurable:true,value:innerHeight+82}});
      window.dispatchEvent(new Event('resize'));
    });
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await checkDock();
    console.log(engine.name()+': verified the standalone dock and controls with asymmetric safe areas.');
  } finally { await browser.close(); }
}
