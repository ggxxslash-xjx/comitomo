// Run after build-try. All provider and remote image responses are synthetic.
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
const base=new URL('../dist/try/',import.meta.url)
const s=createServer(async(req,res)=>{
 const f=decodeURIComponent(req.url.split('?')[0].replace(/^\//,''))||'index.html'
 if(!/^[a-zA-Z0-9_./-]+$/.test(f)||f.includes('..'))return res.writeHead(400).end()
 try{const buf=await readFile(new URL(f,base));res.writeHead(200,{'Content-Type':({html:'text/html',js:'application/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml',webp:'image/webp'})[f.split('.').pop()]||'application/octet-stream'}).end(buf)}catch{res.writeHead(404).end()}
})
await new Promise(r=>s.listen(0,'127.0.0.1',r))
const origin='http://127.0.0.1:'+s.address().port+'/'
const acct='alice_sample',post='https://x.com/i/web/status/552221'
const art='https://pbs.twimg.com/media/abc.jpg',second='https://pbs.twimg.com/media/b.jpg'
const fixture={account:acct,artist:'空色',circleName:'雲の庭',placement:{day:1,hall:'东1',booth:'ア-14a'},placementSource:post,source:post,menuArt:{url:art,pages:[second]},cover:{url:art},coverSource:post,items:[{name:'雲の旅',price:500,kind:'single',stock:'unknown',art:{url:second,box:[5,5,400,400]},source:post}]}
fixture.menuDay=1
fixture.otherMenus=[{day:3,source:post,menuPlacement:{day:3,hall:'西',booth:'め-57ab'},menuArt:fixture.menuArt}]
fixture.placements=[{placement:fixture.placement,source:post,circleName:fixture.circleName},
  {placement:{day:3,hall:'西',booth:'め-57ab'},source:'https://x.com/i/web/status/552220',circleName:fixture.circleName}]
const png=await readFile(new URL('fixture/moon.png',base))
try{
for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{
 const p=await browser.newPage({viewport:{width:390,height:844},locale:'ja-JP',serviceWorkers:'block'})
 p.setDefaultTimeout(6000)
 await p.clock.setFixedTime(new Date('2026-12-29T02:00Z'))
 await p.addInitScript(()=>localStorage.setItem('comitomo-try:auto:C109','yes'))
 let errors=[],calls=[],imgs=0,uploads=0
 p.on('pageerror',e=>{errors.push(e.message);console.log('pageerror',e.message)})
 await p.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin===new URL(origin).origin)return r.continue()
   if(u.hostname==='pbs.twimg.com'){imgs++;return r.fulfill({body:png,contentType:'image/png',headers:{'access-control-allow-origin':'*'}})}
   if(u.pathname==='/trial/menu'){
     const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization, content-type, x-comitomo, x-operation','access-control-allow-methods':'POST, GET, OPTIONS'}
     if(req.method()==='OPTIONS')return r.fulfill({status:204,headers})
     if(req.method()==='GET')return r.fulfill({headers,json:{remaining:10}})
     uploads++
     assert.equal(req.headers()['x-comitomo'],'menu-v1')
     return r.fulfill({headers,json:{remaining:9,result:{items:[{name:'架空本',price:300,box:[]}]}}})
   }
   if(u.pathname==='/trial/live'){
     const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST, GET, OPTIONS'}
     if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:{...headers,'access-control-allow-headers':'authorization, content-type, x-comitomo, x-operation'}})
     const body=req.postDataJSON()
     calls.push(body)
     if(body.action==='passages')return r.fulfill({headers,json:{remaining:8,result:{
       checked:Date.parse('2026-12-29T02:00Z'),notices:[{id:'123456',at:Date.parse('2026-12-29T01:50Z'),sections:['gallery'],kind:'oneway'}]
     }}})
     assert.ok(!Object.keys(body).some(k=>['memo','qty','buyer','group','products'].includes(k)))
     const result=body.action==='watch'?{cursor:'552223',events:[{name:'雲の旅',kind:'single',at:Date.now(),source:post,stock:'sold'}]}:fixture
     if(body.account==='limited')return r.fulfill({status:429,headers,json:{error:'limit'}})
     return r.fulfill({headers,json:{result,remaining:9}})
   }
   errors.push(u.hostname);return r.abort()
 })
 const go=async()=>p.goto(origin+'?event=C109&lang=zh',{waitUntil:'domcontentloaded'})
 const act=k=>p.locator('[data-action="'+k+'"]:visible').first()
 const submit=()=>p.locator('dialog form [type=submit]').first().click()
 await go();await p.waitForTimeout(600)
 const entries=p.locator('.edition-circle-tools .circle-imports')
 const xButton=await entries.locator('[data-action=x-discover]').boundingBox()
 const menuButton=await entries.locator('[data-action=try-local]').boundingBox()
 assert.ok(Math.abs(xButton.y-menuButton.y)<1 && menuButton.x+menuButton.width<=390)
 await entries.locator('[data-action=try-local]').click()
 await p.locator('form[data-form=try-save] [name=sheet]').waitFor()
 const panel=p.locator('form[data-form=try-save] details.cloud')
 await panel.locator('summary').click()
 assert.equal(await panel.locator('[type=checkbox]').count(),1)
 assert.equal(await panel.locator('[name=matchArtist]').isChecked(),false)
 await panel.locator('[name=cloudFile]').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:png})
 await panel.locator('[data-scan]:enabled').waitFor()
 assert.equal(uploads,0)
 await panel.locator('[data-scan]').click()
 await panel.locator('.crop-list div').waitFor()
 assert.equal(uploads,1)
 assert.equal(await p.locator('[data-form=try-save] [name=items]').inputValue(),'架空本 300円')
 assert.equal(calls.length,0)
 await go();await p.waitForTimeout(600)
 await act('try-post').click()
 await p.locator('dialog [name=post]').fill('@demo_illustrator')
 await p.locator('[data-form=example-save]').waitFor()
 assert.equal(calls.length,0)
 await go();await p.waitForTimeout(600)
 await act('try-post').click()
 await p.locator('dialog [name=post]').fill('@'+acct)
 await submit()
 await p.waitForTimeout(450)
 await p.locator('form[data-form=x-discover-confirm]').waitFor()
 assert.ok(await p.locator('form [name=also-3]').isChecked())
 await submit()
 await p.waitForTimeout(1050)
 assert.equal(calls.length,1)
 assert.equal(calls[0].account,acct)
 assert.ok(imgs>0)
 await p.locator('#day-tag-3').click()
 assert.match(await p.locator('#rows').innerText(),/雲の旅/)
 await p.locator('#day-tag-1').click()
 assert.match(await p.locator('#rows').innerText(),/雲の旅/)
 await p.locator('#rows .circle-refresh').first().evaluate(b=>b.click())
 await p.waitForTimeout(4500)
 assert.equal(calls.at(-1).action,'artwork')
 assert.equal(calls.at(-1).manual,true)
 assert.equal(await p.locator('[data-action=trial-auto]').count(),0)
 await go();await p.waitForTimeout(600)
 await act('monitor').click()
 await act('poll-now').click()
 await p.waitForTimeout(4500)
 assert.equal(calls.at(-1).action,'watch')
 assert.deepEqual(calls.at(-1).items,[{name:'雲の旅',kind:'single'}])
 const beforeClose=calls.length
 await p.clock.setFixedTime(new Date('2026-12-29T07:00Z'))
 await act('poll-now').click()
 await p.getByText('这些摊位已闭场，现场跟踪已停止。',{exact:true}).first().waitFor()
 assert.equal(calls.length,beforeClose)
 await p.clock.setFixedTime(new Date('2026-12-29T02:00Z'))
 await go();await p.waitForTimeout(600)
 assert.ok(await p.locator("#rows img").count()>=2);assert.match(await p.locator('#rows').innerText(),/售罄|完售|售完|切货/)
 await act('circle-open').click()
 await act('x-import').click()
 await p.locator('dialog [name=method]').selectOption('ai')
 await p.locator('dialog [name=description]').fill('雲の旅 500円')
 await submit()
 await p.locator('form[data-form=x-confirm]').waitFor()
 assert.equal(calls.at(-1).action,'items')
 assert.equal(calls.at(-1).description,'雲の旅 500円')
 await go()
 await act('x-discover').click()
 await p.locator('dialog [name=post]').fill('https://x.com/'+acct+'/status/552221')
 await submit()
 await p.locator('form[data-form=x-discover-confirm]').waitFor()
 assert.equal(calls.at(-1).source,post)
 await go()
 await act('x-discover').click()
 await p.locator('dialog [name=post]').fill('@limited')
 await submit()
 await p.waitForTimeout(400)

 assert.match(await p.locator('dialog .form-error').innerText(),/10/)
 const total=calls.length
 await p.locator('dialog [name=post]').fill('@demo_illustrator')
 await p.locator('[data-form=example-save]').waitFor()
 assert.equal(total,calls.length)
 await p.goto(origin+'?event=C108&lang=ja')
 await act('x-discover').click()
 await p.locator('dialog [name=account]').fill('@'+acct)
 await submit()
 await p.locator('form[data-form=x-discover-confirm]').waitFor()
 assert.equal(calls.at(-1).event,'C108')
 const beforeGuide=calls.length
 await p.addInitScript(()=>{Date.now=()=>Date.parse('2026-12-29T02:00Z')})
 await go()
 await p.locator('[data-action=nav][data-id=route]:visible').click()
 await p.locator('#day-tag-1').click()
 await p.locator('[data-path=toggle]').click()
 await p.locator('[data-path-select=start]').selectOption('东1')
 await p.locator('[data-path-select=end]').selectOption('西2')
 assert.equal(await p.locator('[data-path=auto]').count(),0)
 assert.equal(calls.length,beforeGuide)
 await p.locator('[data-path=refresh]').click()
 await p.locator('.guide-alerts a').waitFor()
 assert.equal(await p.locator('.guide-steps').count(),0)
 assert.deepEqual(calls.at(-1),{action:'passages',day:1,event:'C109'})
 // A daily cap must not suggest retrying in 15 minutes or send more requests on reload.
 const plannerKey=await p.evaluate(()=>{
   const key=Object.keys(localStorage).find(k=>k.startsWith('comitomo-try-v1')&&JSON.parse(localStorage[k])?.local?.circles?.some(c=>c.x==='alice_sample'))
   if(!key)throw Error('Missing sample planner')
   const data=JSON.parse(localStorage[key])
   data.local.circles=[{id:'qa_cap',name:'Sample',x:'limited',products:[],day:1,hall:'东1',booth:'ア-14a'}]
   localStorage[key]=JSON.stringify(data)
   return key
 })
 await go()
 await act('batch-open').click()
 await p.locator('[data-artwork-progress]').filter({hasText:'可再次查询'}).waitFor()
 const pending=await p.evaluate(key=>JSON.parse(localStorage[key]).local,plannerKey)
 assert.equal(pending.mediaRetryAt,Date.parse('2026-12-29T15:00Z'))
 assert.deepEqual(pending.mediaBatch.ids,['qa_cap'])
 const capped=calls.length
 await go()
 await act('batch-open').click()
 assert.equal(calls.length,capped)
 assert.deepEqual(errors,[])
 console.log(engine.name(),'OK')
 }finally{await browser.close()}
}
}finally{s.close()}
