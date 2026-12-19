// Some in-app browsers present a normal Safari/Chrome user agent.
// Always show the warning. Only the expanded instructions depend on detection.
function browserNotice(){
 const ua=navigator.userAgent
 const embedded=!standalone && (/Twitter(?:Android|iPhone|iPad)?\b|\bX\/(?:iOS|Android|\d)|; wv\)/i.test(ua) ||
   /iPhone|iPad|iPod/.test(ua) && /AppleWebKit/.test(ua) && !/Safari\//.test(ua))
 return '<aside class="browser-notice'+(embedded?' embedded':'')+'">'+
   '<strong>'+esc(tr('Open in Safari or Chrome before you start'))+'</strong>'+
   '<p>'+esc(tr('X in-app browser storage warning'))+'</p>'+
   '<details'+(embedded?' open':'')+'><summary>'+esc(tr('Opening externally and backing up'))+'</summary>'+
   '<p>'+esc(tr('How to open the trial externally'))+'</p>'+
   '<p>'+esc(tr('When to back up local trial data'))+'</p>'+
   '<div class="actions">'+button(tr('Copy link'),'copy-trial')+button(tr('ZIP backup'),'backup-open',{icon:'clip'})+'</div>'+
   '</details></aside>'
}
async function copyTrialLink(){
 // Carry over the selected edition and language only, never invite or tracking parameters.
 const dest=new URL(editionPath(EVENT),location.origin)
 const flow=params.get('import')
 if(['post','menu'].includes(flow))dest.searchParams.set('import',flow)
 const url=dest.href
 try{
   await navigator.clipboard.writeText(url)
   flash(tr('Paste the link into Safari or Chrome.'))
 }catch{
   modal(tr('Copy link'),'<p>'+esc(tr('How to open the trial externally'))+'</p>'+
     '<input readonly aria-label="'+esc(tr('Copy link'))+'" value="'+esc(url)+'" data-trial-link>')
   dialog.querySelector('[data-trial-link]').select()
 }
}
function demoOnly(){
 const onlySample=c=>isDemoCircle(c)&&c.products.every(p=>p.id===c.id+'-item'||p.id===c.id+'-print')
 if(!local.circles.length||!local.circles.every(onlySample))return false
 return Object.keys(editions).every(event=>{
   if(event===EVENT)return true
   const saved=read(profileEditionKey(event,viewer))
   return !saved||saved.local?.circles?.every(onlySample)
 })
}
function demoNotice(){
 const sample=hasDemoData(local)
 const guide=sample&&EVENT==='C109'&&ui.tab==='circles'&&ui.mode==='prep'&&demoOnly()
 const side=sample?button(tr('Remove trial samples'),'demo-clear',{class:'link'}):button(tr('Load sample group'),'demo-circles',{class:'link'})
 const help=guide?'<div class="trial-guide" id="first-import"><b>'+esc(tr('Start here'))+'</b><span>'+esc(tr('First import warning'))+'</span></div>':''
 const add=button(tr('Import from X'),'try-post',{class:'primary'+(guide?' trial-start':''),icon:'x'})
 return '<section class="try-panel"><div>'+'<strong>'+esc(tr('Trial title'))+'</strong> '+pill(tr('Unofficial trial'),'blue')+
 (sample?'<p>'+esc(tr('Sample group preview'))+'</p>':'')+'</div>'+browserNotice()+
 '<div class="trial-entry">'+help+'<div class="actions">'+(EVENT==='C109'?(guide?add.replace('<button ','<button aria-describedby="first-import" '):add)+button(tr('Scan a menu'),'try-local',{icon:'plus'}):add)+side+'</div></div></section>'
}
const photos=example.files.map(({name})=>new URL('./fixture/'+name,import.meta.url).href)
const demoId='demo-c109-example'
const exampleTag=()=>'<strong class="example-tag">'+esc(tr('Fictional only'))+'</strong>'
const exampleEnabled=()=>EVENT===example.event
const exampleAccount='@'+example.handle
const exampleLabel=c=>c.id===demoId?exampleTag():''
const editedHandle=(c,value)=>c?.id===demoId&&value===exampleAccount?example.handle:circleAccount(value)
const settingsLink=()=>''
const importXButton=()=>button(tr('Import from X'),'x-discover',{class:'primary',icon:'x'})
const scanButton=()=>(EVENT==='C109'?button(tr('Scan a menu'),'try-local',{icon:'plus'}):'')+
 (local.circles.some(trialService.real)?button(tr(batchTitle),'batch-open',{icon:'search'})+
 button(tr(trialService.auto()?'Auto off':'Auto on'),'trial-auto')+(editionEnded(EVENT)?'':button(tr('Manage X sync'),'monitor',{icon:'x'})):'')
