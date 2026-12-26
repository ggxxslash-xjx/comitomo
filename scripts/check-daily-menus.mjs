// Synthetic account, posts and pictures. Test a single existing entry and a repeat update.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin='http://127.0.0.1:'+process.env.COMIKE_PORT;
const image=await readFile(new URL('../web/hinata-64.png',import.meta.url));
const key='comike-together-v1',account='qa_seasons';
const first={day:1,hall:'西2',booth:'あ-12ab'},next={day:2,hall:'东3',booth:'ア-32b'};
const url='https://pbs.twimg.com/media/album',source='https://x.com/i/web/status/991122';
const item=(name,days,photo=url)=>({name,days,price:300,kind:'single',source,art:{url:photo,box:[10,10,300,300]}});
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    for (const scenario of ['joint','distinct','reverse','known','undated','conflict']) {
      const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
      page.setDefaultTimeout(7000);
      const calls=[],errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(({key,account,first,next,scenario,url,source,common})=>{
        if (localStorage.getItem(key)) return;
        const place=scenario==='reverse'?next:scenario==='undated'?{day:0,hall:'',booth:''}:first;
        const c={...place,id:'saved',name:'Winter Studio',x:account,memo:'private',products:[],priority:'want'};
        if (scenario==='known') Object.assign(c,{menuArt:{url},menuSource:source,menuAnalyzedPost:source,
          products:[{...common,id:'product',qty:2,bought:1,paid:300,memo:'secret'}]});
        const local={circles:[c],name:'QA',activeDays:[1,2,3],notices:[],checks:{},claims:{},tickets:{},starts:{},completed:[],currentSpot:{},visited:{},shortfalls:[]};
        localStorage.setItem(key,JSON.stringify({local,token:'',day:place.day}));
      },{key,account,first,next,scenario,url,source,common:item('Common')});
      await page.route('https://pbs.twimg.com/**',r=>r.fulfill({body:image,contentType:'image/png'}));
      await page.route('**/api/**',r=>{
        const path=new URL(r.request().url()).pathname;
        if (path==='/api/capabilities') return r.fulfill({json:{viewer:{id:'local',local:true,paid:true},x:true,ai:true}});
        if (path!=='/api/personal/artwork') {errors.push(path);return r.abort();}
        const query=r.request().postDataJSON(); calls.push(query);
        const different=scenario==='distinct',other=different?source.replace('991122','991118'):source;
        const photo=different?url+'B':url;
        if (query.retryMenu) return r.fulfill({json:{account,source:other,placement:next,menuDay:2,
          menuArt:{url:photo},items:[{...item('Second',null,photo),source:other}]}});
        const placements=[first,next].map(placement=>({placement,source}));
        return r.fulfill({json:{account,source,placement:first,placementSource:source,placements,menuDay:1,
          placementConflict:scenario==='conflict',menuArt:{url},otherMenus:[{day:2,source:other,menuArt:{url:photo},menuPlacement:next}],
          ...(scenario==='known'?{unchanged:true}:{items:[item('Common'),item('First',[1]),item('2日目限定本')]})}});
      });
      const saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).local.circles.sort((a,b)=>a.day-b.day),key);
      await page.goto(origin+'/?event=C109&lang=en');
      const update=async()=>{
        const req=page.waitForResponse(r=>r.url().endsWith('/api/personal/artwork'));
        if (scenario==='reverse' && !calls.length) await page.locator('#rows .circle-refresh').first().evaluate(b=>b.click());
        else await page.locator('.batch-update').click();
        await req;
        await page.waitForFunction(()=>document.querySelector('.batch-update')?.getAttribute('aria-busy')==='false');
      };
      await update();
      const rows=await saved();
      assert.equal(rows.length,scenario==='conflict'?1:2,scenario);
      if (scenario!=='conflict') {
        const [a,b]=rows;
        assert.deepEqual(rows.map(c=>[c.day,c.booth]),[[1,first.booth],[2,next.booth]]);
        assert.deepEqual(a.products.map(p=>p.name),scenario==='known'?['Common']:['Common','First'],scenario);
        assert.deepEqual(b.products.map(p=>p.name),scenario==='known'?['Common']:scenario==='distinct'?['Second']:['Common','2日目限定本'],scenario);
        assert.notEqual(a.products[0].id,b.products[0].id);
        assert.equal(b.products[0].qty,0);
        assert.equal(b.products[0].bought,0);
        assert.ok(!b.products[0].memo && !b.shared);
        if (scenario==='known') assert.equal(a.products[0].qty,2);
        assert.equal(calls.length,scenario==='distinct'?2:1);
        if (scenario==='distinct') assert.equal(calls[1].source,b.menuSource);
        await page.reload();
        await update();
        assert.deepEqual((await saved()).map(c=>[c.id,c.products.map(p=>p.id)]),rows.map(c=>[c.id,c.products.map(p=>p.id)]));
      }
      assert.doesNotMatch(JSON.stringify(calls),/private|secret|memo|qty/);
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(engine.name(),scenario,'PASS');
    }
  } finally { await browser.close(); }
}
