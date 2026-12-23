// Two synthetic members of a local team. No external geolocation or providers.
import assert from 'node:assert/strict';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const site='http://127.0.0.1:'+(process.env.COMIKE_PORT||4173);
async function create(path,data) {
  const response=await fetch(site+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  assert.equal(response.status,201);
  return response.json();
}
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const owner=await create('team',{team:'Sky Clock and Paper Lanterns',name:'Host',event:'C109'});
    const member=await create('join',{invite:owner.invite,name:'Guest',event:'C109'});
    const errors=[],writes=[];
    const nav=(p,tab)=>p.locator('.mobile-nav [data-action=nav][data-id='+tab+']').click();
    const open=async session=>{
      const p=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
      p.setDefaultTimeout(6500);
      p.on('pageerror',e=>errors.push(e.message));
      p.on('request',r=>{
        if(r.method()==='POST'&&r.url().endsWith('/day-coordination'))writes.push(r.postDataJSON());
      });
      await p.addInitScript(({myId,token})=>{
        Object.defineProperty(navigator,'geolocation',{value:{
          getCurrentPosition(ok,fail){window.denyGPS?fail():ok({coords:{latitude:35.63138,longitude:139.79762,accuracy:12}});}
        }});
        const local={name:'Test',activeDays:[1],circles:[],claims:{},checks:{},notices:[],starts:{},tickets:{},completed:[],visited:{},currentSpot:{},shortfalls:[]};
        localStorage.setItem('comike-together-v1',JSON.stringify({local,token,day:1,memberId:myId}));
      },session);
      await p.goto(site+'/?event=C109&lang=en');
      await nav(p,'team');
      await p.locator('[data-action=outing-meet]').waitFor();
      return p;
    };
    const p=await open(member);
    const form=p.locator('[data-form=outing-meet]');
    await p.locator('[data-action=outing-meet]').click();
    await form.locator('[name=point]').selectOption('other');
    assert.ok(await form.locator('[name=note]').evaluate(el=>el.required));
    await form.locator('[name=point]').selectOption('map');
    assert.ok(!await form.locator('[name=note]').evaluate(el=>el.required));
    await form.locator('[name=time]').fill('13:20');
    await form.locator('[name=invitee]').selectOption(owner.myId);
    await form.locator('[data-locate]').click();
    await form.locator('.gps-area').waitFor();
    assert.match(await form.locator('[role=status]').innerText(),/East area/);
    assert.equal(await form.locator('.meet-mark').count(),0);
    assert.equal(writes.length,0);
    await form.locator('[type=submit]').click();
    await form.locator('.form-error:visible').waitFor();
    assert.equal(writes.length,0);
    await form.locator('[data-id="东1"]').click();
    await form.locator('[data-zoom="1"]').click();
    await form.locator('[data-zoom="1"]').click();
    const map=form.locator('.venue-floor');
    const xy=await map.evaluate(async svg=>{
      const {floorView}=await import('./venue.js');
      const [x,y]=floorView('东1','C109').stalls['ア01'];
      svg.parentNode.scrollTo(svg.clientWidth,svg.clientHeight);
      svg.parentNode.scrollIntoView({block:'center'});
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const pt=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());
      return [pt.x,pt.y];
    });
    await p.mouse.click(...xy);
    await map.locator('.meet-mark').waitFor();
    assert.match(await form.locator('output').textContent(),/ア-01/);
    assert.equal(writes.length,0);
    await form.locator('[type=submit]').click();
    await form.waitFor({state:'hidden'});
    assert.equal(writes.length,1);
    const [{pin}]=writes;
    assert.equal(pin.hall,'东1');
    assert.deepEqual(Object.keys(pin).sort(),['hall','x','y']);
    assert.doesNotMatch(JSON.stringify(writes)+await p.evaluate(()=>JSON.stringify(localStorage)),/35\.63138|139\.79762|latitude|longitude/);
    const q=await open(owner);
    const buttons=q.locator('.team-management .actions .btn');
    for(const width of [320,390,430]) {
      await q.setViewportSize({width,height:760});
      const boxes=await buttons.evaluateAll(nodes=>nodes.map(el=>{
        const {x,y,width,height}=el.getBoundingClientRect();
        return {x,y,width,height,fits:el.scrollWidth<=el.clientWidth+1};
      }));
      assert.equal(boxes.length,4);
      assert.ok(boxes.every(b=>b.fits && b.x>=0 && b.x+b.width<=width));
      assert.equal(boxes[0].y,boxes[1].y);
      assert.equal(boxes[2].y,boxes[3].y);
      assert.equal(boxes[0].x,boxes[2].x);
      assert.equal(boxes[1].x,boxes[3].x);
    }
    await q.locator('[data-action=outing-map]').click();
    await q.locator('.route-map .meet-mark').waitFor();
    assert.equal(await q.locator('#venue-hall').inputValue(),'东1');
    assert.match(await q.locator('.meet-caption').textContent(),/13:20 JST.*ア-01/);
    await q.locator('[data-action=map-gps]').click();
    await q.locator('.route-map .gps-area').waitFor();
    await q.locator('[data-action=outing-pick]').click();
    const picker=q.locator('.meet-picker');
    await q.evaluate(()=>window.denyGPS=true);
    await picker.locator('[data-locate]').click();
    assert.match(await picker.locator('[role=status]').textContent(),/manually/);
    await picker.locator('select').selectOption('西1');
    await picker.locator('.meet-entry circle').click();
    await picker.locator('.meet-mark').waitFor();
    // Home-screen mode and normal Safari must leave room for the native time
    // input, long names, and notes at the bottom of the scrollable fields.
    for (const [width,height,standalone] of [[390,844,false],[375,720,true],[320,640,true]]) {
      await q.setViewportSize({width,height});
      await q.evaluate(enabled=>document.documentElement.classList.toggle('standalone-app',enabled),standalone);
      const fields=q.locator('.meet-fields');
      assert.ok(await fields.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      const time=await fields.locator('[name=time]').boundingBox();
      const invite=await fields.locator('[name=invitee]').boundingBox();
      if(time.y===invite.y){
        assert.equal(time.height,invite.height);
        assert.ok(time.x+time.width<invite.x);
      } else assert.ok(time.y+time.height<invite.y);
      await fields.evaluate(el=>el.scrollTop=el.scrollHeight);
      const note=await fields.locator('textarea').boundingBox();
      const send=await q.locator('#dialog [type=submit]').boundingBox();
      assert.ok(note.y+note.height<send.y && send.y+send.height<=height);
      assert.ok(await picker.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    await q.locator('#dialog [data-action=close]').click();
    assert.equal(writes.length,1);
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'member invite, GPS privacy and fallback, zoomed booth, entrance, recipient map PASS');
  } finally { await browser.close(); }
}