function sampleMenuReview(){
 const image=(idx,name,css)=>zoomButton(localImage(photos[idx],name),name,css)
 const items=example.items.map((p,i)=>'<li>'+image(i+2,p.name,'example-thumb')+'<b>'+esc(p.name)+'</b><strong>'+yen(p.price)+'</strong></li>').join('')
 const d=example
 const summary='<section class="example-card">'+exampleTag()+'<small>'+esc(tr('Fictional booth'))+'</small>'+
   '<div class="example-identity">'+image(1,d.name,'example-thumb')+'<div><b>'+esc(d.name)+'</b><span>'+esc(d.artist)+' · '+exampleAccount+'</span>'+
   '<strong>'+esc(DAYS[d.day-1])+'　'+esc(zoneLabel(hallName(d.hall)))+' '+esc(d.booth)+'</strong></div>'+image(0,tr('Scan a menu'),'example-thumb')+'</div>'+
   '<ul>'+items+'</ul></section>'
 const existing=local.circles.some(c=>c.id===demoId)
 modal(tr('Review circle and menu'),form('example-save',summary+(existing?'':cleanupPreview()),tr(existing?'Show saved example':'Save on this device')),{trial:true,example:true})
}
async function digestMatches(file,ref){
 if(file?.size!==ref.size)return false
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))
 return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')===ref.sha
}
const sameSheet=file=>exampleEnabled() && digestMatches(file,example.files[0])
async function loadExamplePhotos(){
 return Promise.all(photos.map(async(url,i)=>{
   const response=await fetch(url,{credentials:'omit',mode:'same-origin',redirect:'error'})
   const blob=await response.blob()
   if(!response.ok||!await digestMatches(blob,example.files[i]))throw Error(tr('Missing example'))
   return blob
 }))
}
async function saveExample(ctx){
 if(!exampleEnabled()||!ctx.example||ctx!==currentModal||ctx.saving)return
 ctx.saving=true
 try{
   const previous=local.circles.find(c=>c.id===demoId)
   if(!previous){
     const circle={id:demoId,name:example.name,artist:example.artist,x:example.handle,day:example.day,
       hall:hallName(example.hall),booth:boothName(example.booth),localMenuCount:1,priority:'want',shared:false,
       memo:'',catalog:'',products:example.items.map((p,i)=>({id:demoId+'-'+i,name:p.name,price:p.price,
         kind:i===0?'set':'single',bought:0,qty:0,stock:'unknown'}))}
     if(trialConflict(circle))throw Error(trialConflict(circle))
     const images=await loadExamplePhotos()
     if(!dialog.open||ctx!==currentModal)return
     const files=new Map([['circle:'+demoId,images[1]],['menu:'+demoId,images[0]]])
     circle.products.forEach((p,i)=>files.set('product:'+p.id,images[i+2]))
     await savePlannerChanges(viewer,{files,clearSamples:true,editActive:doc=>{
       if(doc.local.circles.some(c=>c.id===demoId))throw Error(tr('Your list changed. Please try again.'))
       doc.local.circles.push(circle)
       doc.day=circle.day
       doc.allCircles=false
     }})
   }
   Object.assign(ui,{day:previous?.day||example.day,mode:'prep',tab:'circles',allCircles:false,q:'',visibility:'all',stock:'all',priority:'all'})
   dialog.close();render();flash(tr('Fictional only'))
   requestAnimationFrame(()=>document.querySelector('[data-action="circle-open"][data-id="'+demoId+'"]')?.closest('.circle-entry')?.scrollIntoView({block:'center'}))
 }finally{ctx.saving=false}
}

