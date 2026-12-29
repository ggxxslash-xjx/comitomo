// Only the Pages profile has a browser-session service. Group data never goes to it.
const liveEndpoint=new URL('live',cloudEndpoint).href
const liveActions=new Set(['batch-open','batch-recover','refresh-menu','retry-menu','media-retry','media-online','monitor','personal-booth'])
const trialService={
 enabled:()=>['C108','C109'].includes(EVENT),
 supports:action=>liveEdition()&&liveActions.has(action),
 real:c=>!!c&&!isDemoCircle(c)&&c.id!==demoId&&handle(c.x)!==example.handle,
 async pace(){
   const delay=lastLive+4250-Date.now()
   if(delay>0)await new Promise(resolve=>setTimeout(resolve,delay))
 },
 async largePhoto(url,options){
   const r=await fetch(xPhotoSize(url,'large'),{...options,redirect:'error',signal:AbortSignal.timeout(24000)})
   if(!r.ok||Number(r.headers.get('Content-Length'))>20000000||!/^image\/(png|jpe?g|webp)$/.test(r.headers.get('Content-Type')))throw Error()
   const file=await r.blob()
   if(!file.size||file.size>20000000)throw Error()
   return file
 },
 events(){
   const known=local.circles.filter(c=>c.liveStock?.account&&c.liveStock.account===handle(c.x)&&c.day===c.liveStock.day)
   return {...snapshot?.watches,...Object.fromEntries(known.map(c=>[c.id,c.liveStock.events]))}
 },
 itemOptions(c){
   return select(tr('Import method'),'method',option('local',tr('Import one item per line on this device'),'local')+
     option('ai',tr('Trial analyze'),'local')+(handle(c.x)?option('account',tr('Find @')+c.x+tr("'s recent お品書き"),'local'):''))
 },
 async items(c,method,source,description){
   const account=handle(c.x)||undefined
   if(method==='account'&&account)return liveRequest('public-catalog/discover',{account})
   if(!source&&!description)throw Error(tr('Live missing'))
   return liveRequest('items',{account,source:source||undefined,description})
 },
 status:liveStatus,request:liveRequest,preview:livePreview,watch:localWatch,
 saved(c,result){
   if(!this.real(c))return
   c.artworkCheckedAt=Date.now()
   c.mediaNextAt=Date.now()+artworkInterval
   persist()
   void cacheDiscoveryArtwork(c,c.products).then(()=>{if(local.circles.includes(c)&&!typing())render()}).catch(()=>flash(tr('Cloud down')))
 }
}
const japanDay=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10)
const nextJapanDay=()=>Date.parse(japanDay()+'T00:00:00+09:00')+86400000
let trialQuota={},lastLive=0
function trackTrialQuota(data){
 if(data.error==='full'||data.error==='limit'||Number.isInteger(data.remaining)){
   trialQuota={day:japanDay(),left:data.error?0:data.remaining,full:data.error==='full'}
   const status=root.querySelector('[data-artwork-progress]')
   if(status&&!artworkBatch)updateBatchIndicator()
 }
}
function liveStatus(){
 const left=trialQuota.day===japanDay()?trialQuota.left:undefined
 if(left===0)return tr(trialQuota.full?'Cloud paused':'Personal paused')
 return [Number.isInteger(left)&&tr('Cloud remaining',{count:left}),tr('Live quota'),tr('Live privacy')].filter(Boolean).join(' · ')
}
const liveRoutes={'personal/passages':'passages',items:'items','personal/artwork':'artwork','personal/placement':'placement','public-catalog/discover':'discover','public-catalog/find-cover':'cover','watch':'watch','import':'import'}
async function liveRequest(path,data){
 const action=liveRoutes[path]
 if(!Object.hasOwn(liveRoutes,path)||!liveEdition())throw Error(tr('Trial import help'))
 if(data.account===example.handle||data.circleName===example.name)throw Error(tr('Fictional only'))
 if(!navigator.onLine)throw Error(tr('Offline'))
 if(trialQuota.day===japanDay()&&trialQuota.left===0)throw Object.assign(Error(liveStatus()),{code:429,data:{retryAt:nextJapanDay()}})
 lastLive=Date.now()
 let response,payload
 try{
   response=await fetch(liveEndpoint,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',
     signal:AbortSignal.timeout(85000),headers:{...trialHeaders(),'Content-Type':'application/json','X-Comitomo':'live-v1','X-Operation':crypto.randomUUID()},
     body:JSON.stringify({...data,event:EVENT,action})})
   payload=await response.json()
 }catch{throw Object.assign(Error(tr('Live unavailable')),{code:503})}
 trackTrialQuota(payload)
 if(!response.ok||!payload.result){
   if(payload.error==='menu_event')throw Object.assign(Error(tr(matchMessages.imageConflict)),{code:400,data:{reviewSource:postUrl(payload.reviewSource),reviewMenu:payload.reviewMenu}})
   const key=payload.error==='limit'?'Personal paused':payload.error==='full'?'Cloud paused':payload.error==='wait'?'Cloud wait':'Live unavailable'
   const daily=payload.error==='limit'||payload.error==='full'
   throw Object.assign(Error(tr(key)),{code:daily?429:response.status,data:daily?{retryAt:nextJapanDay()}:undefined})
 }
 const r=payload.result
 if(r.partial==='full')r.retryAt=nextJapanDay()
 if(r.partial)r.searchError=tr(r.partial==='full'?'Cloud paused':'Live unavailable')
 if(action==='cover'){
   if(!r.cover)throw Error(tr('Live missing'))
   return {...r,source:r.coverSource||r.source}
 }
 if(action==='import'||action==='discover'){
   if(r.circle){
     if(!r.circle.name)r.circle.name='@'+data.account
     return r
   }
   const place=r.placementConflict?{}:r.placement||r.menuPlacement||{}
   r.circle={name:r.circleName||'@'+data.account,artist:r.artist,cover:canUseCover(place,r)?r.cover:undefined,...place}
   r.items||=[]
   if(!r.placement)delete r.placementSource
   if(!r.menuArt&&!r.cover&&!place.day&&!corporateHall(place.booth,EVENT)&&!r.artist)throw Error(tr('Live missing'))
 }
 return r
}
async function livePreview(account,source,context){
 const result=await liveRequest('import',{account,...(source?{source}:{})})
 if(!dialog.open||currentModal!==context)return
 if(source)result.postOnly=true
 const note=result.searchError||trialConflict(result.circle)||(result.placementConflict?tr('X has conflicting booth announcements. Check the posts.'):tr('Live review'))
 discoveryPreview(account,result,null,note)
}
async function localWatch(force){
 const scope=local
 if(!scope||watchBusy||backupRestoring||!navigator.onLine)return
 const active=()=>local===scope&&!backupRestoring&&(force||ui.monitor&&ui.mode==='day'&&document.visibilityState==='visible')
 if(!active()||!force&&trialQuota.day===japanDay()&&trialQuota.left===0)return
 const selected=scope.circles.filter(c=>trialService.real(c)&&c.day===ui.day&&handle(c.x))
 const circles=selected.filter(c=>!visitEnded(c,EVENT))
 if(selected.length&&!circles.length){if(force)flash(tr('Stock checks have ended for these booths.'));return}
 if(!circles.length){if(force)flash(tr('Live empty'));return}
 watchBusy=true
 try{
   let done=false
   for(const c of circles.sort((a,b)=>(watchNext.get(a.id)||0)-(watchNext.get(b.id)||0))){
     if(!active())break
     if(!force&&(watchNext.get(c.id)||0)>Date.now())continue
     const account=handle(c.x),day=c.day
     const items=c.products.filter(p=>!p.privateHistory&&postUrl(p.source)).slice(0,50).map(({name,kind})=>({name,kind:kind==='set'?'set':'single'}))
     const previous=c.liveStock?.account===account&&c.liveStock.day===day?c.liveStock:{}
     await trialService.pace()
     if(!active()||!scope.circles.includes(c)||account!==handle(c.x)||day!==ui.day||day!==c.day)break
     if(visitEnded(c,EVENT))continue
     const data=await liveRequest('watch',{account,day,items,initial:force,cursor:previous.cursor})
     if(!active()||!scope.circles.includes(c)||account!==handle(c.x)||c.day!==day)break
     watchNext.set(c.id,Date.now()+120000)
     done=true
     const events=[...data.events,...(previous.events||[])].sort((a,b)=>b.at-a.at).slice(0,80)
     c.liveStock={account,day,cursor:data.cursor||previous.cursor,events}
     // Reuse stock precedence without marking anything shared in the saved planner.
     const observed=observedStock({...c,shared:true,products:c.products.map(p=>({...p,shared:true}))},events)
     observed.products.forEach((p,i)=>{
       if(p.stockAt>(c.products[i].stockAt||0))Object.assign(c.products[i],{stock:p.stock,stockAt:p.stockAt,limit:p.limit,stockSource:p.stockSource})
     })
     for(const e of data.events){
       const key=[c.id,e.source,e.type||e.kind,e.name,e.stock].join(':')
       if(scope.notices.some(n=>n.id===key))continue
       const n={...e,id:key,circleId:c.id,title:c.name,item:e.name,day}
       scope.notices.unshift(n)
       if(Date.now()-e.at<900000){
         flash(c.name+' · '+noticeDetails(n))
         if(globalThis.Notification?.permission==='granted')navigator.serviceWorker?.ready.then(reg=>reg.showNotification(c.name,{body:noticeDetails(n),tag:key,data:{stockDay:day,event:EVENT}})).catch(()=>{})
       }
     }
     scope.notices=scope.notices.slice(0,150)
     persist()
     if(!force)break
   }
   if(force&&done)flash(tr('X booth and stock check complete.'))
 }catch(e){flash(e.message)}
 finally{watchBusy=false;if(local===scope&&!typing())render()}
}