function trialPanel(){
 if(!exampleEnabled())return xDiscoveryForm()
 modal(tr('Import from X'),form('try-paste',cleanupPreview()+
 '<p class="form-note">'+esc(liveStatus())+'</p>'+exampleTag()+'<p class="form-note">'+esc(tr('Example account hint'))+'</p>'+
 textArea(tr('Example or post'),'post','','required autocapitalize="none" spellcheck="false" maxlength="12000" rows="3" placeholder="@demo_illustrator"')+
 '<p role="status" class="try-progress" hidden></p>',tr('Check import'))+button(tr('Use image or enter manually'),'try-local'),{trial:true})
 const entry=dialog.querySelector('[name=post]')
 let timer
 entry.oninput=()=>{
   clearTimeout(timer)
   entry.form.querySelector('.form-error').hidden=true
   if(entry.value===exampleAccount)timer=setTimeout(()=>{
     if(dialog.open&&entry.isConnected&&entry.value===exampleAccount)sampleMenuReview()
   },450)
 }
 entry.focus()
}
async function parsePasted(text,context){
 if(exampleEnabled() && text===exampleAccount)return sampleMenuReview()
 const link=postUrl(text)
 const artist=link?handle(text.match(/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/(\w{1,15})\/status\//i)?.[1]):handle(text)
 if(artist&& !/\s/.test(text)&&(!text.includes('/')||link||/^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/\w{1,15}\/?(?:[?#].*)?$/i.test(text)))return trialService.preview(artist,link,context)
 if(/^@\S+$/.test(text))throw Error(tr('Enter a valid X handle or profile URL.'))
 const parsed=parseCircleText(text)
 if(!parsed.day&&!parsed.hall&&!parsed.booth&&!parsed.items.length){
   const status=dialog.querySelector('.try-progress')
   status.hidden=false
   status.textContent=tr('No details found')
   return
 }
 if(parsed.day && parsed.booth && parsed.hall)parsed.name=announcedCircleName(text,{...parsed,hall:hallName(parsed.hall)})
 tryReview(parsed)
}
function trialConflict(draft){
 if(!draft.day||!draft.hall||!draft.booth)return ''
 const hit=locateBooth(draft,EVENT)||locateBooth({...draft,hall:''},EVENT)
 if(hit&&!(hit.hall===draft.hall||hit.hall.startsWith(draft.hall)))return tr('Map conflict',{hall:zoneLabel(hit.hall)})
 return ''
}

function scanPanel(){
 const label=key=>esc(tr(key))
 return '<details class="try-ocr cloud"><summary>'+label('Cloud scan')+'</summary>'+
 '<p>'+label('Cloud policy')+' <strong data-remaining></strong></p>'+
 '<label>'+label('Cloud image')+'<input name="cloudFile" type="file" accept="image/png,image/jpeg,image/webp"></label>'+
 check(label('Match creator'),'matchArtist',true)+'<p class="form-note">'+label('Match privacy')+'</p>'+
 '<button class="btn primary" type="button" data-scan disabled>'+label('Cloud send')+'</button>'+
 '<p role="status" data-scan-status></p><div data-artist-result></div><div class="crop-list"></div></details>'
}
function reviewArtist(node,match){
 const f=node.elements,section=node.querySelector('[data-artist-result]')
 section.replaceChildren()
 if(!match)return
 const label=document.createElement('p')
 section.append(label)
 label.textContent=tr(({none:'Artist missing',matched:'Artist found',review:'Choose artist'})[match.state]||'Artist unavailable')
 function apply(candidate,manual){
   const fields={x:'@'+candidate.handle,artist:candidate.artist,name:candidate.name,day:candidate.day,hall:hallName(candidate.hall),booth:candidate.booth}
   const differs=Object.entries(fields).some(([k,v])=>{
     const a=f[k].value.trim()
     if(!a||a==='0'||!v)return false
     if(k==='x')return circleAccount(a)!==candidate.handle
     if(k==='booth')return boothName(a)!==boothName(v)
     if(k==='hall')return !a.startsWith(v)&&!v.startsWith(a)
     return norm(a).toLowerCase()!==norm(String(v)).toLowerCase()
   })
   if(differs){
     label.textContent=tr('Data differs')
     return false
   }
   for(const [k,v] of Object.entries(fields))if(v&&(!f[k].value.trim()||f[k].value==='0'))f[k].value=v
   f.x.dispatchEvent(new Event('input',{bubbles:true}))
   if(manual)label.textContent=tr('Artist found')
   return true
 }
 for(const c of match.candidates){
   if(!/^[a-z0-9_]{1,15}$/i.test(c.handle))continue
   const row=document.createElement('div'),link=document.createElement('a')
   row.className='actions'
   link.target='_blank';link.rel='noopener noreferrer'
   link.href='https://x.com/'+c.handle
   link.textContent=[c.artist,'@'+c.handle,c.hall,c.booth,'↗'].filter(Boolean).join(' ')
   row.append(link)
   if(match.state!=='matched'||!apply(c,false)){
     const btn=document.createElement('button')
     btn.type='button';btn.className='btn small';btn.textContent=tr('Use profile')
     btn.onclick=()=>{if(apply(c,true))section.replaceChildren(label,row)}
     row.append(btn)
   }
   section.append(row)
 }
}

function trialHeaders(){
 const key='comitomo-try:scan-id'
 let id=localStorage.getItem(key)
 if(!/^[0-9a-f]{64}$/.test(id||'')){
   id=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('')
   localStorage.setItem(key,id)
 }
 return {Authorization:'Bearer '+id}
}
async function cloudRequest(blob,matchArtist=false){
 const headers=trialHeaders()
 if(blob)Object.assign(headers,{'Content-Type':'image/jpeg','X-Operation':crypto.randomUUID(),'X-Comitomo':matchArtist?'menu-artist-v1':'menu-v1'})
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),blob?82000:9000)
 try{
   const r=await fetch(cloudEndpoint,{method:blob?'POST':'GET',body:blob?await blob.arrayBuffer():undefined,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:abort.signal,headers})
   const data=await r.json()
   if(!r.ok&&!data.error)throw Error()
   trackTrialQuota(data)
   return data
 }finally{clearTimeout(timer)}
}
function bindScan(node,ctx){
 const f=node.elements,panel=node.querySelector('.cloud'),send=panel.querySelector('[data-scan]')
 const status=panel.querySelector('[data-scan-status]'),counter=panel.querySelector('[data-remaining]')
 const active=()=>dialog.open&&node.isConnected&&currentModal===ctx
 let running=false,blocked=false,checking=false
 function sync(){send.disabled=running||blocked||checking||!f.cloudFile.files.length}
 function report(data){
   if(Number.isInteger(data.remaining))counter.textContent=tr('Cloud remaining',{count:data.remaining})
   blocked=data.remaining===0||['full','limit'].includes(data.error)
   if(data.error||data.remaining===0)status.textContent=tr(data.error==='limit'||data.remaining===0?'Personal paused':blocked?'Cloud paused':({wait:'Cloud wait',none:'Cloud none',invalid:'Invalid menu image'})[data.error]||'Cloud down')
 }
 f.cloudFile.onchange=()=>{sync()}
 f.matchArtist.onchange=()=>{sync()}
 panel.ontoggle=async()=>{
   if(!panel.open||running||checking)return
   checking=true;sync()
   try{const data=await cloudRequest();if(active())report(data)}
   catch{status.textContent=tr('Cloud down')}
   finally{checking=false;sync()}
 }
 send.onclick=async()=>{
   const file=f.cloudFile.files[0]
   if(!file||running||blocked||checking||!active()||f.sheet.disabled)return
   if(file.size>10485760||!/^image\/(png|jpeg|webp)$/.test(file.type)){status.textContent=tr('Invalid menu image');return}
   running=true;busy(node,true);f.sheet.disabled=f.cloudFile.disabled=f.matchArtist.disabled=true
   status.textContent=tr('Reading image')
   if(f.exampleSheet)f.exampleSheet.disabled=true
   let src,posted=false
   try{
     if(await sameSheet(file)){
       if(active())sampleMenuReview()
       return
     }
     src=await openArtwork(file)
     const upload=await src.crop(null,1536,0.86)
     if(upload.size>1600*1024)throw Error()
     if(!active())return
     posted=true
     const data=await cloudRequest(upload,f.matchArtist.checked)
     if(!active())return
     report(data)
     if(data.error)return
     const r=data.result, sheet=await src.crop(null,4096,0.95)
     const crops=[]
     for(const it of r.items){
       if(!active())return
       const parsed=localItems(it.name+(it.price==null?'':' '+it.price+'円'))[0]
       const crop=it.box.length===4?await src.product(it.box):null
       crops.push({it,parsed,crop})
     }
     if(!active())return
     let conflict=false
     for(const [k,v] of Object.entries({name:r.name,artist:r.artist,day:r.day,hall:hallName(r.hall),booth:r.booth})){
       if(!v)continue
       if(!f[k].value||f[k].value==='0')f[k].value=v
       else if(f[k].value!==String(v))conflict=true
     }
     reviewArtist(node,r.match)
     const list=new Set(f.items.value.split('\n').filter(Boolean)),previous=localItems(f.items.value)
     const target=panel.querySelector('.crop-list')
     const accepted=[]
     for(const {it,parsed,crop} of crops){
       const line=it.name+(it.price==null?'':' '+it.price+'円')
       const row=document.createElement('div')
       if(crop){
         const thumb=new Image()
         thumb.onload=thumb.onerror=()=>URL.revokeObjectURL(thumb.src)
         thumb.src=URL.createObjectURL(crop);thumb.alt='';row.append(thumb)
       }
       row.append(document.createTextNode(line));target.append(row)
       if(!parsed||previous.some(p=>p.name===parsed.name&&p.price!==parsed.price)){conflict=true;continue}
       list.add(line)
       if(crop&&crops.filter(x=>x.parsed?.name===parsed.name&&x.parsed.price===parsed.price).length===1)accepted.push({...parsed,crop})
     }
     ;(ctx.sheets??=[]).push({sheet,accepted})
     f.items.value=[...list].join('\n')
     f.booth.dispatchEvent(new Event('input',{bubbles:true}))
     f.cloudFile.value=''
     status.textContent=tr('Scan count',{count:r.items.length})+' '+tr('Cloud review')+(conflict?' '+tr('Data differs'):'')
   }catch{status.textContent=tr(posted?'Cloud down':'Invalid menu image')}
   finally{
     src?.close();running=false;busy(node,false)
     if(f.exampleSheet)f.exampleSheet.disabled=false
     f.sheet.disabled=f.cloudFile.disabled=f.matchArtist.disabled=sync()
   }
 }
}
function keepScans(ctx,circle,items,files){
 if(!ctx.sheets?.length||circle.shared)return
 for(const {sheet,accepted} of ctx.sheets){
   const type=['menu',...Array.from({length:7},(_,i)=>'menu_local'+(i+2))].find(t=>!localArtwork(t,circle.id)&&!files.has(t+':'+circle.id))
   if(type&&!circle.menuArt?.url){files.set(type+':'+circle.id,sheet);circle.localMenuCount=type==='menu'?1:Number(type.slice(10))}
   for(const it of accepted){
     const same=p=>p.name===it.name&&p.price===it.price
     const matches=circle.products.filter(p=>!p.privateHistory&&!p.shared&&same(p))
     if(matches.length!==1||items.filter(same).length!==1)continue
     const id=matches[0].id
     if(!localArtwork('product',id)&&!files.has('product:'+id))files.set('product:'+id,it.crop)
   }
 }
}

function tryReview(result={}){
 const box=result.booth||''
 const intro=exampleEnabled()&&!result.items?'<section class="example-file">'+exampleTag()+
   '<div class="example-source"><img alt="" src="'+esc(photos[0])+'"><div><b>'+esc(tr('Fictional booth'))+'</b>'+
   '<button type="button" class="btn primary" data-example-load>'+esc(tr('Load menu example'))+'</button>'+
   '<a class="link" href="'+esc(photos[0])+'" download="menu.png">'+esc(tr('Download menu example'))+' ↓</a></div></div>'+
   '<label>'+esc(tr('Example menu'))+'<input name="exampleSheet" type="file" accept="image/png"></label><small role="status"></small></section>':''
 const rows=(result.items||[]).map(it=>it.name+' '+it.price+'円').join('\n')
 modal(tr('Review circle and menu'),form('try-save',intro+
 '<p class="form-note">'+esc(tr('Check fields'))+'</p>'+
 input(tr('Circle name'),'name',result.name||'','required maxlength="160"')+
 '<div class="fields">'+input(tr('Lead creator (pen name)'),'artist',result.artist||'','maxlength="160"')+
 '<div class="circle-account"><div><label for="trial-x">'+esc(tr("Circle's X account"))+'</label><a hidden target="_blank" rel="noopener noreferrer">'+esc(tr('Open X'))+'</a></div>'+
 '<input id="trial-x" name="x" placeholder="@handle" value="'+esc(result.handle?'@'+result.handle:'')+'" maxlength="110" autocapitalize="none" spellcheck="false"></div></div>'+
 '<div class="fields triple">'+select(tr('Date'),'day',option(0,tr('Unconfirmed'),result.day||0)+DAYS.map((d,i)=>option(i+1,d,result.day)).join(''))+select(tr('Hall'),'hall',hallOptions(hallName(result.hall)))+input(tr('Booth'),'booth',box,'maxlength="16" placeholder="ア-14a"')+'</div>'+
 '<p data-venue role="status" hidden></p><section class="try-ocr"><label>'+esc(tr('Local scan'))+'<input type="file" name="sheet" accept="image/png,image/jpeg,image/webp"></label>'+
 '<p class="form-note">'+esc(tr('Image processing'))+'</p>'+
 '<p role="status" class="try-progress" hidden></p><details hidden class="try-raw"><summary>'+esc(tr('Scanned text'))+'</summary><pre></pre></details></section>'+
 scanPanel()+
 textArea(tr('Menu rows'),'items',rows,'rows="5" maxlength="6000" placeholder="新刊セット 1500円&#10;新刊のみ 700円"')+
 '<p class="form-note">'+esc(tr('Choose quantities later'))+'</p>'+
 cleanupPreview(),tr('Save on this device')),{result,trial:true})
 const file=dialog.querySelector('[name=sheet]')
 const warn=dialog.querySelector('[data-venue]')
 const update=()=>{
   const f=file.form.elements
   const x=circleAccount(f.x.value),link=file.form.querySelector('.circle-account a')
   link.hidden=!x
   if(x)link.href='https://x.com/'+x
   else link.removeAttribute('href')
   warn.textContent=trialConflict({day:Number(f.day.value),hall:f.hall.value,booth:boothName(f.booth.value)})
   warn.hidden=!warn.textContent
 }
 file.form.oninput=update
 update()
 const picker=file.form.elements.exampleSheet
 if(picker)file.form.querySelector('[data-example-load]').onclick=()=>sampleMenuReview()
 if(picker)picker.onchange=async()=>{
   const src=picker.files[0]
   if(!src)return
   picker.disabled=true
   try{
     const ok=await sameSheet(src)
     if(dialog.open&&picker.isConnected){
       if(ok)return sampleMenuReview()
       picker.closest('section').querySelector('small').textContent=tr('Wrong sample')
     }
   }finally{picker.value='';picker.disabled=false}
 }
 file.onchange=()=>readSheet(file)
 bindScan(file.form,currentModal)


}
let ocrReady
async function readSheet(inputFile){
 const files=[...inputFile.files],node=inputFile.form
 if(!files.length||inputFile.disabled)return
 const status=node.querySelector('.try-progress'),panel=node.querySelector('.try-raw'),f=node.elements
 const active=()=>dialog.open&&node.isConnected
 status.hidden=false
 inputFile.disabled=true;busy(node,true)
 let worker,timer,failed=0,count=0,conflict=false
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error()),75000)})
 try{
   if(files.length===1&&await sameSheet(files[0])){
     if(active())sampleMenuReview()
     return
   }
   if(!active())return
   status.textContent=tr('Preparing reader')
   ocrReady ||=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=appBase+'ocr/tesseract.min.js';s.onload=resolve;s.onerror=()=>{ocrReady=null;reject(Error())};document.head.append(s)})
   await Promise.race([ocrReady,deadline])
   if(!active())return
   const base=location.origin+appBase+'ocr/'
   const ready=Tesseract.createWorker('jpn',1,{workerPath:base+'worker.min.js',workerBlobURL:false,corePath:base+'tesseract-core-lstm.wasm.js',langPath:base.slice(0,-1),errorHandler:()=>{}})
   try{worker=await Promise.race([deadline,ready])}catch{ready.then(w=>w.terminate(),()=>{});throw Error()}
   const rawText=[]
   for(const [i,src] of files.entries()){
     if(!active())return
     status.textContent=tr('Reading image')+' '+(i+1)+' / '+files.length
     let bitmap
     try{
       const file=src
       if(!active())return
       if(file.size>10485760||!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error()
       bitmap=await createImageBitmap(file)
       const scale=Math.min(1,1900/Math.max(bitmap.width,bitmap.height))
       const canvas=document.createElement('canvas')
       canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale)
       const c=canvas.getContext('2d');c.fillStyle='white';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(bitmap,0,0,canvas.width,canvas.height)
       const {data}=await Promise.race([deadline,worker.recognize(canvas)])
       if(!active())return
       const raw=data.text.trim().slice(0,9000)
       rawText.push(raw)
       const result=parseCircleText(raw.replace(/(\d)[ \t]+(?=\d)/g,'$1'))
       for(const [key,value] of Object.entries({day:result.day,hall:hallName(result.hall),booth:result.booth})){
         if(!value)continue
         if(!f[key].value||f[key].value==='0')f[key].value=value
         else if(f[key].value!==String(value))conflict=true
       }
       const list=new Set(f.items.value.split('\n').filter(Boolean))
       for(const it of result.items){
         const row=it.name+' '+it.price+'円'
         if(list.has(row))continue
         if([...list].some(x=>x.startsWith(it.name+' ')&&/^\d+円$/.test(x.slice(it.name.length+1)))){conflict=true;continue}
         list.add(row);count++
       }
       f.items.value=[...list].join('\n')
       f.booth.dispatchEvent(new Event('input',{bubbles:true}))
     }catch{failed++}
     finally{bitmap?.close()}
   }
   panel.hidden=!rawText.length;panel.querySelector('pre').textContent=rawText.join('\n')
   status.textContent=(count?tr('Scan count',{count}):tr('No prices'))+
     (conflict?tr('Data differs'):'')+
     (failed?tr('Invalid menu image'):'')
 }catch{status.textContent=tr('Reader failed')}
 finally{clearTimeout(timer);worker?.terminate();inputFile.disabled=false;busy(node,false);inputFile.value=''}
}
async function saveTrial(field,context){
 const result=context.result
 const x=circleAccount(field('x'))
 if(field('x')&&!x)throw Error(tr('Enter a valid X handle or profile URL.'))
 const draft={name:cleanName(field('name')),artist:cleanName(field('artist')),x,day:integer(field('day'),0,3),hall:hallName(field('hall')),booth:boothName(field('booth'))}
 if(!draft.name)throw Error(tr('Enter circle'))
 if(field('booth')&&!draft.booth)throw Error(tr('Booth example'))
 const clash=trialConflict(draft)
 if(clash)throw Error(clash)
 const items=localItems(field('items'))
 if(items.length>60)throw Error(tr('Menu item limit'))
 let imported
 const files=new Map()
 await savePlannerChanges(viewer,{files,clearSamples:true,editActive:doc=>{
 imported=mergeDiscoveredCircle(doc.local,draft,{account:draft.x,result:{circle:draft,items,source:result.url||''}}).circle
 keepScans(context,imported,items,files)
 doc.day=imported.day||ui.day;doc.allCircles=!imported.day
 }})
 if(imported.day)ui.day=imported.day
 Object.assign(ui,{mode:'prep',tab:'circles',allCircles:!imported.day,q:'',visibility:'all',stock:'all',priority:'all'})
 dialog.close();render();flash(tr('Trial saved',{name:imported.name}))
}
