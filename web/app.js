import {groupChat} from './group-chat.js';
import {passageGuide} from './passages.js';
// @standard imports
import {vaultName,hasSavedKeys,keyHeaders,keyStatus,lockKeys,forgetKeys,saveKeys,unlockKeys} from './provider-keys.js';
// @endstandard
import {demoGroup,demoArtwork,isDemoCircle,hasDemoData,removeDemoData} from './demo-group.js';
import {venueId} from './venue-ids.js';
import {installScreenFit,scheduleMeasurement,selectedFit,setFit} from './screen-fit.js';
import {releases} from './releases.js';
import {t as tr,locale,languages,languageTag,localizedError,matchesTranslation,rememberLanguage} from './locale.js';
import {defaultEdition,editionExists,editionInfo,editionMap,editionEnded,editions,previousEdition,editionTickets} from './events.js';
import {c108Samples,c108Artwork} from './c108-samples.js';
import {groupImages,circleInitial,dailyXMessages,clearXCreditAlert,hasCreditPause,xCreditNotice,updateArtworkAllowance,loadArtwork,clearArtwork,savedMenuTypes,localArtwork,localArtworkBlob,openArtwork,prepareArtwork,saveArtwork,saveArtworkBatch,backupArtwork,restoreBackupArtwork,catalogPage} from './artwork.js';
import {eventClock} from './day-plans.js';
import {aislePoint,aisleLifetime,activeAisles,floorDistance,floorView,locateBooth} from './venue.js';
import {venuePanel,pinPosition,pinLabel,estimateDistrict,districtMessage} from './venue-view.js';
import {accountLabel,menuPages,xPhotoSize,HALLS,corporateHalls,corporateHall,visitEnded,id,yen,integer,price,norm,titleKey,cleanName,xDisplayName,compatiblePlacement,placementSource,handle,postUrl,hallName,boothName,parseCatalog,decodeCatalog,localItems,putProducts,buildBoard,makeRoute,ledger,cashLedgerDay,settlement,person,plannedPurchases,productKey,stockState,purchaseTotals,sameCircle,sharedProduct,pendingRequests,shareRequests,splitPrivateReceipt,observedStock,stockLimit,routeRisk,purchaseTaskKey,sharedReceipts,circlePriorities,circlePriority,priorityRank,ticketTypes,entryTickets,entryTicket,activeEntryTickets,sameCircleIdentity,inheritedEdition,inheritCircles,mergeCatalogCircles} from './core.js';
import {createOutings,outingNoticeText} from './outings.js';
import {backupGroup,hasEntryPlan,backupArtworkKeys,exportBackup,importBackup,mergeBackup} from './backup.js';
import {downloadFile} from './day-export.js';
import {profileEditionKey,moveLegacyEditions} from './profile-storage.js';
import {shortageReasons,proportionalPurchase,receiptLots,packReceiptLots} from './core.js';
import {SUPPORT_ZONES,zoneLabel,gpsZone,nearbyMembers} from './support.js';

// @standard capabilities
const trialService=null;
const localDemo = document.documentElement.hasAttribute('data-local-demo');
const loopbackPage = !localDemo && window.isSecureContext && window.top===window &&
  ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const keySetupEnabled = () => loopbackPage && can.localProviderSetup && viewer?.local;
const hasUnlockedProviders=()=>Object.values(keyStatus()).some(Boolean);
const providerHeaders=(path,data)=>keySetupEnabled()?keyHeaders(path,data):{};
const providerAvailable = key => can[key] || (keySetupEnabled() && keyStatus()[key]);
// @endstandard
const appBase = new URL('./', import.meta.url).pathname;
const demoTitle = 'Local demo';
const demoHelp = 'Try circle lists, manual purchases, routes and ZIP backups on this device.';
// @standard help
const providerConfigError='An OpenAI API key has not been configured.';
const providerCopy={
  "savedPost": "Uses the saved public post and may count toward your quota. Keep this window open.",
  "query": "Search X by event and public account or post. Relevant public content may be analyzed online. Private lists stay on this device.",
  "setup": "Ask the administrator to set up the scan service API for online analysis.",
  "monitor": "Join a group and configure the X and scan service APIs first."
};
const demoApiHelp = 'X search, menu scans, item crops and stock updates require API access on a self-hosted server.';
// @endstandard
const demoGroupHelp = 'Group sharing and sync require a self-hosted server.';
const liveEdition=()=>trialService?.enabled() || false;
const offlineOnly=()=>localDemo && !liveEdition();
const demoOnlineActions = new Set(['batch-open','batch-recover','refresh-menu','retry-menu','media-retry','media-online','monitor','personal-booth','public-cover','create','join','resume-team','sync','support-create','support-report']);
const sampleGroupLabel = 'Explore a four-member sample group with 36 fictional circles, selected items and purchases. Changes stay on this device.';
function enterDemoGroup() {
  const sample=demoGroup(EVENT);
  const existing=new Set(local.circles.map(circle=>circle.id));
  local.circles.push(...sample.circles.filter(circle=>!existing.has(circle.id)));
  local.claims={...sample.claims,...local.claims};
  local.demoGroup=true;
  snapshot=sample.snapshot;
  memberId=snapshot.myId;
}
const demoOptOutKey='comitomo:demo-opt-out:'+appBase;
const importCleanupNotice='Importing your circles will remove the C108 and C109 demo data from this browser. Your personal data will be kept.';
const importCleanupDone='Demo data removed. Your personal data was kept.';
function containsDemoData(incoming={}) {
  return Object.keys(editions).some(event=>{
    const planner=event===EVENT?local:read(profileEditionKey(event,viewer))?.local;
    return (planner && hasDemoData(planner)) || incoming[event]?.local.circles.some(isDemoCircle);
  });
}
function cleanupPreview(incoming={}) {
  return containsDemoData(incoming)?'<p class="form-note">'+esc(tr(importCleanupNotice))+'</p>':'';
}
async function clearDemo() {
  await savePlannerChanges(viewer,{clearSamples:true});
  render();
}
function hasPlanningGroup() {
  return Boolean(token || (localDemo && local.demoGroup));
}
// @standard panel
const settingsLink=()=>keySetupEnabled() || localDemo?button(tr('API settings'),'provider-settings'):'';
const importXButton=()=>button(tr('Add from X'),'x-discover',{class:'primary',icon:'x'});
const menuImportButton=()=>button(tr('Import from menu'),'menu-image',{icon:'upload'});
const scanButton=()=>artworkUpdateButton();
const exampleLabel=()=>'';
const editedHandle=(circle,value)=>circleAccount(value);
function menuImageForm() {
  const online=!localDemo && viewer.paid!==false && providerAvailable('ai');
  modal(tr('Import from menu'),form('menu-image',
    (online?'':'<p class="form-note">'+esc(tr('Sheet manual mode'))+'</p>')+
    imageFile(tr(fullMenuLabel),'image'),
    tr(online?'Cloud send':'Review circle and menu')),{online});
  const file=dialog.querySelector('[name=image]');
  file.required=true;
  if (online) {
    file.form.querySelector('button.primary').name='scan';
    const manual=document.createElement('button');
    manual.type='submit';
    manual.className='btn';
    manual.name='manual';
    manual.textContent=tr('Enter locally without uploading');
    file.form.querySelector('.dialog-actions').prepend(manual);
  }
}
async function reviewMenuImage(context,fields,scan) {
  const active=()=>currentModal===context && dialog.open;
  const file=fields.get('image');
  if (!file?.size || file.size>10485760) throw Error(tr('Invalid menu image'));
  const src=await openArtwork(file);
  try {
    let result={items:[]};
    if (context.online && scan) {
      if (!navigator.onLine) throw Error(tr('Offline'));
      // Re-encode pixels only. Keep base64 + JSON inside the existing 800 kB limit.
      let upload;
      for (const [size,quality] of [[1536,.86],[1400,.75],[1100,.68],[900,.6]]) {
        upload=await src.crop(null,size,quality);
        if (upload.size<=580000) break;
      }
      if (upload.size>580000) throw Error(tr('Invalid menu image'));
      const image=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result);
        reader.onerror=()=>reject(Error(tr('Invalid menu image')));
        reader.readAsDataURL(upload);
      });
      if (!active()) return;
      const status=dialog.querySelector('.form-error');
      status.hidden=false;
      status.textContent=tr('Reading image');
      try {
        result=await request('personal/menu-image',{image,event:EVENT,action:'scan'},{using:''});
      } catch (error) {
        if (error.code>=500 || error.code===429 && !error.data?.retryAt) throw Error(tr('Scan unavailable'));
        throw error;
      }
    }
    if (!active()) return;
    const sheet=await src.crop(null,4096,.95),accepted=[],rows=[];
    for (const it of result.items) {
      if (!active()) return;
      const row=it.name+(it.price==null?'':' '+it.price+'円');
      const parsed=localItems(row)[0];
      if (!parsed) continue;
      rows.push(row);
      const crop=it.box?.length===4?await src.product(it.box):null;
      accepted.push({...parsed,crop,kind:it.kind,adult:it.adult});
    }
    if (!active()) return;
    modal(tr('Review circle and menu'),form('menu-review',
      '<div class="menu-sheet"></div>'+menuIdentityFields(result)+
      '<div class="stack" data-crops></div>'+
      textArea(tr('Menu rows'),'items',rows.join('\n'),'rows="5" maxlength="6000" placeholder="新刊セット 1500円"')+
      '<p class="form-note">'+esc(tr('Choose quantities later'))+'</p>'+cleanupPreview(),tr('Save on this device')),
      {result,sheets:[{sheet,accepted}]});
    const preview=(blob,alt)=>{
      const img=new Image();
      img.alt=alt;
      img.onload=img.onerror=()=>URL.revokeObjectURL(img.src);
      img.src=URL.createObjectURL(blob);
      return img;
    };
    dialog.querySelector('.menu-sheet').append(preview(sheet,tr(fullMenuLabel)));
    const list=dialog.querySelector('[data-crops]');
    accepted.forEach(({name,crop},i)=>{
      if (!crop) return;
      const row=document.createElement('div'),frame=document.createElement('span');
      row.className='payment x-preview-item';
      frame.className='artwork-frame';
      frame.append(preview(crop,name));
      row.append(frame,document.createTextNode(rows[i]));
      list.append(row);
    });
  } finally { src.close(); }
}
function demoNotice() {
  const clear=hasDemoData(local)?button(tr('Delete demo data'),'demo-clear',{class:'link'}):'';
  const group=!local.demoGroup?button(tr('Load sample group'),'demo-circles',{icon:'plus'}):
    ui.tab==='circles'?button(tr('Group'),'nav',{id:'team',icon:'team'}):'';
  return '<aside class="demo-notice" aria-label="'+esc(tr(demoTitle))+'"><div class="demo-notice-head"><strong>'+esc(tr(demoTitle))+'</strong>'+clear+'</div><p>'+
    esc([tr(sampleGroupLabel),tr(demoHelp),tr(demoApiHelp),tr(demoGroupHelp)].join(' '))+'</p>'+group+'</aside>';
}
// @endstandard

const standalone=window.matchMedia('(display-mode: standalone)').matches || navigator.standalone===true;
if (standalone) {
  document.documentElement.classList.add('standalone-app');
  installScreenFit();
}
const root = document.querySelector('#app');
const guide=passageGuide(root,request,value=>esc(value),persist);
const dialog = document.querySelector('#dialog');
const coverPreview = document.querySelector('#cover-preview');
const toast = document.querySelector('#toast');
const params = new URLSearchParams(location.search);
const requestedEvent = params.get('event');
const EVENT = editionExists(requestedEvent) ? requestedEvent : defaultEdition;
const showArchive = c108Samples.length>0 && EVENT==='C108' && params.get('archive')==='1';
const edition = editions[EVENT];
const DAYS = edition.days.map(tr);
document.documentElement.lang=languageTag;
document.documentElement.dataset.edition=EVENT;
document.title='コミとも · '+EVENT;
const eventDays = DAYS.map((_,i)=>i+1);
const editionPath=event=>appBase+'?event='+event+'&lang='+encodeURIComponent(locale);
const eventPath = appBase+'?event='+EVENT;
const priorEdition=previousEdition(EVENT);
const gallerySession='comitomo-gallery-session';
const gallerySessionChange='comitomo-gallery-session-change';
const defaultDay=EVENT==='C108'?1:2;
const read = (key,storage) => { try { return JSON.parse((storage || localStorage).getItem(key)); } catch { return null; } };
function randomNickname() {
  const names=['Sora','Mugi','Neko','Kumo','Hoshi','Yuzu','Risu','Usagi','Tora','Mochi','Hana','Ame',
    'Kuma','Umi','Yuki','Ringo','Haru','Suzu','Momo','Tsuki','Kaze','Maru','Panda','Choco'];
  const [index,number]=crypto.getRandomValues(new Uint32Array(2));
  return names[index%names.length]+'-'+String(number%10000).padStart(4,'0');
}
const blank = (name='') => ({name,circles:[],starts:{},tickets:{},activeDays:[...eventDays],claims:{},checks:{},visited:{},currentSpot:{},notices:[],completed:[],shortfalls:[]});
function carryFromPrevious(destination) {
  if (localDemo || !priorKey) return {changed:false,shared:false};
  const prior=read(priorKey)?.local;
  if (!prior?.circles?.length) return {changed:false,shared:false};
  const shared=new Map(destination.circles.filter(c=>c.shared).map(c=>[c.id,circlePriority(c.priority)]));
  const changed=inheritCircles(destination,{circles:prior.circles.filter(circle=>!isDemoCircle(circle))},priorEdition);
  let flagged=false;
  for (const c of destination.circles) {
    if (!c.day || !c.booth || c.reviewBooth || c.placementEdition===EVENT || placementSource(c.boothSource,c.x)) continue;
    if (prior.circles.some(p=>!isDemoCircle(p) && p.booth && sameCircleIdentity(c,p) &&
        compatiblePlacement(c,{hall:p.hall,booth:p.booth}))) {
      c.reviewBooth=true;
      flagged=true;
    }
  }
  return {changed:changed || flagged,shared:changed && destination.circles.some(c=>shared.has(c.id) && shared.get(c.id)!==circlePriority(c.priority))};
}
let localKey='', priorKey='', snapshotKey='';
let viewer=null, previousViewer='', viewerLoading=true, viewerRequest, signedOutHere=false;
let localViewOnly=false, verifiedAt=0;
let saved={local:blank(),token:''}, local=saved.local;
let token='',snapshot=null,memberId='';
let can={},emailForCode='',backupExporting=false,backupRestoring=false;
let ui = {tab:'circles',mode:'prep',allCircles:false,priority:'all',day:defaultDay,q:'',visibility:'all',stock:'all',buyer:'',partner:'',seen:0,monitor:false,mapHall:'',mapZoom:1};
let status='', timer, syncPromise, refreshPromise, watchBusy=false, writePending=false, lastRefresh=0, teamMutationBusy=false;
let conflict=false,pendingSave=null,networkDown=false,queuedRevision=null,pendingRename=null;
const needsSync = () => writePending || !!pendingSave;
function memberRevision(state) { return state?.members.find(member=>member.id===state.myId)?.rev ?? null; }
let watchNext = new Map();
const watchEvents = () => liveEdition()?trialService.events():snapshot?.watches || {};
const teamTasks = () => snapshot?.tasks || [];
const me = () => snapshot?.myId || memberId || 'self';
const activeMembers = () => snapshot?.members || [];
const reports = () => snapshot?.support?.reports || [];
const supportRequests = () => snapshot?.support?.requests || [];
const inProgress = r => ['open','accepted','handed'].includes(r.status) && (r.status!=='open' || r.expiresAt>Date.now());
const supportVisible = r => inProgress(r) || (r.status==='cancelled' && r.supporter===me() && r.updatedAt>Date.now()-20*60000);
const supportAttention = r => supportVisible(r) && (r.status==='cancelled' || (r.status==='open'?r.requester!==me():r.requester===me()));
const supportStatuses = {open:tr('Waiting for a helper'),accepted:tr('Bringing cash'),handed:tr('Waiting for receipt confirmation'),received:tr('Confirmed by both'),cancelled:tr('Canceled by the other member')};
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'})[c]);
const catalogHome='https://webcatalog.circle.ms/';
const localImage = (src,alt) => '<img src="'+esc(src)+'" alt="'+esc(alt)+'" loading="lazy" decoding="async" referrerpolicy="no-referrer">';
const artworkUrl = url => Object.keys(c108Artwork).find(path=>c108Artwork[path]===url) || url;
function artworkCrop(art) {
  const {width=1000,height=1000,box}=art || {};
  if (!Number.isInteger(width) || width<1 || !Number.isInteger(height) || height<1 || !Array.isArray(box) || box.length!==4) return;
  if (!box.every(n=>Number.isInteger(n) && n>=0 && n<=1000) || !box[2] || !box[3] || box[0]+box[2]>1000 || box[1]+box[3]>1000) return;
  return box.map((n,i)=>n*(i%2?height:width)/1000);
}
function productArtwork(p,localId='',allowRemote=false,linked=true,large=false) {
  const localSrc=localArtwork('product',localId);
  const art=allowRemote?p.art:null;
  const remote = typeof art?.url==='string' && /^https:\/\/pbs\.twimg\.com\/media\/[\w-]+(?:\.(?:jpg|jpeg|png|webp))?$/.test(art.url);
  const cls='artwork-frame'+(large?' large':'');
  if (p.preview && allowRemote && !localSrc) return '<span class="'+cls+'">'+previewImage(p.preview,p.name)+'</span>';
  if (localSrc) return '<span class="'+cls+'">'+localImage(localSrc,p.name)+'</span>';
  const demo=localDemo && demoArtwork(p.id);
  if (!remote && demo) {
    const frame={circle:'',item:' demo-book',print:' demo-postcard'}[demo.kind];
    const tile='<svg class="demo-art" viewBox="'+demo.column+' '+demo.row+' 1 1" preserveAspectRatio="xMidYMid slice" role="img" aria-label="'+esc(p.name)+'"><image href="./'+demo.file+'" width="6" height="6" preserveAspectRatio="none"/></svg>';
    return '<span class="'+cls+frame+'">'+tile+'</span>';
  }
  if (!remote) return '';
  const {width=1000,height=1000}=art;
  const url=artworkUrl(art.url);
  const src=large && !offlineOnly() ? xPhotoSize(url) || url : url;
  let img=localImage(src,p.name);
  const crop=artworkCrop(art);
  if (crop) {
    const [left,top,cropWidth,cropHeight]=crop;
    img='<svg viewBox="0 0 '+cropWidth+' '+cropHeight+'" role="img" aria-label="'+esc(p.name)+'">'+
      '<svg width="'+cropWidth+'" height="'+cropHeight+'" overflow="hidden"><image preserveAspectRatio="none" x="'+(-left)+'" y="'+(-top)+'" width="'+width+'" height="'+height+'" href="'+esc(src)+'"/></svg></svg>';
  }
  return linked?'<a class="'+cls+'" href="'+esc(xPhotoSize(art.url) || art.url)+'" target="_blank" rel="noopener noreferrer" aria-label="'+esc(tr('View original X image for {name}',{name:p.name}))+'">'+img+'</a>':'<span class="'+cls+'">'+img+'</span>';
}
function coverPlaceholder(name) {
  return '<span class="tile empty-cover" aria-hidden="true">'+esc(circleInitial(name))+'</span>';
}
function cover(circle,large=false,useLocal=true) {
  if (!circle) return '';
  const src=useLocal && !circle.bookCover && localArtwork('circle',circle.id);
  const title=circle.name+' · '+tr('Circle cover');
  const art=src?localImage(src,title):
    productArtwork({id:circle.id,name:title,preview:circle.preview,art:circle.cover},'',circle.shared===true,false);
  if (!art && large) return coverPlaceholder(circle.name);
  return zoomButton(art,title,large?'detail-cover':'tile cover-tile',src && circle.avatarCover?circle.id:'');
}
function zoomButton(art,title,classes,avatarId='') {
  if (!art) return '';
  const label=tr('Zoom in')+' · '+title;
  return '<button class="cover-button '+classes+'" type="button" data-action="cover-preview" '+(avatarId?'data-avatar="'+esc(avatarId)+'" ':'')+'aria-haspopup="dialog" aria-controls="cover-preview" aria-label="'+esc(label)+'" title="'+esc(label)+'" data-title="'+esc(title)+'">'+art+'</button>';
}
function showCoverPreview(trigger) {
  const artwork=trigger.querySelector('img,svg')?.cloneNode(true);
  if (!viewer || !artwork) return;
  if (artwork instanceof HTMLImageElement) {
    artwork.loading='eager';
    if (trigger.dataset.avatar) {
      artwork.dataset.avatar=trigger.dataset.avatar;
      const fit=()=>{
        artwork.style.maxWidth=artwork.naturalWidth+'px';
        artwork.style.marginInline='auto';
      };
      artwork.addEventListener('load',fit);
      if (artwork.naturalWidth) fit();
    }
  }
  coverPreview.innerHTML='<form method="dialog" class="dialog-head"><h2 id="cover-preview-title">'+esc(trigger.dataset.title)+'</h2>'+
    '<button class="icon-btn" type="submit" autofocus aria-label="'+esc(tr('Close'))+'">'+icon('close')+'</button></form><div class="cover-canvas"></div>';
  coverPreview.querySelector('.cover-canvas').append(artwork);
  coverPreview.showModal();
}
const imageFile = (label,name) => '<label>'+label+'<input type="file" name="'+name+'" accept="image/png,image/jpeg,image/webp,image/heic,image/heif,image/avif"></label>';
const officialCatalogLink = circle => '<a class="artwork-source" href="'+esc(catalogPage(circle?.catalog)||catalogHome)+'" target="_blank" rel="noopener noreferrer">'+(catalogPage(circle?.catalog)?tr('Open the official circle page'):tr('Find in the official Web Catalog'))+' ↗</a>';
const symbols = {
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  route:'<circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M7 5h9a4 4 0 0 1 0 8H8a3 3 0 0 0 0 6h9"/>',
  team:'<circle cx="9" cy="7" r="3"/><path d="M3 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2M16 4a3 3 0 1 1 0 6m2 3a5 5 0 0 1 3 5v2"/>',
  wallet:'<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18m-6 5h3"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>',
  shield:'<path d="M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10Z"/><path d="m9 12 2 2 4-4"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  upload:'<path d="M12 15V3m-4 4 4-4 4 4M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>',
  refresh:'<path d="M20 10a8 8 0 0 0-14-3L4 9m0-5v5h5M4 14a8 8 0 0 0 14 3l2-2m0 5v-5h-5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>',
  map:'<path d="M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1"/>',
  pin:'<path d="M20 10c0 5-8 11-8 11s-8-6-8-11a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  bolt:'<path d="m13 2-9 12h7l-1 8 10-12h-7l1-8Z"/>',
  clip:'<rect x="6" y="5" width="13" height="16" rx="2"/><path d="M9 5V3h7v2m-6 7h5m-5 4h5"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  x:'<path d="m4 4 16 16h-4L4 4h4l12 16M20 4 4 20"/>',
  wifi:'<path d="M3 8a14 14 0 0 1 18 0m-14 4a8 8 0 0 1 10 0m-7 4a3 3 0 0 1 4 0m-2 4h.01"/>',
  bag:'<path d="M5 8h14l2 13H3L5 8Z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/>',
};
const icon = name => '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+(symbols[name] || '')+'</svg>';
const dayAttribute = day => day ? ' data-day="'+day+'"' : '';
const button = (label,action,opts={}) => '<button type="button" '+(localDemo && demoOnlineActions.has(action) && !trialService?.supports(action)?'disabled ':'')+'class="btn '+(opts.class || '')+'" data-action="'+action+'"'+(opts.id?' data-id="'+esc(opts.id)+'"':'')+dayAttribute(opts.day)+'>'+ (opts.icon?icon(opts.icon):'') +esc(label)+'</button>';
const mini = (label,action,target,day) => '<button type="button" class="mini-btn" data-action="'+action+'" data-id="'+esc(target)+'"'+dayAttribute(day)+'>'+esc(label)+'</button>';
const pill = (label,color,mark) => '<span class="pill '+color+'">'+(mark?icon(mark):'')+esc(label)+'</span>';
const option = (value, label, selected) => '<option value="'+esc(value)+'" '+(String(value)===String(selected)?'selected':'')+'>'+esc(label)+'</option>';
const avatar = (name,i=0) => '<span class="avatar '+['','alt','third'][i%3]+'">'+esc(Array.from(name)[0] || tr('Me'))+'</span>';
const hallOptions = selected => [['',tr('Not set')],...[...HALLS,...(EVENT==='C109'?corporateHalls:[]),venueId.east,venueId.west,venueId.south].map(h=>[h,zoneLabel(h)])].map(([v,l])=>option(v,l,selected)).join('');
const stockLabels = {unknown:tr('Unconfirmed'),available:tr('Available'),limited:tr('Purchase limit'),low:tr('Low stock'),sold:tr('Sold out')};
const shortageLabels={sold:'Already sold out',limited:'Purchase limit',carry:'Too much to carry',cash:'Not enough cash',other:'Other'};
const stockColors={limited:'orange',low:'red',sold:'red',available:'green'};
const riskStock=stock=>['limited','low','sold'].includes(stock);
const stockBadge=(product,always=false)=>riskStock(product.stock) || always?pill(stockLabels[product.stock] || stockLabels.unknown,stockColors[product.stock] || 'gray'):'';
const limitNote=product=>product.limit?tr('Limit per person')+' '+product.limit+' '+tr('Unit count suffix'):'';
const stockLink=product=>product.stockSource?'<a class="stock-source" href="'+esc(product.stockSource)+'" target="_blank" rel="noopener noreferrer">'+tr('Original X post')+'</a>':'';
const priorityLabels={must:'Must buy',want:'Requested',optional:'Optional purchase',hold:'On hold'};
const priorityColors={must:'red',want:'blue',optional:'orange',hold:'gray'};
function ticketLabel(value) {
  const ticket=ticketTypes[entryTicket(value)];
  return ticket?.labels?.[locale] || tr(ticket?.label || 'Ticket undecided');
}
const priorityBadge=value=>{
  const priority=circlePriority(value);
  return pill(tr(priorityLabels[priority]),priorityColors[priority]);
};
const priorityOptions=value=>circlePriorities.map(label=>option(label,tr(priorityLabels[label]),value)).join('');
const ticketOptions=value=>option('',tr('Ticket undecided'),value)+entryTickets.map(ticket=>option(ticket,ticketLabel(ticket),value)).join('');
const placementPending=circle=>!circle.day || !!circle.inheritedFrom && !(circle.hall && circle.booth);
function takeoverAlerts() {
  return teamTasks().flatMap(t=>(t.handovers || []).filter(h=>h.from===me()).map(h=>({
    key:t.key,day:t.day,updatedAt:h.at,notify:h.from,taken:h
  })));
}
function taskInbox(current,day) {
  const boards=new Map(current?[[ui.day,current]]:[]);
  return teamTasks().filter(task=>{
    if (!task.requester || task.target!==me() || (day && task.day!==day)) return false;
    if (!boards.has(task.day)) boards.set(task.day,stateBoard(task.day));
    return !!findTask(task.key,task.day,boards.get(task.day)).product?.task?.requester;
  });
}
function flash(message) {
  clearTimeout(timer);
  toast.textContent = message;
  toast.hidden = false;
  timer = setTimeout(()=>toast.hidden=true,5200);
}
let saveFailed=false;
function persist() {
  if (!viewer) return true;
  for (const c of local.circles) {
    if (c.menuCheck && (c.menuCheck.expires<=Date.now() || c.menuCheck.account!==handle(c.x) ||
        c.menuCheck.day!==c.day || c.menuCheck.hall!==c.hall || c.menuCheck.booth!==c.booth)) delete c.menuCheck;
    if (!c.menuCheck && c.artworkMatch==='review') delete c.artworkMatch;
  }
  const previousNickname=token && saved.memberId===memberId?saved.previousNickname:undefined;
  saved={local,token,memberId,previousNickname,pendingRename:token && needsSync()?pendingRename:null,pending:writePending,pendingSave,queuedRevision,conflict,seen:ui.seen,monitor:ui.monitor,day:ui.day,allCircles:ui.allCircles,sortColumn:ui.sortColumn,sortDesc:ui.sortDesc};
  try {
    if (foldedItems.size) saved.foldedItems=[...foldedItems];
    const data=JSON.stringify(saved);
    try { localStorage.setItem(localKey,data); }
    catch {
      localStorage.removeItem(snapshotKey);
      localStorage.setItem(localKey,data);
    }
  } catch {
    saveFailed=true;
    flash(tr('Device storage is unavailable. Recent changes may be lost if you reload.'));
    return false;
  }
  saveFailed=false;
  try {
    if (!snapshot || !token) localStorage.removeItem(snapshotKey);
    else {
      const cashHistory=supportRequests().filter(r=>r.status==='received').map(({zone,meeting,...record})=>record);
      const coordination=snapshot.coordination;
      localStorage.setItem(snapshotKey,JSON.stringify({...snapshot,
        ...(coordination?{coordination:{...coordination,queues:[]}}:{}),
        support:{requests:cashHistory,reports:[]}}));
    }
  } catch { /* The purchase list and pending saves have priority over the group cache. */ }
  return true;
}
function shareableCompletions() {
  const teamId=snapshot?.team?.id;
  if (!token || !teamId) return [];
  return (local.completed || []).filter(entry=>entry.teamId===teamId)
    .map(({circleId,at})=>({circleId,at,shared:true}));
}
function storePrivateReceipt(product,purchase) {
  const {qty,...details}=purchase;
  delete product.lots;
  delete product.partialSet;
  delete product.actualItems;
  Object.assign(product,{bought:qty},details);
}

function stopSharingCircle(circle,planner=local) {
  for (const product of circle.products) {
    const key=me()+':'+product.id;
    const receipt=planner.claims[key];
    if (receipt?.qty) storePrivateReceipt(product,packReceiptLots(receiptLots(receipt)));
    delete planner.claims[key];
    product.shared=false;
  }
  circle.shared=false;
  delete circle.assignee;
}
function stopSharingCircles(planner=local) {
  const shared=planner.circles.filter(circle=>circle.shared);
  for (const circle of shared) stopSharingCircle(circle,planner);
  return shared.length>0;
}
// Use the signed-in member endpoint for small, re-encoded previews. Never put
// group bytes, credentials or signed URLs in the shared document or app cache.
const previewUrls=new Map(),previewReads=new Set();
let previewTeam='',previewTimer,previewBusy=false,previewQueued=false,previewReader=false;
let previewScope='', previewAllowed=new Set(), previewLoading=false;
function installImage(tag,bytes) {
  if (previewUrls.has(tag)) return;
  const url=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));
  previewUrls.set(tag,url);
  for (const img of document.querySelectorAll('[data-team-image]')) if (img.dataset.teamImage===tag) img.src=url;
}
function resetPreviews() {
  previewTeam=token && snapshot?.team?.id || '';
  const scope=previewTeam && !localDemo && !liveEdition()?JSON.stringify([localKey,previewTeam,snapshot.myId]):'';
  const allowed=new Set();
  if (scope) for (const member of snapshot.members) for (const c of member.circles) {
    if (c.preview) allowed.add(c.preview);
    for (const p of c.products) if (p.preview) allowed.add(p.preview);
  }
  const previous=previewScope;
  if (scope===previous && allowed.size===previewAllowed.size && [...allowed].every(tag=>previewAllowed.has(tag))) return;
  previewScope=scope;
  previewAllowed=allowed;
  previewReads.clear();
  for (const [tag,url] of previewUrls) if (scope!==previous || !allowed.has(tag)) {
    URL.revokeObjectURL(url); previewUrls.delete(tag);
  }
  if (previous && previous!==scope) void groupImages(previous,new Set(),previewUrls,null,()=>previewScope!==previous);
  previewLoading=!!scope;
  if (!scope) return;
  const current=()=>previewAllowed===allowed;
  void groupImages(scope,allowed,previewUrls,null,current).then(files=>{
    if (!current()) return;
    for (const [tag,bytes] of files) installImage(tag,bytes);
    previewLoading=false;
    queueMissingImages();
  });
}
function previewUrl(tag) {
  return token && previewAllowed.has(tag) && previewUrls.get(tag) || '';
}
function queueMissingImages() {
  if (!navigator.onLine || previewLoading || !token) return;
  for (const tag of previewAllowed) if (!previewUrls.has(tag)) previewReads.add(tag);
  if (previewReads.size) queueMicrotask(readTeamImages);
}
async function readTeamImages() {
  if (previewReader || previewLoading || !previewReads.size || !navigator.onLine || !token) return;
  previewReader=true;
  const active=token,scope=previewScope,allowed=previewAllowed;
  const current=()=>active===token && allowed===previewAllowed;
  try {
    while (current() && navigator.onLine && previewReads.size) {
      const read=[...previewReads].slice(0,6);
      const {images}=await request('team/previews',{read},{using:active});
      if (!current()) return;
      const files=new Map();
      for (const tag of read) {
        if (!previewReads.delete(tag) || !images[tag]) continue;
        const bytes=Uint8Array.from(atob(images[tag]),ch=>ch.charCodeAt(0)).buffer;
        files.set(tag,bytes);
        installImage(tag,bytes);
      }
      if (files.size) await groupImages(scope,allowed,previewUrls,files,current);
    }
  } catch { if (current()) previewReads.clear(); }
  finally {
    previewReader=false;
    if (!current() && previewReads.size) queueMicrotask(readTeamImages);
  }
}
function previewImage(tag,name) {
  const src=previewUrl(tag);
  return '<img data-team-image="'+esc(tag)+'"'+(src?' src="'+esc(src)+'"':'')+' alt="'+esc(name)+'" decoding="async">';
}
function queueTeamImages() {
  if (!token || localDemo || liveEdition() || !navigator.onLine) return;
  clearTimeout(previewTimer);
  previewTimer=setTimeout(()=>{
    if (previewBusy) { previewQueued=true; return; }
    previewBusy=true;
    uploadTeamImages().catch(()=>{ status=tr('Waiting to sync'); }).finally(()=>{
      previewBusy=false;
      if (previewQueued) { previewQueued=false; queueTeamImages(); }
    });
  },120);
}
async function encodePreview(blob) {
  const image=await openArtwork(blob);
  try {
    for (const size of [480,320,192]) {
      const small=await image.crop(null,size,0.82);
      if (small.size<=72000) {
        const bytes=new Uint8Array(await small.arrayBuffer());
        let data='';
        for (let i=0;i<bytes.length;i+=4096) data+=String.fromCharCode(...bytes.subarray(i,i+4096));
        return btoa(data);
      }
    }
    throw Error('Preview too large');
  } finally { image.close(); }
}
async function uploadTeamImages() {
  const state=snapshot,active=token,scope=local,profile=viewer?.id;
  const mine=state?.members.find(m=>m.id===state.myId);
  const current=()=>scope===local && state===snapshot && active===token && profile===viewer?.id &&
    !needsSync() && !conflict && !backupRestoring && navigator.onLine;
  if (!active || !mine || !current() || !artworkReady) return;
  await artworkReady;
  if (!current()) return;
  const jobs=[],labels=[];
  function offer(type,item,remote) {
    const blob=localArtworkBlob(type,item.id);
    const change=item.previewChange;
    if (!remote || (!blob && change!=='remove') || (remote.preview && !change)) return;
    if (change==='remove' && !remote.preview) { delete item.previewChange; return; }
    jobs.push({type,item,remote,blob,change});
  }
  // Backfill only the intersection of the server's shared slots and the
  // currently shared local records, including on upgrades and reconnects.
  for (const c of scope.circles) {
    if (!c.shared || placementPending(c) || isDemoCircle(c)) continue;
    const remote=mine.circles.find(row=>row.id===c.id && row.day===c.day && row.shared);
    if (!remote) continue;
    if (remote.x && remote.x===handle(c.x) && remote.hall===c.hall && remote.booth===c.booth) {
      const name=remote.hall && /[ab]$/i.test(remote.booth) && accountLabel(remote.name,remote.x) &&
        !accountLabel(c.name,c.x) && cleanName(c.name);
      const artist=!remote.artist && !accountLabel(c.artist,c.x) && cleanName(c.artist);
      if (name || artist) labels.push({id:c.id,x:remote.x,day:c.day,hall:c.hall,booth:c.booth,
        ...(name?{name}:{}),...(artist?{artist}:{})});
    }
    if (!c.bookCover) offer('circle',c,remote);
    for (const p of c.products) if (sharedProduct(c,p) && !p.keepPrivate) {
      offer('product',p,remote.products.find(item=>item.id===p.id && productKey(item)===productKey(p)));
    }
  }
  for (let i=0;i<jobs.length;i+=6) {
    const batch=jobs.slice(i,i+6), write=[];
    for (const {type,item,remote,blob,change} of batch) {
      if (!current()) return;
      write.push({slot:type+':'+item.id,previous:remote.preview || '',data:change==='remove'?null:await encodePreview(blob)});
    }
    if (!current() || batch.some(j=>j.blob!==localArtworkBlob(j.type,j.item.id) || j.change!==j.item.previewChange)) return;
    const {tags}=await request('team/previews',{revision:mine.rev,write},{using:active});
    if (!current()) return;
    for (const {type,item,remote,change,blob} of batch) {
      remote.preview=tags[type+':'+item.id];
      // Another replacement can finish while this upload is in flight.
      if (item.previewChange===change && blob===localArtworkBlob(type,item.id)) delete item.previewChange;
      else previewQueued=true;
    }
    persist();
  }
  if (labels.length && current()) {
    const {updated}=await request('team/labels',{revision:mine.rev,labels},{using:active});
    if (!current()) return;
    for (const {id,...fields} of updated) Object.assign(mine.circles.find(c=>c.id===id),fields);
    persist();
  }
  if ((jobs.length || labels.length) && current()) {
    resetPreviews();
    if (!dialog.open && !typing() && ui.tab==='team') render();
  }
}

function sanitizeForTeam() {
  const circles = local.circles.filter(c=>c.shared && eventDays.includes(c.day) && !placementPending(c)).map(c=>({
    id:c.id,shared:true,name:c.name,...(cleanName(c.artist)?{artist:cleanName(c.artist)}:{}),day:c.day,hall:c.hall,booth:c.booth,x:c.x,priority:circlePriority(c.priority),assignee:c.assignee || '',
    ...(c.cover?{cover:c.cover,coverSource:c.coverSource}:{}),
    ...(c.schedule?{schedule:c.schedule}:{}),
    products:c.products.filter(p=>sharedProduct(c,p)).map(p=>({id:p.id,name:p.name,price:p.price,kind:p.kind,stock:p.stock,limit:stockLimit(p.limit),stockAt:p.stockAt||0,source:p.source,qty:p.qty,...(p.adult?{adult:true}:{}),...(p.art?{art:p.art}:{})}))
  }));
  const sharedDocs = [{id:me(),circles},...(snapshot?.members || []).filter(m=>m.id!==me())];
  const valid = new Set(sharedDocs.flatMap(m=>m.circles.filter(c=>c.shared).flatMap(c=>c.products.filter(p=>sharedProduct(c,p)).map(p=>m.id+':'+p.id))));
  const publicCircles = new Set(sharedDocs.flatMap(m=>m.circles.filter(c=>c.products.some(p=>sharedProduct(c,p))).map(c=>c.id)));
  const filter = obj => Object.fromEntries(Object.entries(obj).filter(([key])=>valid.has(key)));
  const completed=shareableCompletions().filter(entry=>publicCircles.has(entry.circleId) && entry.at>Date.now()-3600000).slice(0,60);
  const shortfalls=(local.shortfalls || []).filter(report=>valid.has(report.lineId)).slice(0,100);
  return {name:local.name,circles,claims:filter(local.claims),checks:Object.fromEntries(Object.entries(local.checks).filter(([key])=>valid.has(key.split(':').slice(0,2).join(':')))),starts:local.starts,tickets:activeEntryTickets(local.tickets),activeDays:local.activeDays,completed,shortfalls};
}
async function request(path, data, {using=token,headers={},method=data===undefined?'GET':'POST'}={}) {
  if (liveEdition()) return trialService.request(path,data);
  if (localDemo) throw Error(tr(demoApiHelp));
  if (localViewOnly && path!=='capabilities' && path!=='email/sign-out') {
    const current=viewer;
    await loadCapabilities();
    if (localViewOnly || current?.id!==viewer?.id || signedOutHere) throw Error(tr('Connection unstable'));
  }
  const profile=viewer?.id;
  const res = await fetch('/api/'+path,{method,redirect:'error',headers:{...headers,...providerHeaders(path,data),...(using?{Authorization:'Bearer '+using}:{}),...(data!==undefined?{'Content-Type':'application/json'}:{})},...(data===undefined?{}:{body:JSON.stringify(data)}),cache:'no-store',signal:AbortSignal.timeout(path==='capabilities'?6500:path==='team' || path==='member' || path==='team/chat'?10000:85000)});
  const payload = await res.json().catch(error=>{
    // A truncated successful lookup must not mark a circle as checked for the day.
    if (path==='capabilities' || res.ok && (path==='personal/artwork' || path==='public-catalog/discover')) throw error;
    return {error:tr('The site is temporarily unavailable.')};
  });
  if (profile && viewer?.id===profile) {
    const dailyError=dailyXMessages.find(reason=>matchesTranslation(payload.error,reason) || matchesTranslation(payload.searchError,reason));
    if (dailyError && payload.retryAt) recordDailyXLimit(dailyError,payload.retryAt);
    const status=res.headers.get('X-Comitomo-X-Read');
    const checkedAt=Number(res.headers.get('X-Comitomo-X-Read-At')) || Date.now();
    if (checkedAt>=(xReadTimes.get(local) || 0) && (status || payload?.providerIssue==='x-credits')) {
      xReadTimes.set(local,checkedAt);
      if (status==='depleted' || !status && payload?.providerIssue==='x-credits') recordXCreditAlert(payload.retryAt);
      else if (status==='ok' && clearXCreditAlert(local)) {
        refreshQuotaNotices();
        if (!dialog.open && !typing()) render();
      }
    }
  }
  if (!res.ok) throw Object.assign(Error(localizedError(payload.error) || tr('Sync failed.')),{code:res.status,data:payload});
  return payload;
}
async function requestPublic(path,data,options) {
  for (let attempt=0;;attempt++) {
    try { return await request(path,data,options); }
    catch(error) {
      if (error.code!==425 || attempt>=10) throw error;
      await new Promise(resolve=>setTimeout(resolve,3000));
    }
  }
}
function syncNickname(next) {
  if (!token || !next || next.myId!==memberId || (pendingRename && needsSync())) return;
  const name=next.members.find(m=>m.id===memberId)?.name;
  if (!name) return;
  // An old client could have sent the original placeholder with an unrelated edit.
  // Keep the local alternative private until this member explicitly saves it.
  if (name!=='我') delete saved.previousNickname;
  else if (local.name && local.name!==name && saved.memberId===memberId) saved.previousNickname=local.name;
  if (local.name===name) return;
  local.name=name;
  const input=dialog.querySelector('form[data-form="profile"] input[name="name"]');
  if (dialog.open && input && input.value===input.defaultValue) input.value=input.defaultValue=name;
}
function applySnapshot(next) {
  const prior = new Map(supportRequests().map(r=>[r.id,r.status]));
  const priorStock=new Map((snapshot?.members || []).flatMap(member=>member.circles.flatMap(c=>c.products.map(p=>[p.id,p.stockAt || 0]))));
  const priorReports=new Map((snapshot?.stockReports || []).map(row=>[row.key,row.at]));
  const priorMeetings=new Set((snapshot?.coordination?.meetings || []).map(m=>m.id));
  const previousTransfers=new Set(takeoverAlerts().map(t=>JSON.stringify([t.key,t.updatedAt])));
  const priorTasks=new Map(teamTasks().map(task=>[task.day+':'+task.key,task.revision]));
  const previousReports=new Set((snapshot?.members || []).flatMap(member=>(member.shortfalls || []).map(report=>report.id)));
  if ((dialog.open || typing()) && snapshot?.members.some(m=>next.members.find(n=>n.id===m.id)?.name!==m.name))
    artworkRedrawPending=true;
  syncNickname(next);
  snapshot = next;
  resetPreviews(); queueTeamImages();
  networkDown=false;
  memberId=next.myId;
  const ownRows=new Map((next.members.find(m=>m.id===next.myId)?.circles || []).map(c=>[c.id,c]));
  for (const c of local.circles) {
    const row=ownRows.get(c.id);
    if (!c.shared || !row?.x || !row.hall || !/[ab]$/i.test(row.booth) || row.x!==handle(c.x) ||
        row.day!==c.day || row.hall!==c.hall || boothName(row.booth)!==boothName(c.booth)) continue;
    const name=accountLabel(row.name,row.x)?row.directory?.name:row.name;
    const artist=row.artist || row.directory?.artist;
    if (name && accountLabel(c.name,c.x)) c.name=name;
    if (artist && (!c.artist || accountLabel(c.artist,c.x))) c.artist=artist;
  }
  const all = next.members.flatMap(m=>m.circles);
  const known = new Set(local.notices.map(n=>n.id));
  const record=(entry,notify=true)=>{
    if (known.has(entry.id)) return;
    local.notices.unshift(entry); known.add(entry.id);
    if (!notify || Date.now()-entry.at>=15*60000) return;
    flash(entry.title+' · '+noticeDetails(entry));
    if (typeof Notification !== 'undefined' && Notification.permission==='granted') navigator.serviceWorker?.ready.then(reg=>
      reg.showNotification(entry.title,{body:noticeDetails(entry),tag:entry.id,icon:appBase+'hinata-192.png',
        data:{[entry.type==='meeting'?'meetingDay':entry.type==='shortfall'?'taskDay':'stockDay']:entry.day,event:EVENT}})
    ).catch(()=>{});
  };
  for (const [cid,events] of Object.entries(next.watches || {})) {
    const circle = all.find(c=>c.id===cid);
    if (!circle) continue;
    const effective=observedStock(circle,events).products;
    for (const type of ['timing','gift']) {
      const news=events.find(event=>event.type===type);
      if (news) record({...news,id:news.source+':'+cid+':'+type,title:circle.name,day:circle.day,circleId:cid});
    }
    for (const event of events) {
      if (event.type) continue;
      const product=effective.find(product=>productKey(product)===productKey(event) && sharedProduct(circle,product));
      if (!product && !event.unlisted) continue;
      const latest=product?product.stockSource===event.source && product.stock===event.stock:
        events.find(e=>!e.type && productKey(e)===productKey(event))===event;
      const key=[event.source,circle.x || circle.id,event.kind,event.name,event.stock].join(':');
      const previousKey=[event.source,circle.id,event.kind,event.name].join(':');
      if (!stockColors[event.stock] || known.has(previousKey)) continue;
      record({id:key,title:circle.name,item:event.name,at:event.at,source:event.source,day:circle.day,circleId:cid,stock:event.stock,limit:event.limit},latest);
    }
  }
  for (const member of next.members.filter(member=>member.id!==me())) for (const circle of member.circles) {
    for (const product of circle.products) {
      if (!priorStock.has(product.id) || product.stockAt<=priorStock.get(product.id) || !riskStock(product.stock)) continue;
      record({id:'manual:'+product.id+':'+product.stockAt,title:circle.name,item:product.name,at:product.stockAt,
        day:circle.day,circleId:circle.id,stock:product.stock,limit:product.limit});
    }
  }
  const changes=(next.stockReports || []).filter(row=>row.at!==priorReports.get(row.key));
  for (const day of new Set(changes.map(row=>row.day))) {
    const keys=new Set(changes.filter(row=>row.day===day).map(row=>row.key));
    for (const c of stateBoard(day).groups.filter(c=>c.shared)) {
      const items=c.products.filter(p=>p.stockReporter && keys.has(purchaseTaskKey(c,p)));
      // One notice per booth and status, even when the whole menu was checked together.
      for (const stock of ['sold','available']) {
        const group=items.filter(p=>p.stock===stock).sort((a,b)=>b.stockAt-a.stockAt);
        if (!group.length) continue;
        const {stockAt:at,stockReporter}=group[0];
        const circleId=c.variants[0].circle.id;
        const item=group.slice(0,2).map(p=>p.name).join(' · ')+(group.length>2?' +'+(group.length-2):'');
        record({id:['group-stock',circleId,stock,at].join(':'),day,circleId,at,title:c.name,item,stock},stockReporter!==me());
      }
    }
  }
  for (const meeting of next.coordination?.meetings || []) {
    if (meeting.creator===me() || priorMeetings.has(meeting.id)) continue;
    record({id:'meeting:'+meeting.id,type:'meeting',title:tr('Meetups and handoffs'),item:meeting.time+' JST',
      at:meeting.createdAt,day:meeting.day});
  }
  const reports=next.members.filter(member=>member.id!==me()).flatMap(member=>member.shortfalls || [])
    .filter(report=>!previousReports.has(report.id) && Date.now()-(report.publishedAt || report.at)<15*60000);
  for (const day of new Set(reports.map(report=>report.day))) {
    const newIds=new Set(reports.filter(report=>report.day===day).map(report=>report.id));
    for (const circle of stateBoard(day).groups.filter(circle=>circle.shared)) for (const product of circle.products) {
      const report=product.shortfall;
      if (!newIds.has(report?.id)) continue;
      const own=product.lines.filter(line=>line.owner===me());
      record({id:report.id,type:'shortfall',title:circle.name,item:product.name,day,circleId:circle.variants[0].circle.id,
        at:report.publishedAt || report.at,reason:report.reason,remaining:purchaseTotals(product.lines).remaining,mine:purchaseTotals(own).remaining});
    }
  }
  local.notices = local.notices.sort((a,b)=>b.at-a.at).slice(0,100);
  const incoming = supportRequests().find(r=>prior.get(r.id)!==r.status && (supportAttention(r) || (r.status==='open' && r.requester===me() && prior.get(r.id)==='accepted')));
  if (incoming) {
    const message=incoming.status==='open' && incoming.requester!==me() ? incoming.requesterName+(' '+tr('is requesting cash help ·')+' ')+zoneLabel(incoming.zone) : (tr('Cash help ·')+' ')+supportStatuses[incoming.status];
    flash(message);
    if (typeof Notification!=='undefined' && Notification.permission==='granted') navigator.serviceWorker?.ready.then(reg=>reg.showNotification(tr('コミとも · Urgent help'),{body:tr('Open the event route to see the request.'),tag:'cash:'+incoming.id,icon:appBase+'hinata-192.png',data:{supportDay:incoming.day,event:EVENT}})).catch(()=>{});
  }
  const updates=teamTasks().filter(task=>priorTasks.get(task.day+':'+task.key)!==task.revision && Date.now()-task.updatedAt<15*60000 &&
    (task.target===me() || task.notify===me()));
  updates.push(...takeoverAlerts().filter(t=>!previousTransfers.has(JSON.stringify([t.key,t.updatedAt])) && Date.now()-t.updatedAt<15*60000));
  for (const update of updates) {
    if (update.outcome==='accept' && update.notify===me()) restoreTaskStop(update);
    const notice=handoverNotice(update);
    if (!notice) continue;
    const message=[notice.title,notice.item,notice.place,notice.members].filter(Boolean).join(' · ');
    flash(message);
    toast.innerHTML='<button type="button" data-action="handover-open" data-day="'+update.day+'" data-id="'+esc(update.key)+'">'+esc(message)+icon('chevron')+'</button>';
    if (typeof Notification!=='undefined' && Notification.permission==='granted') navigator.serviceWorker?.ready.then(reg=>
      reg.showNotification(tr('Purchase handovers'),{body:message,tag:'task:'+update.day+':'+update.key,icon:appBase+'hinata-192.png',data:{taskDay:update.day,taskAt:update.updatedAt,event:EVENT}})
    ).catch(()=>{});
  }
  if (dialog.open && dialog.querySelector('[data-handover-notices]')) {
    refreshHandoverNotices();
    refreshBell();
  }
  persist();
}
// Separate from the planner and backups. Each membership gets one successful
// entry sync per release on this device, including a manual sync or a reconnect.
let teamVisit='', syncedMembership='';
const teamSyncKey=()=>localKey+':team-sync:'+memberId;
function rememberTeamSync() {
  if (!memberId || !token || conflict || needsSync() || localDemo || liveEdition()) return;
  const key=teamSyncKey();
  if (syncedMembership===key) return;
  syncedMembership=key;
  try { localStorage.setItem(key,JSON.stringify(releases[0].version)); } catch {}
}
const rooms=groupChat({root,dialog,esc,modal,request,board:stateBoard,refresh,
  alerts:day=>EVENT==='C109'?guide.updates(day):[],
  context:()=>({key:viewer && hasPlanningGroup() && snapshot?.team?.id?EVENT+':'+snapshot.team.id+':'+me():'',
    day:ui.day,me:me(),show:ui.mode==='day' && ui.tab==='team',date:dateLabel(),demo:localDemo,
    queues:snapshot?.coordination?.queues || []})
});
let boardChecked=0;
function syncOnTeamEntry() {
  if (ui.tab!=='team' || !token || localDemo || liveEdition()) { teamVisit=''; return; }
  if (localViewOnly || !memberId || conflict || backupRestoring || teamMutationBusy || !navigator.onLine) return;
  if (ui.mode==='day' && !syncPromise && !refreshPromise && !needsSync() &&
      Date.now()-(rooms.state()?.checked || 0)>3500 && Date.now()-lastRefresh>500) refresh(true);
  const key=teamSyncKey();
  if (teamVisit===key || syncedMembership===key) return;
  teamVisit=key;
  if (read(key)===releases[0].version || syncPromise || refreshPromise) return;
  // Use the same write-or-refresh path as the button. Never accept a conflict here.
  reconnect();
}
async function refresh(conditional=false) {
  if (backupRestoring || !token || !navigator.onLine || refreshPromise) return refreshPromise;
  lastRefresh=Date.now();
  const active=token,fromTeam=ui.tab==='team';
  let redraw=false;
  refreshPromise=(async()=>{
    try {
      const feed=rooms.poll(),headers={...feed?.headers};
      if (conditional===true && snapshot?.version && Date.now()-boardChecked<60000 && !networkDown && status===tr('Synced'))
        headers['X-Team-Version']=snapshot.version;
      const {room,unchanged,...data}=await request('team',undefined,{using:active,headers});
      if (active===token && feed?.apply(room)) {
        redraw=true;
        rooms.update();
      }
      if (unchanged) return;
      if (active===token && !syncPromise && !teamMutationBusy && (!needsSync() || conflict)) {
        redraw=true; boardChecked=Date.now(); status=tr('Synced'); applySnapshot(data); rooms.update();
        if (fromTeam || ui.tab==='team') rememberTeamSync();
      }
    } catch(error) {
      if (active===token) {
        redraw=true; networkDown=!error.code;
        status=error.code===401?tr('Group access expired'):tr('Connection unstable');
      }
    } finally { if (redraw && !dialog.open && !typing()) render(); }
  })();
  try { await refreshPromise; } finally { refreshPromise=null; }
}
function typing() { return /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName); }
function setConflict(current) {
  if (pendingRename && current.members.find(m=>m.id===memberId)?.name!==pendingRename.from) {
    const only=pendingRename.only;
    pendingRename=null;
    if (only) {
      pendingSave=null; writePending=false; queuedRevision=null; status=tr('Synced');
      applySnapshot(current);
      flash(tr('Nickname changed on another device. Using the group nickname.'));
      return;
    }
  }
  pendingSave=null; writePending=true; queuedRevision=memberRevision(current); conflict=true;
  applySnapshot(current);
  flash(tr('Another device made changes. Open the group page to review which list to keep.'));
}
async function sync() {
  if (localViewOnly || backupRestoring || !token || conflict || !navigator.onLine || !needsSync()) return;
  if (syncPromise) return syncPromise;
  const active=token,fromTeam=ui.tab==='team';
  lastRefresh=Date.now();
  syncPromise=(async()=>{
    try {
      if (pendingSave || !snapshot) {
        const next=await request('team',undefined,{using:active});
        if (active!==token) return;
        if (pendingSave) {
          const attempted=pendingSave;
          pendingSave=null;
          if (next.writeId===attempted.id) {
            queuedRevision=writePending ? memberRevision(next) : null;
          } else if (pendingRename?.only || memberRevision(next)===attempted.revision) {
            writePending=true; queuedRevision=attempted.revision;
          } else {
            setConflict(next);
            return;
          }
        }
        applySnapshot(next);
      }
      while (writePending && active===token) {
        const revision=queuedRevision ?? memberRevision(snapshot);
        const writeId=id();
        const changes=pendingRename?.only?{}:{doc:sanitizeForTeam()};
        if (pendingRename) changes.rename={from:pendingRename.from,to:local.name};
        writePending=false; queuedRevision=null; pendingSave={id:writeId,revision};
        persist();
        const next=await request('member',{revision,writeId,...changes},{method:'PUT',using:active});
        if (active!==token) return;
        pendingSave=null;
        if (writePending) queuedRevision=memberRevision(next);
        else pendingRename=null;
        applySnapshot(next);
      }
      status=tr('Synced');
      if (active===token && (fromTeam || ui.tab==='team')) rememberTeamSync();
    } catch(error) {
      if (active!==token) return;
      networkDown=!error.code;
      status=error.code===401?tr('Group access expired'):tr('Waiting to sync');
      if (error.code===409 && error.data.current) {
        setConflict(error.data.current);
        if (!conflict) return;
      }
      throw error;
    } finally { persist(); if (!dialog.open && !typing()) render(); }
  })();
  try { await syncPromise; } finally { syncPromise=null; }
}
const quietlySync = () => sync().catch(()=>{});
function modify(share=false,redraw=true,rename=null) {
  repairArtworkMatches(local);
  const queue=share && token;
  if (queue) {
    if (!needsSync()) pendingRename=null;
    if (rename) pendingRename={from:pendingRename?.from || rename.from,only:rename.only && (!needsSync() || Boolean(pendingRename?.only))};
    else if (pendingRename) pendingRename.only=false;
    if (!writePending) queuedRevision=pendingSave ? pendingSave.revision+1 : memberRevision(snapshot);
    writePending=true; status=navigator.onLine?tr('Syncing'):tr('Waiting to sync');
  }
  const persisted=persist();
  if (queue) quietlySync();
  if (redraw) render();
  return persisted;
}
function connectionStatus() {
  if (localViewOnly || !navigator.onLine || networkDown) return needsSync()?tr('Offline · Changes saved'):tr('Offline · On-device list');
  if (conflict) return tr('Sync conflict');
  if (token) return status || (needsSync()?tr('Waiting to sync'):tr('Group connected'));
  return tr('Saved on this device');
}
function stateBoard(day=ui.day) {
  const observed=c=>observedStock(c,watchEvents()[c.id]);
  const members=activeMembers().map(m=>m.id===me()?{...m,name:token?m.name:local.name,starts:local.starts,tickets:local.tickets || {},claims:local.claims,activeDays:local.activeDays,completed:shareableCompletions()}:{...m,circles:m.circles.map(observed)});
  return buildBoard({...local,circles:local.circles.map(observed)},members,me(),day,{},teamTasks(),snapshot?.stockReports);
}
const dateLabel = (day=ui.day) => DAYS[day-1];
const booksForDay = (day,board=stateBoard(day)) => ledger(board,supportRequests().filter(r=>cashLedgerDay(r,EVENT)===day));
const booksForEvent = active => eventDays.map(day=>({day,books:day===ui.day && active?active:booksForDay(day)}));
function nav() {
  return [['circles',tr('Circles'),'grid'],['route',tr('Event route'),'route'],['team',tr('Group'),'team'],['ledger',tr('Settlement'),'wallet']].map(([key,label,mark])=>
    '<button type="button" class="nav-btn '+(ui.tab===key?'active':'')+'" data-action="nav" data-id="'+key+'" '+(ui.tab===key?'aria-current="page"':'')+'>'+icon(mark)+esc(label)+'</button>').join('');
}
function brandWithRelease() {
  return '<div class="brand-tools"><a class="brand" href="'+eventPath+'"><img src="./hinata-64.png" srcset="./hinata-192.png 3x" alt=""><span>コミとも</span></a>'+
    '<button class="release-link" type="button" data-action="changelog" aria-haspopup="dialog" aria-controls="dialog"><strong>v'+releases[0].version+'</strong> '+tr('Changelog')+'</button></div>';
}
const isQuotaNotice=n=>n.type==='x-credits' || n.type==='x-site-limit';
function bellIndicator(board) {
  const supportUnread = supportRequests().some(r=>supportAttention(r) && r.updatedAt>ui.seen);
  return supportUnread || taskInbox(board).length || takeoverAlerts().some(t=>t.updatedAt>ui.seen) || local.notices.some(n=>isQuotaNotice(n)?!n.read:n.at>ui.seen) ? '<span class="notice-indicator"></span>' : '';
}
function eventDayHint() {
  return ui.mode==='prep' && eventDays.some(day=>eventClock(EVENT,day).live);
}
function refreshDayHint() {
  root.querySelector('.mode-btn[data-id="day"]')?.classList.toggle('is-today',eventDayHint());
}
function heading(board) {
  const notification=bellIndicator(board);
  return '<header class="top"><div class="top-inner">'+brandWithRelease()+('<nav class="top-nav" aria-label="'+tr('Main navigation')+'">')+nav()+('</nav><div class="head-actions"><div class="mode" aria-label="'+tr('Mode')+'"><button type="button" class="mode-btn ')+(ui.mode==='prep'?'active':'')+'" data-action="mode" data-id="prep" aria-pressed="'+(ui.mode==='prep')+'">'+icon('clip')+(tr('Preparation')+'</button><button type="button" class="mode-btn ')+(ui.mode==='day'?'active':eventDayHint()?'is-today':'')+'" data-action="mode" data-id="day" aria-pressed="'+(ui.mode==='day')+'">'+icon('bolt')+(tr('Event day')+'</button></div><button type="button" class="icon-btn" aria-label="'+tr('Notifications')+'" data-action="notices">')+icon('bell')+notification+'</button></div></div></header>';
}
function summary(board,books) {
  const picks=ui.mode==='day'?dayPicks(board):null;
  const budget = books.totals[me()] || {budget:0,unknown:0,spent:0};
  const goods = board.groups.reduce((sum,c)=>sum+c.products.reduce((n,p)=>n+p.lines.filter(l=>l.owner===me()).reduce((a,l)=>a+l.qty,0),0),0);
  const sold = board.groups.reduce((n,c)=>n+c.products.filter(p=>p.stock==='sold').length,0);
  return '<div class="metrics">'+[
    ['grid','',tr('Circles for this day'),local.circles.filter(c=>c.day===ui.day && (!picks || dayVisible(c,picks))).length],
    ['bag','orange',tr('Items for this day'),goods],
    ['wallet','green',ui.mode==='day'?tr('Amount purchased'):tr('Estimated budget for this day'),yen(ui.mode==='day'?budget.spent:budget.budget)],
    ['bolt','red',tr('Sold-out items'),sold]
  ].map(([mark,color,label,value])=>'<div class="metric"><span class="bubble '+color+'">'+icon(mark)+'</span><div><p>'+label+'</p><strong>'+value+'</strong></div></div>').join('')+'</div>';
}
const xReadTimes=new WeakMap();
function recordXCreditAlert(retryAt) {
  local.xCreditRetryAt=retryAt || Date.now()+15*60000;
  const stamp=Date.now(), noticeId='x-credits:'+Math.floor(stamp/86400000);
  const existing=local.notices.find(n=>n.id===noticeId);
  if (existing) {
    if (existing.resolvedAt) existing.read=false;
    delete existing.resolvedAt;
    delete existing.approximate;
    existing.at=stamp;
  } else local.notices.unshift({id:noticeId,type:'x-credits',at:stamp,title:'X API'});
  if (!existing) {
    flash(tr(xCreditNotice));
    if (typeof Notification!=='undefined' && Notification.permission==='granted') {
      navigator.serviceWorker?.ready.then(reg=>reg.showNotification('コミとも · X API',{
        body:tr(xCreditNotice),tag:noticeId,icon:appBase+'hinata-192.png',data:{provider:true,event:EVENT}
      })).catch(()=>{});
    }
  }
  refreshQuotaNotices();
}
function recordDailyXLimit(reason,retryAt) {
  const key='x-site-limit:'+dailyXMessages.indexOf(reason)+':'+retryAt;
  if (local.notices.some(n=>n.id===key)) return;
  local.notices.unshift({id:key,type:'x-site-limit',at:Date.now(),reason,retryAt});
  refreshQuotaNotices();
}
function restoreQuotaNotices(creditAlertWindow) {
  const previous=dailyXMessages.find(reason=>matchesTranslation(local.mediaError,reason));
  if (previous && local.mediaRetryAt>Date.now()) recordDailyXLimit(previous,local.mediaRetryAt);
  const at=creditAlertWindow || (local.xCreditRetryAt>0?local.xCreditRetryAt-15*60000:0);
  if (!(at>0)) return;
  const key='x-credits:'+Math.floor(at/86400000);
  if (local.notices.some(n=>n.id===key)) return;
  local.notices.unshift({id:key,type:'x-credits',at,approximate:!!creditAlertWindow});
  refreshQuotaNotices();
}
function refreshQuotaNotices() {
  local.notices=local.notices.slice(0,100);
  const panel=dialog.open && dialog.querySelector('[data-quota-notices]');
  if (panel) {
    panel.innerHTML=quotaNoticesHtml();
    if (document.visibilityState==='visible') local.notices.filter(isQuotaNotice).forEach(n=>n.read=true);
  }
  persist();
  refreshBell();
}
function refreshBell() {
  const bell=root.querySelector('[data-action="notices"]');
  if (bell) {
    bell.querySelector('.notice-indicator')?.remove();
    bell.insertAdjacentHTML('beforeend',bellIndicator());
  }
}
function quotaNoticesHtml() {
  const list=local.notices.filter(isQuotaNotice).sort((a,b)=>b.at-a.at);
  if (!list.length) return '';
  return '<h3 class="subheading">'+tr('X API usage alerts')+'</h3>'+list.map(n=>{
    const title=n.type==='x-site-limit'?tr(n.reason):tr('X API reported insufficient credits');
    const detail=n.type==='x-site-limit' && !n.resolvedAt?resetTimeText(n.retryAt):n.resolvedAt?
      tr('Live queries resumed')+' · '+new Date(n.resolvedAt).toLocaleString(languageTag):tr('X previously reported insufficient credits. Retry using the bulk cover and menu search.');
    const when=new Date(n.at).toLocaleString(languageTag)+(n.approximate?' – '+new Date(n.at+15*60000).toLocaleTimeString(languageTag):'');
    return '<div class="update"><div class="update-body"><strong>'+esc(title)+'</strong><p>'+esc(when)+'</p><p>'+esc(detail)+'</p></div></div>';
  }).join('');
}
function notices() {
  const visibleIds = new Set([...local.circles.map(c=>c.id),...activeMembers().flatMap(m=>m.circles.map(c=>c.id))]);
  return local.notices.filter(n=>!isQuotaNotice(n) && n.day===ui.day && (!n.circleId || visibleIds.has(n.circleId)));
}
function noticeDetails(notice) {
  if (notice.type==='meeting') return notice.item;
  if (notice.type==='shortfall') return [notice.item,tr(shortageLabels[notice.reason]),
    tr('Group still needs {qty}',{qty:notice.remaining}),notice.mine?tr('You still need {qty}',{qty:notice.mine}):''].filter(Boolean).join(' · ');
  if (notice.type) return outingNoticeText(notice);
  // Older local backups appended a localized status to the product name.
  const item=notice.item ?? notice.details?.replace(/已切货$/,'');
  const label=stockLabels[notice.stock || 'sold'];
  return [item,label,limitNote(notice)].filter(Boolean).join(' · ');
}
function routeStockAlerts(board) {
  const watches=watchEvents(), alerts=new Map();
  for (const group of board.groups) for (const {circle} of group.variants) {
    const events=watches[circle.id] || [];
    for (const event of events) {
      if (event.type || event.stock!=='sold' || !postUrl(event.source)) continue;
      const key=productKey(event);
      const product=group.products.find(p=>productKey(p)===key);
      if (product ? product.stock!=='sold' || product.stockAt>event.at :
          !event.unlisted || events.some(e=>!e.type && productKey(e)===key && e.at>event.at)) continue;
      alerts.set(group.key+':'+key,{...event,title:[group.name,group.booth].filter(Boolean).join(' · ')});
    }
  }
  const control=ui.mode==='day' && (token || liveEdition())?
    mini(tr('Manage X sync')+' · '+tr(ui.monitor?'On':'Off'),'monitor'):'';
  if (!alerts.size) return control?'<div class="actions">'+control+'</div>':'';
  const rows=[...alerts.values()].sort((a,b)=>b.at-a.at).map(e=>'<div class="update">'+stockBadge(e,true)+
    '<div class="update-body"><strong>'+esc(e.title)+'</strong><p>'+esc(e.name)+' · <a href="'+esc(postUrl(e.source))+
    '" target="_blank" rel="noopener noreferrer">'+tr('Original X post')+' ↗</a></p></div></div>');
  return '<div class="route-stock-alerts" role="status">'+control+rows.slice(0,2).join('')+
    (rows.length>2?'<details><summary>'+tr('Stock updates')+' ('+rows.length+')</summary>'+rows.slice(2).join('')+'</details>':'')+'</div>';
}
function updateList(limit,linkToRoute=false) {
  const list = notices().slice(0,limit);
  return list.length ? list.map(n=>{
    const stock=n.stock || 'sold';
    const routeLink=linkToRoute && !n.type && eventDays.includes(n.day)?mini(tr('Event route'),'stock-day',n.day):'';
    return '<div class="update"><span class="bubble '+(stockColors[stock] || 'red')+'">'+icon('bolt')+'</span><div class="update-body"><strong>'+esc(n.title)+'</strong><p>'+esc(noticeDetails(n))+'</p>'+(n.source?'<p><a href="'+esc(n.source)+'" target="_blank" rel="noopener noreferrer">'+tr('Original X post')+'</a></p>':'')+'</div>'+(n.type==='meeting'?mini(tr('View group meetup'),'outing-meeting-day',n.day):n.type==='shortfall'?mini(tr('View group assignments'),'task-day',n.day):n.type?'':stockBadge({stock},true))+routeLink+'</div>';
  }).join('') : '<p class="panel-text">'+tr('No booth or stock updates for this day.')+'</p>';
}
function sides(board) {
  const names = board.people.filter(p=>p.activeDays.includes(ui.day));
  return ('<aside class="stack"><section class="card side"><div class="side-head"><div><h2>'+tr('Booth and stock updates')+'</h2><p>'+tr('X posts and manual stock updates')+'</p></div>')+pill(offlineOnly()?tr('Manual updates only'):ui.monitor && providerAvailable('x') && providerAvailable('ai') && (token || liveEdition())?tr('Monitoring'):tr('Waiting to sync'),ui.monitor && providerAvailable('x') && providerAvailable('ai') && (token || liveEdition())?'green':'gray')+'</div>'+updateList(2)+'<div class="rule"></div>'+button(tr('Manage X sync'),'monitor',{class:'wide',icon:'x'})+('</section><section class="card side"><div class="side-head"><div><h2>'+tr('Members attending this day')+'</h2><p>')+esc(snapshot?.team?.name || tr('On this device'))+'</p></div>'+pill(names.length+(' '+tr('members')),'blue')+'</div>'+names.map((p,i)=>'<div class="member-line">'+avatar(p.name,i)+'<div class="grow"><strong>'+esc(p.name)+'</strong><p>'+esc([p.starts[ui.day]?zoneLabel(p.starts[ui.day]):tr('No starting hall set'),p.tickets?.[ui.day]?ticketLabel(p.tickets[ui.day]):''].filter(Boolean).join(' · '))+'</p></div>'+(p.id===me()?pill(tr('You'),'gray'):'')+'</div>').join('')+'<div class="rule"></div>'+button(tr('Manage group'),'manage-group',{class:'wide',icon:'team'})+'</section></aside>';
}
const archiveSample = circle => EVENT==='C108' && c108Samples.find(sample=>sameCircle(circle,sample));
const circleArtist=circle=>circle?.artist || ((EVENT==='C108' || inheritedEdition(circle)==='C108') && c108Samples.find(sample=>sameCircleIdentity(sample,circle))?.artist) || '';
const sampleKey = (sample,index) => 'sample:'+sample.id+':'+index;
const sampleCircle = sample => local.circles.find(circle=>sameCircle(circle,sample));
function menuPreview(p,group) {
  if (!group || p.privateHistory || p.art || p.preview) return p;
  const shared=stockFor(p,group);
  return shared.preview || shared.art?{...p,preview:shared.preview,art:shared.art}:p;
}
function galleryArtwork(p,circle,fromSample,large=false,group) {
  const publicArt=fromSample || (circle && sharedProduct(circle,p));
  const image=menuPreview(p,group);
  return productArtwork(image,p.id,!!image.preview || (!!artworkCrop(image.art) && (publicArt || image!==p)),false,large);
}
function archiveShowcase(groups) {
  const samples=c108Samples.filter(sample=>sample.day===ui.day);
  const planLink=ui.mode==='prep'?'<a class="btn" href="#purchase-overview">'+tr('View shopping list')+'</a>':'';
  return ('<section class="card c108-gallery" id="c108-gallery"><div class="card-head"><div><h2>'+tr('C108 circle gallery')+'</h2><p>'+esc(dateLabel())+' · '+tr('Select an item name to add it to your shopping list.')+'</p></div><div class="actions">')+planLink+importButtons()+'</div></div><div class="c108-grid">'+samples.map(sample=>{
    const circle=sampleCircle(sample);
    return '<article class="sample-circle"><div class="sample-heading"><a class="sample-cover" href="'+esc(sample.coverSource||sample.source)+'" target="_blank" rel="noopener noreferrer" title="'+tr(sample.coverLabel)+'">'+
    productArtwork({name:sample.name+' · '+tr(sample.coverLabel),art:sample.cover},'',true,false)+
    '</a><div class="grow"><h3>'+esc(sample.name)+'</h3><p>'+esc(sample.artist)+('</p><p class="sample-cover-credit">')+tr(sample.coverLabel)+'</p>'+
    '<div class="sample-links">'+mini(zoneLabel(sample.hall)+' '+sample.booth,'map-sample',sample.id)+
    mini(tr(circle?'Manage followed circle':'Saved circles'),circle?'circle-open':'archive-follow',circle?.id || sample.id,sample.day)+'<a href="'+sample.source+('" target="_blank" rel="noopener noreferrer">'+tr('Original post ↗')+'</a></div></div></div>')+
    '<div class="sample-products">'+sample.products.map((product,i)=>{
      const saved=circle?.products.find(p=>!p.privateHistory && productKey(p)===productKey(product));
      const group=groups.find(g=>g.shared && g.variants.some(v=>v.circle.id===circle?.id));
      return galleryProduct(circle,saved?{...product,...saved}:product,group,sampleKey(sample,i));
    }).join('')+'</div></article>';
  }).join('')+(samples.length?'':'<p class="empty">'+tr('No gallery samples for this day yet.')+'</p>')+'</div></section>';
}
const boughtQuantity = p => {
  const members=activeMembers().map(member=>member.id===me()?{...member,claims:local.claims}:member);
  const bought=sharedReceipts(members,me()+':'+p.id,p.qty).reduce((sum,receipt)=>sum+receipt.qty,0);
  return Math.max(p.bought || 0,bought);
};
const planCount = products => products.reduce((sum,p)=>sum+(p.privateHistory?0:p.qty),0);
function planningFields(p,key=p.id) {
  const min=p.id?boughtQuantity(p):0, count=p.qty || 0;
  const pid=esc(key);
  const toggle='<label class="plan-check"><input type="checkbox" data-plan-change="select" data-id="'+pid+'" aria-label="'+esc(tr('Select')+' '+p.name)+'" '+(count?'checked ':'')+(min?'disabled':'')+'><strong>'+esc(p.name)+'</strong></label>';
  const step=(delta,symbol,label,disabled)=>'<button type="button" data-action="plan-step" data-id="'+pid+'" data-delta="'+delta+'" aria-label="'+esc(tr(label)+' · '+p.name)+'"'+(disabled?' disabled':'')+'>'+symbol+'</button>';
  const quantity='<div class="plan-qty">'+step(-1,'−','Decrease quantity',count<=min)+'<input type="number" inputmode="numeric" min="'+min+'" max="99" value="'+count+'" data-plan-change="qty" data-id="'+pid+'" aria-label="'+esc(tr('Desired quantity')+' · '+p.name)+'">'+step(1,'+','Increase quantity',count>=99)+'</div>';
  return {min,toggle,quantity};
}
const stockFor=(p,group)=>group?.products.find(item=>item.key===productKey(p)) || p;
function matchingMenu(circle,p) {
  if (!circle || p.privateHistory) return '';
  if (p.art?.url) {
    const page=menuPages(circle).find(page=>page.url===p.art.url);
    return page?localArtwork(page.type,circle.id):'';
  }
  return postUrl(p.source) && postUrl(p.source)===postUrl(circle.menuSource)?localArtwork('menu',circle.id):'';
}
function galleryProduct(circle,p,group,key=p.id) {
  const sample=key.startsWith('sample:');
  const shared=!!circle && sharedProduct(circle,p);
  const stock=stockFor(p,shared?group:null);
  const {toggle,quantity}=planningFields(p,key);
  const cardStatus=stockBadge(stock) || (shared?pill(tr('Group'),'blue'):'');
  const art=galleryArtwork(p,circle,sample,false,group);
  const sheet=!art && matchingMenu(circle,p);
  const label=tr(sheet?fullMenuLabel:'View item image')+' · '+p.name;
  const thumbnail=art || (sheet?'<span class="artwork-frame">'+localImage(sheet,tr('Menu sheet'))+'</span>':'');
  const photo=thumbnail?'<button class="gallery-image'+(sheet?' gallery-sheet':'')+'" type="button" data-action="gallery-preview" data-id="'+esc(key)+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+thumbnail+'</button>':
    '<div class="gallery-image gallery-placeholder" role="img" aria-label="'+esc(tr('No item image'))+'">—</div>';
  return '<article class="sample-product gallery-product'+(p.qty?' selected':'')+'" data-plan-product="'+esc(key)+'">'+photo+
    '<div class="gallery-product-body">'+toggle+'<div class="gallery-controls"><div class="gallery-price"><span>'+esc(p.price==null?tr('Price to confirm'):yen(p.price))+'</span>'+(p.adult?pill('18+','gray'):'')+cardStatus+'</div>'+
    '<button class="gallery-memo" type="button" data-action="gallery-memo" data-id="'+esc(key)+'">'+tr(p.memo?'Edit note':'Add note')+'</button>'+quantity+'</div>'+
    (stock.limit?'<p class="stock-hint">'+esc(limitNote(stock))+'</p>':'')+
    (p.memo?'<p class="gallery-note">'+esc(p.memo)+'</p>':'')+'</div></article>';
}
function planProducts(circle,products,group,{edit=false}={}) {
  return products.map(p=>{
    const shared=sharedProduct(circle,p);
    const stock=stockFor(p,shared?group:null);
    const {min,toggle,quantity}=planningFields(p);
    const details=[p.kind==='set'?tr('Set'):tr('Single'),p.price==null?tr('Price to confirm'):yen(p.price),p.privateHistory?tr('Private purchase history'):shared?tr('Shared'):tr('On this device')];
    if (riskStock(stock.stock)) details.push(stockLabels[stock.stock]);
    if (stock.limit) details.push(limitNote(stock));
    if (min && !p.privateHistory) details.push(tr('Bought')+' × '+min);
    return '<div class="plan-item" data-plan-product="'+esc(p.id)+'">'+productArtwork(menuPreview(p,group),p.id,shared || !!group && !p.art && !p.privateHistory)+'<div class="grow">'+(p.privateHistory?'<strong>'+esc(p.name)+'</strong>':toggle)+'<small>'+esc(details.join(' · '))+'</small></div>'+(p.privateHistory?'':quantity)+(edit?mini(tr('Edit'),'plan-edit',p.id):'')+'</div>';
  }).join('');
}
function purchaseOverview() {
  const plan=plannedPurchases(local.circles,[ui.day]);
  const count=qty=>qty+' '+(locale==='en' && qty===1?'item':tr('Unit count suffix'));
  const total=plan.reduce((sum,day)=>sum+day.qty,0);
  const sections=plan.map(({day,entries})=>{
    const lists=entries.map(({circle,products})=>{
      const artist=circleArtist(circle);
      return '<div class="purchase-overview-circle"><strong>'+esc(circle.name)+'</strong>'+(artist?'<span class="purchase-overview-artist">'+esc(artist)+'</span>':'')+
        '<ul>'+products.map(p=>'<li><span>'+esc(p.name)+'</span><span>× '+p.qty+'</span></li>').join('')+'</ul></div>';
    }).join('');
    return '<div class="purchase-overview-day" data-day="'+day+'">'+lists+'</div>';
  }).join('');
  return '<section id="purchase-overview" class="card" tabindex="-1" aria-labelledby="purchase-overview-title"><div class="card-head"><div><h2 id="purchase-overview-title">'+tr('My shopping list')+'</h2><p>'+esc(dateLabel())+'</p></div>'+pill(count(total),'blue')+'</div><div class="panel">'+(sections || '<p class="panel-text">'+tr('No items selected yet.')+'</p>')+'</div></section>';
}
function needsInheritedBooth(circle) {
  return !!(inheritedEdition(circle) && handle(circle.x) && !(circle.day && circle.hall && circle.booth));
}
const needsPersonalPlacement=circle=>!!handle(circle.x) && (placementPending(circle) || needsInheritedBooth(circle));
function inferredHall(day,booth,multi=false) {
  const upper=corporateHall(booth,EVENT);
  if (upper) return upper;
  if (!eventDays.includes(day) || !booth) return '';
  const unique=locateBooth({day,booth},EVENT);
  if (unique) return unique.hall;
  // A and a may be distinct blocks. Match the exact case in the floor plan
  // only when the ordinary case-insensitive lookup was ambiguous.
  if (multi && EVENT==='C109' && /^[a-z]-[0-9]{2}(?:ab|a|b)$/i.test(booth)) {
    const area=/^[A-Z]/.test(booth)?venueId.east:venueId.south;
    return locateBooth({day,booth,hall:area},EVENT)?.hall || '';
  }
  return '';
}
function fillInheritedBooth(circle,result,fromStoredName=false) {
  const {day:announcedDay,hall:rawHall,booth:rawBooth}=result.placement || {};
  const day=announcedDay || (corporateHall(rawBooth,EVENT)?circle.day:0);
  const booth=boothName(rawBooth), source=placementSource(result.source,circle.x);
  const hall=hallName(rawHall) || (!rawHall && inferredHall(day,booth));
  if (!source && !fromStoredName) return 'missing';
  if (!day && hall && corporateHall(booth,EVENT)===hall && !circle.day && compatiblePlacement(circle,{hall,booth})) {
    Object.assign(circle,{hall,booth});
    if (source) circle.boothSource=source;
    return 'chooseDay';
  }
  if (!eventDays.includes(day)) return 'missing';
  if (!rawHall && !hall) {
    if (!compatiblePlacement(circle,{day,booth})) return 'different';
    circle.day=day;
    if (booth) circle.booth ||= booth;
    if (source) circle.boothSource=source;
    return 'found';
  }
  if (!hall || !booth) return 'missing';
  if (!compatiblePlacement(circle,{day,hall,booth})) return 'different';
  circle.day ||= day;
  if (!circle.hall || hall.startsWith(circle.hall) && hall.length>circle.hall.length) circle.hall=hall.length>1?hall:locateBooth({day,hall,booth},EVENT)?.hall || hall;
  if (!circle.booth || (/\d$/.test(circle.booth) && /[ab]$/i.test(booth))) circle.booth=booth;
  if (source) circle.boothSource=source;
  circle.placementEdition=EVENT;
  delete circle.reviewBooth;
  return 'found';
}
const boothLookupLabels={
  chooseDay:'Choose a visit day for this corporate booth.',
  missing:'No confirmed booth for this edition on X yet',
  ambiguous:'X has conflicting booth announcements. Check the posts.',
  different:'The X announcement differs from your entry. Please check.',
  error:'The attendance day lookup on X could not be completed.'
};
function boothLookupNote(circle) {
  if (!needsPersonalPlacement(circle)) return '';
  const account=handle(circle.x);
  const label=boothLookupLabels[local.boothSearch?.[account]?.status];
  return label?'<p class="inherit-lookup">'+tr(label)+'</p>':'';
}
function inheritedView() {
  if (!priorEdition) return '';
  const carried=local.circles.filter(circle=>inheritedEdition(circle)===priorEdition);
  const pending=carried.filter(c=>c.reviewBooth || placementPending(c)).length;
  const summary=carried.length?tr('{pending} to confirm · {confirmed} listed on their event days',{pending,confirmed:carried.length-pending}):tr('Circles followed in this browser during the previous edition carry over automatically.');
  return '<section class="card inherit-card"><div class="card-head"><div><h2>'+tr('Circles carried over from {event}',{event:priorEdition})+'</h2><p>'+summary+'</p></div><a class="btn" href="'+editionPath(priorEdition)+'">'+tr('View {event} list',{event:priorEdition})+'</a></div></section>';
}

function profileForm() {
  const current=local;
  const days=DAYS.map((label,i)=>{
    const day=i+1;
    return '<div class="entry-day" role="group" aria-label="'+esc(label)+'">'+check(tr('Attend')+' '+label,'day'+day,current.activeDays.includes(day))+
      select(tr('Entry ticket'),'ticket'+day,ticketOptions(current.tickets?.[day] || ''))+
      select(tr('My starting hall'),'start'+day,hallOptions(current.starts?.[day] || ''))+'</div>';
  }).join('');
  modal(tr('Attendance, tickets and starting halls'),form('profile',
    input(tr('My nickname'),'name',current.name,'required maxlength="32"')+
    (token && saved.memberId===memberId && saved.previousNickname && current.name==='我'?
      button(tr('Use previous nickname')+' · '+saved.previousNickname,'previous-nickname'):'')+
    '<p class="form-note">'+tr('Choose a ticket and starting hall for each day. The starting hall helps plan routes and suggest buyers.')+'</p>'+
    (hasPlanningGroup()?'<p class="form-note">'+tr('Only attending members with a ticket set for the day are suggested as buyers.')+'</p>':'')+
    days+'<a href="'+editionTickets(EVENT)+'" target="_blank" rel="noopener noreferrer">'+tr('Official entry information')+' ↗</a>',
    tr('Save')));
}

// Preview and commit use the same subset, before merging, clearing samples or scheduling lookups.
function catalogSelection({circles,colors},fields) {
  const mapping=new Map();
  if (!colors.length) return {selected:circles,mapping};
  colors.forEach((color,i)=>{
    if (fields.has('include'+i)) mapping.set(color,fields.get('color'+i) || '');
  });
  const selected=circles.filter(c=>mapping.has(c.color || ''));
  return {selected,mapping};
}
function catalogPreview(parsed) {
  const grouped=new Map();
  for (const circle of parsed.circles) {
    const key=circle.color || '';
    if (!grouped.has(key)) grouped.set(key,[]);
    grouped.get(key).push(circle.name);
  }
  const colors=[...grouped.keys()].filter(Boolean).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  if (colors.length && grouped.has('')) colors.push('');
  const choose=colors.map((color,i)=>{
    const stored=color && local.catalogColors?.[color];
    const names=grouped.get(color);
    const hex=parsed.palette?.get(color) || color;
    const identifier=!color?tr('No color'):/^\d+$/.test(color)?tr('Color code {id}',{id:color}):color;
    const swatch=/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/.test(hex)?
      '<svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="6" fill="'+hex+'"/></svg>':'';
    return '<div class="catalog-color">'+check('<span>'+swatch+esc(identifier)+' ('+names.length+')</span>','include'+i,colors.length===1)+
      '<select name="color'+i+'" aria-label="'+esc(identifier+' · '+tr('Visit priority'))+'">'+
      option('',tr('Keep existing priority'),typeof stored==='string'?stored:'')+priorityOptions(stored)+'</select><small>'+
      esc(names.slice(0,4).join('、')+(names.length>4?' …':''))+'</small></div>';
  }).join('');
  const skipped=parsed.skipped.length?'<details class="book-details"><summary>'+esc(tr('{count} unrecognized rows',{count:parsed.skipped.length}))+'</summary><p>'+esc(parsed.skipped.join('、'))+'</p></details>':'';
  const row=c=>'<div class="payment"><strong>'+esc(c.name)+'</strong><span>'+esc([dateLabel(c.day) || tr('Date unconfirmed'),c.hall?zoneLabel(c.hall):'',c.booth].filter(Boolean).join(' · '))+'</span></div>';
  const context={circles:parsed.circles,colors};
  modal(tr('Confirm favorites import'),form('catalog-confirm','<p class="form-note">'+tr('Found')+' '+parsed.circles.length+' '+tr('Circle count suffix with period')+'</p>'+(canCheckImports()?'<p class="form-note">'+esc(tr(csvMediaNote))+'</p>':'')+cleanupPreview()+skipped+
    (choose?'<fieldset class="catalog-colors"><legend>'+tr('Colors to import')+'</legend><p class="form-note">'+
      tr('Only checked colors will be imported. Choosing a priority also checks that color.')+'</p>'+
      (colors.length>1?check(tr('Select all colors'),'all-colors',false):'')+choose+
      check(tr('Override local priorities'),'overwrite-labels')+'<p class="form-note">'+tr('By default, priorities you set manually for this event are kept. Select this to update them using the colors you assigned above.')+'</p></fieldset>':'')+
    '<div class="catalog-preview"></div>',tr('Import to this device')),context);
  const node=dialog.querySelector('[data-form=catalog-confirm]');
  const all=node.elements.namedItem('all-colors');
  const boxes=[...node.querySelectorAll('.catalog-color input')];
  function refresh() {
    const {selected}=catalogSelection(context,new FormData(node));
    if (all) {
      all.checked=selected.length===context.circles.length;
      all.indeterminate=!!selected.length && !all.checked;
    }
    const rest=selected.slice(12);
    node.querySelector('.catalog-preview').innerHTML=selected.slice(0,12).map(row).join('')+
      (rest.length?'<details class="book-details"><summary>'+esc(tr('Show {count} more circles',{count:rest.length}))+'</summary>'+rest.map(row).join('')+'</details>':'');
    const submit=node.querySelector('[type=submit]');
    submit.disabled=!selected.length;
    submit.textContent=tr('Import to this device')+' ('+selected.length+'/'+context.circles.length+')';
  }
  node.addEventListener('change',({target})=>{
    if (target===all) for (const box of boxes) box.checked=all.checked;
    if (target.matches('.catalog-color select')) target.closest('.catalog-color').querySelector('input').checked=true;
    refresh();
  });
  refresh();
}

function circleListProducts(circle,scope=ui.visibility) {
  return scope==='all'?circle.products:circle.products.filter(product=>sharedProduct(circle,product)===(scope==='group'));
}

const circleCollator=new Intl.Collator('ja',{numeric:true,sensitivity:'base'});
const sortColumns={name:'Circle',booth:'Booth',scope:'Visibility',status:'Status'};
function circleSortHeader() {
  return '<div class="list-head sort-head">'+Object.entries(sortColumns).map(([key,label])=>{
    const selected=ui.sortColumn===key;
    const action=tr(selected && !ui.sortDesc?'Sort by {column}, descending':'Sort by {column}, ascending',{column:tr(label)});
    return '<button type="button" data-action="circle-sort" data-id="'+key+'" aria-label="'+esc(action)+'" aria-pressed="'+selected+'">'+esc(tr(label))+'<span aria-hidden="true">'+(selected?(ui.sortDesc?'↓':'↑'):'↕')+'</span></button>';
  }).join('')+'</div>';
}
function importButtons() {
  return '<div class="circle-imports">'+importXButton()+menuImportButton()+'</div>';
}
const convertLabel='Auto-crop manual items';
const manualItems=c=>c.products.filter(p=>!p.privateHistory && !artworkCrop(p.art));
function canConvert(c) {
  return !offlineOnly() && viewer.paid!==false && !isDemoCircle(c) &&
    (!liveEdition() || trialService.real(c)) && manualItems(c).length>0;
}
function convertButton(c) {
  if (!(c?canConvert(c):local.circles.some(canConvert))) return '';
  return button(tr(convertLabel),'convert-items',{id:c?.id,icon:'refresh',class:'convert-items'});
}
function chooseConversion(target) {
  if (artworkBatch) return flash(mediaStatus());
  const circles=local.circles.filter(c=>(!target || c.id===target) && canConvert(c));
  if (!circles.length) return;
  modal(tr(convertLabel),form('convert-circles',
    '<p class="form-note">'+esc(tr('Check X for the selected circles. Missing covers and menus are saved first. Review item matches before applying crops.'))+'</p>'+
    (liveEdition()?'<p class="form-note">'+esc(mediaStatus())+'</p>':'')+
    circles.map((c,i)=>check(esc([c.name,dateLabel(c.day),c.booth].filter(Boolean).join(' · ')),'circle'+i,circles.length===1)).join(''),
    tr('Find covers and menus')),{circles});
}
// A group upload can acknowledge a cover or thumbnail while the review is open.
// Only ignore its queue flag. Edits to the list or sharing still invalidate the review.
const conversionState=c=>JSON.stringify(c,(key,value)=>key==='previewChange'?undefined:value);
function conversionReview(run) {
  const priceText=p=>p.price==null?tr('Price to confirm'):yen(p.price);
  const sections=run.reviews.map(({circle,items,manual},i)=>{
    const rows=items.map((p,j)=>{
      const same=q=>titleKey(p.name)===titleKey(q.name);
      const match=manual.filter(same);
      const unique=match.length===1 && items.filter(same).length===1 && circle.products.filter(q=>!q.privateHistory && same(q)).length===1;
      const selected=unique && (match[0].price==null || p.price==null || match[0].price===p.price)?manual.indexOf(match[0]):'';
      const add=circle.products.some(q=>!q.privateHistory && same(q))?'':option('new',tr('Add as a new private item'),selected);
      return '<div class="payment x-preview-item">'+productArtwork(p,'',true,false)+'<div class="grow">'+
        select(esc(p.name+' · '+priceText(p)),'match'+i+'-'+j,option('',tr('Skip'),selected)+add+
          manual.map((q,k)=>option(k,(k+1)+'. '+q.name+' · '+priceText(q)+' × '+(q.qty || 0),selected)).join(''))+'</div></div>';
    });
    return '<section><h3 class="subheading">'+esc([circle.name,dateLabel(circle.day),circle.booth].filter(Boolean).join(' · '))+'</h3>'+rows.join('')+'</section>';
  });
  const groupNote=token && run.reviews.some(r=>r.circle.shared)?
    '<p class="form-note">'+esc(tr('Shared covers and item crops sync automatically. New items stay private.'))+'</p>':'';
  return form('convert-review','<p class="form-note">'+esc(tr('Choose the matching manual item for each crop. Selected images will be replaced. Quantities, notes, purchases and sharing stay intact.'))+'</p>'+groupNote+sections.join(''),tr('Apply selected crops'));
}
async function applyConversion(context,field) {
  const {reviews}=context.batch,profile=viewer,scope=local;
  const files=new Map(),sheets=new Map(),plans=[];
  const changed='Your list changed. Please try again.';
  const current=()=>viewer===profile && local===scope && dialog.open && currentModal===context && !backupRestoring &&
    plans.every(({circle,snapshot})=>local.circles.includes(circle) && conversionState(circle)===snapshot);
  for (const [i,review] of reviews.entries()) {
    const {circle,items,manual,source}=review;
    const products=[...circle.products],used=new Set();
    for (const [j,item] of items.entries()) {
      const choice=field('match'+i+'-'+j);
      if (!choice) continue;
      const original=manual[choice];
      const same=q=>!q.privateHistory && titleKey(q.name)===titleKey(item.name);
      let product;
      if (choice==='new') {
        if (products.some(same)) throw Error(tr('Each item can only be matched once.'));
        putProducts({products},[item],source,false);
        product=products.at(-1);
      } else {
        if (!original || !products.includes(original) || used.has(original.id)) throw Error(tr('Each item can only be matched once.'));
        product={...original,art:item.art};
        // Group task keys and receipts depend on the saved name and kind.
        if (!sharedProduct(circle,original) && !original.bought && !products.some(q=>q!==original && same(q))) {
          product.name=cleanName(item.name);
          product.kind=item.kind==='set'?'set':'single';
        }
        if (sharedProduct(circle,original)) product.previewChange='replace';
        product.source ||= source;
        product.price ??= price(item.price);
        if (item.adult) product.adult=true;
        products[products.indexOf(original)]=product;
      }
      used.add(product.id);
      const url=item.art.url;
      if (!sheets.has(url)) sheets.set(url,[]);
      sheets.get(url).push({circle,product});
    }
    if (used.size) plans.push({...review,products});
  }
  if (!plans.length) throw Error(tr('Select at least one item.'));
  // Prepare all crops before replacing even one custom thumbnail.
  for (const [url,jobs] of sheets) {
    if (!current()) throw Error(tr(changed));
    const page=menuPages(jobs[0].circle).find(p=>p.url===url);
    const saved=page && localArtworkBlob(page.type,jobs[0].circle.id);
    const image=await openArtwork(saved || await readPublicPhoto(artworkUrl(url)));
    try {
      for (const {product} of jobs) files.set('product:'+product.id,await image.product(product.art.box));
    } finally { image.close(); }
  }
  await restoreBackupArtwork(profile,files,()=>{
    if (!current()) throw Error(tr(changed));
    const rollback=()=>{
      for (const {circle,previous} of plans) circle.products=previous;
      persist();
    };
    for (const plan of plans) {
      plan.previous=plan.circle.products;
      plan.circle.products=plan.products;
    }
    if (!persist()) {
      rollback();
      throw Error(tr('Could not save the image on this device.'));
    }
    return rollback;
  },new Set(),{replace:true});
  if (viewer!==profile || scope!==local) return;
  for (const {circle,result,source} of plans) {
    if (source) circle.menuAnalyzedPost=source;
    recordMenuAnalysis(circle,result);
  }
  finish(tr('Item crops saved: {count}',{count:files.size}),plans.some(p=>p.circle.shared));
  queueTeamImages();
}

const reviewMenuLabel='Review updated menu';
const postNumber=url=>BigInt(postUrl(url).split('/').at(-1) || 0);
function pendingMenuRevision(c) {
  const r=c.menuRevision;
  if (r && r.event===EVENT && r.account===handle(c.x) && r.day===c.day && r.booth===c.booth && r.hall===c.hall &&
      r.base===postUrl(c.menuSource) && postNumber(r.source)>postNumber(r.base)) return r;
}
function revisionButton(c) {
  return pendingMenuRevision(c)?button(tr(reviewMenuLabel),'menu-revision',{id:c.id,class:'convert-items'}):'';
}
function revisionItems(result,pages) {
  return (result.items || []).filter(p=>cleanName(p.name)).map(p=>{
    const item={name:cleanName(p.name),kind:p.kind==='set'?'set':'single',price:price(p.price)};
    if (p.adult) item.adult=true;
    if (artworkCrop(p.art) && pages.some(page=>page.url===p.art.url)) item.art={url:p.art.url,box:p.art.box};
    return item;
  });
}
// Both a repeat import and a refresh can return a newer album. Never let an
// older response, or a replay of the reviewed post, re-add skipped products.
function stageMenuRevision(circle,result,repair=false) {
  const source=postUrl(result.source);
  const pending=pendingMenuRevision(circle);
  if (pending && postNumber(source)<=postNumber(pending.source)) return tr(reviewMenuLabel);
  const base=postUrl(circle.menuSource);
  if (base && (!source || postNumber(source)<postNumber(base))) return tr('No newer menu found');
  if (base && source===base && circle.reviewedMenuSource===base && !repair) return tr('No newer menu found');
  if (base && source!==base && circle.products.some(p=>!p.privateHistory)) {
    const pages=menuPages({menuArt:result.menuArt}),items=revisionItems(result,pages);
    if (!pages.length || differentPlacement(circle,result) || (result.account && handle(result.account)!==handle(circle.x))) {
      return tr('Check the booth before updating the menu.');
    }
    if (!items.length) return tr(analysisMessages.get(result.analysisIssue) || 'No matching crops found. Your items were kept.');
    const menuArt={url:pages[0].url,pages:pages.slice(1).map(p=>p.url)};
    circle.menuRevision={base,source,menuArt,items,event:EVENT,account:handle(circle.x),
      day:circle.day,booth:circle.booth,hall:circle.hall};
    return tr(reviewMenuLabel);
  }
}
function reviewRevision(circle) {
  const revision=pendingMenuRevision(circle);
  if (!revision) return;
  const existing=circle.products.filter(p=>!p.privateHistory);
  const cost=p=>p.price==null?tr('Price to confirm'):yen(p.price);
  const changes=revision.items.map(item=>{
    const same=p=>titleKey(p.name)===titleKey(item.name);
    const matches=existing.filter(same),old=matches[0];
    const ambiguous=matches.length>1 || revision.items.filter(same).length>1 || (old && productKey(item)!==productKey(old));
    const canPrice=old && !boughtQuantity(old) && old.paid==null && item.price!=null && item.price!==old.price;
    return {item,old,ambiguous,canPrice};
  });
  const rows=changes.map(({item,old,ambiguous,canPrice},i)=>{
    const label=esc(item.name+' · '+(old && !ambiguous && old.price!==item.price?cost(old)+' → ':'')+cost(item));
    const action=ambiguous?esc(tr('Unclear match · kept unchanged')):
      !old?check(esc(tr('Add as a new private item')),'item'+i,true):
      (item.art?check(esc(tr('Replace crop')),'item'+i,!!artworkCrop(old.art)):'')+
      (canPrice?check(esc(tr('Use new price')),'price'+i,false):'');
    return '<div class="payment x-preview-item">'+productArtwork(item,'',true)+'<div class="grow"><b>'+label+'</b>'+action+'</div></div>';
  });
  const omitted=existing.filter(p=>!changes.some(({item})=>titleKey(item.name)===titleKey(p.name)));
  const note=omitted.length?'<p class="form-note">'+esc(tr('Not on this menu · kept unchanged'))+'<br>'+esc(omitted.map(p=>p.name).join(' · '))+'</p>':'';
  const group=circle.shared?'<p class="form-note">'+esc(tr('Shared covers and item crops sync automatically. New items stay private.'))+'</p>':'';
  modal(circle.name+' · '+tr(reviewMenuLabel),form('menu-revision',
    '<a class="artwork-source" href="'+esc(postUrl(revision.source))+'" target="_blank" rel="noopener noreferrer">'+tr('Original X post')+' ↗</a>'+
    '<p class="form-note">'+esc(tr('Replace the menu pages and apply only checked changes. Quantities, notes and purchases stay intact.'))+'</p>'+
    group+rows.join('')+note,tr('Apply updated menu')),{circle,revision,changes,snapshot:conversionState(circle)});
}
async function applyRevision(context,field) {
  const {circle,revision,changes,snapshot}=context,profile=viewer,scope=local;
  const current=()=>viewer===profile && local===scope && dialog.open && currentModal===context && !backupRestoring &&
    local.circles.includes(circle) && pendingMenuRevision(circle)===revision && conversionState(circle)===snapshot;
  const verify=()=>{
    if (!current() || changes.some(({old,canPrice},i)=>canPrice && field('price'+i) && boughtQuantity(old))) {
      throw Error(tr('Your list changed. Please try again.'));
    }
  };
  verify();
  const products=[...circle.products],crops=[],files=new Map();
  for (const [i,{item,old,ambiguous,canPrice}] of changes.entries()) {
    if (ambiguous) continue;
    const selected=field('item'+i);
    if (!old) {
      if (!selected) continue;
      putProducts({products},[item],revision.source,false);
      if (item.art) crops.push(products.at(-1));
      continue;
    }
    const product={...old};
    if (selected && item.art) {
      product.art=item.art;
      product.source=revision.source;
      if (item.adult) product.adult=true;
      if (sharedProduct(circle,old)) product.previewChange='replace';
      crops.push(product);
    }
    if (canPrice && field('price'+i)) product.price=item.price;
    products[products.indexOf(old)]=product;
  }
  // Decode each page once. A failed download leaves both the old album and the review in place.
  const pages=menuPages(revision);
  for (const page of pages) {
    verify();
    const image=await openArtwork(await readPublicPhoto(artworkUrl(page.url)));
    try {
      files.set(page.type+':'+circle.id,await image.menu());
      for (const p of crops) if (p.art.url===page.url) files.set('product:'+p.id,await image.product(p.art.box));
    } finally { image.close(); }
  }
  const obsolete=new Set(savedMenuTypes(circle.id).map(type=>type+':'+circle.id).filter(key=>!files.has(key)));
  await restoreBackupArtwork(profile,files,()=>{
    verify();
    const previous={...circle};
    const rollback=()=>{
      for (const key of Object.keys(circle)) if (!(key in previous)) delete circle[key];
      Object.assign(circle,previous);
      persist();
    };
    Object.assign(circle,{products,menuArt:revision.menuArt,menuSource:revision.source,
      latestMenuSource:revision.source,menuAnalyzedPost:revision.source,reviewedMenuSource:revision.source});
    delete circle.menuRevision;
    recordMenuAnalysis(circle,revision);
    if (!persist()) { rollback(); throw Error(tr('Could not save the image on this device.')); }
    return rollback;
  },obsolete,{replace:true});
  if (viewer!==profile || scope!==local) return;
  finish(tr('Saved on this device.'),circle.shared);
  queueTeamImages();
}

function artworkUpdateButton() {
  if (offlineOnly() || !local.circles.some(c=>!isDemoCircle(c))) {
    return button(tr(batchTitle),'batch-open',{icon:'refresh'});
  }
  return '<button type="button" class="batch-update" data-action="batch-open" aria-busy="false" aria-labelledby="batch-title" aria-describedby="batch-hint">'+
    '<span class="batch-symbol">'+icon('refresh')+'</span><span class="batch-copy">'+
    '<span class="batch-heading"><strong id="batch-title">'+esc(tr(batchTitle))+'</strong><b class="batch-percent" aria-hidden="true"></b></span>'+
    '<span id="batch-hint" aria-live="polite"><span class="batch-count"></span><span class="batch-current"></span></span>'+
    '<progress aria-hidden="true" max="1" value="0"></progress></span>'+icon('chevron')+'</button>';
}
function editionCircleTools() {
  return '<section class="card edition-circle-tools"><h2>'+esc(EVENT)+' · '+tr('Manage circles across all days')+'</h2>'+button(tr('{count} circles this edition',{count:local.circles.length}),'list-edition',{class:'edition-count',id:'management'})+'<div class="actions">'+scanButton()+convertButton()+button(tr('View this event’s images'),'gallery-inventory')+button(tr('Import favorites'),'import',{icon:'upload'})+button(tr('Add manually'),'circle-new',{icon:'plus'})+importButtons()+'<p class="artwork-progress" role="status" data-artwork-progress></p></div></section>';
}
function circlesView(board) {
  const overview=ui.mode==='prep'?purchaseOverview():'';
  const archive=showArchive?archiveShowcase(board.groups):'';
  return '<div class="stack">'+overview+(ui.mode==='prep'?outings.preparation(board,ui.day):'')+archive+
    circleList(board)+'</div>';
}
function dayFilterNote() {
  return ui.mode==='day'?'<p class="day-filter-note">'+esc(tr('Event day visibility'))+'</p>':'';
}
// Apply the owner's priority, but count selections across both parts of a shared circle.
function dayPicks(board,buyer=me()) {
  const picks=new Set();
  for (const group of board.groups) {
    if (!group.products.some(p=>p.lines.some(l=>l.qty>0 && !l.product.privateHistory))) continue;
    for (const v of group.variants) if (v.owner===buyer) picks.add(v.circle.id);
  }
  return picks;
}
function dayVisible(circle,picks) {
  return priorityRank(circle.priority)<2 || picks.has(circle.id) ||
    circle.products.some(p=>p.qty>0 && !p.privateHistory);
}
// Folding is local view state, independent of purchases and group sync.
const foldedItems=new Set();
const foldKey=()=>localKey+':folded-items';
function savedFolds() {
  const ids=read(foldKey()) ?? read(localKey)?.foldedItems;
  return new Set(Array.isArray(ids)?ids.filter(id=>typeof id==='string'):[]);
}
function rememberFold(id,folded) {
  const update=ids=>folded?ids.add(id):ids.delete(id);
  if (!localKey) return;
  // Change only this circle, preserving choices made in another tab.
  const ids=savedFolds();
  update(ids);
  foldedItems.clear();
  for (const key of ids) foldedItems.add(key);
  try {
    localStorage.setItem(foldKey(),JSON.stringify([...ids]));
  } catch {
    // A large team snapshot can exhaust the storage quota. The planner has
    // its own retry path and the snapshot can be reconstructed on sync.
    try { localStorage.removeItem(snapshotKey); localStorage.setItem(foldKey(),JSON.stringify([...ids])); }
    catch { flash(tr('Device storage is unavailable. Recent changes may be lost if you reload.')); }
  }
}
function restoreFolds() {
  if (!localKey) return;
  foldedItems.clear();
  for (const id of savedFolds()) foldedItems.add(id);
  for (const button of root.querySelectorAll('.items-toggle')) {
    const gallery=document.getElementById(button.getAttribute('aria-controls'));
    if (gallery) showFold(button,gallery,foldedItems.has(button.dataset.id));
  }
}
function circleItems(circle,products,group) {
  const visible=products.filter(p=>!p.privateHistory);
  if (!visible.length) return '';
  const id=esc(circle.id), folded=foldedItems.has(String(circle.id));
  return '<div class="circle-items"><div class="plan-bar">'+
    '<span data-plan-count="'+id+'">'+tr('Selected')+' × '+planCount(products)+'</span>'+
    (ui.mode==='prep'?'<span data-share-pending>'+requestButton(circle)+'</span>':'')+
    '<button type="button" class="items-toggle" data-action="toggle-items" data-id="'+id+'" aria-expanded="'+!folded+'" aria-controls="items-'+id+'">'+
    '<span>'+tr(folded?'Show items':'Hide items')+'</span>'+icon('chevron')+'</button></div>'+
    '<div class="sample-products own-gallery" id="items-'+id+'"'+(folded?' hidden':'')+'>'+
    visible.map(product=>galleryProduct(circle,product,group)).join('')+'</div></div>';
}
function toggleItems(button) {
  const id=button.dataset.id, gallery=document.getElementById(button.getAttribute('aria-controls'));
  if (!gallery) return;
  showFold(button,gallery,!gallery.hidden);
  rememberFold(id,gallery.hidden);
}
function showFold(button,gallery,folded) {
  gallery.hidden=folded;
  button.setAttribute('aria-expanded',String(!gallery.hidden));
  button.querySelector('span').textContent=tr(gallery.hidden?'Show items':'Hide items');
}
function circleList(board) {
  const circles=local.circles.filter(circle=>ui.allCircles || circle.day===ui.day);
  const sharedDays=new Set(circles.filter(circle=>circle.shared && eventDays.includes(circle.day)).map(circle=>circle.day));
  const boards=[...sharedDays].map(day=>day===ui.day?board:stateBoard(day));
  const picks=ui.mode==='day'?new Set(boards.flatMap(b=>[...dayPicks(b)])):null;
  const visibleCircles=picks?circles.filter(c=>dayVisible(c,picks)):circles;
  const sharedGroups=new Map(boards.flatMap(b=>b.groups.filter(group=>group.shared)
    .flatMap(group=>group.variants.filter(variant=>variant.owner===me()).map(variant=>[variant.circle.id,group]))));
  const query=titleKey(ui.q);
  const accountQuery=query.startsWith('@')?query.slice(1):'';
  const stockRanks=new Map();
  const stockRank=circle=>{
    if (stockRanks.has(circle)) return stockRanks.get(circle);
    const group=sharedGroups.get(circle.id);
    const states=circleListProducts(circle).map(p=>(sharedProduct(circle,p)?stockFor(p,group):p).stock);
    const index=['sold','low','limited','available'].findIndex(s=>states.includes(s));
    const rank=index<0?4:index;
    stockRanks.set(circle,rank);
    return rank;
  };
  const compare=(a,b)=>{
    const dir=ui.sortDesc?-1:1;
    if (ui.sortColumn==='name') return dir*circleCollator.compare(a.name,b.name);
    if (ui.sortColumn==='booth') {
      if (!a.booth || !b.booth) return Number(!a.booth)-Number(!b.booth);
      return dir*(circleCollator.compare((a.hall || '').replace(venueId.east,'東'),(b.hall || '').replace(venueId.east,'東')) || circleCollator.compare(a.booth,b.booth));
    }
    if (ui.sortColumn==='scope') return dir*(Number(!!a.shared)-Number(!!b.shared));
    if (ui.sortColumn==='status') {
      const ar=stockRank(a), br=stockRank(b);
      return dir*(ar-br || priorityRank(a.priority)-priorityRank(b.priority));
    }
    return priorityRank(a.priority)-priorityRank(b.priority);
  };
  const rows=visibleCircles.sort(compare).map(circle=>{
    const products=circleListProducts(circle);
    const shared=circle.shared && ui.visibility!=='local';
    if (ui.visibility==='group' && !shared || ui.visibility==='local' && circle.shared && !products.length) return '';
    if (ui.priority!=='all' && circlePriority(circle.priority)!==ui.priority) return '';
    const group=sharedGroups.get(circle.id);
    const stock=products.map(product=>sharedProduct(circle,product)?stockFor(product,group):product);
    if (ui.stock==='sold' && !stock.some(product=>product.stock==='sold')) return '';
    const artist=circleArtist(circle);
    if (query && ![circle.name,circle.hall,circle.booth,circle.x,circle.x?'@'+circle.x:'',artist,...products.map(product=>product.name)]
      .some(value=>titleKey(value).includes(query))) return '';
    const urgent=['sold','low','limited'].find(state=>stock.some(product=>product.stock===state));
    const origin=inheritedEdition(circle);
    const itemCount=products.length?products.length+' '+tr('Product count suffix'):tr('No items yet');
    const rowDate=eventDays.includes(circle.day)?'<small class="circle-date">'+edition.month+'/'+edition.dates[circle.day-1]+'</small>':'';
    const status=(ui.allCircles?pill(circle.day?'Day '+circle.day:tr('Date unconfirmed'),circle.day?'blue':'orange'):'')+(urgent?stockBadge({stock:urgent}):'')+priorityBadge(circle.priority)+
      (origin?pill(tr('Carried over from {event}',{event:origin}),'gray'):'');
    const plan=circleItems(circle,products,group);
    const refresh='<button type="button" class="circle-refresh" data-action="circle-refresh" data-id="'+esc(circle.id)+'" aria-label="'+esc(tr('Update circle from X')+' · '+circle.name)+'">'+
      icon('refresh')+'<span>'+tr('Update')+'</span><span>'+tr('Let go to update')+'</span></button>';
    return '<div class="circle-entry">'+exampleLabel(circle)+'<div class="circle-swipe">'+refresh+'<div class="circle-row"><span class="circle-title">'+(cover(circle) || (group && cover(group,false,false)) || coverPlaceholder(circle.name))+'<button type="button" class="grow circle-open" data-action="circle-open" data-id="'+esc(circle.id)+'"'+dayAttribute(circle.day)+'><b>'+esc(circle.name)+'</b><small>'+esc([artist,circle.x && titleKey(circle.name)!==titleKey('@'+circle.x)?'@'+circle.x:'',itemCount].filter(Boolean).join(' · '))+'</small>'+inlineMediaNote(circle)+'</button></span><span class="cell place">'+esc(circle.booth || tr('Not set'))+'<small>'+esc(circle.hall?zoneLabel(circle.hall):tr('Hall not set'))+'</small>'+rowDate+'</span><span class="cell">'+(shared?pill(tr('Group'),'blue','team'):pill(tr('Local'),'gray','lock'))+'</span><span class="cell circle-status">'+status+'</span><span class="cell row-chevron">'+icon('chevron')+'</span></div></div>'+revisionButton(circle)+plan+'</div>';
  }).join('');
  const empty=circles.length!==visibleCircles.length || ui.q || ui.visibility!=='all' || ui.stock!=='all' || ui.priority!=='all'?tr('No circles match these filters.'):tr(ui.allCircles?'No circles saved for this edition yet.':'No circles for this day yet.');
  const outside=accountQuery && !ui.allCircles && local.circles.some(c=>c.day!==ui.day && handle(c.x).includes(accountQuery));
  const switcher=button(tr(ui.allCircles?'Show circles for the selected day':'Show all circles this edition'),ui.allCircles?'list-day':'list-edition');
  const list='<section class="card circles-card"><div class="card-head"><div><h2 tabindex="-1">'+tr('Circles')+'</h2><p>'+esc(ui.allCircles?EVENT+' · '+tr('All circles this edition'):dateLabel())+' · '+tr('My circles · On this device by default')+'</p></div>'+switcher+'</div>'+dayFilterNote()+'<div class="search-row"><label class="search">'+icon('search')+('<input id="query" aria-label="'+tr('Search circles')+'" placeholder="'+tr('Search circles, booths, or items')+'" value="')+esc(ui.q)+('"></label><select id="visibility" aria-label="'+tr('Sharing')+'">')+[['all',tr('All visibility')],['group',tr('Shared')],['local',tr('On this device')]].map(([v,l])=>option(v,l,ui.visibility)).join('')+('</select><select id="priority" aria-label="'+tr('Visit priority')+'">')+option('all',tr('All priorities'),ui.priority)+priorityOptions(ui.priority)+('</select><select id="stock" aria-label="'+tr('Stock filter')+'">')+option('all',tr('All stock'),ui.stock)+option('sold',tr('Sold out only'),ui.stock)+('</select></div>')+circleSortHeader()+('<div id="rows">')+(rows || '<p class="empty">'+empty+'</p>')+(outside?button(tr('Find this account across the edition'),'list-edition',{class:'account-match',id:'account'}):'')+'</div></section>';
  return list;
}
let activeRoute = [];
let mapReturn=null;
function routeForDate(day,board,buyer) {
  const member=board.people.find(p=>p.id===buyer);
  const order=buyer===me()?local.routeOrder?.[day]:null;
  const later=new Map((order?.later || []).map(entry=>[entry.key,entry.at]));
  const seen=new Set(buyer===me()?[...(local.visited[day] || []),...later.keys()]:[]);
  const previous=buyer===me()?local.currentSpot?.[day]:null;
  const start={...(previous || {hall:member?.starts?.[day] || '',booth:''}),day};
  const distance=(from,to)=>floorDistance(from,to,EVENT);
  const picks=ui.mode==='day'?dayPicks(board,buyer):null;
  const routing=picks?{...board,groups:board.groups.filter(group=>{
    const own=group.variants.filter(v=>v.owner===buyer);
    return !own.length || own.some(v=>dayVisible(v.circle,picks));
  })}:board;
  const visits=outings.visits(day,board,buyer);
  const open=makeRoute(routing,buyer,start,seen,distance,visits,order?.next);
  const deferred=seen.size?makeRoute(routing,buyer,start,new Set(open.map(c=>c.key)),distance,visits).filter(c=>seen.has(c.key)):[];
  const revisits=deferred.filter(c=>later.has(c.key)).map(c=>({key:c.key,name:c.name,at:later.get(c.key)})).sort((a,b)=>a.at-b.at);
  const next=open.length && open[0].key===order?.next?order.next:null;
  return {day,board,buyer,start,open,deferred,visits,revisits,next};
}
function routeTools({day,open,deferred,revisits,next}) {
  const skipped=new Set(deferred.map(c=>c.key));
  const last=[...(local.visited[day] || [])].reverse().find(key=>skipped.has(key));
  const undo=last && deferred.find(c=>c.key===last);
  const automatic=next || revisits.length?mini(tr('Restore automatic order'),'route-auto','',day):'';
  return (automatic?'<div class="route-change"><span>'+esc(next?tr('Next stop')+' · '+open[0].name:tr('Temporary route'))+'</span>'+automatic+'</div>':'')+
    (undo?'<div class="route-change"><span>'+esc(tr('Skipped stops')+' · '+undo.name)+'</span>'+mini(tr('Undo skip'),'route-restore',last,day)+'</div>':'')+
    revisits.map(({key,name,at})=>{
      const due=at<=Date.now();
      const label=due?tr('Time to revisit'):tr('Revisit at {time}',{time:new Date(at).toTimeString().slice(0,5)});
      return '<div role="status" class="route-change"'+(due?' data-revisit-due':' data-remind-at="'+at+'"')+'><span>'+esc(label)+' · <b>'+esc(name)+'</b></span>'+mini(tr('Go here next'),'route-next',key,day)+'</div>';
    }).join('');
}
function pendingAtStop(c,buyer) {
  return c.products.filter(p=>p.stock!=='sold').map(p=>({
    p,lines:(p.shoppingLines || p.lines).filter(l=>l.buyer===buyer && l.bought<l.qty)
  })).filter(entry=>entry.lines.length);
}
function skipPlan(stop) {
  // Resolve the local variant, never the merged group catalog or another day's booth.
  const mine=stop.variants.filter(v=>v.owner===me());
  if (mine.length!==1) return;
  const variant=mine[0].circle;
  const circle=local.circles.find(c=>c.id===variant.id && c.day===stop.day);
  if (!circle || (variant.shared && token && !snapshot)) return;
  const changes=[],items=[];
  for (const {p,lines} of pendingAtStop(stop,me())) {
    const remove=new Map();
    for (const line of lines) {
      if (line.owner!==me() || line.product.privateHistory) continue;
      remove.set(line.product,(remove.get(line.product) || 0)+line.qty-line.bought);
    }
    let qty=0;
    for (const [product,remaining] of remove) {
      const keep=Math.max(boughtQuantity(product),product.qty-remaining);
      if (keep>=product.qty) continue;
      changes.push({id:product.id,qty:product.qty,keep});
      qty+=product.qty-keep;
    }
    if (qty) items.push({name:p.name,qty});
  }
  return {id:circle.id,shared:!!circle.shared,changes,items};
}
function skipDialog(stop,day) {
  const plan=skipPlan(stop);
  const count=plan?.items.length;
  const label=count?tr('Remove my unpurchased items ({count}) and put this circle on hold',{count}):tr('Put this circle on hold');
  const warning=tr('Purchased copies, copies assigned to others and other members’ requests are kept. Restoring the stop will not restore deleted items.');
  modal(tr('Skip stop'),'<div class="form"><strong>'+esc([dateLabel(day),stop.booth,stop.name].filter(Boolean).join(' · '))+'</strong>'+
    (plan?check(esc(label),'skip-clear'):'')+
    (count?'<div class="form-note" data-skip-warning hidden>'+plan.items.map(item=>
      '<strong>'+esc(item.name)+' × '+item.qty+'</strong>').join('<br>')+'<p>'+esc(warning)+'</p></div>':'')+
    '<div class="dialog-actions">'+button(tr('Cancel skip'),'close')+button(tr('Skip stop'),'skip-confirm',{class:'primary',day,id:stop.key})+'</div></div>',
    {skip:{plan,key:stop.key,day,owner:me(),scope:local}});
}
function changeRoute(action,key,day) {
  const route=routeForDate(day,stateBoard(day),me());
  const stop=[...route.open,...route.deferred].find(c=>c.key===key);
  if (!stop && action!=='route-auto') return finish(tr('No stops left to shop.'));
  if (action==='stop-options') {
    const choice=(label,action)=>button(tr(label),action,{id:key,day});
    return modal(stop.name,'<div class="stack">'+choice('Go here next','route-next')+
      choice('Revisit in 20 minutes','route-later')+
      (route.next || route.revisits.length?choice('Restore automatic order','route-auto'):'')+
      '<p class="form-note">'+esc(tr('Only this day on this device. Revisit reminders appear on the route screen. Automatic order clears reminders but keeps skipped stops.'))+'</p></div>');
  }
  if (action==='visit' && route.open.includes(stop)) return skipDialog(stop,day);
  const skipping=action==='skip-confirm';
  let cleared,share=false;
  const removedArt=new Map();
  if (skipping) {
    const previous=currentModal.skip;
    if (!dialog.open || !previous || previous.scope!==local || previous.owner!==me() ||
        previous.day!==day || previous.key!==key || !route.open.includes(stop)) return;
    if (dialog.querySelector('[name="skip-clear"]')?.checked) {
      const plan=skipPlan(stop);
      if (!plan || JSON.stringify(plan)!==JSON.stringify(previous.plan)) {
        skipDialog(stop,day);
        return flash(tr('The purchase assignment changed. Check the latest details.'));
      }
      const circle=local.circles.find(c=>c.id===plan.id);
      const changes=new Map(plan.changes.map(row=>[row.id,row.keep]));
      circle.products=circle.products.filter(p=>{
        if (!changes.has(p.id)) return true;
        const keep=changes.get(p.id);
        if (keep) { p.qty=keep; return true; }
        if (localArtwork('product',p.id)) removedArt.set('product:'+p.id,null);
        return false;
      });
      circle.priority='hold';
      circle.priorityEdited=true;
      share=circle.shared;
      cleared=circle.name;
    }
  }
  const orders=local.routeOrder ||= {};
  if (action==='route-auto') delete orders[day];
  else {
    const order=orders[day] ||= {};
    const skipped=new Set(local.visited[day] || []);
    skipped.delete(key);
    order.later=(order.later || []).filter(entry=>entry.key!==key);
    if (order.next===key) delete order.next;
    if (action==='route-next') order.next=key;
    if (action==='route-later') order.later.push({key,at:Date.now()+20*60000});
    if (skipping) skipped.add(key);
    local.visited[day]=[...skipped];
  }
  if (dialog.open) dialog.close();
  if (!modify(share)) return;
  if (removedArt.size) {
    const scope=local;
    saveArtworkBatch(removedArt,()=>local===scope).catch(()=>flash(tr('Could not remove the saved item images.')));
  }
  if (cleared) return flash(tr('On hold')+' · '+cleared);
  if (action==='route-next') {
    const row=root.querySelector('#route-stop-'+day+'-1');
    row?.focus({preventScroll:true});
    row?.scrollIntoView({block:'start'});
  } else if (action==='route-later') flash(tr('Revisit in 20 minutes')+' · '+stop.name);
  else if (skipping) flash(tr('Skipped stops')+' · '+stop.name);
}
function restoreStock(id,day,confirmed) {
  const circle=local.circles.find(c=>c.day===day && c.products.some(p=>p.id===id));
  const product=circle?.products.find(p=>p.id===id);
  if (!product) return;
  if (!confirmed) return modal(product.name,'<p class="form-note">'+esc(tr('Confirm that this item is back in stock. If shared, your group will see the update.'))+
    '</p><div class="dialog-actions">'+button(tr('Back in stock'),'route-restock-confirm',{id,day,class:'primary'})+'</div>');
  product.stock='available';
  product.limit=null;
  product.stockAt=Date.now();
  delete product.stockSource;
  finish(tr('Back in stock'),sharedProduct(circle,product));
}
function assignedHere(product,id) {
  return product.routeLines?product.routeLines.some(l=>l.buyer===id):product.explicit && product.buyer===id;
}
function pendingAssignments(product) {
  return product.routeLines || product.lines.filter(l=>l.qty>l.bought).map(l=>({
    ...l,qty:l.qty-l.bought,buyer:product.explicit?product.buyer:''
  }));
}
function assignmentRow(people,owner,qty,buyer,bought=false,sold=false) {
  const who=sold?tr('Sold out'):buyer===owner?tr('Self purchase'):buyer?person(people,buyer):tr('Unassigned');
  return '<div class="team-demand '+(bought?'done':buyer?'held':'open')+'"><span>'+
    esc(person(people,owner))+' × '+qty+'</span> <span aria-hidden="true">→</span> <strong>'+
    esc(who)+(bought?' · '+tr('Bought'):'')+'</strong></div>';
}
function handoverLines(product) {
  const task=product.task;
  if (!task?.requester) return [];
  return pendingAssignments(product).filter(l=>l.buyer===task.target).flatMap(l=>{
    const qty=task.transfer?task.transfer.find(r=>r.lineId===l.id)?.qty:l.qty;
    return qty?[{owner:l.owner,qty}]:[];
  });
}
function handoverRows(product,people) {
  const task=product.task;
  if (!task?.requester) return '';
  const rows=handoverLines(product).map(l=>assignmentRow(people,l.owner,l.qty,task.requester)).join('');
  return '<div class="handover-detail" tabindex="-1"><b>'+esc(tr('Requested transfer'))+' · '+
    esc(person(people,task.target))+' → '+esc(person(people,task.requester))+'</b>'+rows+'</div>';
}
function taskControls(circle,product,board) {
  if (!token || !circle.shared) return '';
  const task=product.task;
  const remaining=purchaseTotals(product.lines).remaining;
  const available=remaining>0 && product.stock!=='sold';
  const control=(label,action)=>mini(tr(label),'task-'+action,purchaseTaskKey(circle,product),circle.day);
  if (task?.requester) {
    const applicant=esc(person(board.people,task.requester));
    if (task.target===me()) return '<div class="task-controls">'+pill(tr('Handover request')+' · '+person(board.people,task.requester),'orange')+
      (available && assignedHere(product,me())?control('Approve handover','accept'):'')+control('Decline','decline')+'</div>';
    if (task.requester===me()) return '<div class="task-controls">'+pill(tr('Awaiting the current buyer'),'blue')+control('Withdraw request','cancel')+'</div>';
    return '<div class="task-controls"><span>'+tr('Handover request')+' · '+applicant+'</span></div>';
  }
  if (product.routeLines) {
    if (!available || !board.people.some(m=>m.id===me() && m.activeDays.includes(circle.day))) return '';
    const mine=product.routeLines.filter(l=>l.buyer===me()).reduce((sum,l)=>sum+l.qty,0);
    return '<div class="task-controls">'+(product.openQty?control('Claim purchase','claim'):'')+
      (mine?pill(tr('Assigned to me')+' × '+mine,'green')+control('Release assignment','release'):'')+
      (product.routeLines.some(l=>l.buyer && l.buyer!==me())?control('Take over purchase','take'):'')+'</div>';
  }
  if (task?.buyer===me()) return '<div class="task-controls">'+pill(tr('Assigned to me'),'green')+(available?control('Release assignment','release'):'')+'</div>';
  if (!available || !board.people.some(person=>person.id===me() && person.activeDays.includes(circle.day))) return '';
  if (!product.buyer || !product.explicit || product.buyer===me()) {
    return '<div class="task-controls">'+control(product.shortfall?'Claim remaining purchase':'Claim purchase','claim')+'</div>';
  }
  return product.buyer===me()?'':'<div class="task-controls">'+control('Take over purchase','take')+'</div>';
}
function taskShortcut(board) {
  if (!token) return '';
  const incoming=taskInbox(board,ui.day);
  if (!incoming.length && !board.groups.some(c=>c.shared && c.products.some(p=>p.stock!=='sold' && p.lines.some(l=>l.bought<l.qty)))) return '';
  const label=incoming.length?tr('View handover requests')+' · '+incoming.length:tr('See group items you can buy');
  const link=incoming.length===1?button(label,'handover-open',{id:incoming[0].key,day:ui.day,icon:'team'}):
    incoming.length?button(label,'notices',{icon:'bell'}):button(label,'nav',{id:'team',icon:'team'});
  return '<div class="route-task-link">'+link+'</div>';
}
// Search is local to the displayed checklist. Never filter the route model:
// stop numbers, map markers, purchases and the offline sheet use the full day.
let routeQuery='',routeScope='';
function routeText(value) {
  return titleKey(value).replace(/東/g,'东').replace(/[-‐‑–—−]/g,'');
}
function routeFields(circle,names=[],hall=circle.hall) {
  const variants=circle.variants?.map(v=>v.circle)||[circle];
  const fields=[circle.name,circle.booth,hall,zoneLabel(hall),...(hall&&circle.booth?[hall+circle.booth,hall[0]+circle.booth]:[]),
    ...variants.flatMap(c=>[c.name,circleArtist(c),c.x?'@'+handle(c.x):'']),...names];
  return ' data-route-find="'+esc(fields.filter(Boolean).map(routeText).join('\n'))+'"';
}
function checklistOrder() {
  const selected=ui.checklistByBooth?'booth':'route';
  return '<div class="mode checklist-order" role="group" aria-label="'+esc(tr('List order'))+'">'+
    [['route','By route'],['booth','By booth']].map(([id,label])=>
      '<button type="button" class="mode-btn'+(id===selected?' active':'')+'" data-action="checklist-order" data-id="'+id+
      '" aria-pressed="'+(id===selected)+'">'+esc(tr(label))+'</button>').join('')+'</div>';
}
function routeSearch() {
  const label=esc(tr('Search this route'));
  return '<div class="route-search"><div class="search">'+icon('search')+
    '<input type="search" id="route-query" maxlength="120" autocomplete="off" enterkeyhint="search" aria-label="'+label+
    '" placeholder="'+esc(tr('Circle, booth, item or #stop'))+'" value="'+esc(routeQuery)+'">'+
    '<button type="button" data-action="route-clear" aria-label="'+esc(tr('Clear search'))+'" hidden>'+icon('close')+'</button>'+
    '</div><p role="status" class="route-results"></p></div>';
}
function filterRoute(value) {
  const card=root.querySelector('.route-checklist');
  if (!card) return;
  routeQuery=value;
  const query=routeText(value);
  let matches=0,heading;
  for (const row of card.querySelectorAll('.route-checklist-date > .subheading,[data-route-find]')) {
    if (row.classList.contains('subheading')) {
      heading=row;
      heading.hidden=!!query;
      continue;
    }
    const number=row.id.split('-').at(-1);
    row.hidden=/^#\d+$/.test(query)?number!==query.slice(1):
      number!==query && !row.dataset.routeFind.includes(query);
    if (!row.hidden) {
      matches++;
      if (heading) heading.hidden=false;
    }
  }
  card.querySelector('[data-action="route-clear"]').hidden=!value;
  card.querySelector('.route-results').textContent=!query?'':matches?
    tr('{count} matches · Map shows the full route',{count:matches}):tr('No matches on this route.');
}
function focusRouteSearch(clear=false) {
  const input=root.querySelector('#route-query');
  if (!input) return;
  if (clear) { input.value=''; filterRoute(''); }
  input.focus({preventScroll:true});
  input.scrollIntoView({block:'start'});
}
// Each member can have a different planned price for the same item. Use the
// ledger's fallback, but count only this buyer's outstanding units.
function routePrices(pending) {
  let remaining=0, amount=0, unknown=0;
  const items=pending.map(({p,lines})=>{
    const units=new Map();
    let qty=0, subtotal=0;
    for (const line of lines) {
      const count=line.qty-line.bought;
      const unit=line.product.price ?? p.price ?? null;
      units.set(unit,(units.get(unit)||0)+count);
      qty+=count;
      if (unit===null) unknown+=count;
      else subtotal+=unit*count;
    }
    remaining+=qty;
    amount+=subtotal;
    const terms=Array.from(units,([unit,count])=>
      (unit===null?tr('Price to confirm'):yen(unit))+(count>1?' × '+count:''));
    const detail=qty>1 && !units.has(null);
    const price=detail?'<span>'+esc(terms.join(' + '))+' =</span> '+yen(subtotal):esc(terms.join(' + '));
    return {p,lines,qty,price};
  });
  const total=unknown===remaining?tr('Price to confirm'):yen(amount)+(unknown?' + '+tr('{count} unpriced',{count:unknown}):'');
  return {items,remaining,total};
}
function routeDayChecklist(route) {
  const {day,buyer,open,deferred,visits}=route;
  const myRoute=buyer===me();
  // Keep map links, search and the next-stop highlight tied to the actual visit order.
  const board=ui.checklistByBooth?{...route.board,groups:byBooth(route.board.groups)}:route.board;
  const indices=new Map(open.map((c,i)=>[c,i]));
  const skippedStops=new Set(deferred);
  const stops=(items,skipped=false)=>items.map(c=>{
    const i=skipped?-1:indices.get(c);
    const pending=pendingAtStop(c,buyer);
    const {items:priced,remaining,total}=routePrices(pending);
    const location=locateBooth(c,EVENT);
    const place=location?.hall || c.hall;
    const mapLabel=esc(tr('Show stop {number} on map',{number:i+1})+' · '+c.name);
    const mapButton=!skipped && location?'<button type="button" class="icon-btn locate-stop" data-action="locate-stop" data-id="'+esc(c.key)+'"'+dayAttribute(day)+' aria-label="'+mapLabel+'" title="'+mapLabel+'">'+icon('map')+'</button>':'';
    const title='<div class="stop-title"><strong>'+esc(c.name)+'</strong>'+
      (myRoute?outings.circleButton(c.key,day,visits.get(c.key)):'')+mapButton+'</div>';
    const urgent=routeRisk(c,buyer);
    const stopId=skipped?'':' id="route-stop-'+day+'-'+(i+1)+'" tabindex="-1"';
    const browse=visits.get(c.key)?.browse?pill(tr('Browse only'),'gray'):'';
    const head='<div class="stop-content"><span class="stop-index '+(!i&&!skipped?'next':'')+'">'+(skipped?'✓':i+1)+'</span>'+title+
      '<div class="stop-details"><div class="route-priority">'+priorityBadge(c.priority)+browse+
      (c.shared && token?groupStockButton(c):myRoute && c.products.length?mini(tr('Booth stock'),'local-stock',c.key,day):'')+
      (!skipped && urgent?pill(tr('Visit sooner')+' · '+stockLabels[urgent],stockColors[urgent]):'')+
      (remaining?'<span class="stop-total">'+esc(tr('To buy total'))+' '+esc(total)+'</span>':'')+'</div>'+
      '<p>'+esc([place?zoneLabel(place):'',c.booth].filter(Boolean).join(' · ') || tr('Booth not set'))+
      (remaining?' · '+remaining+' '+tr('left to buy'):'')+'</p></div>'+
      (myRoute?'<div class="stop-options">'+mini(tr(skipped?'Restore stop':'Skip stop'),'visit',c.key,day)+
        '<button type="button" class="mini-btn" data-action="stop-options" aria-haspopup="dialog" aria-label="'+esc(tr('Change visit order')+' · '+c.name)+'" data-id="'+esc(c.key)+'"'+dayAttribute(day)+'>⋯</button></div>':'')+'</div>';
    const products=priced.map(({p,lines,qty,price})=>{
      const owners=lines.map(l=>'<div class="purchase-person"><div class="grow"><p>'+esc(person(board.people,l.owner))+' × '+(l.qty-l.bought)+(l.bought?' · '+tr('Bought')+' × '+l.bought:'')+'</p>'+(l.owner===me() && l.product.memo?'<p class="private-memo">'+esc(l.product.memo)+'</p>':'')+'</div>'+(myRoute && !c.shared?mini(tr('Record purchase'),'buy',l.id,day):'')+'</div>').join('');
      return '<div class="purchase purchase-group">'+teamProductThumb(c,p)+
        '<div class="grow"><div class="route-item-title"><strong>'+esc(p.name)+' × '+qty+'</strong>'+
        '<span class="route-item-price">'+price+'</span></div>'+stockInfo(p,qty)+owners+
        (myRoute?purchaseBatchButton(c,p):'')+'</div></div>';
    }).join('');
    return '<article class="stop"'+stopId+routeFields(c,pending.map(({p})=>p.name),place)+'>'+head+outings.stop(c,day,board,visits.get(c.key),myRoute)+products+'</article>';
  }).join('');
  const sold=board.groups.flatMap(c=>c.products.filter(p=>p.stock==='sold' && (myRoute && canRecordPurchase(p) || (p.shoppingLines || p.lines).some(l=>(l.buyer===buyer || myRoute && l.owner===me()) && l.bought<l.qty))).map(p=>({c,p})));
  const bought=board.groups.flatMap(c=>c.products.flatMap(p=>p.lines.flatMap(l=>l.receipts.filter(r=>r.buyer===buyer).map(receipt=>({c,p,l,receipt})))));
  const delegated=myRoute?board.groups.flatMap(c=>c.products.filter(p=>p.stock!=='sold').flatMap(p=>
    (p.shoppingLines || p.lines).filter(l=>l.owner===me() && l.buyer!==buyer && l.bought<l.qty).map(l=>({c,p,l}))
  )):[];
  const waiting=(title,rows)=>rows.length?'<h4 class="subheading">'+tr(title)+'</h4>'+rows.map(({c,p,l})=>
    '<div class="payment"'+routeFields(c,[p.name])+'><div class="grow"><strong>'+esc(p.name)+' × '+(l.qty-l.bought)+'</strong><p>'+
    esc(c.name+(l.buyer?' · '+person(board.people,l.buyer):''))+'</p></div>'+
    (l.buyer?mini(tr('View buyer’s route'),'view-buyer-route',l.buyer,day):'')+'</div>').join(''):'';
  const unavailable=outings.unavailable({...route,board},routeFields);
  const restock=p=>{
    const own=p.lines.find(l=>l.owner===me() && l.bought<l.qty);
    return own?mini(tr('Back in stock'),'route-restock',own.product.id,day):'';
  };
  if (!open.length && !deferred.length && !sold.length && !bought.length && !delegated.length && !unavailable) return '';
  const doneShops=[...new Map(bought.map(({c})=>[c.key,c])).values()].filter(c=>!open.includes(c) && !deferred.includes(c));
  const checkIn=myRoute && doneShops.length ? '<h4 class="subheading">'+tr('Completed shopping stops')+'</h4>'+doneShops.map(c=>{
    const history=c.shared && token ? shareableCompletions() : (local.completed || []).filter(entry=>!entry.teamId);
    const completed=history.some(report=>c.variants.some(v=>v.circle.id===report.circleId));
    return '<div class="payment"'+routeFields(c)+'><div class="grow"><strong>'+esc(c.name)+'</strong><p>'+esc(zoneLabel(c.hall))+'</p></div>'+(completed?pill(tr('Done'),'green'):mini(tr('Complete stop'),'complete-stop',c.key,day))+'</div>';
  }).join(''):'';
  const listed=ui.checklistByBooth?board.groups.filter(c=>indices.has(c)):open;
  const skipped=ui.checklistByBooth?board.groups.filter(c=>skippedStops.has(c)):deferred;
  return '<section class="route-checklist-date" data-checklist-day="'+day+'">'+(myRoute?routeTools(route):'')+stops(listed)+unavailable+
    (deferred.length?'<h4 class="subheading">'+tr('Skipped stops')+'</h4>'+stops(skipped,true):'')+
    waiting('Unassigned',delegated.filter(({l})=>!l.buyer))+
    waiting('Waiting to be bought by a teammate',delegated.filter(({l})=>l.buyer))+
    (sold.length?'<h4 class="subheading">'+tr('Removed from route when sold out')+'</h4>'+sold.map(({c,p})=>'<div class="payment route-sold"'+routeFields(c,[p.name])+'><div class="grow"><strong>'+esc(p.name)+'</strong><p>'+esc(c.name)+'</p></div>'+pill(tr('Sold out'),'red')+(c.shared && token?groupStockButton(c):myRoute?restock(p):'')+(myRoute?purchaseBatchButton(c,p)+outings.laterButton(c,p,day):'')+'</div>').join(''):'')+
    (bought.length?'<h4 class="subheading">'+tr('Recorded purchases')+'</h4>'+bought.map(({c,p,l,receipt})=>'<div class="payment"'+routeFields(c,[p.name])+'><div class="grow"><strong>'+esc(p.name)+' × '+receipt.qty+'</strong><p>'+esc(c.name)+' · '+esc(person(board.people,l.owner))+'</p>'+purchaseNotes(receiptLots(receipt))+'</div>'+(myRoute?mini(tr('Correct'),'buy',l.id,day):'')+'</div>').join(''):'')+checkIn+'</section>';
}
let mapGPS=null;
function locateOnMap() {
  const request=mapGPS={day:ui.day,pending:true};
  render();
  estimateDistrict(zone=>{
    if (mapGPS!==request || ui.tab!=='route' || ui.day!==request.day) {
      if (mapGPS===request) mapGPS=null;
      return;
    }
    request.pending=false; request.zone=zone;
    if (zone) { ui.mapHall='all'; ui.mapZoom=1; ui.mapFocus=null; }
    render();
    setTimeout(()=>{
      if (mapGPS!==request) return;
      mapGPS=null;
      if (ui.tab==='route' && !dialog.open) render();
    },60000);
  });
}
function routeView(board) {
  const claimed=new Set(board.groups.flatMap(c=>c.products.flatMap(p=>p.routeLines?p.routeLines.map(l=>l.buyer):p.task?.buyer && p.buyer===p.task.buyer?[p.buyer]:[])));
  const buyers=board.people.filter(p=>p.id===me() || claimed.has(p.id) || (p.activeDays.includes(ui.day) && p.tickets[ui.day]));
  const buyer=buyers.some(p=>p.id===ui.buyer)?ui.buyer:me();
  const scope=JSON.stringify([ui.day,buyer]);
  if (routeScope!==scope) { routeQuery=''; routeScope=scope; }
  if (mapReturn && (mapReturn.day!==ui.day || mapReturn.buyer!==buyer || mapReturn.mode!==ui.mode)) mapReturn=null;
  const route=routeForDate(ui.day,board,buyer);
  const {open,start,visits}=route;
  const exact=c=>c && (locateBooth({...c,day:ui.day},EVENT)?.hall||c.hall);
  const last=local.currentSpot?.[ui.day];
  if (buyer!==me()) guide.reset();
  const guidePanel=EVENT==='C109' && buyer===me()?guide.html(local,ui.day,last&&{...last,hall:exact(last)},
    open.map(exact),liveEdition()||(!localDemo&&providerAvailable('x')),liveEdition()):'';
  activeRoute=open;
  const returnIndex=mapReturn?open.findIndex(stop=>stop.key===mapReturn.key):-1;
  if (returnIndex<0) mapReturn=null;
  const returnButton=mapReturn?button(mapReturn.toList?tr('Back to stop {number}',{number:returnIndex+1}):tr('Back to route map'),
    'route-map-return',{id:mapReturn.key,day:ui.day,icon:mapReturn.toList?'list':'pin',class:'map-return'}):'';
  const checklist=routeDayChecklist(route);
  if (!checklist) routeQuery='';
  const search=checklist?button(tr('Search this route'),'route-search',{icon:'search'}):'';
  const selectors='<div class="toolbar route-toolbar"><label>'+tr('View member')+'<select id="buyer">'+buyers.map(p=>option(p.id,p.name,buyer)).join('')+'</select></label>'+search+'</div>';
  const meeting=ui.meetingPin && outings.dayMeetings(ui.day).find(m=>m.id===ui.meetingPin);
  const gps=mapGPS?.day===ui.day?mapGPS:null;
  const meetingTools='<div class="meet-tools">'+mini(tr(gps?.pending?'Locating…':'GPS location'),'map-gps','',ui.day)+
    (hasPlanningGroup()?mini(tr('Pick meetup point'),'outing-pick',ui.mapHall || open.map(exact).find(h=>floorView(h,EVENT)) || 'all',ui.day):'')+'</div>'+
    (gps && !gps.pending?'<p class="venue-caption" role="status">'+esc(districtMessage(gps.zone))+'</p>':'')+
    (meeting?.pin && meeting.pin.hall===ui.mapHall?'<p class="meet-caption">'+esc(tr('Meeting point')+' · '+meeting.time+' JST · '+pinLabel(meeting.pin,EVENT,ui.day))+'</p>':'');
  const claimable=token && buyer===me() && board.people.some(p=>p.id===me() && p.activeDays.includes(ui.day))?
    sharedByBooth(board).filter(c=>c.products.some(unclaimedCount)).map(c=>({key:c.key,name:c.name,booth:c.booth,
      location:locateBooth(c,EVENT),hall:c.hall,day:c.day})):null;
  const map=venuePanel(open,start,{claimable,showClaims:claimMapScope===assignmentScope(),meetingTools,zone:gps?.zone,meetingPin:meeting?.pin,aisles:local.aisles,returnButton:mapReturn?.toList?returnButton:'',hall:ui.mapHall,zoom:ui.mapZoom,pin:ui.mapPin,event:EVENT,browse:stop=>visits.get(stop.key)?.browse,meetingPoint:meeting?.point,risk:stop=>routeRisk(stop,buyer)},esc);
  return '<div class="stack"><section class="card"><div class="card-head"><div><h2>'+tr('Event route')+'</h2><p>'+esc(dateLabel())+'</p></div><div class="actions">'+outings.actionBar()+'</div></div><div class="panel">'+selectors+
    dayFilterNote()+routeStockAlerts(board)+guidePanel+taskShortcut(board)+(local.circles.some(c=>placementPending(c) && inheritedEdition(c))?
      '<div class="route-task-link">'+button(tr('Review carried-over circles'),'open-inherited')+'</div>':'')+outings.nextReminder(route)+'<div class="route-map" tabindex="-1" data-map-day="'+ui.day+'">'+map+'</div></div></section>'+outings.meetingsCard(board,ui.day)+(localDemo?'':supportCard(board))+
    '<section class="card route-checklist"><div class="card-head"><div><h2>'+tr('Today’s stops and shopping list')+'</h2><p>'+esc(dateLabel())+'</p></div>'+
    (checklist?checklistOrder():'')+'</div><div class="panel">'+(checklist?
      (ui.checklistByBooth?'<p class="checklist-hint">'+esc(tr('Sorted by hall and booth. Numbers still follow the map route.'))+'</p>':'')+routeSearch()+checklist:'<p class="empty">'+tr('No stops left to shop.')+'</p>')+'</div></section>'+(mapReturn?.toList?'':returnButton)+'</div>';
}
function supportCard(board) {
  const current = supportRequests().filter(r=>r.day===ui.day && supportVisible(r));
  const own = current.some(r=>r.requester===me() && inProgress(r));
  const myReport = reports().find(r=>r.memberId===me() && r.day===ui.day && r.at>Date.now()-20*60000);
  const prompt = viewer && typeof Notification!=='undefined' && Notification.permission==='default' ? button(tr('Enable device alerts'),'allow-notification',{class:'link',icon:'bell'}) : '';
  return '<section class="card support-card"><div class="card-head"><div class="support-title"><span class="bubble orange">'+icon('bolt')+('</span><div><h2>'+tr('Urgent help')+'</h2><p>'+tr('Ask a nearby member for cash in yen. It is recorded after both sides confirm.')+'</p></div></div><div class="actions">')+button(tr('Report location'),'support-report',{icon:'pin'})+(own?'':button(tr('Request cash'),'support-create',{class:'urgent',icon:'wallet'}))+'</div></div>'+(current.length || myReport || prompt?'<div class="panel">'+(myReport?'<p class="support-report-line">'+esc((tr('My location report ·')+' ')+zoneLabel(myReport.zone)+' · '+(myReport.method==='gps'?tr('Estimate with GPS'):tr('Map report')))+'</p>':'')+current.map(r=>supportRow(r,board)).join('')+prompt+'</div>':'')+'</section>';
}
function supportRow(r,board) {
  const own = r.requester===me(), helper = r.supporter===me();
  const controls = [];
  const act = (label,action,style='')=>button(label,'support-step',{id:action+':'+r.id,class:style});
  if (r.status==='open' && !own) controls.push(act(tr('I\'ll help'),'accept','urgent'));
  if (r.status==='accepted' && helper) controls.push(act(tr('I handed over the cash'),'handed','urgent'),act(tr('Withdraw offer'),'release'));
  if (r.status==='handed' && own) controls.push(act(tr('Confirm cash received'),'receive','urgent'));
  if (own && ['open','accepted'].includes(r.status)) controls.push(act(tr('Cancel request'),'cancel'));
  const withPerson = r.supporter ? ' · '+(own ? (tr('Helper')+' ')+r.supporterName : (tr('Deliver to')+' ')+r.requesterName) : r.target ? (' '+tr('· Invited')+' ')+person(board.people,r.target) : '';
  const status = r.status==='handed' ? (helper?tr('Handed over · Waiting for confirmation'):tr('Waiting for receipt confirmation')) : supportStatuses[r.status];
  return '<article class="support-request"><div class="support-request-main"><div class="grow"><strong>'+esc(own?tr('My cash request'):r.requesterName+(' '+tr('Request cash')))+'</strong><p>'+esc(zoneLabel(r.zone)+withPerson)+'</p>'+(r.meeting?'<p>'+esc(r.meeting)+'</p>':'')+'</div><div class="support-amount"><span class="amount">'+yen(r.amount)+'</span>'+pill(status,r.status==='cancelled'?'red':r.status==='open'?'orange':'blue')+'</div></div>'+(controls.length?'<div class="actions support-controls">'+controls.join('')+'</div>':'')+'</article>';
}
function stockInfo(product,pending) {
  const badge=stockBadge(product);
  const note=limitNote(product);
  return badge || note?'<div class="stock-info">'+badge+(note?'<span>'+esc(note)+'</span>':'')+
    (product.limit && pending>product.limit?'<span>'+tr('Remaining quantity exceeds the per-person limit')+'</span>':'')+stockLink(product)+'</div>':'';
}
function shortfallInfo(product,remaining) {
  const report=product.shortfall;
  if (!report || !remaining) return '';
  const mine=purchaseTotals(product.lines.filter(line=>line.owner===me())).remaining;
  return '<div class="stock-info">'+pill(tr(shortageLabels[report.reason]),'orange')+
    pill(tr('Group still needs {qty}',{qty:remaining}),'orange')+
    (mine?pill(tr('You still need {qty}',{qty:mine}),'red'):'')+
    ((product.routeLines?product.openQty>0:!product.buyer) && product.stock!=='sold'?pill(tr('Available for follow-up'),'blue'):'')+'</div>';
}
function teamManagementView() {
  if (localDemo) return '<section class="card panel team-management"><h2 tabindex="-1">'+esc(tr('Manage group'))+'</h2><p>'+esc(tr(demoGroupHelp))+'</p></section>';
  const team=snapshot?.team;
  const own=activeMembers().find(p=>p.id===me());
  const membership=can.membership;
  const entry=!token && membership?(membership.event===EVENT?button(tr('Restore my group'),'resume-team',{class:'primary',icon:'team'}):
    '<a class="btn primary" href="'+editionPath(membership.event)+'#team">'+tr('Go to {event} group',{event:membership.event})+'</a>'):'';
  return '<section class="card team-management"><div class="card-head"><div><h2 tabindex="-1">'+tr('Manage group')+'</h2><p>'+esc(EVENT+' · '+(team?.name || membership?.name || tr('Create a group to invite friends')))+'</p></div><div class="actions">'+
    entry+(token && own?.role==='owner'?button(tr('Manage invite code'),'invite',{class:'primary',icon:'plus'}):!token && !membership?button(tr('Create group'),'create',{class:'primary',icon:'plus'}):'')+
    (token?button(tr('Sync'),'sync'):!membership?button(tr('Join group'),'join'):'')+
    (token?button(tr('My attendance'),'profile')+button(own?.role==='owner'?tr('Disband group'):tr('Leave group'),'leave',{class:'danger'}):'')+
    '</div></div></section>';
}
function localForGroup(group) {
  const mine=group.variants.find(v=>v.owner===me());
  if (mine) return local.circles.find(c=>c.id===mine.circle.id);
  const matches=local.circles.filter(c=>!placementPending(c) && sameCircle(c,group) && sameCircleIdentity(c,group));
  return matches.length===1?matches[0]:null;
}
function teamCover(group,large=false) {
  const own=localForGroup(group);
  if (own && !own.bookCover && localArtwork('circle',own.id) && (!navigator.onLine || !previewUrl(group.preview))) return cover(own,large);
  if (group.preview || group.cover) return cover(group,large,false);
  return (own && cover(own,large)) || coverPlaceholder(group.name);
}
function localProductId(group,product) {
  return localForGroup(group)?.products.find(item=>productKey(item)===product.key && localArtwork('product',item.id))?.id;
}
function teamProductThumb(group,product) {
  const localId=localProductId(group,product);
  const sharedFirst=navigator.onLine && product.artOwner!==me() && previewUrl(product.preview);
  return zoomButton(productArtwork(product,sharedFirst?'':localId,group.shared,false),product.name,'team-product-thumb');
}
function teamIdentity(c) {
  const account=handle(c.x)?'@'+handle(c.x):'';
  const title=accountLabel(c.name,c.x)?tr('Circle name unconfirmed'):c.name;
  const detail=[c.artist,account].filter(value=>value && titleKey(value)!==titleKey(title)).join(' · ');
  return {title,meta:detail?'<p class="team-identity">'+esc(detail)+'</p>':''};
}
function teamHeading(c) {
  const {title,meta}=teamIdentity(c);
  return '<strong>'+esc(title)+'</strong>'+meta;
}
function groupStockButton(c) {
  if (!token || !c.shared || !c.products.length) return '';
  const sold=c.products.filter(p=>p.stock==='sold').length;
  return '<button type="button" class="room-circle stock-control" data-action="team-stock" data-id="'+esc(c.key)+'"'+dayAttribute(c.day)+'>'+
    esc(tr('Booth stock')+(sold?' '+sold+'/'+c.products.length:''))+'</button>';
}
function reportedStock(p,board) {
  if (!p.stockReporter) return '';
  const time=new Date(p.stockAt).toLocaleTimeString(languageTag,{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Tokyo'});
  const name=board.people.find(m=>m.id===p.stockReporter)?.name || tr('Group member');
  return '<small class="reported-stock">'+esc(name+' · '+time+' JST')+'</small>';
}
function boothStockForm(key,day,group) {
  const board=stateBoard(day);
  const c=board.groups.find(row=>row.key===key);
  if (!c?.products.length || Boolean(token && c.shared)!==group) return;
  const items=c.products.map(p=>({key:purchaseTaskKey(c,p),at:p.stockAt,sold:p.stock==='sold'}));
  const controls='<div class="actions"><button type="button" class="mini-btn" data-sold="all">'+esc(tr('Mark all sold out'))+
    '</button><button type="button" class="mini-btn" data-sold="none">'+esc(tr('Clear all sold-out marks'))+'</button></div>';
  const rows=c.products.map((p,i)=>check('<span class="grow">'+esc(p.name)+reportedStock(p,board)+'</span>'+
    '<span class="sold-flag">'+esc(tr('Sold out'))+'</span>','sold'+i,items[i].sold)).join('');
  modal(c.name+' · '+tr('Booth stock'),form(group?'team-stock':'local-stock',
    '<p class="form-note">'+esc([dateLabel(day),c.booth].filter(Boolean).join(' · '))+'</p><p>'+esc(tr(group?'Check sold-out items. Uncheck to restore. Saving updates the whole group’s routes.':'Check sold-out items. Uncheck to restore. Only your route changes.'))+
    '</p>'+controls+'<div class="stock-checks">'+rows+'</div>',tr(group?'Save for group':'Save')),{day,key,items,team:token});
  const formNode=dialog.querySelector('form');
  const boxes=[...formNode.querySelectorAll('input[type=checkbox]')];
  const refresh=()=>{ formNode.querySelector('[type=submit]').disabled=boxes.every((box,i)=>box.checked===items[i].sold); };
  for (const button of formNode.querySelectorAll('[data-sold]')) button.onclick=()=>{
    for (const box of boxes) box.checked=button.dataset.sold==='all';
    refresh();
  };
  formNode.onchange=refresh;
  refresh();
}
function sharedCircleRow(circle) {
  const mine=circle.variants.filter(v=>v.owner===me());
  const lines=circle.products.flatMap(p=>p.lines);
  const total=purchaseTotals(lines).wanted;
  const own=purchaseTotals(lines.filter(l=>l.owner===me())).wanted;
  const place=[circle.hall?zoneLabel(circle.hall):'',circle.booth].filter(Boolean).join(' · ');
  const summary=total?'<p>'+esc(tr('Group total {total} · My requests {mine}',{total,mine:own}))+'</p>':'';
  return '<div class="payment team-circle-row">'+teamCover(circle)+'<div class="grow">'+teamHeading(circle)+'<p>'+esc(place)+'</p>'+summary+rooms.circleButton(circle)+groupStockButton(circle)+'</div>'+
    mini(tr('View circle'),'circle-open',(mine[0] || circle.variants[0]).circle.id,circle.day)+'</div>'+
    mine.map(v=>requestButton(local.circles.find(item=>item.id===v.circle.id))).join('');
}
function purchaseNotes(lots,always=false) {
  if (!always && lots.length===1 && !lots[0].partialSet) return '';
  return lots.map(lot=>{
    const unit=lot.paid===null?tr('Actual price unconfirmed'):yen(lot.paid);
    const label=[lot.partialSet?tr('Partial set'):'',lot.actualItems,unit+' × '+lot.qty].filter(Boolean).join(' · ');
    return '<p class="actual-purchase">'+esc(label)+'</p>';
  }).join('');
}

function teamDemand(product,people) {
  const pending=pendingAssignments(product);
  return '<div class="assignment-lines">'+product.lines.map(l=>
    pending.filter(r=>r.id===l.id).map(r=>assignmentRow(people,l.owner,r.qty,r.buyer,false,product.stock==='sold')).join('')+
    l.receipts.filter(r=>r.qty>0).map(r=>assignmentRow(people,l.owner,r.qty,r.buyer,true)+purchaseNotes(receiptLots(r))).join('')
  ).join('')+'</div>'+handoverRows(product,people);
}
// A teammate's public entry can match a private request on this device.
// Never count that request or share the circle until its owner confirms.
function pendingTeamItems(group) {
  const matches=local.circles.filter(c=>!placementPending(c) && sameCircle(c,group) && sameCircleIdentity(c,group));
  if (matches.length!==1) return new Map();
  const byKey=new Map();
  for (const item of pendingRequests(matches[0])) {
    const key=productKey(item);
    byKey.set(key,byKey.has(key)?null:item);
  }
  return byKey;
}
function groupListCircle(group) {
  return {id:id(),name:group.name,artist:group.artist,day:group.day,hall:group.hall,booth:group.booth,priority:group.priority,shared:false,x:group.x,memo:'',products:[]};
}
function groupQuantity(group,product) {
  const key=purchaseTaskKey(group,product);
  const mine=product.lines.filter(line=>line.owner===me());
  const {wanted,remaining}=purchaseTotals(mine);
  const plus=product.stock!=='sold' && wanted<99;
  if (!plus && !remaining) return '';
  return '<div class="group-qty">'+
    (plus?mini(tr('Add mine +1'),'team-plus',key,group.day):'')+
    (remaining?'<button type="button" class="mini-btn" data-action="team-minus" data-id="'+esc(key)+'"'+dayAttribute(group.day)+' aria-label="'+esc(tr('Remove one of mine')+' · '+product.name)+'">−1</button>':'')+'</div>';
}
function changeGroupQuantity(key,day,delta) {
  if (!hasPlanningGroup() || day!==ui.day || ui.tab!=='team') return;
  if (conflict) return flash(tr('Sync conflict'));
  const {circle:group,product}=findTask(key,day);
  if (!product) return;
  const mine=product.lines.filter(line=>line.owner===me());
  if (delta>0 && (product.stock==='sold' || purchaseTotals(mine).wanted>=99)) return;
  const matches=local.circles.filter(c=>sameCircle(c,group) && sameCircleIdentity(c,group));
  const ambiguous=()=>flash(tr('Review matching entries in your circle list first.'));
  if (matches.length>1 || (mine.length && !matches.length)) return ambiguous();
  const circle=matches[0] || groupListCircle(group);
  const items=circle.products.filter(p=>!p.privateHistory && productKey(p)===product.key);
  if (placementPending(circle) || items.length>1) return ambiguous();
  let item=items[0];
  if (delta<0) {
    if (!item || !sharedProduct(circle,item) || item.qty<=boughtQuantity(item)) return;
    item.qty--;
  } else {
    if (item && !sharedProduct(circle,item) && item.qty>(item.bought || 0)) return reviewRequests(circle,item.id);
    if (matches.length && (!circle.shared || (item && !sharedProduct(circle,item))) &&
        !confirm(tr('Share local circle details, the selected item and their previews with the group?'))) return;
    // Copy only missing menu entries. Existing prices, notes and private selections stay local.
    const known=new Set(circle.products.filter(p=>!p.privateHistory).map(productKey));
    putProducts(circle,group.products.filter(p=>!known.has(p.key)),'',false);
    item ||= circle.products.find(p=>!p.privateHistory && productKey(p)===product.key);
    if (!item) return ambiguous();
    if (!sharedProduct(circle,item)) splitPrivateReceipt(circle,item,item);
    item.qty=(item.qty || 0)+1;
    if (!circle.shared) for (const p of circle.products) p.shared=false;
    item.shared=true;
    delete item.keepPrivate;
    circle.shared=true;
    if (!matches.length) local.circles.push(circle);
  }
  if (dialog.open) dialog.close();
  modify(true);
}
let pendingAssignmentsFor='';
const assignmentScope=()=>JSON.stringify([EVENT,snapshot?.team?.id,ui.day]);
const boothOrder=new Intl.Collator('ja',{numeric:true,sensitivity:'variant'});
function sharedByBooth(board) {
  return byBooth(board.groups.filter(c=>c.shared));
}
function byBooth(circles) {
  const hallRank=h=>({东:0,西:1,南:2}[h?.[0]] ?? 3)*100+(Number(h?.slice(1)) || 99);
  return circles.map(c=>({c,rank:hallRank(locateBooth(c,EVENT)?.hall || c.hall)}))
    .sort((a,b)=>a.rank-b.rank || boothOrder.compare(a.c.booth || '￿',b.c.booth || '￿') ||
      boothOrder.compare(a.c.name,b.c.name)).map(row=>row.c);
}
let claimMapScope='';
function unclaimedCount(p) {
  if (p.stock==='sold' || p.task?.requester) return 0;
  return p.routeLines?p.openQty:p.explicit && p.buyer?0:purchaseTotals(p.lines).remaining;
}
function mapClaimDetails(key,day) {
  const board=stateBoard(day);
  const c=board.groups.find(c=>c.shared && c.key===key);
  const products=c?.products.filter(unclaimedCount);
  if (!token || !products?.length) return flash(tr('The purchase assignment changed. Check the latest details.'));
  const hall=locateBooth(c,EVENT)?.hall || c.hall;
  modal(c.name,'<p class="form-note">'+esc([dateLabel(day),hall && zoneLabel(hall),c.booth].filter(Boolean).join(' · '))+'</p>'+
    products.map(p=>'<div class="purchase">'+teamProductThumb(c,p)+'<div class="grow"><strong>'+esc(p.name)+'</strong><p>'+
      esc(tr('Unassigned')+' × '+unclaimedCount(p)+(p.price!=null?' · '+yen(p.price):''))+'</p>'+
      pendingAssignments(p).filter(l=>!l.buyer).map(l=>assignmentRow(board.people,l.owner,l.qty,'',false)).join('')+
      mini(tr('Claim purchase'),'task-claim',purchaseTaskKey(c,p),day)+'</div></div>').join(''));
}
function teamView(board) {
  if (localDemo && !local.demoGroup) return '';
  const shared=sharedByBooth(board);
  const catalog=hasPlanningGroup() && shared.length?'<section class="card"><div class="card-head"><div><h2>'+tr('Circles shared with the group')+'</h2><p>'+esc(dateLabel())+'</p></div></div><div class="panel">'+
    shared.map(sharedCircleRow).join('')+'</div></section>':'';
  const ownRoute=routeForDate(ui.day,board,me()).open;
  const nearby=new Set(ownRoute.map(c=>locateBooth(c,EVENT)?.hall || c.hall).filter(Boolean));
  const mySpot=local.currentSpot?.[ui.day];
  if (mySpot?.hall) nearby.add(locateBooth({...mySpot,day:ui.day},EVENT)?.hall || mySpot.hall);
  const publicVisits=outings.visits(ui.day,board,me());
  const pendingItems=new Map();
  for (const c of shared) for (const p of c.products) {
    if (p.stock==='sold' || purchaseTotals(p.lines).remaining<=0) continue;
    if (p.task?.requester) pendingItems.set(p,'Handover pending');
    else if (unclaimedCount(p)) pendingItems.set(p,'Unassigned');
  }
  if (!pendingItems.size || pendingAssignmentsFor!==assignmentScope()) pendingAssignmentsFor='';
  const filtered=!!pendingAssignmentsFor;
  const show=p=>filtered?pendingItems.has(p):p.lines.length || p.task?.requester;
  const filter=pendingItems.size?'<button type="button" class="assignment-filter" data-action="filter-assignments" aria-pressed="'+filtered+'">'+
    esc(tr(filtered?'Show all items':'Only pending items'))+'</button>':'';
  const rows=shared.filter(c=>c.products.some(show)).map(c=>{
    const place=locateBooth(c,EVENT)?.hall || c.hall;
    const pending=pendingTeamItems(c);
    return '<article class="stop team-stop"><div class="stop-content">'+teamCover(c)+'<div class="grow">'+teamHeading(c)+'<p>'+esc([place?zoneLabel(place):'',c.booth].filter(Boolean).join(' · '))+'</p>'+rooms.circleButton(c)+groupStockButton(c)+'</div>'+priorityBadge(c.priority)+'</div>'+outings.queueInTeam(c,board,ui.day,publicVisits.get(c.key))+
      c.products.filter(show).map(p=>{
        const status=pendingItems.get(p);
        const marker=status?'<span class="assignment-tag '+(status==='Unassigned'?'open':'transfer')+'">'+esc(tr(status))+'</span>':'';
        const {wanted,bought,remaining}=purchaseTotals(p.lines);
        const close=ui.mode==='day' && !assignedHere(p,me()) && p.stock!=='sold' && remaining && nearby.has(place);
        const buyer=!p.routeLines && !p.explicit && p.buyer && remaining && p.stock!=='sold'?
          tr('Suggested buyer {name}',{name:person(board.people,p.buyer)}):'';
        const draft=pending.get(p.key);
        return '<div class="purchase team-product" tabindex="-1" data-team-product="'+esc(purchaseTaskKey(c,p))+'">'+teamProductThumb(c,p)+'<div class="grow">'+marker+'<strong>'+esc(p.name)+' × '+wanted+'</strong>'+
          (buyer?'<p>'+esc(buyer)+'</p>':'')+
          (p.stock!=='sold' && (p.shoppingLines || p.lines).some(l=>l.owner===me() && l.buyer===me() && l.qty>l.bought && (p.routeLines?!l.claimed:!p.explicit))?
            '<p>'+esc(tr('Unclaimed copies stay on your route.'))+'</p>':'')+
          '<p>'+esc(tr('Group total')+' · '+tr('To buy')+' × '+remaining)+(bought?' · '+esc(tr('Bought')+' × '+bought):'')+'</p>'+
          teamDemand(p,board.people)+
          (draft?mini(tr('Not shared × {qty} · Review sharing',{qty:draft.qty-(draft.bought || 0)}),'share-item',draft.id):groupQuantity(c,p))+
          stockInfo(p,remaining)+(p.stockReporter && p.stock==='available'?stockBadge(p,true):'')+reportedStock(p,board)+shortfallInfo(p,remaining)+(close?pill(tr('Same hall, on your way'),'green'):'')+
          (p.suggested===me() && p.stock!=='sold' && remaining?pill(tr('Priority task for you'),'blue'):'')+
          (ui.mode==='day'?purchaseBatchButton(c,p):'')+taskControls(c,p,board)+'</div></div>';
      }).join('')+'</article>';
  }).join('');
  return '<div class="stack">'+outings.meetingsCard(board,ui.day)+'<section class="card" id="team-tasks"><div class="card-head"><div><h2>'+tr('Group assignments')+'</h2><p>'+
    esc(dateLabel())+(pendingItems.size?' · <b class="assignment-count">'+esc(tr('{count} pending items',{count:pendingItems.size}))+'</b>':'')+'</p></div>'+filter+'</div><div class="panel">'+
    '<p class="panel-text">'+tr(ui.mode==='prep'?'Claim purchases by item. Quantities for the same item are combined.':'Choose whose copies to take over. The current buyer keeps them until approval.')+'</p>'+
    (rows?'<p class="form-note">'+tr('Add mine +1 saves the circle and shares your quantity. Claiming a purchase is separate.')+'</p>':'')+
    (rows || '<p class="empty">'+tr('No shared requests yet. Select items and share your requests from the circle list.')+'</p>')+'</div></section>'+catalog+'</div>';
}
const paymentRecords = () => snapshot?.payments || [];
const involvingMe = row => row.from===me() || row.to===me();
const direction = (from,to,nameFor) => esc(nameFor(from)+' → '+nameFor(to));
const netDirection = (row,nameFor) => row.amount?direction(row.from,row.to,nameFor):tr(row.unknown?'Amount unconfirmed':'Offset in full');
const paymentDate = new Intl.DateTimeFormat(languageTag,{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
const countNote = (qty,label) => qty?esc(tr('Plus')+' '+qty+' '+tr(label)):'';
function contributionBoard(rows=[],nameFor) {
  if(!hasPlanningGroup() || rows.length<2) return '';
  return '<section class="contribution-board"><h3 class="subheading">'+tr('Daily helpers')+'</h3>'+
    '<p class="book-note">'+tr('Ranked by the amount spent for others minus what others spent for each member. Only confirmed prices for the day count.')+'</p>'+
    '<ol>'+rows.map(row=>{
      const self=row.id===me();
      const net=(row.net>0?'+':row.net<0?'−':'')+yen(Math.abs(row.net));
      return '<li class="contribution-row'+(self?' is-self':'')+'" data-member-id="'+esc(row.id)+'">'+
        '<span class="contribution-rank">'+row.rank+'</span>'+
        '<div class="contribution-person"><strong class="contribution-name">'+esc(nameFor(row.id))+'</strong>'+(self?pill(tr('You'),'blue'):'')+'</div>'+
        '<strong class="contribution-net'+(row.net>0?' positive':'')+'">'+net+'</strong>'+
        '<div class="contribution-detail"><span class="contribution-helped">'+tr('Bought for others')+' '+yen(row.helped)+'</span>'+
        '<span class="contribution-received">'+tr('Bought by others')+' '+yen(row.received)+'</span>'+
        (row.unknown?'<span class="contribution-unknown">'+tr('{count} unpriced',{count:row.unknown})+'</span>':'')+'</div></li>';
    }).join('')+'</ol></section>';
}
function cashEntry(r,nameFor,day) {
  const pending=r.status==='handed';
  const label=tr(r.supporter===me()?'Cash given to {name}':pending?'Cash from {name}':'Cash received from {name}',{
    name:nameFor(r.supporter===me()?r.requester:r.supporter)
  });
  const note=pending?tr('Awaiting confirmation · not included yet'):tr('Confirmed by both and included in settlement.');
  const confirm=pending && r.requester===me()?button(tr('Confirm cash received'),'support-step',{id:'receive:'+r.id,class:'urgent'}):'';
  return '<div class="payment cash-entry"><div class="grow"><strong>'+esc(label)+'</strong><p>'+
    (day?esc(dateLabel(day))+' · ':'')+note+'</p>'+confirm+'</div><span class="amount">'+yen(r.amount)+'</span></div>';
}
function dailyLedger(board,books,nameFor) {
  const here=books.totals[me()];
  const metrics=[
    [tr('My estimated budget'),here.budget,countNote(here.unknown,'items with prices to confirm')],
    [tr('Actual cost of my items'),here.spent,countNote(here.spentUnknown,'items missing the actual price')],
    [tr('What I paid at booths'),here.paid,countNote(here.paidUnknown,'items missing the actual price')]
  ];
  const purchases=books.transfers.filter(involvingMe).map(t=>{
    return '<div class="payment"><div class="grow"><strong>'+esc(t.name)+' × '+t.qty+'</strong><p>'+esc(t.circle)+' · '+direction(t.to,t.from,nameFor)+'</p>'+purchaseNotes(t.lots,true)+'</div><span class="amount">'+(t.unknown===t.qty?'—':yen(t.amount))+'</span></div>';
  }).join('');
  const cash=books.cash.map(r=>cashEntry(r,nameFor)).join('');
  const subtotals=books.offsets.filter(involvingMe).map(row=>'<div class="payment"><div class="grow"><strong>'+netDirection(row,nameFor)+'</strong>'+(row.unknown?'<p>'+countNote(row.unknown,'items missing the actual price')+'</p>':'')+'</div><span class="amount">'+(row.unknown && !row.amount?'—':yen(row.amount))+'</span></div>').join('');
  const peers=board.people.filter(p=>p.id!==me());
  const budgets=peers.length?'<details class="book-details" data-book-details="budget"><summary>'+tr('Group members\' shared budgets')+'</summary>'+peers.map(p=>{
    const budget=books.totals[p.id];
    return '<div class="payment"><div class="grow"><strong>'+esc(p.name)+'</strong>'+(budget.unknown?'<p>'+countNote(budget.unknown,'items with prices to confirm')+'</p>':'')+'</div><span class="amount">'+yen(budget.budget)+'</span></div>';
  }).join('')+'</details>':'';
  return '<section class="card daily-ledger" data-ledger-day="'+ui.day+'"><div class="card-head"><div><h2>'+tr('Daily details')+'</h2><p>'+esc(dateLabel())+'</p></div>'+pill('JPY','blue')+'</div>'+
    '<div class="panel"><div class="book-totals">'+metrics.map(([label,amount,note])=>'<div><span>'+label+'</span><strong>'+yen(amount)+'</strong>'+(note?'<small>'+note+'</small>':'')+'</div>').join('')+'</div>'+
    (purchases || cash?'<h3 class="subheading">'+tr('Group purchases and cash support')+'</h3><p class="book-note">'+tr('Arrows point from the person who owes money to the person who receives it.')+'</p>'+cash+purchases:'')+
    (subtotals?'<h3 class="subheading">'+tr('Daily net subtotal')+'</h3>'+subtotals:'<p class="panel-text">'+tr('No group purchase or cash support charges for this day.')+'</p>')+budgets+contributionBoard(books.contributions,nameFor)+'</div></section>';
}
function eventLedger(pairs,nameFor,board,days) {
  const waiting=supportRequests().filter(r=>r.status==='handed' && (r.requester===me() || r.supporter===me()))
    .map(r=>cashEntry(r,nameFor)).join('');
  const states={
    due:['Outstanding','orange'],pending:['Awaiting receipt','blue'],settled:['Settled','green'],
    offset:['Offset in full','green'],unknown:['Amount unconfirmed','orange'],inactive:['Member left','gray']
  };
  const cards=pairs.map(pair=>{
    const peer=pair.first===me()?pair.second:pair.first;
    const peerActive=board.people.some(p=>p.id===peer);
    const pending=pair.pending;
    const cash=days.map(({day,books})=>books.cash.filter(r=>r.supporter===peer || r.requester===peer)
      .map(r=>cashEntry(r,nameFor,day)).join('')).join('');
    const maySend=token && peerActive && pair.status==='due' && pair.from===me();
    const controls=(maySend?button(tr('Mark as paid'),'settlement-send',{id:peer,class:'primary'}):'')+
      (pending?.to===me()?button(tr('Confirm receipt'),'settlement-confirm',{id:pending.id,class:'primary'}):'')+
      (pending?button(tr('Cancel payment record'),'settlement-cancel',{id:pending.id}):'');
    const status=peerActive?pair.status:'inactive';
    const [statusLabel,statusColor]=states[status];
    const confirmed=pair.payments.some(p=>p.status==='confirmed');
    const daily=pair.days.map(day=>'<div class="book-line"><span>'+esc(dateLabel(day.day))+'</span><span>'+netDirection(day,nameFor)+(day.unknown?'<small>'+countNote(day.unknown,'items missing the actual price')+'</small>':'')+'</span><strong>'+(day.unknown && !day.amount?'—':yen(day.amount))+'</strong></div>').join('');
    const activity=pair.payments.map(payment=>'<div class="book-line"><span>'+tr(payment.status==='confirmed'?'Payment confirmed':'Waiting for receipt confirmation')+'<small>'+esc(paymentDate.format(payment.updatedAt))+'</small></span><span>'+direction(payment.from,payment.to,nameFor)+'</span><strong>'+yen(payment.amount)+'</strong></div>').join('');
    const balance=pair.amount?direction(pair.from,pair.to,nameFor):tr('Balance');
    return '<article class="settlement-pair" data-settlement-status="'+status+'"><div class="pair-heading"><h3>'+esc(nameFor(peer))+'</h3>'+pill(tr(statusLabel),statusColor)+'</div>'+
      (peerActive?'<div class="pair-balance"><div class="grow"><strong>'+balance+'</strong>'+(pair.unknown?'<p>'+countNote(pair.unknown,'items missing the actual price')+'</p>':'')+
      (pending?'<p>'+tr('Payment recorded')+' '+yen(pending.amount)+' · '+direction(pending.from,pending.to,nameFor)+'</p>':'')+
      '</div><strong class="amount">'+(pair.unknown && !pair.amount?'—':yen(pair.amount))+'</strong></div>':'')+
      cash+'<details class="book-details" data-book-details="'+esc(peer)+'"><summary>'+tr(peerActive?'View calculation':'View payment history')+'</summary>'+daily+
      (peerActive?'<div class="book-line book-subtotal"><span>'+tr('Net across event days')+'</span><span>'+(pair.net?direction(pair.net>0?pair.first:pair.second,pair.net>0?pair.second:pair.first,nameFor):'')+'</span><strong>'+yen(Math.abs(pair.net))+'</strong></div>':'')+activity+
      (peerActive?'<p class="book-note">'+tr(confirmed?'Daily net subtotals are combined by direction, then confirmed payments are applied.':'Daily net subtotals are combined, with amounts in opposite directions offsetting each other.')+'</p>':'')+'</details>'+
      (controls?'<div class="actions">'+controls+'</div>':'')+'</article>';
  }).join('');
  return '<section class="card event-ledger"><div class="card-head"><div><h2>'+tr('Event settlement')+'</h2><p>'+tr('Combines group purchases and cash support from all days for each pair.')+'</p></div>'+pill(tr('All event days'),'blue')+'</div>'+
    '<div class="panel">'+(waiting+cards || '<p class="empty">'+tr('No settlement entries for this event yet.')+'</p>')+'</div></section>';
}
function ledgerView(board,books) {
  const daily=booksForEvent(books);
  const pairs=settlement(daily,paymentRecords(),me());
  const cashNames = new Map(daily.flatMap(({books})=>books.cash.flatMap(r=>[[r.requester,r.requesterName],[r.supporter,r.supporterName]])));
  const paymentNames=new Map(paymentRecords().flatMap(p=>[[p.from,p.fromName],[p.to,p.toName]]));
  const nameFor=key=>board.people.find(p=>p.id===key)?.name || cashNames.get(key) || paymentNames.get(key) || tr('Member');
  const peers=board.people.filter(p=>p.id!==me());
  const checks=Object.fromEntries(activeMembers().map(p=>[p.id,p.id===me()?local.checks:p.checks || {}]));
  const mine=books.transfers.filter(t=>involvingMe(t) && (!ui.partner || t.from===ui.partner || t.to===ui.partner));
  const checkRow=t=>{
    const other=t.from===me()?t.to:t.from;
    const label=tr(t.from===me()?'Give to {name}':'Collect from {name}',{name:nameFor(other)});
    const done=!!local.checks[t.id], theirCheck=!!checks[other]?.[t.id];
    return '<label class="transfer"><input type="checkbox" data-action="handoff" data-id="'+esc(t.id)+'" '+(done?'checked':'')+'><div class="grow"><strong>'+esc(t.name)+' × '+t.qty+'</strong><p>'+esc(label)+' · '+esc(t.circle)+'</p>'+purchaseNotes(t.lots)+'</div>'+
      pill(tr(done && theirCheck?'Handoff complete':theirCheck?'Confirmed by the other member':'Waiting for the other member'),theirCheck?'green':'gray')+'</label>';
  };
  const handoff='<section class="card" id="handoff-ledger"><div class="card-head"><div><h2>'+tr('Item handoff')+'</h2><p>'+esc(dateLabel())+' · '+tr('Check items to give or collect for each member. Each side confirms separately.')+'</p></div>'+
    '<select id="partner" aria-label="'+tr('Choose a member')+'">'+option('',tr('All members'),ui.partner)+peers.map(p=>option(p.id,p.name,ui.partner)).join('')+'</select></div><div class="panel">'+
    (mine.map(checkRow).join('') || '<p class="empty">'+tr('No items to hand over.')+'</p>')+'</div></section>';
  return {day:'<div class="stack">'+dailyLedger(board,books,nameFor)+handoff+'</div>',event:eventLedger(pairs,nameFor,board,daily)};
}
function dayWorkspace(content) {
  const start=local.starts?.[ui.day];
  const dates=DAYS.map((label,i)=>{
    const day=i+1, selected=ui.day===day;
    return '<button type="button" id="day-tag-'+day+'" class="day-btn'+(selected?' active':'')+'" data-band="'+day+'" data-action="day" data-id="'+day+'" aria-controls="active-day-content" aria-pressed="'+selected+'">'+
      '<strong>Day '+day+'</strong><span>'+esc(label)+'</span></button>';
  }).join('');
  return '<fieldset class="day-workspace" data-band="'+ui.day+'"><legend><span class="days" role="group" aria-label="'+tr('Choose a date')+'">'+dates+'</span></legend>'+
    '<div id="active-day-content" role="region" aria-labelledby="day-tag-'+ui.day+'"><div class="day-context"><p>'+tr(ui.tab==='circles' && ui.allCircles?'The circle list covers every day of this event. Other sections show the selected day.':'This frame shows the selected day’s plans.')+'</p>'+
    '<div class="date-ticket"><button type="button" class="mini-btn" data-action="profile" data-id="tickets">'+
      '<span>'+tr('Entry ticket')+' · '+esc(ticketLabel(local.tickets?.[ui.day]))+'</span>'+
      '<span>'+icon('pin')+tr('My starting hall')+' · '+esc(start?zoneLabel(start):tr('Not set'))+'</span></button></div></div>'+content+'</div></fieldset>';
}
// @standard
const authReturn=()=>editionPath(EVENT)+(showArchive?'&archive=1':'')+(location.hash.match(/^#(?:invite=[a-f0-9]{64}|team|(?:support|task|stock|meeting)=[123]|task=[123]&at=\d{13})$/)?.[0] || '');
const signInPath=(returnTo=authReturn())=>'/signin-with-chatgpt?return_to='+encodeURIComponent(returnTo);
let attemptedAppLogin=false;
let loginCloseTimer;
function openAppLogin(event) {
  if (!standalone || window!==window.top || event.defaultPrevented || event.button!==0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const child=window.open('about:blank','_blank');
  if (!child) return; // Use the ordinary same-window sign-in link when popups are blocked.
  try {
    child.opener=null;
    const finish='/app-login-return.html?lang='+encodeURIComponent(locale);
    const link=child.document.createElement('a');
    link.href=new URL(signInPath(finish),location.origin).href;
    link.target='_top';
    child.document.body.append(link);
    link.click();
  } catch {
    child.close();
    return;
  }
  event.preventDefault();
  attemptedAppLogin=true;
  renderLocked();
  clearInterval(loginCloseTimer);
  const expires=Date.now()+5*60*1000;
  loginCloseTimer=setInterval(()=>{
    if (!child.closed && !viewer && Date.now()<expires) return;
    clearInterval(loginCloseTimer);
    if (child.closed && !viewer) void loadCapabilities();
  },800);
}
window.addEventListener('focus',()=>{
  if (attemptedAppLogin && !viewer) void loadCapabilities();
});
// @endstandard
function editionBar() {
  return ('<div class="edition-bar"><div class="edition-selectors"><label>'+tr('Comiket edition')+'<select id="event-selection">')+
    Object.entries(editions).map(([key,value])=>option(key,key+' '+tr(value.season),EVENT)).join('')+'</select></label><label>'+tr('Language')+'<select id="ui-language">'+
    languages.map(([code,name])=>option(code,name,locale)).join('')+'</select></label></div>'+
    (viewer?'<div class="actions">'+(c108Samples.length?'<a class="btn" href="'+editionPath('C108')+(showArchive?'':'&amp;archive=1')+'">'+
      tr(showArchive?'Back to circle list':'View C108 covers and crops')+' '+icon('chevron')+'</a>':'')+
      settingsLink()+button(tr('ZIP backup'),'backup-open',{icon:'clip'})+(viewer.managesBeta?button(tr('Beta invitations'),'email-invites',{icon:'team'}):'')+(viewer.local || localDemo?'':button(tr('Sign out'),'gallery-sign-out',{class:'link'}))+'</div>':'')+'</div>';
}
// @standard
function providerSettings() {
  const title=tr('API settings');
  const guide='<ol><li><a href="https://console.x.com/" target="_blank" rel="noreferrer">X Developer Console ↗</a><p>'+esc(tr('Select or create an app, open Keys and tokens, and generate its app-only Bearer Token. Paste it in the X field. Searches require endpoint access and available credits.'))+'</p></li>'+
    '<li><a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer">'+esc(tr('Scan API key'))+' ↗</a><p>'+esc(tr('Choose your project, select Create new secret key and paste the key into the scan field. Billing and model access are required.'))+'</p></li></ol>';
  if (localDemo) {
    modal(title,'<p>'+esc(tr('Run the app on your computer with Node.js 24 or newer. Open the local address and choose API settings.'))+'</p><p><a href="https://github.com/ggxxslash-xjx/comitomo" target="_blank" rel="noreferrer">コミとも · GitHub ↗</a></p><pre>node scripts/dev.mjs</pre><code>http://127.0.0.1:4173</code>'+guide);
    return;
  }
  if (!keySetupEnabled()) return;
  const hasVault=hasSavedKeys();
  const status=keyStatus();
  const secret='type="password" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="2048"';
  const pass=()=>input(tr('Local passphrase'),'passphrase','','type="password" autocomplete="off" maxlength="256"');
  const message=key=>'<p class="form-note">'+esc(tr(key))+'</p>';
  const state=(name,key)=>{
    const label=status[key]?'Configured':can[key]?'Configured on the server':'Not configured';
    return '<p>'+name+' · '+esc(tr(label))+'</p>';
  };

  modal(title,state('X API','x')+state(tr('Scan API'),'ai')+
    message('See the README to configure server-only keys.')+
    (hasVault?form('provider-unlock',pass(),tr('Unlock saved keys')):'')+
    message('Use your own X app bearer token and scan service project key. Provider usage may incur charges.')+guide+
    message('Enter all keys for this page. Encrypted saving replaces the saved copy. Temporary use keeps any previous copy.')+
    form('provider-save',input('X API Bearer Token','x','',secret)+input(tr('Scan API key'),'ai','',secret)+
      check(tr('Remember on this browser with encryption'),'remember')+
      '<div data-passphrase hidden>'+message('Use a passphrase of at least 12 characters.')+pass()+'</div>',tr('Use entered keys'))+
    message('By default keys last until this page is reloaded or closed. Remembering saves an encrypted copy only in this browser. Your local server uses keys in memory to contact X and scan service.')+
    message('Clearing site data removes saved keys and local lists. Clearing cached files alone usually keeps them. ZIP backups exclude keys. An extension or compromised page can read unlocked keys.')+
    '<div class="actions">'+(status.ai || status.x?button(tr('Lock keys'),'provider-lock'):'')+(hasVault?button(tr('Delete saved keys'),'provider-forget'):'')+'</div>',{providerSettings:true});
}
function finishKeySetup() {
  dialog.querySelectorAll('input[type=password]').forEach(input=>input.value='');
  dialog.close();
  render();
}
// @endstandard
function showChangelog() {
  const dates=new Intl.DateTimeFormat(languageTag,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
  const entries=releases.filter(r=>r.notes.length).map(({version,date,notes})=>
    '<li><h3>v'+version+'</h3><time datetime="'+date+'">'+esc(dates.format(new Date(date+'T00:00:00Z')))+'</time>'+
    '<ul>'+notes.map(note=>'<li>'+esc(tr(note))+'</li>').join('')+'</ul></li>');
  const fit=standalone?'<details class="screen-fit"><summary>'+tr('Screen fit')+'</summary><label>'+tr('Display area')+
    '<select name="screen-fit">'+option('cover',tr('Edge to edge'),selectedFit())+option('auto',tr('System default'),selectedFit())+'</select></label>'+
    '<p>'+tr('Screen / visible window / app (CSS pixels)')+'<br><output data-screen-metrics></output></p><p>'+tr('Safe area (top / bottom)')+' <output data-screen-insets></output></p></details>':'';
  modal(tr('Changelog'),fit+'<ol class="release-history">'+entries.join('')+'</ol>');
  if (standalone) scheduleMeasurement();
}
function emailSignInForm() {
  if (!can.emailLogin) return '';
  return '<div class="email-signin">'+(emailForCode?
    '<p class="form-note">'+tr('If your address is on the invite list, a code will be emailed to you. It expires in 10 minutes.')+'</p>'+
      form('email-verify',input(tr('Six-digit code'),'code','','required inputmode="numeric" autocomplete="one-time-code" minlength="6" maxlength="6" pattern="[0-9]{6}"'),tr('Verify and sign in'))+
      '<button type="button" class="btn link" id="email-change">'+tr('Change email or resend')+'</button>':
    form('email-request',input(tr('Invited email address'),'email','','type="email" required maxlength="254" autocomplete="email"'),tr('Send verification code')))+
    '</div>';
}
// @standard locked
function renderLocked() {
  root.dataset.view='locked';
  root.innerHTML='<header class="top"><div class="top-inner">'+brandWithRelease()+'</div></header><main class="page">'+
    editionBar()+'<section class="hero gallery-access"><div class="hero-copy"><h1>'+tr('My gallery')+'</h1><p>'+
    tr(viewerLoading?'Verifying sign-in…':'Sign in to open your personal gallery and shopping list.')+'</p>'+
    (viewerLoading?'':emailSignInForm()+'<div class="actions"><a class="btn '+(can.emailLogin?'':'primary')+'" id="chatgpt-sign-in" href="'+esc(signInPath())+'" target="_top">'+tr('Sign in with your site account')+'</a>'+
      '<a class="btn" href="'+editionMap(EVENT)+'" target="_blank" rel="noopener noreferrer">'+tr('View the official venue map')+'</a></div>'+
      (attemptedAppLogin?'<p><a class="btn" href="'+esc(signInPath())+'" target="_top">'+tr('Still signed out? Continue in this window')+'</a></p>':''))+'</div></section></main>';
}
// @endstandard
function showRouteStart() {
  const day=root.querySelector('.day-btn.active');
  const header=root.querySelector('header.top');
  if (!day || !header) return;
  const scroller=standalone?root.querySelector('main.page'):window;
  scroller.scrollBy(0,day.getBoundingClientRect().top-header.getBoundingClientRect().bottom-10);
}
let artworkRedrawPending=false;
function render() {
  rooms.state();
  if (!token || previewTeam!==snapshot?.team?.id) resetPreviews();
  artworkRedrawPending=false;
  if (!viewer || ui.tab!=='route') { mapReturn=null; guide.reset(); routeQuery=''; routeScope=''; }
  if (!viewer) { renderLocked(); return; }
  if (root.dataset.view!=='workspace') {
    root.replaceChildren();
    root.dataset.view='workspace';
  }
  const focusedTask=ui.tab==='team' && document.activeElement?.matches('.handover-detail,.team-product')?
    document.activeElement.closest('[data-team-product]'):null;
  const expanded=new Set([...root.querySelectorAll('details[open][data-book-details]')].map(details=>details.dataset.bookDetails));
  const previousScope=routeScope;
  const list=ui.tab==='route' && root.querySelector('.route-checklist');
  const bounds=list && list.getBoundingClientRect();
  const readingList=bounds && bounds.top<innerHeight*0.65 && bounds.bottom>root.querySelector('header.top').getBoundingClientRect().bottom+50;
  const viewport = root.querySelector('.venue-viewport');
  const oldScroll = viewport && [viewport.scrollLeft,viewport.scrollTop,viewport.scrollWidth,viewport.scrollHeight];
  const board = stateBoard();
  const books = booksForDay(ui.day,board);
  const ledgers=ui.tab==='ledger'?ledgerView(board,books):null;
  const view = {circles:()=>circlesView(board),route:()=>routeView(board),team:()=>teamView(board),ledger:()=>ledgers.day}[ui.tab];
  const label = ui.mode==='prep'?tr('Shopping planner'):tr('Event-day shopping');
  const dayContent=summary(board,books)+'<div class="layout">'+view()+sides(board)+'</div>';
  const editionTools=ui.tab==='circles'?editionCircleTools():ui.tab==='team'?rooms.header(board)+teamManagementView()+archivedGroupView():'';
  const afterDay=ledgers?ledgers.event:ui.tab==='circles'?inheritedView():'';
  const next=document.createElement('template');
  next.innerHTML = heading(board)+'<main class="page">'+(localDemo?demoNotice():'')+'<section class="hero"><div class="hero-copy"><div class="hero-meta">'+icon('pin')+(tr('Tokyo Big Sight ·')+' ')+edition.range+'</div><h1>'+label+'</h1><p>'+(ui.mode==='prep'?tr('Organize circles, budget, and group purchases.'):tr('See the next stop, shopping list, and stock updates.'))+'</p></div><div class="ticket" aria-hidden="true"><strong>'+EVENT+'</strong><span>COMIC MARKET</span></div></section>'+editionBar()+'<div class="sync-state" role="status">'+icon(token?'wifi':'shield')+'<span>'+esc(connectionStatus())+'</span></div>'+editionTools+dayWorkspace(dayContent)+afterDay+('<footer class="footer"><span>'+tr('コミとも · Unofficial tool')+'</span><nav><a href="')+editionInfo(EVENT)+'" target="_blank" rel="noopener noreferrer">'+EVENT+(' '+tr('Official information')+'</a><a href="https://docs.circle.ms/webcatalog/ctn/reader/012_02.html" target="_blank" rel="noopener noreferrer">'+tr('Web Catalog export')+'</a></nav></footer></main><nav class="mobile-nav" aria-label="'+tr('Main navigation')+'">')+nav()+'</nav>';
  for (const details of next.content.querySelectorAll('details[data-book-details]')) {
    details.open=expanded.has(details.dataset.bookDetails);
  }
  if (!root.childElementCount) root.append(next.content);
  else [...next.content.children].forEach((replacement,i)=>{
    const current=root.children[i];
    if (current.isEqualNode(replacement)) return;
    if (standalone && current.matches('main.page')) {
      // Keep the installed app's scroll container mounted across live updates.
      current.replaceChildren(...replacement.childNodes);
    } else current.replaceWith(replacement);
  });
  if (focusedTask && !focusedTask.isConnected) focusHandover(focusedTask.dataset.teamProduct,false);
  syncOnTeamEntry();
  if (ui.tab==='circles') updateBatchIndicator();
  if (routeQuery && root.querySelector('#route-query')) filterRoute(routeQuery);
  const nextViewport=root.querySelector('.venue-viewport');
  if (nextViewport && viewport!==nextViewport && oldScroll && viewport.dataset.hall===nextViewport.dataset.hall) {
    const [x,y,w,h]=oldScroll;
    nextViewport.scrollTo(x*nextViewport.scrollWidth/w,y*nextViewport.scrollHeight/h);
  }
  if (nextViewport && ui.mapFocus) {
    const plan=floorView(ui.mapHall,EVENT).view;
    const [x,y]=ui.mapFocus;
    nextViewport.scrollTo((x-plan[0])*nextViewport.scrollWidth/plan[2]-nextViewport.clientWidth/2,(y-plan[1])*nextViewport.scrollHeight/plan[3]-nextViewport.clientHeight/2);
    ui.mapFocus=null;
  }
  // A shorter route after a sync can leave only the member list on screen.
  if (readingList && previousScope===routeScope && !list.isConnected) {
    const updated=root.querySelector('.route-checklist');
    const bottom=updated?.getBoundingClientRect().bottom;
    if (updated && (bottom<root.querySelector('header.top').getBoundingClientRect().bottom+50 ||
        bottom<innerHeight/2 && bounds.bottom-bottom>innerHeight/3)) {
      updated.scrollIntoView({block:'end'});
    }
  }
}
let currentModal = {};
function trialConflict(draft){
 if(!draft.day||!draft.hall||!draft.booth)return ''
 const hit=locateBooth(draft,EVENT)||locateBooth({...draft,hall:''},EVENT)
 if(hit&&!(hit.hall===draft.hall||hit.hall.startsWith(draft.hall)))return tr('Map conflict at {hall}',{hall:zoneLabel(hit.hall)})
 return ''
}

function keepScans(ctx,circle,items,files){
 if(!ctx.sheets?.length||circle.shared)return
 for(const {sheet,accepted} of ctx.sheets){
   const type=['menu',...Array.from({length:7},(_,i)=>'menu_local'+(i+2))].find(t=>!localArtwork(t,circle.id)&&!files.has(t+':'+circle.id))
   if(type&&!circle.menuArt?.url){files.set(type+':'+circle.id,sheet);circle.localMenuCount=type==='menu'?1:Number(type.slice(10))}
   for(const it of accepted){
     const same=p=>p.name===it.name&&p.price===it.price
     const matches=circle.products.filter(p=>!p.privateHistory&&!p.shared&&same(p))
     if(!it.crop||matches.length!==1||items.filter(same).length!==1)continue
     const id=matches[0].id
     if(!localArtwork('product',id)&&!files.has('product:'+id))files.set('product:'+id,it.crop)
   }
 }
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
 // Preserve metadata only for an unambiguous, unchanged item.
 for(const it of items){
   const matches=context.sheets?.flatMap(s=>s.accepted).filter(p=>p.name===it.name&&p.price===it.price)
   if(matches?.length===1&&matches[0].kind){
     it.kind=matches[0].kind
     if(matches[0].adult)it.adult=true
   }
 }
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
 dialog.close();render();flash(tr('Saved {name}.',{name:imported.name}))
}

function menuIdentityFields(result){
 const box=result.booth||''
 return '<p class="form-note">'+esc(tr('Check fields'))+'</p>'+
 input(tr('Circle name'),'name',result.name||'','required maxlength="160"')+
 '<div class="fields">'+input(tr('Lead creator (pen name)'),'artist',result.artist||'','maxlength="160"')+
 '<div class="circle-account"><div><label for="trial-x">'+esc(tr("Circle's X account"))+'</label><a hidden target="_blank" rel="noopener noreferrer">'+esc(tr('Open X'))+'</a></div>'+
 '<input id="trial-x" name="x" placeholder="@handle" value="'+esc(result.handle?'@'+result.handle:'')+'" maxlength="110" autocapitalize="none" spellcheck="false"></div></div>'+
 '<div class="fields triple">'+select(tr('Date'),'day',option(0,tr('Unconfirmed'),result.day||0)+DAYS.map((d,i)=>option(i+1,d,result.day)).join(''))+select(tr('Hall'),'hall',hallOptions(hallName(result.hall) || corporateHall(box,EVENT)))+input(tr('Booth'),'booth',box,'maxlength="16" placeholder="ア-14a"')+'</div>'
}

function modal(title,body,context={}) {
  currentModal=context;
  dialog.innerHTML='<header class="dialog-head"><h2>'+esc(title)+('</h2><button type="button" class="icon-btn" data-action="close" aria-label="'+tr('Close')+'">')+icon('close')+'</button></header><div class="dialog-body">'+body+'</div>';
  for (const node of dialog.querySelectorAll('form[data-form]')) {
    if (draftTypes.has(node.dataset.form)) initialDrafts.set(node,formDraft(node));
  }
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop=0;
}
const submitButton = label=>'<button type="submit" class="btn primary">'+esc(label)+'</button>';
const form = (type,body,submit) => '<form class="form" '+(type.startsWith('provider-')?'method="dialog" ':'')+'data-form="'+type+'">'+body+'<p class="form-error" role="alert" hidden></p><div class="dialog-actions">'+submitButton(submit)+'</div></form>';
const input = (label,name,value='',extra='')=>'<label>'+label+'<input name="'+name+'" value="'+esc(value)+'" '+extra+'></label>';
const select = (label,name,options)=>'<label>'+label+'<select name="'+name+'">'+options+'</select></label>';
const check = (label,name,checked)=>'<label class="check"><input type="checkbox" name="'+name+'" '+(checked?'checked':'')+'>'+label+'</label>';
const textArea = (label,name,value='',extra='')=>'<label>'+label+'<textarea name="'+name+'" '+extra+'>'+esc(value)+'</textarea></label>';
const finish = (message, share=false,rename=null) => { dialog.close(); if (modify(share,true,rename) && message) flash(message); };
function groupSummary(record) {
  const role=record.members?(record.owner?tr('Group leader'):tr('Member')):'';
  return [record.name,role,record.members?tr('Group members')+' × '+record.members:'',
    tr('I shared {count} circles',{count:record.shared})].filter(Boolean).join(' · ');
}
function archivedGroupView() {
  const record=local.groupArchive;
  if (!record) return '';
  const rows=record.items.map(row=>{
    const progress=[];
    if (row.wanted) {
      progress.push(tr('My requests {wanted} · Bought {bought}',row));
      if (row.assigned && row.bought<row.wanted) progress.push(tr('Buyer confirmed'));
    }
    if (row.helped || row.remaining) progress.push(tr('For others · Bought {helped} · Still to buy {remaining}',row));
    return '<div class="backup-line"><span>'+esc(dateLabel(row.day)+' · '+row.circle)+'</span><strong>'+esc(row.item)+'</strong><span>'+esc(progress.join(' · '))+'</span></div>';
  }).join('');
  return '<details class="card panel backup-record" data-book-details="backup-group"><summary>'+esc(tr('Group backup · Read only'))+
    ' · '+esc(new Date(record.at).toLocaleString())+'</summary><p>'+esc(groupSummary(record))+
    '</p><p class="form-note">'+esc(tr('To recover live assignments and settlements, sign in on the original site and restore your group.'))+'</p>'+rows+'</details>';
}
function planPreview(event,entry,record) {
  const rows=editions[event].days.map((date,i)=>{
    const day=i+1,attends=entry.activeDays?.includes(day) ?? true;
    const start=entry.starts?.[day];
    return '<div class="backup-day"><strong>'+esc(tr(date))+'</strong><span>'+esc([tr(attends?'Attend':'Not attending'),
      ticketLabel(entry.tickets?.[day]),start?tr('My starting hall')+' · '+zoneLabel(start):tr('No starting hall set')].join(' · '))+'</span></div>';
  }).join('');
  return '<section class="backup-plan"><strong>'+esc(event)+'</strong> · '+esc(tr('{circles} circles · {products} items',
    {circles:entry.circles.length,products:entry.circles.reduce((n,c)=>n+c.products.length,0)}))+rows+
    (record?'<p class="backup-group">'+esc(tr('Group backup · Read only'))+'<br>'+esc(groupSummary(record))+'</p>':'')+'</section>';
}
function backupTabs(importing) {
  const tab=(label,action,active)=>'<button type="button" class="btn" data-action="'+action+'" aria-pressed="'+active+'">'+esc(tr(label))+'</button>';
  return '<div class="backup-tabs" role="group" aria-label="'+esc(tr('ZIP backup'))+'">'+
    tab('Export ZIP','backup-open',!importing)+tab('Import ZIP','backup-import',importing)+'</div>';
}
function backupWarning() {
  return '<div class="backup-warning" id="backup-warning"><strong>'+esc(tr('Importing can overwrite existing data on this device.'))+'</strong>'+
    '<span>'+esc(tr('Selected plans replace attendance, tickets and starting halls. Export a backup first.'))+'</span></div>';
}
function backupImportForm() {
  if (dialog.open && dialog.querySelector('[data-form=backup-file]')) return;
  modal(tr('ZIP backup'),backupTabs(true)+form('backup-file',backupWarning()+
    '<label>'+esc(tr('Choose a コミとも ZIP'))+
    '<input type="file" name="archive" accept=".zip,application/zip" aria-describedby="backup-warning" required></label>',tr('Preview import')));
}
function backupForm() {
  if (dialog.open && dialog.querySelector('[data-action=backup-download]')) return;
  let hasGroup=false;
  const details=Object.entries(personalEditions(viewer)).map(([event,state])=>{
    const record=backupGroup(event,state);
    if (record) hasGroup=true;
    return planPreview(event,state.local,record);
  }).join('');
  modal(tr('ZIP backup'),backupTabs(false)+'<p class="form-note">'+esc(tr('The ZIP includes attendance, tickets, starts, lists, purchases, reminders and images. It is not encrypted. Keep it private.'))+'</p>'+
    details+(hasGroup?check(tr('Include my group record (read only, no sign-in or invite codes)'),'includeGroup',true):'')+
    '<div class="actions">'+button(tr('Export ZIP'),'backup-download',{class:'primary',icon:'clip'})+'</div>');
}
function personalEditions(profile) {
  return Object.fromEntries(Object.keys(editions).flatMap(event=>{
    const key=profileEditionKey(event,profile);
    let state=read(key);
    if (event===EVENT) state={...state,local,token,memberId,day:ui.day,snapshot};
    else if (state?.token) state.snapshot ||= read(key+':team-cache');
    return state?.local?[[event,state]]:[];
  }));
}
async function downloadPersonalBackup() {
  if (backupExporting || backupRestoring) return;
  const profile=viewer;
  const states=personalEditions(profile);
  const includeGroup=!!dialog.querySelector('[name=includeGroup]:checked');
  if (!Object.keys(states).length) throw Error(tr('There is no local data to back up yet.'));
  backupExporting=true;
  try {
    const pictures=await backupArtwork(profile,backupArtworkKeys(states));
    const archive=await exportBackup(states,pictures,{includeGroup});
    if (viewer?.id!==profile.id) return;
    downloadFile(archive,'comitomo-backup-'+new Date().toISOString().slice(0,10)+'.zip');
  } finally { backupExporting=false; }
}
function importsPersonalCircles(backup) {
  return (localDemo || containsDemoData(backup.editions)) && Object.values(backup.editions).some(entry=>entry.local.circles.some(circle=>!isDemoCircle(circle)));
}
function previewBackup(backup) {
  const current=personalEditions(viewer);
  const details=Object.entries(backup.editions).map(([event,{local:entry}])=>{
    const state=current[event];
    const choose=state?.token?'<p class="form-note">'+esc(tr('Group connected. Your current attendance, tickets and starts will stay unchanged.'))+'</p>':
      check(esc(event+' · '+tr('Use the attendance, tickets and starts in this backup')),'plan-'+event,!hasEntryPlan(event,state));
    return planPreview(event,entry,entry.groupArchive)+choose;
  }).join('');
  const group=Object.values(backup.editions).some(e=>e.local.groupArchive);
  modal(tr('Preview import'),form('backup-restore',backupWarning()+details+(importsPersonalCircles(backup)?cleanupPreview(backup.editions):'')+'<p class="form-note">'+esc(tr('{count} local images',{count:backup.artwork.size}))+'</p>'+
    '<p class="form-note">'+tr('Existing circles and items take priority. If unchecked, only missing tickets and starts are filled. New entries stay private.')+'</p>'+
    (group?'<p class="form-note">'+esc(tr('View the latest saved record in Group. Import does not join a group, share items or change settlements.'))+'</p>':'')+
    '<label class="check backup-ack"><input type="checkbox" name="acceptOverwrite" required>'+esc(tr('I understand that importing may overwrite my data.'))+'</label>',tr('Confirm import'))+
    '<div class="dialog-actions">'+button(tr('Back'),'backup-import')+'</div>',{backup});
}
async function restorePersonalBackup(backup,fields) {
  if (backupRestoring || !fields.has('acceptOverwrite')) return;
  backupRestoring=true;
  try {
    const plans=Object.keys(backup.editions).filter(event=>fields.has('plan-'+event));
    await applyPersonalBackup(backup,viewer,plans);
  } finally { backupRestoring=false; }
}
async function applyPersonalBackup(backup,profile,plans) {
  if (backupExporting) throw Error(tr('Wait for the ZIP export to finish before importing.'));
  await Promise.allSettled([syncPromise,refreshPromise]);
  const {active,removed}=await savePlannerChanges(profile,{
    incoming:backup.editions,plans,files:backup.artwork,clearSamples:importsPersonalCircles(backup)
  });
  if (viewer?.id!==profile.id) return;
  if (active) { ui.tab='circles'; ui.mode='prep'; }
  dialog.close();
  render();
  flash([tr('ZIP backup restored.'),removed && tr(importCleanupDone)].filter(Boolean).join(' '));
}

// Stage every affected edition before committing the import and the demo opt-out together.
async function savePlannerChanges(profile,{incoming={},plans=[],files=new Map(),clearSamples=false,editActive}={}) {
  const changes=[],deletions=new Set();
  let active,removed=false;
  function stage(key,previous,data) {
    if (data!==previous) changes.push({key,previous,data});
  }
  if (localDemo && clearSamples) stage(demoOptOutKey,localStorage.getItem(demoOptOutKey),'1');
  for (const event of Object.keys(editions)) {
    if (!clearSamples && !incoming[event] && !(editActive && event===EVENT)) continue;
    const key=profileEditionKey(event,profile), previous=localStorage.getItem(key);
    let next=previous===null?null:JSON.parse(previous);
    if (event===EVENT && (localDemo || editActive) && !next) next=structuredClone(saved);
    if (incoming[event]) {
      const replacePlan=plans.includes(event);
      const chapter=structuredClone(incoming[event]);
      if (!next?.local && !replacePlan) chapter.local.activeDays=editions[event].days.map((_,i)=>i+1);
      next=mergeBackup(next,chapter,{replacePlan});
    }
    if (!next?.local) continue;
    if (clearSamples && hasDemoData(next.local)) {
      for (const [type,id] of removeDemoData(next.local,event)) deletions.add(type+':'+id);
      if (localDemo) { stopSharingCircles(next.local); next.memberId=''; }
      removed=true;
    }
    if (event===EVENT) {
      editActive?.(next);
      active=next;
    }
    repairArtworkMatches(next.local);
    stage(key,previous,JSON.stringify(next));
  }
  const written=[];
  const rollback=()=>{
    for (const {key,previous,data} of written.slice().reverse()) {
      if (localStorage.getItem(key)!==data) continue;
      if (previous===null) localStorage.removeItem(key); else localStorage.setItem(key,previous);
    }
  };
  await restoreBackupArtwork(profile,files,()=>{
    if (viewer?.id!==profile.id) throw Error(tr('Import the backup again from your current account.'));
    if (changes.some(({key,previous})=>localStorage.getItem(key)!==previous)) throw Error(tr('Your list changed. Please try again.'));
    try {
      for (const change of changes) {
        localStorage.setItem(change.key,change.data);
        written.push(change);
      }
    } catch {
      rollback();
      throw Error(tr('Device storage is unavailable. Recent changes may be lost if you reload.'));
    }
    return rollback;
  },deletions);
  if (viewer?.id===profile.id && active) {
    saved=active;
    local=saved.local;
    ui.day=eventDays.includes(saved.day)?saved.day:ui.day;
    if (localDemo && clearSamples) {
      snapshot=null;
      memberId='';
      ui.buyer='';
      ui.partner='';
      mapReturn=null;
    }
  }
  return {active,removed};
}
async function emailInviteForm() {
  const {invites,sending}=await request('email/invites',undefined,{using:''});
  if (!viewer?.managesBeta) return;
  const list=invites.map(invite=>'<article class="outing-item"><div class="outing-title"><strong>'+esc(invite.email)+'</strong>'+
    pill(tr(invite.paid?'Live API enabled':'Beta access'),invite.paid?'green':'gray')+'</div>'+
    '<form data-form="email-send-code"><input type="hidden" name="inviteId" value="'+esc(invite.id)+'"><div class="actions">'+
    (sending?'<button type="submit" class="mini-btn">'+tr('Send test code')+'</button>':'')+
    mini(tr(invite.paid?'Disable live API':'Enable live API'),invite.paid?'email-disable-paid':'email-enable-paid',invite.id)+
    mini(tr('Revoke invitation'),'email-revoke',invite.id)+'</div><p class="form-note" role="status" hidden></p>'+
    '<p class="form-error" role="alert" hidden></p></form></article>').join('');
  modal(tr('Beta invitations'),
// @standard
    (!viewer.local?button(tr('X read report'),'owner-reads'):'')+
// @endstandard
    (sending?'':'<p class="form-note">'+tr('Verification email delivery is not configured.')+'</p>')+
    '<p class="form-note">'+tr('Adding an email grants beta access. Guests can request a code on the sign-in page, or you can send a test code here.')+'</p>'+
    '<p class="form-note">'+tr('Live X and merchandise analysis can be enabled separately and use the site\'s quota.')+'</p>'+
    form('email-invite',input(tr('Invited email address'),'email','','type="email" required maxlength="254" autocomplete="off"')+
      check(tr('Also allow live X and merchandise analysis'),'paid'),tr('Add beta email'))+
    (list?'<div class="rule"></div>'+list:''));
}
const outings=createOutings({
  previewUrl,localProductId,localForGroup,
  event:EVENT,localDemo,artworkReady:()=>artworkReady,local:()=>local,snapshot:()=>snapshot,token:()=>token,me,watches:watchEvents,
  board:stateBoard,route:routeForDate,dateLabel,formatDate:stamp=>paymentDate.format(stamp),
  dialogOpen:()=>dialog.open,context:()=>currentModal,modify,finish,
  mutate:data=>teamMutation('day-coordination',data),
  mapMeeting(meeting) {
    dialog.close();
    ui.day=meeting.day; ui.tab='route'; ui.mapHall=meeting.pin?.hall || 'all'; ui.mapPin=null;
    ui.mapFocus=ui.mapHall==='all'?null:pinPosition(meeting.pin,EVENT);
    ui.mapZoom=ui.mapFocus?2:1;
    mapGPS=null; mapReturn=null; ui.meetingPin=meeting.id;
    persist(); render();
    root.querySelector('.route-map')?.scrollIntoView({block:'start'});
  },
  handoff(meeting) {
    dialog.close(); ui.day=meeting.day; ui.tab='ledger';
    ui.partner=meeting.invitee?(meeting.creator===me()?meeting.invitee:meeting.creator):'';
    persist(); render();
    root.querySelector('#handoff-ledger')?.scrollIntoView({block:'start'});
  }
},{esc,button,mini,pill,option,modal,form,input,select,textArea,check});
function planningItem(key) {
  const parts=key.match(/^sample:([\w-]+):(\d+)$/);
  if (parts && EVENT==='C108') {
    const sample=c108Samples.find(entry=>entry.id===parts[1]);
    const original=sample?.products[Number(parts[2])];
    if (!original) return {};
    const circle=sampleCircle(sample);
    const product=circle?.products.find(p=>!p.privateHistory && productKey(p)===productKey(original));
    return {circle,product,sample,original};
  }
  const circle=local.circles.find(c=>c.products.some(p=>p.id===key));
  return {circle,product:circle?.products.find(p=>p.id===key && !p.privateHistory)};
}
function followSample(sample) {
  const circle=sampleCircle(sample);
  if (circle) return circle;
  const {name,day,hall,booth,x,cover,coverSource=sample.source}=sample;
  const favorite={id:id(),name,day,hall,booth,x,cover,coverSource:postUrl(coverSource),shared:false,priority:'want',memo:'',catalog:'',products:[]};
  local.circles.push(favorite);
  return favorite;
}
function saveSampleItem({circle,sample,original}) {
  circle ||= followSample(sample);
  putProducts(circle,sample.products,postUrl(sample.source),false);
  return {circle,product:circle.products.find(p=>!p.privateHistory && productKey(p)===productKey(original))};
}
function galleryPreview(key) {
  const {circle,product,sample,original}=planningItem(key);
  if (!product && !original) return;
  const item={...original,...product};
  const group=circle?.shared?stateBoard(circle.day).groups.find(g=>g.shared && g.variants.some(v=>v.owner===me() && v.circle.id===circle.id)):null;
  const art=galleryArtwork(item,circle,!!sample,true,group);
  if (!art) {
    const sheet=matchingMenu(circle,item);
    if (sheet) modal(item.name+' · '+tr(fullMenuLabel),'<a class="menu-sheet" href="'+esc(sheet)+'" target="_blank" rel="noopener">'+localImage(sheet,tr(fullMenuLabel))+'</a>');
    return;
  }
  const source=postUrl(item.source || sample?.source);
  modal(item.name,'<div class="gallery-art-preview">'+art+'</div>'+(source?'<div class="dialog-actions"><a class="btn link" href="'+esc(source)+'" target="_blank" rel="noopener noreferrer">'+tr('Original X post')+' ↗</a></div>':''));
}
function galleryMemo(key) {
  const {product,original}=planningItem(key);
  const item=product || original;
  if (!item) return;
  modal(item.name,form('gallery-memo',textArea(tr('Item note · This device only'),'memo',item.memo,'maxlength="500" autofocus'),tr('Save note')),{key});
}
function planChange(control,operation) {
  const key=control.dataset.id;
  const entry=planningItem(key);
  let {circle,product}=entry;
  if (!product && !entry.original) return;
  const previous=product?.qty || 0, min=product?boughtQuantity(product):0;
  const next=integer(operation(previous),min,99);
  if (!product && next) ({circle,product}=saveSampleItem(entry));
  const changed=next!==previous;
  const redraw=changed && entry.sample && !entry.product;
  if (changed) {
    product.qty=next;
    modify(sharedProduct(circle,product),false);
  }
  if (redraw || (changed && !next && ui.mode==='day' && priorityRank(circle.priority)>=2)) {
    const before=control.getBoundingClientRect().top;
    const focused=document.activeElement===control;
    const attribute=control.dataset.planChange?'data-plan-change':'data-delta';
    render();
    const nextControl=root.querySelector('[data-id="'+CSS.escape(key)+'"]['+attribute+'="'+(control.dataset.planChange || control.dataset.delta)+'"]');
    if (nextControl) {
      const scroller=standalone?root.querySelector('main.page'):window;
      scroller.scrollBy(0,nextControl.getBoundingClientRect().top-before);
      if (focused) nextControl.focus({preventScroll:true});
    }
    return;
  }
  const board=stateBoard();
  const metrics=root.querySelector('.metrics');
  metrics.outerHTML=summary(board,booksForDay(ui.day,board));
  const overview=root.querySelector('#purchase-overview');
  if (overview && changed) overview.outerHTML=purchaseOverview();
  root.querySelector('.sync-state span').textContent=connectionStatus();
  const visibleKeys=new Set([key,product?.id]);
  const sample=product && archiveSample(circle);
  if (sample) {
    const index=sample.products.findIndex(item=>productKey(item)===productKey(product));
    if (index>=0) visibleKeys.add(sampleKey(sample,index));
  }
  for (const row of document.querySelectorAll('[data-plan-product]')) {
    if (!visibleKeys.has(row.dataset.planProduct)) continue;
    row.classList.toggle('selected',next>0);
    row.querySelector('[data-plan-change="select"]').checked=next>0;
    row.querySelector('[data-plan-change="qty"]').value=next;
    row.querySelector('[data-delta="-1"]').disabled=next<=min;
    row.querySelector('[data-delta="1"]').disabled=next>=99;
  }
  const count=circle && root.querySelector('[data-plan-count="'+CSS.escape(circle.id)+'"]');
  if (count) {
    count.textContent=tr('Selected')+' × '+planCount(circleListProducts(circle));
    const pending=count.parentElement.querySelector('[data-share-pending]');
    if (pending) pending.innerHTML=requestButton(circle);
  }
  if (circle && dialog.open && currentModal.cid===circle.id) refreshShareOptions(circle);
}
const batchTitle='Update covers & menus';
const matchMessages={review:'Menu found · Awaiting review',imageConflict:'Could not confirm the event on the menu images. Nothing was imported. Check the original post.',noPost:'No matching announcement for this event',noPhoto:'Announcement found without a retrievable picture',noMatch:'Images found, but none identified as a cover or menu',unresolvedArtist:'Neither the circle name nor the pen name confirmed an X account. Enter it in circle details.',unresolved:'Could not identify an X account from the circle name. Enter the account in the circle details.'};
function lookupPenName(circle) {
  const name=norm(circleArtist(circle));
  return !name || titleKey(name)===titleKey(circle.name) || /[@"\\\r\n]|https?:\/\//i.test(name)?'':name;
}
// Existing failed name lookups get just the missing second step, even during their normal cooldown.
function pendingPenLookup(circle) {
  return circle.artworkMatch==='unresolved' && !handle(circle.x) && !!lookupPenName(circle);
}
function conflictingArtistMatch(circle,result) {
  const place=result.placement;
  const names=[...(result.matchedCircleNames || []),result.circleName].filter(Boolean);
  return result.placementConflict || names.some(name=>titleKey(name)!==titleKey(circle.name)) ||
    !compatiblePlacement(circle,place) || !compatiblePlacement(circle,result.menuPlacement);
}
function dailyItems(items,day) {
  // A common sheet may also mark just a few entries as date exclusive.
  return (items || []).filter(item=>{
    if (item.days?.length) return item.days.includes(day);
    if (item.day) return item.day===day;
    const label=norm(item.name || '');
    const only=label.match(/([123一二三])日目(?:のみ|限定)/);
    const date=label.match(/(\d{1,2})[月/](\d{1,2})日?(?:のみ|限定)/);
    if (only) return (Number(only[1]) || '一二三'.indexOf(only[1])+1)===day;
    return !date || Number(date[1])!==edition.month || !edition.dates.includes(Number(date[2])) || edition.dates[day-1]===Number(date[2]);
  });
}
function uniqueProfileValue(values,account) {
  const names=new Set(values.map(value=>cleanName(value || '')).filter(name=>name && !accountLabel(name,account)));
  return names.size===1?[...names][0]:'';
}
async function repairMultiDayProfiles(planner,profile) {
  const active=()=>local===planner && viewer?.id===profile && !backupRestoring;
  if (!active()) return;
  const byAccount=new Map();
  for (const c of planner.circles) {
    const account=handle(c.x);
    if (!account || !c.day || inheritedEdition(c) || c.reviewBooth) continue;
    if (!byAccount.has(account)) byAccount.set(account,[]);
    byAccount.get(account).push(c);
  }
  let changed=false,share=false;
  for (const [account,rows] of byAccount) {
    if (rows.length<2 || new Set(rows.map(c=>c.day)).size!==rows.length) continue;
    const name=uniqueProfileValue(rows.map(c=>c.name),account);
    const artist=uniqueProfileValue(rows.map(c=>c.artist),account);
    const source=rows.find(c=>c.personalCover?.url && !c.placementImage && !c.bookCover &&
      (name || c.avatarCover) && localArtworkBlob('circle',c.id) && !menuPages(c).some(p=>p.url===c.personalCover.url));
    for (const c of rows) {
      if (!active()) return;
      if (name && (!c.name || accountLabel(c.name,account))) { c.name=name; changed=true; share ||= c.shared; }
      if (artist && (!c.artist || accountLabel(c.artist,account))) { c.artist=artist; changed=true; share ||= c.shared; }
      if (!source || c===source || c.cover || c.personalCover || c.previewChange || localArtwork('circle',c.id) ||
          menuPages(c).some(p=>p.url===source.personalCover.url)) continue;
      const cover=source.personalCover, blob=localArtworkBlob('circle',source.id);
      const current=()=>active() && planner.circles.includes(c) && planner.circles.includes(source) &&
        handle(c.x)===account && handle(source.x)===account && source.personalCover===cover && !c.cover && !c.personalCover && !c.previewChange;
      if (!blob || !await saveArtworkBatch(new Map([['circle:'+c.id,blob]]),()=>current() && !localArtwork('circle',c.id)).catch(()=>false) || !current()) continue;
      c.personalCover={...cover};
      c.personalCoverSource=source.personalCoverSource || '';
      c.recentCover=true;
      if (source.avatarCover) c.avatarCover=true;
      changed=true;
    }
  }
  if (changed && active()) modify(share,false);
}
function artworkForDay(result,day) {
  if (!result || result.placementConflict) return result;
  if (!day && result.placements?.length) day=result.placement?.day;
  if (!day) return result;
  const entry=result.placements?.find(e=>e.placement.day===day);
  const sheet=result.otherMenus?.find(e=>e.day===day);
  if (!entry && (!sheet || result.placement?.day && result.placement.day!==day)) {
    return result.menuDay===day?{...result,items:dailyItems(result.items,day)}:result;
  }
  const commonName=uniqueProfileValue([result.circleName,...(result.placements || []).map(e=>e.circleName)],result.account);
  const circleName=entry?.circleName && !accountLabel(entry.circleName,result.account)?entry.circleName:commonName;
  const dated=entry?{...result,placement:entry.placement,placementSource:entry.source,circleName,
    matchedCircleNames:circleName?[circleName]:[]}:result;
  if (result.placement?.day===day && (!result.menuDay || result.menuDay===day) &&
      (!sheet || postNumber(sheet.source)<=postNumber(result.source))) {
    return {...dated,items:dailyItems(result.items,day)};
  }
  const same=sheet && sheet.source===result.source;
  const reusable=entry && result.cover && !result.placementImage && !result.bookCover &&
    (result.avatarCover || commonName && !menuPages(result).some(p=>p.url===result.cover.url));
  const cover=reusable?result.cover:entry && profilePhoto(result.accountCover?.url)?result.accountCover:undefined;
  return {...dated,cover,coverSource:reusable?result.coverSource:undefined,coverChoices:undefined,coverPlacement:undefined,
    avatarCover:!!cover && (!reusable || !!result.avatarCover),recentCover:!!cover && (!reusable || !!result.recentCover),
    placementImage:false,bookCover:false,catalogLink:undefined,linkedMenuPost:undefined,
    menuPlacement:sheet?.menuPlacement,menuDay:sheet?.day,source:sheet?.source,menuArt:sheet?.menuArt,
    items:dailyItems(same?result.items:sheet?.items,day),unchanged:same && result.unchanged,
    analysisIssue:same?result.analysisIssue:undefined,analysisRetryAt:same?result.analysisRetryAt:undefined,
    analysisPending:same?result.analysisPending:!!sheet && !sheet.items?.length,
    alternate:!!sheet && !same && !sheet.items?.length};
}
function differentPlacement(circle,result) {
  return result.placementConflict || !compatiblePlacement(circle,result.placement) ||
    !compatiblePlacement(circle,result.menuPlacement) || (circle.day && result.menuDay && circle.day!==result.menuDay);
}
function verifiedCorrection(circle,result) {
  const place=result?.placement || result?.menuPlacement;
  return result && handle(result.account) && handle(result.account)!==handle(circle.x) &&
    place?.day===circle.day && place?.booth && place.hall && !differentPlacement(circle,result) &&
    result.circleName && titleKey(result.circleName)===titleKey(circle.name) &&
    (!lookupPenName(circle) || titleKey(result.artist)===titleKey(lookupPenName(circle)));
}
// A placeholder edited on the import screen can disagree with the actual lookup field.
function alternateHandle(circle) {
  const saved=handle(circle.x), name=norm(circle.name);
  if (!saved || !/^@[a-z0-9_]{1,15}$/i.test(name) || accountLabel(name,saved) ||
      circle.shared || circle.boothSource || circle.menuSource || circle.pendingArtworkPost ||
      circle.personalCover || circle.cover || circle.products?.some(item=>item.source)) return '';
  return handle(name);
}
function reviewLookupAccount(circle,alternate) {
  const saved=handle(circle.x);
  const choice=(account,label)=>'<div class="payment"><div class="grow"><p>'+esc(tr(label))+'</p>'+
    '<a href="https://x.com/'+account+'" target="_blank" rel="noopener noreferrer">@'+account+' ↗</a></div>'+
    button(tr('Use and update'),'choose-update-account',{id:account})+'</div>';
  modal(tr('Update circle from X'),'<p class="form-note">'+esc(tr('The two accounts differ. Choose which one to save and check.'))+'</p>'+
    choice(alternate,'Circle name')+choice(saved,"Circle's X account"),{lookup:{circle,saved,alternate}});
}
function resetArtworkLookup(circle) {
  delete circle.menuCheck;
  delete circle.artworkFailure;
  delete circle.artworkMatch;
  delete circle.artworkCheckedAt;
  delete circle.artworkSync;
  delete circle.recentCheckedAt;
  delete circle.mediaNextAt;
}
function repairArtworkMatches(planner) {
  let changed=false;
  for (const circle of planner.circles) {
    // Older records kept the failed name search even after an account was saved.
    if (['unresolved','unresolvedArtist'].includes(circle.artworkMatch) && handle(circle.x)) {
      resetArtworkLookup(circle);
      changed=true;
    }
  }
  return changed;
}
let artworkBatch, artworkReady, batchRetryTimer;
// Keep retryable per-circle failures separate from a paused batch's unprocessed IDs.
const batchSummaries=new WeakMap();
const pageChecks={edition:'Check the event title',date:'Check the printed date',booth:'Check the booth on the image',
  mixed:'Check for another event on this page'};
const checkReasons={
  image:matchMessages.imageConflict,
  edition:'This X post names a different edition.',
  author:'This X post is from a different account.',
  account:'Enter a valid X handle or profile URL.',
  busy:'This public source is being processed. Try again shortly.',
  missing:'No matching announcement in the last seven days. Paste a post URL or its text.',
  other:'Check the account and post link in circle details, then retry.'
};
function artworkFailure(circle,error,source) {
  const kind=source?'image':error.code===425?'busy':
    Object.keys(checkReasons).find(k=>checkReasons[k]===error.data?.error) || 'other';
  return {account:handle(circle.x),day:circle.day,kind,source};
}
function checkFailureText(c) {
  const f=c.artworkFailure;
  const valid=f && f.account===handle(c.x) && f.day===c.day && Object.hasOwn(checkReasons,f.kind);
  const source=valid && f.kind==='image' && postUrl(f.source);
  const message=valid?checkReasons[f.kind]:
    !f && c.artworkMatch==='imageConflict'?checkReasons.image:'No details saved. Swipe left on this circle to check it again.';
  return esc(c.name)+' · '+esc(tr(message))+
    (source?' <a href="'+esc(source)+'" target="_blank" rel="noopener noreferrer">'+esc(tr('Original X post'))+' ↗</a>':'');
}
// Keep only validated page references and the items for this visit on this device.
function reviewDraft(c,raw,source) {
  const account=handle(c.x);
  if (!source || !account || handle(raw?.account)!==account || postUrl(raw.source)!==source ||
      !Array.isArray(raw.items) || !Array.isArray(raw.disputed) || !xPhotoSize(raw.menuArt?.url)) return;
  const pages=menuPages({menuArt:raw.menuArt});
  if (!pages.length || (Array.isArray(raw.menuArt.pages) && pages.length!==raw.menuArt.pages.length+1)) return;
  const disputed=pages.flatMap((_,i)=>raw.disputed.includes(i+1)?[i+1]:[]);
  if (!disputed.length) return;
  const issues=pages.map((_,i)=>Object.hasOwn(pageChecks,raw.issues?.[i])?raw.issues[i]:null);
  const selected=dailyItems(raw.items.filter(p=>typeof p?.name==='string' && cleanName(p.name) &&
    (!p.days || Array.isArray(p.days))),c.day);
  const items=revisionItems({items:selected},pages).map((item,i)=>({...item,stock:stockState(selected[i].stock)}));
  const draft={account,source,items,disputed,issues,menuArt:{url:pages[0].url,pages:pages.slice(1).map(p=>p.url)}};
  if (canUseCover(c,raw) && validCover(c,raw,raw.cover) && (xPhotoSize(raw.cover.url) ||
      raw.avatarCover && raw.recentCover && profilePhoto(raw.cover.url))) {
    draft.cover={url:raw.cover.url};
    draft.coverSource=postUrl(raw.coverSource);
    draft.recentCover=!!raw.recentCover;
    draft.avatarCover=!!raw.avatarCover;
  }
  return draft;
}
function pendingBatchReview(circle) {
  const check=circle.menuCheck;
  if (!check || check.event!==EVENT || check.day!==circle.day || check.hall!==circle.hall ||
      check.booth!==circle.booth || check.base!==postUrl(circle.menuSource) || check.id!==circle.id ||
      check.account!==handle(circle.x) || check.expires<=Date.now() || !Number.isSafeInteger(check.expires) ||
      postNumber(check.source)<postNumber(pendingMenuRevision(circle)?.source || circle.menuSource)) return;
  const source=postUrl(check.source);
  const draft=reviewDraft(circle,check.draft,source);
  if (draft) return {circle,source,draft};
}
const batchEligible=c=>!isDemoCircle(c) && (!liveEdition() || trialService.real(c)) && !visitEnded(c,EVENT);
function failedBatchCircles() {
  const failed=new Set(Array.isArray(local.mediaFailedIds)?local.mediaFailedIds:[]);
  return local.circles.filter(c=>failed.has(c.id) && batchEligible(c));
}
function unfinishedBatch() {
  const saved=local.mediaBatch;
  if (!Array.isArray(saved?.ids) || !Number.isSafeInteger(saved.total)) return;
  const ids=new Set(saved.ids);
  const circles=local.circles.filter(c=>ids.has(c.id) && batchEligible(c));
  if (!circles.length) return;
  const total=Math.max(saved.total-ids.size+circles.length,circles.length);
  return {circles,total,done:total-circles.length,state:'paused',failed:saved.failed};
}
const artworkBlocked=()=>local.mediaRetryAt>Date.now() && !hasCreditPause(local) && !artworkConnectionPause();
const artworkInterval=24*3600000;
const artworkConnectionNotice='The artwork connection was interrupted. Saved images are safe. Tap the bulk search button to resume.';
function artworkConnectionError() {
  return Object.assign(Error(tr(artworkConnectionNotice)),{artworkConnection:true});
}
function artworkConnectionPause() {
  // Older WebKit and Chromium builds stored the native fetch message as a 15-minute pause.
  return matchesTranslation(local.mediaError,artworkConnectionNotice) ||
    /^(?:Load failed|Failed to fetch|NetworkError when attempting to fetch resource\.?|The operation timed out\.?)$/i.test(local.mediaError || '');
}
function clearArtworkConnectionPause() {
  if (!artworkConnectionPause()) return;
  delete local.mediaError;
  delete local.mediaRetryAt;
  delete local.mediaInterruptedSince;
  delete local.mediaInterruptedLatest;
  persist();
}
const manualMediaNote='Bulk updates skip ended visits. Swipe left to update a single circle.';
const canCheckImports=()=>!offlineOnly() && viewer?.paid!==false && providerAvailable('x');
let pendingImport;
function checkImported(ids,csv=false) {
  if (!canCheckImports() || backupRestoring) return;
  if (!navigator.onLine) return flash(tr('Offline')+' · '+tr(manualMediaNote));
  if (pendingImport?.scope!==local || pendingImport.profile!==viewer.id) {
    pendingImport={scope:local,profile:viewer.id,ids:new Set()};
  }
  pendingImport.csv ||= csv;
  for (const id of ids) pendingImport.ids.add(id);
  if (!artworkBatch) drainImports();
}
function drainImports() {
  const job=pendingImport;
  pendingImport=null;
  if (job && job.scope===local && viewer?.id===job.profile && canCheckImports() && !backupRestoring) {
    void manualArtwork(job).catch(()=>flash(tr(manualMediaNote)));
  }
}
function needsCrops(circle) {
  const sheet=menuReference(circle) || localArtwork('menu',circle.id);
  return !!sheet && (circle.analysisPending || !circle.products.some(p=>!p.privateHistory && artworkCrop(p.art)));
}
function pendingCrops(circle) {
  return circle.products.some(p=>!p.privateHistory && artworkCrop(p.art) && !localArtwork('product',p.id));
}
function mediaStatus() {
  if (offlineOnly()) return tr('Cover and menu images can be added from your device.');
  if (artworkBatch?.retryMenu && !artworkBatch.rows.length) return tr('Checking the saved X post and requesting item analysis…');
  if (artworkBatch) return tr('Checked {done}/{total} circles',{done:artworkBatch.checked,total:artworkBatch.total});
  if (artworkConnectionPause()) return tr(artworkConnectionNotice);
  if (local.mediaRetryAt>Date.now() && hasCreditPause(local)) return tr('X previously reported insufficient credits. Retry using the bulk cover and menu search.');
// @standard media
  if (local.mediaRetryAt>Date.now()) return [localizedError(String(local.mediaError || '')),resetTimeText(local.mediaRetryAt)].filter(Boolean).join(' · ');
  return tr(manualMediaNote)+(local.artworkEstimatedUsd?' · '+tr('Estimated analysis cost for this event’s artwork: US$')+local.artworkEstimatedUsd.toFixed(4):'');
// @endstandard
}
function tidyCircleNames(circle) {
  let changed=false;
  for (const key of ['artist','name']) {
    if (!circle[key]) continue;
    const parsed=xDisplayName(circle[key],EVENT);
    if (parsed.artist===circle[key]) continue;
    // A stored, edition-labelled suffix can fill gaps even when X is offline.
    if (parsed.explicit && parsed.placement) {
      fillInheritedBooth(circle,{placement:parsed.placement},true);
    }
    circle[key]=parsed.artist;
    changed=true;
  }
  return changed;
}
async function manualArtwork(job,restart=false,retryFailed=false) {
  if (offlineOnly() || (!job && artworkBatch)) return;
  const scope=local, profile=viewer?.id;
  const selected=job?c=>!isDemoCircle(c) && job.ids.has(c.id) && (!liveEdition() || trialService.real(c)):batchEligible;
  if (!job && !local.circles.some(selected) && local.circles.some(c=>!isDemoCircle(c) && visitEnded(c,EVENT))) {
    updateBatchIndicator();
    return flash(tr('All listed visits have ended. Swipe left to update a single circle.'));
  }
  if (!job && profile && !backupRestoring) {
    let changed=false,shared=false;
    for (const c of local.circles) {
      if (selected(c) && tidyCircleNames(c)) { changed=true; shared ||= c.shared; }
    }
    if (changed) modify(shared);
  }
  if (!navigator.onLine) flash(tr('Offline'));
  if (!profile || !artworkReady || !navigator.onLine || backupRestoring || artworkBatch) return;
  await artworkReady;
  if (viewer?.id!==profile || local!==scope) return;
  if (artworkBatch) { if (job) checkImported(job.ids,job.csv); return; }
  const paused=artworkBlocked();
  const pending=!job && unfinishedBatch();
  if (paused && (pending || retryFailed)) { updateBatchIndicator(); return flash(mediaStatus()); }
  if (restart && pending && !confirm(tr('Check all circles again, including completed ones?'))) return;
  let resume=!restart && pending;
  if (retryFailed) {
    const circles=failedBatchCircles();
    if (pending || !circles.length) return updateBatchIndicator();
    resume={circles,total:circles.length,done:0};
  }
  if (resume && !canCheckImports()) return flash(tr('Live X updates are unavailable here.'));
  const resumeSince=!job && !restart && artworkConnectionPause()?local.mediaInterruptedSince:0;
  const candidates=resume?resume.circles:local.circles.filter(c=>{
    if (!selected(c)) return false;
    const download=pendingPhoto(c) || pendingCrops(c);
    if (resumeSince && c.artworkCheckedAt>=resumeSince && !download && c.day && !c.reviewBooth) return false;
    return download || knownArtwork(c) || (!paused && viewer.paid!==false && providerAvailable('x'));
  });
  // Existing avatars only need their saved CDN URL. Include other days and
  // filtered rows even when an interrupted or rate-limited search skips them.
  const repairAvatars=()=>job?undefined:Promise.all(scope.circles.filter(c=>selected(c) && c.avatarCover)
    .map(c=>queueAvatar(c)));
  if (candidates.length) {
    const run=()=>{
      // Cached avatar upgrades run independently and must not hold the button at 100%.
      if (!retryFailed) void repairAvatars();
      return runArtworkBatch(candidates,{byName:true,background:true,checkLatest:true,
        bulk:!job,resume,fromImport:job?(job.csv?'csv':'added'):false});
    };
    if (navigator.locks) await navigator.locks.request('comitomo-media:'+localKey,{ifAvailable:true},lock=>{
      if (!lock && job && artworkBatch && viewer?.id===profile && local===scope) checkImported(job.ids,job.csv);
      if (viewer?.id!==profile || local!==scope) return;
      if (!lock) return flash(tr('An update is running in another tab.'));
      if (JSON.stringify(read(localKey)?.local || local)!==JSON.stringify(local)) return flash(tr('Reload the page.'));
      return run();
    });
    else await run();
  }
  else {
    await repairAvatars();
    if (viewer?.id===profile && local===scope) flash(mediaStatus());
  }
}

function missingArtwork(circle) {
  return {cover:!localArtwork('circle',circle.id) && !(circle.shared && circle.cover?.url),
    menu:!localArtwork('menu',circle.id) || pendingMenu(circle)};
}
function artworkInventory(circles) {
  let covers=0,menus=0,crops=0,pending=0;
  const cards=[];
  for (const circle of circles) {
    const savedCover=localArtwork('circle',circle.id), savedMenu=localArtwork('menu',circle.id);
    const coverRef=circle.personalCover || circle.cover;
    crops+=circle.products.filter(p=>!p.privateHistory && localArtwork('product',p.id)).length;
    if (savedCover) covers++;
    const pages=menuPages(circle);
    if (!pages.length && (savedMenu || menuReference(circle)?.url)) pages.push({type:'menu'});
    const sheets=pages.map(page=>localArtwork(page.type,circle.id));
    const saved=sheets.filter(Boolean).length;
    menus+=saved;
    const missingCover=!savedCover && !!coverRef?.url;
    pending+=Number(missingCover)+sheets.length-saved;
    if (!savedCover && !missingCover && !sheets.length) continue;
    const image=(src,label,waiting)=>src || waiting?'<span class="inventory-image">'+
      (src?localImage(src,label):'')+'<small>'+esc(label+(waiting?' · '+tr('Download pending'):''))+'</small></span>':'';
    cards.push('<button class="inventory-card" type="button" data-action="circle-media" data-id="'+esc(circle.id)+'"><b>'+
      esc(circle.name)+'</b><small>'+esc(dateLabel(circle.day) || tr('Date unconfirmed'))+'</small><span class="inventory-images">'+
      image(savedCover,tr(circle.bookCover?'New book cover':circle.placementImage?'Booth announcement image':'Circle cover'),missingCover)+
      sheets.map((src,i)=>image(src,tr(fullMenuLabel)+(sheets.length>1?' · '+(i+1)+' / '+sheets.length:''),!src)).join('')+'</span></button>');
  }
  return '<section class="inventory"><p>'+esc(tr('On this device: {covers} covers, {menus} menus. Another {pending} image links are known but not yet saved.',{covers,menus,pending}))+'</p>'+
    '<p>'+esc(tr('Item crops saved: {count}',{count:crops}))+'</p>'+(cards.length?'<div class="inventory-grid">'+cards.join('')+'</div>':'')+'</section>';
}
function pendingMenu(circle) {
  return (!localArtwork('menu',circle.id) && !!menuReference(circle)?.url) ||
    menuPages(circle).some(page=>!localArtwork(page.type,circle.id));
}
function pendingPhoto(circle) {
  return (!localArtwork('circle',circle.id) && (circle.personalCover || circle.cover)?.url) ||
    pendingMenu(circle);
}

function resetTimeText(timestamp) {
  return Number.isFinite(timestamp)?tr('Search available again at {time}',{time:new Date(timestamp).toLocaleString(languageTag)}):'';
}
// Never silently replace an existing name, move a saved booth or edit a shared identity.
function circleUpdateChoices(circle,result) {
  const changes=[];
  if (circle.shared || result.placementConflict) return changes;
  const place=result.placement, source=placementSource(result.placementSource,circle.x);
  for (const entry of extraDays(result,circle.x,circle.day)) {
    if (!local.circles.some(c=>c.day===entry.placement.day && sameCircleIdentity(c,circle))) {
      changes.push({circle,extra:entry,text:tr('Also add this day')+' · '+daySummary(entry,circle.name)});
    }
  }
  if (place?.booth && place.hall && eventDays.includes(place.day) && source && !compatiblePlacement(circle,place)) {
    const label=p=>[dateLabel(p.day),p.hall && zoneLabel(p.hall),p.booth].filter(Boolean).join(' ');
    changes.push({circle,fields:{day:place.day,hall:place.hall,booth:place.booth,boothSource:source},text:label(circle)+' → '+label(place)});
  }
  if (!compatiblePlacement(circle,place) || !compatiblePlacement(circle,result.menuPlacement)) return changes;
  for (const [key,label,value] of [['name','Circle name',result.circleName],['artist','Lead creator (pen name)',result.artist]]) {
    const next=cleanName(value);
    if (next && titleKey(circle[key])!==titleKey(next)) changes.push({circle,fields:{[key]:next},text:tr(label)+' · '+(circle[key] || '—')+' → '+next});
  }
  return changes;
}
function updateBatchIndicator() {
  clearTimeout(batchRetryTimer);
  const button=root.querySelector('.batch-update');
  const inline=root.querySelector('[data-artwork-progress]');
  const run=artworkBatch?.scope===local?artworkBatch:null;
  if (inline) inline.textContent=button && run?'':mediaStatus();
  if (!button) return;
  const pending=!run && unfinishedBatch();
  const summary=pending || batchSummaries.get(local);
  const failures=!run && !pending?failedBatchCircles():[];
  const blocked=(pending || failures.length) && artworkBlocked();
  // Refresh the label when the cooldown ends. Only a user action starts a request.
  if (blocked) batchRetryTimer=setTimeout(()=>{
    if (button.isConnected) updateBatchIndicator();
  },Math.min(2147483647,local.mediaRetryAt-Date.now()+100));
  button.querySelector('#batch-title').textContent=tr(pending?(blocked?'Update paused':'Resume update'):batchTitle);
  if (pending && inline) {
    if (blocked && liveEdition()) inline.textContent=[local.mediaError || trialService.status(),resetTimeText(local.mediaRetryAt)].filter(Boolean).join(' · ');
    if (!blocked && !artworkConnectionPause() && !(local.mediaRetryAt>Date.now() && hasCreditPause(local))) {
      inline.textContent=[liveEdition()?trialService.status():'',pending.failed?tr('Some circles could not be checked.'):'',tr('Tap to check only unfinished circles.'),
        pending.circles.slice(0,3).map(c=>c.name).join('、')+(pending.circles.length>3?'…':'')].filter(Boolean).join(' ');
    }
    if (!blocked) inline.insertAdjacentHTML('beforeend',' '+mini(tr('Recheck all'),'batch-restart',''));
  }
  if (failures.length && inline) {
    const notice=blocked?mediaStatus():liveEdition()?trialService.status():'';
    inline.textContent=[tr('Check finished. {count} failed.',{count:failures.length}),notice].filter(Boolean).join(' ');
    if (!blocked) inline.insertAdjacentHTML('beforeend',' '+mini(tr('Retry failed only'),'batch-failed',''));
    const more=[];
    failures.forEach((c,i)=>{
      if (i<3) inline.insertAdjacentHTML('beforeend','<br>'+checkFailureText(c));
      else more.push(c);
    });
    if (more.length) {
      const expand=document.createElement('button');
      expand.type='button';
      expand.className='mini';
      expand.textContent=tr('Show all items')+' ('+failures.length+')';
      expand.onclick=()=>{
        for (const c of more) expand.insertAdjacentHTML('beforebegin','<br>'+checkFailureText(c));
        expand.remove();
      };
      inline.append(' ',expand);
    }
  }
  if (!run && inline) {
    for (const c of local.circles) {
      if (!c.menuCheck || isDemoCircle(c) || liveEdition() && !trialService.real(c)) continue;
      const review=pendingBatchReview(c);
      if (!review) continue;
      inline.insertAdjacentHTML('beforeend',(inline.childNodes.length?'<br>':'')+esc(c.name)+' · '+
        esc(tr('Menu found · Awaiting review'))+' '+mini(tr('Review menu images'),'batch-review',c.id)+
        ' <a href="'+esc(review.source)+'" target="_blank" rel="noopener noreferrer">'+esc(tr('Original X post'))+' ↗</a>');
    }
  }
  const state=run?'running':summary?.state || 'idle';
  const total=run?.total ?? summary?.total ?? 0;
  const done=run?.checked ?? summary?.done ?? 0;
  button.dataset.state=state;
  button.setAttribute('aria-busy',String(!!run));
  button.setAttribute('aria-disabled',String(!!run));
  const meter=button.querySelector('progress');
  meter.max=total || 1;
  meter.value=done;
  button.querySelector('.batch-percent').textContent=total?Math.floor(100*done/total)+'%':'';
  button.querySelector('.batch-count').textContent=total?tr('Checked {done}/{total} circles',{done,total}):tr('Find menus on X and auto-crop items.');
  button.querySelector('.batch-current').textContent=run?.current ||
    (pending?tr('{count} left',{count:total-done}):state==='done'?tr('Finished checking'):'');
}
function batchStatus(run) {
  updateBatchIndicator();
  if (currentModal.batch!==run || !dialog.open) return;
  const status=dialog.querySelector('[data-batch-status]');
  status.textContent=run.retryMenu && !run.rows.length?tr('Checking the saved X post and requesting item analysis…'):tr('Checked {done}/{total} circles',{done:run.rows.length,total:run.total})+
    (run.current?' · '+run.current:'');
  const last=run.rows.at(-1);
  if (last && status.nextElementSibling.childElementCount<run.rows.length) {
    const row=document.createElement('p');
    row.textContent=last.name+' · '+last.note;
    if (postUrl(last.reviewSource)) {
      const link=document.createElement('a');
      link.href=postUrl(last.reviewSource);
      link.rel='noopener noreferrer'; link.target='_blank';
      link.textContent=tr('Original X post')+' ↗';
      row.append(' ',link);
    }
    status.nextElementSibling.append(row);
  }
}
function showMenuReview(run,scope,profile) {
  const {circle,draft}=run.menuReview;
  const check=circle.menuCheck;
  const pages=menuPages(draft);
  const panel=document.createElement('section');
  panel.className='menu-check';
  panel.innerHTML='<p>'+esc(tr('Check that every page is for {event} before importing.',{event:EVENT}))+'</p><div class="menu-pages">'+
    pages.map(({url},i)=>'<figure><figcaption>'+(i+1)+' / '+pages.length+
      (draft.disputed?.includes(i+1)?' · '+esc(tr('Check this page'))+(pageChecks[draft.issues[i]]?' · '+esc(tr(pageChecks[draft.issues[i]])):''):'')+'</figcaption><a class="menu-sheet" target="_blank" rel="noopener noreferrer" href="'+
      esc(xPhotoSize(url))+'">'+localImage(xPhotoSize(url),tr(fullMenuLabel))+'</a></figure>').join('')+'</div>'+
    '<button type="button" class="btn primary" data-confirm-menu>'+esc(tr('All pages are for {event}. Import',{event:EVENT}))+'</button>';
  panel.querySelector('button').addEventListener('click',()=>{
    if (artworkBatch || currentModal.batch!==run || scope!==local || viewer?.id!==profile ||
        !local.circles.includes(circle) || handle(circle.x)!==handle(draft.account) || differentPlacement(circle,draft)) return;
    if (check!==circle.menuCheck || !pendingBatchReview(circle)) return flash(tr('Check the booth before updating the menu.'));
    const confirmed=draft;
    runArtworkBatch([circle],{refresh:true,albums:new Map([[circle,confirmed]])});
  });
  dialog.querySelector('.batch-results').insertAdjacentElement('afterend',panel);
}
async function runArtworkBatch(candidates,{byName=false,refresh=false,recoverOnly=false,background=false,checkLatest=false,retryMenu=false,refreshCircle=false,fromImport=false,bulk=false,resume,convert=false,albums=new Map()}) {
  if (artworkBatch || background && !checkLatest) return;
  if (liveEdition() && !recoverOnly && candidates.some(c=>!trialService.real(c))) return flash(tr('Fictional only'));
  const run={scope:local,checked:resume?.done || 0,reviews:[],retryMenu,startedAt:(artworkConnectionPause() && local.mediaInterruptedSince) || Date.now(),checkLatest,total:resume?.total || candidates.length,rows:[],current:'',stopped:false,cost:0};
  batchSummaries.delete(local);
  artworkBatch=run;
  updateBatchIndicator();
  const scope=local, profile=viewer.id;
  if (!background) modal(tr(convert?convertLabel:refreshCircle?'Update circle from X':retryMenu?'Retry item analysis':refresh?'Check again for menus':batchTitle),'<p role="status" data-batch-status></p><div class="batch-results"></div>'+
    button(tr('Stop lookup'),'batch-stop'),{batch:run});
  const active=()=>artworkBatch===run && viewer?.id===profile && local===scope && !backupRestoring && (background || dialog.open && currentModal.batch===run) && !run.stopped;
  // Start with untouched records after a quota pause or a previous partial run.
  const queue=[...candidates].sort((a,b)=>Number(!knownArtwork(a))-Number(!knownArtwork(b)) || Number(!pendingPhoto(a))-Number(!pendingPhoto(b)) || Number(!!a.mediaNextAt)-Number(!!b.mediaNextAt) ||
    Number(!handle(a.x))-Number(!handle(b.x)) || (a.artworkCheckedAt || 0)-(b.artworkCheckedAt || 0));
  const replies=new Map(),visited=new Set();
  const remaining=new Set(queue.map(c=>c.id));
  const failures=new Set(bulk && resume?.done?failedBatchCircles().map(c=>c.id):[]);
  // A reload while a request is in flight must leave that circle in the queue.
  function checkpointBatch() {
    if (!bulk || scope!==local || viewer?.id!==profile || backupRestoring) return;
    if (failures.size) scope.mediaFailedIds=[...failures];
    else delete scope.mediaFailedIds;
    if (remaining.size) scope.mediaBatch={total:run.total,ids:[...remaining]};
    else delete scope.mediaBatch;
    if (!persist()) run.stopped=true;
  }
  checkpointBatch();
  function includeDays(circle,album) {
    const account=handle(circle.x);
    if (!account || handle(album?.account)!==account || !circle.day || album.placementConflict || album.searchError ||
        !album.placements?.some(e=>e.placement.day===circle.day && compatiblePlacement(circle,e.placement) && placementSource(e.source,account))) return;
    for (const entry of extraDays(album,account,circle.day)) {
      if (bulk && visitEnded(entry.placement,EVENT)) continue;
      const day=entry.placement.day;
      const matches=local.circles.filter(c=>c.day===day && sameCircleIdentity(c,circle));
      if (matches.length>1 || (!matches.length && circle.excludedDays?.includes(day))) continue;
      const other=matches[0] || addExtraDay(local,entry,circle,account)?.circle;
      if (!other || visited.has(other) || handle(other.x)!==account || other.pendingArtworkPost ||
          !compatiblePlacement(other,entry.placement)) continue;
      const dated=artworkForDay(album,day);
      if (!dated.menuArt || differentPlacement(other,dated) || !postUrl(dated.source)) continue;
      if (bulk && resume && !remaining.has(other.id) && matches.length) continue;
      if (!queue.includes(other)) { queue.push(other); remaining.add(other.id); run.total++; checkpointBatch(); }
      albums.set(other,album);
    }
  }
  if (checkLatest || !(local.mediaRetryAt>Date.now())) clearArtworkConnectionPause();
  let retryCredits=checkLatest;
  const searchPaused=()=>local.mediaRetryAt>Date.now() && !(retryCredits && hasCreditPause(local));
  const closedVisit=Symbol();
  async function queryOnce(circle,query,current) {
    const path='personal/artwork';
    const key=path+JSON.stringify(query);
    if (background && (searchPaused() || viewer.paid===false || !providerAvailable('x'))) return;
    if (!replies.has(key)) {
      let result;
      try {
        if (liveEdition()) await trialService.pace();
        if (!current() || !active()) return;
        if (bulk && visitEnded(circle,EVENT)) throw closedVisit;
        result=await request(path,{...query,manual:true},{using:''});
      } catch (error) {
        // A lost response may already have been billed. Only resume on another click.
        if (['TypeError','AbortError','TimeoutError','SyntaxError'].includes(error.name)) throw artworkConnectionError();
        throw error;
      }
// @standard
      const cost=Number(result.usage?.estimatedUsd) || 0;
      run.cost+=cost;
      if (cost && viewer?.id===profile && local===scope) {
        local.artworkEstimatedUsd=(Number(local.artworkEstimatedUsd) || 0)+cost;
        persist();
      }
// @endstandard
      replies.set(key,result);
    }
    return replies.get(key);
  }
  try {
    for (const circle of queue) {
      if (!active()) break;
      if (!local.circles.includes(circle) || (bulk && visitEnded(circle,EVENT))) { remaining.delete(circle.id); run.total--; continue; }
      visited.add(circle);
      const reused=albums.get(circle);
      if (!reused && background && searchPaused() && !knownArtwork(circle) && !pendingPhoto(circle) && !pendingCrops(circle)) continue;
      run.current=circle.name; batchStatus(run);
      let note='',failed=false,reviewSource;
      let lookupAccount=handle(circle.x);
      const lookupName=circle.name, lookupArtist=lookupAccount?'':lookupPenName(circle);
      const current=()=>active() && local.circles.includes(circle) && handle(circle.x)===lookupAccount &&
        (!!lookupAccount || (circle.name===lookupName && lookupPenName(circle)===lookupArtist));
      try {
        let downloadFailed=await cacheDiscoveryArtwork(circle,circle.products,true);
        if (!current()) break;
        const missing=missingArtwork(circle);
        let checkpoint;
        const updateMenu=refresh || !!(checkLatest && circle.menuSource && !knownArtwork(circle));
        const need={cover:(!refresh || refreshCircle || convert) && !circle.cover && (circle.recentCover===true || circle.bookCover || missing.cover),
          menu:!!reused || !!circle.pendingArtworkPost || updateMenu || needsCrops(circle) || (missing.menu && !menuReference(circle))};
        const checkDay=checkLatest && !!handle(circle.x) && (!circle.day || !!circle.reviewBooth || !!circle.inheritedFrom && !circle.booth);
        const profileNeeded=refreshCircle || checkDay || (fromImport && !!handle(circle.x) && need.menu) || handle(circle.x) && (checkLatest || need.cover || need.menu) && !(circle.day && circle.hall?.length>1 && circle.booth);
        if (!recoverOnly && (need.cover || need.menu || profileNeeded)) {
          const sample=knownArtwork(circle);
          let result,album;
          let noticeBooth=false;
          if (!reused && sample && !refresh) result={account:sample.x,placement:sample,placementSource:sample.source,coverSource:sample.coverSource || sample.source,cover:sample.cover,menuArt:{url:sample.products[0].art.url},items:sample.products,artist:sample.artist,source:sample.source};
          else if (viewer.paid===false) note=tr('Live X and AI access is not enabled for this beta account.');
          else if (alternateHandle(circle) && !reused) note=tr('Accounts differ. Swipe left to choose.');
          else if (!circle.x && !byName) note=tr('No X account');
          else {
            if (!navigator.onLine) throw Error(tr('Offline'));
            const account=handle(circle.x) || c108Samples.find(s=>sameCircleIdentity(s,circle))?.x;
            const identity=account?{account}:{circleName:circle.name};
            const known=postUrl(pendingMenuRevision(circle)?.source || circle.menuAnalyzedPost);
            const pendingSource=convert?'':retryMenu?postUrl(circle.menuSource):postUrl(circle.pendingArtworkPost || (needsCrops(circle) && !need.cover && !updateMenu?circle.menuSource:''));
            const query=retryMenu?{event:EVENT,account,menu:true,refresh:true,retryMenu:true,source:pendingSource}:
              {event:EVENT,...identity,...need,...(need.cover && (!circle.recentCover || circle.avatarCover || missing.cover)?{recentCover:true}:{}),...(refreshCircle?{refreshCircle:true}:{}),...(profileNeeded?{profile:true}:{}),...(pendingSource?{source:pendingSource}:{}),...(convert || needsCrops(circle)?{retryCrops:true}:{}),...(updateMenu?{refresh:true}:{}),
              ...(!convert && updateMenu && !needsCrops(circle) && known?{knownSource:known}:{})};
            // The checkpoint is device-only, scoped to this edition, account and search coverage.
            // A wider search or an explicit repair must be able to see older posts.
            if (account && !pendingSource && !retryMenu && !needsCrops(circle) && (checkLatest || refreshCircle)) {
              const prior=circle.artworkSync;
              checkpoint={event:EVENT,account,menu:need.menu,cover:need.cover,profile:!!profileNeeded,swipe:refreshCircle};
              query.incremental=true;
              if (prior?.event===EVENT && prior.account===account && (!need.cover || prior.cover) &&
                  (!need.menu || prior.menu) && (!profileNeeded || prior.profile) && (!refreshCircle || prior.swipe)) query.after=prior.through;
              // Only a deliberate swipe may reopen the older window for an unfilled v127 cover.
              if (refreshCircle && need.cover && !prior?.allocations) delete query.after;
              // Older checkpoints still cover event posts. Only the recent-photo pass is new.
              checkpoint.recentCover=!!query.recentCover;
              // A swipe can recover a previously missed sheet. Do not reset a whole batch's cursors.
              if (need.menu && !circle.menuSource && !menuReference(circle) &&
                  ((refreshCircle && prior?.menuTitles!==3) || ((refreshCircle || bulk) && circle.artworkMatch==='imageConflict'))) delete query.after;
              // Revisit older multi-day announcements on the first explicit swipe only.
              if (refreshCircle && !prior?.multipleDays) delete query.after;
              if (refreshCircle && accountLabel(circle.name,account) && !prior?.identity) delete query.after;
              checkpoint.identity=!query.after || !!prior?.identity;
              checkpoint.multipleDays=!query.after || !!prior?.multipleDays;
              checkpoint.menuTitles=need.menu && (!query.after || prior?.menuTitles===3)?3:0;
              if (checkDay && query.after) query.checkDay=true;
              checkpoint.allocations=need.cover && (!query.after || !!prior?.allocations);
            }
            if (!refreshCircle && Date.now()-circle.recentCheckedAt<86400000) delete query.recentCover;
            if (checkLatest) query.trigger=fromImport || 'batch';
            if (checkLatest && circle.shared && account && !liveEdition()) query.groupLookup=true;
            const fallback=!account && !retryMenu && lookupArtist;
            const onlyArtist=fallback && !refresh && pendingPenLookup(circle) && circle.mediaNextAt>Date.now();
            if (reused) checkpoint=undefined;
            album=reused || (onlyArtist?{unresolved:true}:await queryOnce(circle,query,current));
            result=artworkForDay(album,circle.day);
            // A common menu can establish the sale date independently of a profile's booth.
            if (account && account===handle(result?.account) && circle.day && result.menuDay===circle.day &&
                result.menuPlacement?.day===circle.day && !result.menuPlacement.booth && !result.menuPlacement.hall &&
                result.menuArt && result.otherMenus?.some(sheet=>sheet.source===result.source) &&
                result.placementSource==='https://x.com/'+account && !result.placementConflict &&
                !compatiblePlacement(circle,result.placement)) {
              result={...result,placement:undefined,placementSource:undefined,circleName:undefined,cover:undefined};
              noticeBooth=true;
            }
            if (!current()) break;
            if (fallback && result && (result.unresolved || differentPlacement(circle,result) || result.artist && titleKey(lookupArtist)!==titleKey(result.artist)) && !result.searchError) {
              const {circleName,...artistQuery}=query;
              album=await queryOnce(circle,{...artistQuery,artistName:lookupArtist},current);
              result=artworkForDay(album,circle.day);
              if (!current()) break;
              if (result && (result.unresolved || conflictingArtistMatch(circle,result))) {
                result={unresolved:true,byArtist:true,searchError:result.searchError,retryAt:result.retryAt};
              }
            }
            // Re-check the public circle name on a deliberate swipe only. Keep the saved
            // handle until the user accepts the independently verified alternative.
            if (!reused && refreshCircle && account && result && !result.searchError && !circle.shared &&
                circle.day && circle.booth && circle.name && !circle.name.startsWith('@') && differentPlacement(circle,result)) {
              const other=artworkForDay(await queryOnce(circle,{event:EVENT,circleName:circle.name,
                menu:true,profile:true,refresh:true,refreshCircle:true},current),circle.day);
              if (!current()) break;
              if (verifiedCorrection(circle,other)) run.correction=other;
            }
            if (!account && result && !result.unresolved && (differentPlacement(circle,result) ||
                lookupArtist && result.artist && titleKey(lookupArtist)!==titleKey(result.artist))) result={unresolved:true};
            if (account && result?.account && handle(result.account)!==account) result={unresolved:true};
            if (result?.unchanged && !result.items?.length && result.source && known!==result.source && !differentPlacement(circle,result)) {
              const sibling=local.circles.find(c=>c!==circle && handle(c.x)===account && c.menuAnalyzedPost===result.source && c.menuSource===result.source);
              const pages=menuPages(result);
              const items=revisionItems({items:sibling?.products.filter(p=>!p.privateHistory && p.source===result.source && pages.some(page=>p.art?.url===page.url))},pages);
              result={...result,items:dailyItems(items,circle.day),unchanged:false,analysisPending:!items.length};
            }
            if (result?.alternate && postUrl(result.source) && !differentPlacement(circle,result)) {
              if (!convert && (refresh || checkLatest) && !needsCrops(circle) && known===result.source) { result.unchanged=true; result.analysisPending=false; }
              else try {
                const analysis=await queryOnce(circle,{account:result.account,event:EVENT,menu:true,refresh:true,retryMenu:true,source:result.source},current);
                const selected=artworkForDay(analysis,circle.day);
                if (selected?.source===result.source && handle(selected.account)===account && !differentPlacement(circle,selected)) {
                  result={...result,items:dailyItems(selected.items,circle.day),analysisPending:selected.analysisPending,analysisIssue:selected.analysisIssue};
                }
              } catch (error) {
                if (error.data?.reviewSource || error.code===429 || error.code===402 || error.code>=500 || !error.code) throw error;
              }
            }
          }
          if (!current()) break;
          if (result) {
            if (result.recentChecked && !result.searchError && !result.partial) circle.recentCheckedAt=Date.now();
            if (retryMenu && !result.menuArt && result.analysisIssue) {
              note=recordMenuAnalysis(circle,result);
            }
            if (!result.searchError && result.checkedSource===circle.pendingArtworkPost) delete circle.pendingArtworkPost;
            if (result.unresolved) note=tr(result.byArtist?matchMessages.unresolvedArtist:matchMessages.unresolved);
            else {
              const conflict=differentPlacement(circle,result);
              const allowMenu=!conflict && need.menu && (!circle.day || !result.menuDay || result.menuDay===circle.day);
              const acceptCover=need.cover || (!retryMenu && missing.cover && !circle.cover);
              if (!conflict && acceptCover && validCover(circle,result,result.cover) && canUseCover(circle,result)) {
                if (circle.bookCover || circle.recentCover && (!result.recentCover || circle.avatarCover && !result.avatarCover)) {
                  try {
                    const image=await prepareArtwork(await readPublicPhoto(result.cover.url),result.cover.box);
                    if (image && await saveArtworkBatch(new Map([['circle:'+circle.id,image]]),()=>current() && (circle.recentCover || circle.bookCover)) && current() && (circle.recentCover || circle.bookCover)) {
                      rememberCover(circle,result,result.cover);
                    }
                  } catch { downloadFailed=true; }
                  if (!current()) break;
                } else if (!localArtwork('circle',circle.id) && !circle.cover) {
                  rememberCover(circle,result,result.cover);
                }
              }
              if (!conflict && result.linkedMenuPost) { circle.linkedMenuPost=postUrl(result.linkedMenuPost); note=tr('External menu linked in the original post'); }
              if (!conflict && result.catalogLink && !circle.catalog) circle.catalog=catalogPage(result.catalogLink);
              if (!note && !result.noUpdates && !result.cover && !result.menuArt && matchMessages[result.matchStatus]) note=tr(matchMessages[result.matchStatus]);

              const beforeArtist=circle.artist;
              const sameAccount=result.account && handle(circle.x)===result.account;
              if (!conflict && result.artist && (!circle.shared || (sameAccount && !result.searchError)) &&
                  (!circle.artist || accountLabel(circle.artist,result.account))) circle.artist=xDisplayName(result.artist,EVENT).artist;
              if (!conflict && !circle.shared && !lookupAccount && result.account) {
                circle.x=result.account;
                lookupAccount=handle(result.account);
              }
              if (!conflict && result.placement && (circle.reviewBooth || !circle.hall || !circle.booth || !circle.day || circle.hall.length===1 || /\d$/.test(circle.booth))) {
                const before=[circle.day,circle.hall,circle.booth].join('/');
                const status=fillInheritedBooth(circle,{placement:result.placement,source:result.placementSource});
                if (circle.shared && status==='found' && before!==[circle.day,circle.hall,circle.booth].join('/')) modify(true,false);
              }
              if (!conflict && !result.placementConflict && !circle.shared && !circle.day && eventDays.includes(result.menuDay)) circle.day=result.menuDay;
              const confirmed=[result.placement,result.menuPlacement].some(p=>p?.day===circle.day && p.hall && p.booth);
              const fillName=!conflict && !result.searchError && cleanName(result.circleName) &&
                (!circle.name || accountLabel(circle.name,result.account)) && !accountLabel(result.circleName,result.account) &&
                (!circle.shared || (sameAccount && confirmed && /[ab]$/i.test(circle.booth) && circle.hall));
              if (fillName) circle.name=cleanName(result.circleName);
              if (circle.shared && (fillName || beforeArtist!==circle.artist)) modify(true,false);
              if (!conflict && !reused && !convert && !retryMenu) includeDays(circle,album);
              if (refreshCircle && !reused) {
                if (run.correction) {
                  const next=run.correction;
                  note=tr('The saved X account may belong to another circle. Check the suggested account before importing.');
                  run.changes=[{circle,correction:next,text:'@'+lookupAccount+' → @'+next.account+' · '+
                    daySummary({placement:next.placement || next.menuPlacement,circleName:next.circleName},circle.name)}];
                } else {
                  run.changes=circleUpdateChoices(circle,result);
                  if (conflict) note=tr('Check the booth before updating the menu.');
                }
              }
              if (convert && conflict) note=tr('Check the booth before updating the menu.');
              if (allowMenu && result.menuArt) {
                note=await saveFoundMenu(circle,result,current,convert?run.reviews:null,retryMenu);
                if (noticeBooth) note=[note,tr('The profile lists a different booth. Check your saved booth.')].filter(Boolean).join(' · ');
                if (!reused && !convert && refresh && result.items?.length && !pendingMenuRevision(circle) && circle.reviewedMenuSource!==postUrl(result.source) && circle.menuAnalyzedPost===postUrl(result.source)) {
                  const keys=new Set(result.items.map(productKey));
                  run.products=circle.products.filter(p=>!p.privateHistory && keys.has(productKey(p)));
                  if (refreshCircle && !circle.shared) {
                    for (const product of run.products) {
                      if (product.bought || product.price==null) continue;
                      const matches=result.items.filter(item=>productKey(item)===productKey(product));
                      if (matches.length!==1 || run.products.some(p=>p!==product && productKey(p)===productKey(product))) continue;
                      const next=price(matches[0].price);
                      if (next!=null && next!==product.price) run.changes.push({circle,product,fields:{price:next},
                        text:product.name+' · '+yen(product.price)+' → '+yen(next)});
                    }
                  }
                }
              }
              else if (refresh && !note && !result.noUpdates) note=tr('No menu found for this event yet. Check again later.');
              if (!current()) break;
            }
            if (result.noUpdates && !note) note=tr('No new announcements.');
            if (!result.noUpdates) circle.artworkMatch=result.unresolved?(result.byArtist?'unresolvedArtist':'unresolved'):(!result.cover && !result.menuArt?result.matchStatus:'');
            circle.artworkCheckedAt=Date.now();
            artworkRedrawPending=true;
            if (!persist()) throw Error(tr('Could not save the image on this device.'));
            downloadFailed=await cacheDiscoveryArtwork(circle,circle.products,true) || downloadFailed;
            if (!current()) break;
            if (downloadFailed && result.recentCover) delete circle.recentCheckedAt;
            const unreviewed=result.menuArt && need.menu &&
              postNumber(result.source)>postNumber(pendingMenuRevision(circle)?.source || circle.menuSource);
            if (checkpoint && !unreviewed && result.account===checkpoint.account && Number.isSafeInteger(result.through) &&
                !downloadFailed && !result.searchError && !result.partial && !result.unresolved && !result.analysisPending &&
                !result.analysisIssue && !differentPlacement(circle,result) && !run.changes?.length && !needsCrops(circle)) {
              circle.artworkSync={...checkpoint,through:result.through};
              persist();
            }
            const savedMenu=result.menuArt && circle.menuSource && circle.menuSource===postUrl(result.source);
            if (circle.menuCheck && !downloadFailed && !result.searchError &&
                (savedMenu || pendingMenuRevision(circle)?.source===postUrl(result.source)) &&
                postNumber(result.source)>=postNumber(circle.menuCheck.source)) {
              delete circle.menuCheck;
              persist();
            }
            const checkedCircle=refreshCircle && lookupAccount && handle(result.account)===lookupAccount &&
              !result.unresolved && !result.partial && !result.analysisPending && !result.analysisIssue &&
              !differentPlacement(circle,result) && circle.artworkMatch!=='imageConflict';
            if (!bulk && (savedMenu || checkedCircle) && !downloadFailed && !result.searchError && current() &&
                !pendingMenuRevision(circle) && local.mediaFailedIds?.includes(circle.id)) {
              delete circle.artworkFailure;
              local.mediaFailedIds=local.mediaFailedIds.filter(id=>id!==circle.id);
              if (!local.mediaFailedIds.length) delete local.mediaFailedIds;
              persist();
            }
            if (result.searchError) {
              failed=true;
              note=[note,localizedError(result.searchError),resetTimeText(result.retryAt)].filter(Boolean).join(' · ');
              if (background) pauseArtwork(result.searchError,result.retryAt);
              run.stopped=true;
            }
          }
        }
        if (background && downloadFailed) circle.mediaDownloadRetryAt=Date.now()+300000;
        if (background && (downloadFailed || recoverOnly || !local.mediaRetryAt || local.mediaRetryAt<=Date.now() || knownArtwork(circle))) {
          circle.mediaNextAt=Date.now()+(downloadFailed?300000:artworkInterval);
          persist();
        }
        const remaining=missingArtwork(circle);
        const label=!remaining.cover && !remaining.menu?'Complete':remaining.cover && remaining.menu?'Cover and menu still missing':remaining.cover?'Cover still missing':'Menu still missing';
        note=[refresh && note?'':tr(label),note,downloadFailed?tr('Some images could not be saved. Open Cover & menu to retry when online.'):''].filter(Boolean).join(' · ');
      } catch (error) {
        if (error===closedVisit) { remaining.delete(circle.id); run.total--; continue; }
        failed=true;
        note=[error.message,resetTimeText(error.data?.retryAt)].filter(Boolean).join(' · ');
        if (!current()) break;
        reviewSource=postUrl(error.data?.reviewSource);
        if ((bulk || local.mediaFailedIds?.includes(circle.id)) && error.code>=400 && error.code<500 &&
            ![401,402,403,429].includes(error.code)) {
          circle.artworkFailure=artworkFailure(circle,error,reviewSource);
          if (!bulk && !reviewSource) persist();
        }
        if (reviewSource) {
          const raw=error.data?.reviewMenu;
          const draft=(refreshCircle || bulk) && raw && !differentPlacement(circle,raw) &&
            postNumber(reviewSource)>=postNumber(pendingMenuRevision(circle)?.source || circle.menuSource) &&
            reviewDraft(circle,raw,reviewSource);
          if (draft) {
            circle.menuCheck={id:circle.id,event:EVENT,account:lookupAccount,day:circle.day,hall:circle.hall,
              booth:circle.booth,base:postUrl(circle.menuSource),source:reviewSource,draft,expires:Date.now()+86400000};
            if (refreshCircle) run.menuReview={circle,source:reviewSource,draft};
            note=tr('Menu found · Awaiting review');
            failed=false;
            delete circle.artworkFailure;
            if (Array.isArray(local.mediaFailedIds)) {
              local.mediaFailedIds=local.mediaFailedIds.filter(id=>id!==circle.id);
              if (!local.mediaFailedIds.length) delete local.mediaFailedIds;
            }
          } else delete circle.menuCheck;
          circle.artworkMatch=draft?'review':'imageConflict';
          circle.artworkCheckedAt=Date.now();
          artworkRedrawPending=true;
          persist();
        }
        if (error.artworkConnection) {
          if (background && !searchPaused()) {
            local.mediaInterruptedSince=run.startedAt;
            local.mediaInterruptedLatest=run.checkLatest;
            local.mediaError=artworkConnectionNotice;
            local.mediaRetryAt=Date.now()+60000;
            persist();
          }
          run.stopped=true;
        } else if ([401,402,403,429].includes(error.code) || error.code>=500) {
          if (background) { pauseArtwork(error.message,error.data?.retryAt); if (liveEdition()) flash(error.message); }
          run.stopped=true;
        } else if (background && error.code && navigator.onLine) {
          circle.mediaNextAt=Date.now()+artworkInterval;
          persist();
        } else if (!navigator.onLine || !error.code) {
          if (background && navigator.onLine) { circle.mediaNextAt=Date.now()+60000; persist(); flash(error.message); }
          run.stopped=true;
        }
      }
      // An individual rejection is a completed attempt. Only a batch-wide
      // interruption leaves the current circle pending for the next click.
      if (!failed || (bulk && !run.stopped)) {
        run.checked++;
        remaining.delete(circle.id);
        if (failed) failures.add(circle.id);
        else {
          failures.delete(circle.id);
          if (bulk) delete circle.artworkFailure;
        }
      }
      checkpointBatch();
      run.current='';
      run.rows.push({name:reused?circle.name+' · '+dateLabel(circle.day):circle.name,note,reviewSource});
      batchStatus(run);
    }
  } finally {
    if (artworkBatch===run) {
      artworkBatch=null;
      await repairMultiDayProfiles(scope,profile);
      if (bulk && scope===local && viewer?.id===profile) {
        checkpointBatch();
        if (!remaining.size) {
          const summary={done:run.checked,total:run.total,state:'done'};
          batchSummaries.set(scope,summary);
          setTimeout(()=>{
            if (batchSummaries.get(scope)!==summary) return;
            batchSummaries.delete(scope);
            if (local===scope) updateBatchIndicator();
          },8000);
        }
      }
      updateBatchIndicator();
      if (pendingImport) setTimeout(drainImports,0);
    }
    if (currentModal.batch===run && dialog.open) {
      run.current=run.rows.length<run.total?tr('Stopped. Images already saved remain available.'):tr('Finished checking');
      batchStatus(run);
// @standard
      if (run.cost) dialog.querySelector('[data-batch-status]').textContent+=' · '+tr('Estimated analysis cost: US$')+run.cost.toFixed(4);
// @endstandard
      dialog.querySelector('[data-action="batch-stop"]')?.remove();
      if (run.menuReview) showMenuReview(run,scope,profile);
      if (refreshCircle && run.rows.length) {
        const circle=candidates[0];
        const summary=[circle.artist,circle.x && '@'+circle.x,dateLabel(circle.day),circle.hall && zoneLabel(circle.hall),circle.booth].filter(Boolean).join(' · ');
        const changes=(run.changes || []).map((change,i)=>'<div class="payment"><span class="grow">'+esc(change.text)+'</span>'+
          (change.correction?'<a href="https://x.com/'+esc(handle(change.correction.account))+'" target="_blank" rel="noopener noreferrer">'+tr('View X profile')+'</a>':'')+
          mini(tr(change.correction?'Use account and import':'Use this value'),'use-circle-update',String(i))+'</div>').join('');
        dialog.querySelector('.batch-results').insertAdjacentHTML('beforeend','<p class="form-note">'+esc(summary)+'</p>'+changes);
      }
      const revisions=queue.filter(pendingMenuRevision);
      if (revisions.length) dialog.querySelector('.batch-results').insertAdjacentHTML('afterend',
        revisions.map(c=>button(c.name+' · '+tr(reviewMenuLabel),'menu-revision',{id:c.id,class:'convert-items'})).join(''));
      if (run.reviews.length) {
        for (const review of run.reviews) review.snapshot=conversionState(review.circle);
        const results=dialog.querySelector('.batch-results');
        results.insertAdjacentHTML('afterend',conversionReview(run));
        const review=dialog.querySelector('[data-form=convert-review]');
        initialDrafts.set(review,formDraft(review));
      } else if (refresh && !run.menuReview) {
        // Show the actual items first. The inventory only contains full sheets and covers.
        const items=(run.products || []).map(p=>'<div class="payment x-preview-item">'+
          zoomButton(productArtwork(p,p.id),p.name,'team-product-thumb')+'<div class="grow"><strong>'+
          esc(p.name)+'</strong><p>'+esc(p.price==null?tr('Price to confirm'):yen(p.price))+'</p></div></div>').join('');
        dialog.querySelector('.batch-results').insertAdjacentHTML('afterend',items+artworkInventory(candidates));
      } else if (!run.menuReview) dialog.querySelector('[data-batch-status]').insertAdjacentHTML('afterend',artworkInventory(candidates));
    }
    queueTeamImages();
    if (viewer && !typing() && !dialog.open) render();
    if (background && dialog.open && currentModal.inventory && viewer?.id===profile && local===scope) {
      const inventory=dialog.querySelector('.inventory');
      if (inventory) inventory.outerHTML=artworkInventory(local.circles);
    }
  }
  function pauseArtwork(message,retryAt) {
    retryCredits=false;
    local.mediaRetryAt=retryAt>Date.now()?retryAt:Date.now()+15*60000;
    local.mediaError=localizedError(message);
    persist();
  }
}

const csvMediaNote='X checks new entries and missing details in this CSV. This uses your quota.';
const mediaLabel='Cover & menu';
const fullMenuLabel='Menu image for this event';
function knownArtwork(circle) {
  return EVENT==='C108' && c108Samples.find(sample=>sameCircleIdentity(circle,sample) && (!circle.day || circle.day===sample.day));
}
function menuReference(circle) {
  if (circle.menuArt) return circle.menuArt;
  const sources=new Set();
  for (const p of circle.products) {
    if (p.privateHistory || !artworkCrop(p.art)) continue;
    if (sources.has(p.art.url)) return {url:p.art.url};
    sources.add(p.art.url);
  }
}
const analysisMessages=new Map([
  ['daily','Daily item analysis limit reached.'],
  ['timeout','Item analysis timed out. Try again.'],
  ['config',providerConfigError],
  ['billing','Analysis unavailable. Check the API balance and limits.'],
  ['busy','The analysis service is busy. Try again later.'],
  ['rejected','The service rejected the analysis request.'],
  ['failed','Item analysis failed. Try again.'],
  ['source','Could not verify the saved menu post. Search for menus again.'],
  ['empty','No purchasable items identified.'],
  ['partial','Some item images could not be cropped.']
]);
function analysisStatus(circle) {
  if (!circle.analysisPending) return '';
  if (circle.analysisIssue==='daily' && (circle.analysisRetryAt<=Date.now() ||
      (can.unlimitedMenuAnalysis && can.viewer?.id===viewer?.id))) return tr('Item analysis can be retried now.');
  const label=tr(analysisMessages.get(circle.analysisIssue) || 'Item analysis incomplete');
  return [label,resetTimeText(circle.analysisRetryAt)].filter(Boolean).join(' · ');
}
function recordMenuAnalysis(circle,result) {
  const items=result.items || [];
  const issue=result.analysisIssue || (result.analysisPending?'failed':
    !items.length?'empty':items.some(item=>!artworkCrop(item.art))?'partial':'');
  circle.analysisPending=!!issue;
  if (issue) circle.analysisIssue=issue;
  else delete circle.analysisIssue;
  if (issue==='daily' && Number.isFinite(result.analysisRetryAt)) circle.analysisRetryAt=result.analysisRetryAt;
  else delete circle.analysisRetryAt;
  return analysisStatus(circle);
}
const priorBoothNote='Same booth as last time. Verify the date and booth, then save to include it in your route.';
function inlineMediaNote(circle) {
  if (alternateHandle(circle)) return '<small class="media-outcome">'+esc(tr('Accounts differ. Swipe left to choose.'))+'</small>';
  if (circle.reviewBooth) return '<small class="media-outcome">'+esc(tr(priorBoothNote))+'</small>';
  const note=analysisStatus(circle) || (circle.recentCover && localArtwork('circle',circle.id)?tr(circle.avatarCover?'Temporary profile photo':'Temporary recent photo'):'') || (matchMessages[circle.artworkMatch]?tr(matchMessages[circle.artworkMatch]):'');
  return note?'<small class="media-outcome">'+esc(note)+'</small>':'';
}
function recropProducts(circle) {
  return circle.products.filter(p=>!p.privateHistory && xPhotoSize(p.art?.url) && artworkCrop(p.art));
}
function recropOptions(circle) {
  if (offlineOnly()) return '';
  const products=recropProducts(circle);
  if (!products.length && !xPhotoSize(circle.menuArt?.url)) return '';
  return '<details class="recrop-options"><summary>'+tr('Refresh from the original X image')+'</summary>'+
    form('recrop-menu','<p class="form-note">'+tr('Refresh the linked X menu and selected item images using existing crops. Uncheck any custom images you want to keep. No new analysis.')+'</p>'+
      products.map(p=>check(esc(p.name),'recrop-'+esc(p.id),true)).join(''),tr('Update images on this device'))+'</details>';
}
async function refreshSheet(circle,fields,context) {
  if (offlineOnly() || !circle || context.sheet!==circle.menuArt?.url) return;
  // A post may have several pages. Always use each item's own source and box.
  const products=recropProducts(circle).filter(p=>fields.has('recrop-'+p.id)).map(p=>({p,art:p.art,src:localArtwork('product',p.id)}));
  const pages=menuPages(circle).map(page=>({...page,src:localArtwork(page.type,circle.id)}));
  const current=()=>dialog.open && currentModal===context && local.circles.includes(circle) &&
    context.sheet===circle.menuArt?.url && pages.every(page=>localArtwork(page.type,circle.id)===page.src) &&
    products.every(({p,art,src})=>circle.products.includes(p) && !p.privateHistory && p.art===art && localArtwork('product',p.id)===src);
  const urls=new Set(products.map(({art})=>art.url));
  for (const page of pages) urls.add(page.url);
  if (!urls.size) throw Error(tr('Choose an image.'));
  const files=new Map();
  for (const url of urls) {
    if (!current()) return;
    const image=await openArtwork(await readPublicPhoto(artworkUrl(url)));
    try {
      if (!current()) return;
      const page=pages.find(page=>page.url===url);
      if (page) {
        if (page.src) {
          const previous=new Image();
          previous.src=page.src;
          await previous.decode().catch(()=>{}); // A corrupt previous image can still be replaced.
          if (previous.naturalWidth>image.width || previous.naturalHeight>image.height) {
            throw Error(tr('The downloaded menu is smaller. Your saved images were kept.'));
          }
        }
        files.set(page.type+':'+circle.id,await image.menu());
      }
      for (const {p,art} of products) {
        if (art.url!==url) continue;
        if (!current()) return;
        files.set('product:'+p.id,await image.product(art.box));
      }
    } finally { image.close(); }
  }
  if (!current() || !await saveArtworkBatch(files,current)) return;
  for (const {p} of products) if (sharedProduct(circle,p)) p.previewChange='replace';
  persist(); queueTeamImages();
  artworkRedrawPending=true;
  if (currentModal===context && dialog.open) { circleMediaForm(circle); flash(tr('Saved on this device.')); }
}
function menuGallery(circle,online=false) {
  const pages=menuPages(circle);
  if (!pages.length) pages.push({type:'menu',url:menuReference(circle)?.url});
  return pages.map(({type,url},index)=>{
    const src=localArtwork(type,circle.id);
    const number=(index+1)+' / '+pages.length;
    const label=tr(fullMenuLabel)+(pages.length>1?' · '+number:'');
    const image=src?'<a class="menu-sheet" href="'+esc(src)+'" target="_blank" rel="noopener" aria-label="'+esc(label)+'">'+localImage(src,label)+'</a>':
      online && url?'<div class="menu-sheet">'+productArtwork({name:label,art:{url}},'',true,true,true)+'</div>':'';
    if (pages.length===1) return image;
    return '<figure><figcaption>'+number+'</figcaption>'+(image || '<small>'+tr('Download pending')+'</small>')+'</figure>';
  }).join('');
}
function canUseCover(circle,result) {
  const place=result.coverPlacement;
  return !result.placementConflict && !result.bookCover && (!result.placementImage || (place?.day && place.hall && place.booth && compatiblePlacement(circle,place)));
}
function validCover(circle,result,cover) {
  if (!cover) return false;
  if (result.recentCover) {
    const source=postUrl(result.coverSource);
    const sameImage=page=>page.url && xPhotoSize(page.url)===xPhotoSize(cover.url);
    if ((!result.avatarCover && (!source || source===postUrl(circle.menuSource) || source===postUrl(result.source))) ||
        (result.avatarCover && !profilePhoto(cover.url)) ||
        menuPages(circle).some(sameImage) || menuPages(result).some(sameImage)) return false;
  }
  return true;
}
function rememberCover(circle,result,cover) {
  if (!validCover(circle,result,cover)) return;
  if (result.avatarCover) circle.avatarCover=true;
  else delete circle.avatarCover;
  if (result.recentCover) circle.recentCover=true;
  else delete circle.recentCover;
  if (circle.shared) circle.previewChange='replace';
  circle.personalCover=cover;
  circle.personalCoverSource=result.avatarCover?'':postUrl(result.coverSource || result.source);
  circle.placementImage=!!result.placementImage;
  delete circle.bookCover;
  if (result.coverChoices?.length>1) circle.personalCoverChoices=result.coverChoices.slice(0,4);
  else delete circle.personalCoverChoices;
}
function coverSelection(circle,account,result) {
  const choices=(result.coverChoices || [result.cover]).slice(0,4).filter(art=>xPhotoSize(art?.url));
  if (!choices.length) throw Error(tr('Could not save the image on this device.'));
  const selected=Math.max(0,choices.findIndex(art=>art.url===result.cover?.url));
  const previews=choices.map((art,i)=>{
    const image=productArtwork({name:circle.name,art},'',true,false,true);
    return choices.length===1?image:'<label class="check"><input type="radio" name="photo" value="'+i+'"'+
      (i===selected?' checked':'')+'>'+image+' '+(i+1)+' / '+choices.length+'</label>';
  }).join('');
  modal(tr(result.placementImage?'Booth announcement image':'Circle cover'),form('x-cover-confirm',
    '<div class="actions">'+previews+'</div><a class="artwork-source" href="'+esc(postUrl(result.source))+'" target="_blank" rel="noopener noreferrer">'+tr('Original X post')+' ↗</a>',tr('Save on this device')),{cid:circle.id,account,result,choices});
}
function circleMediaForm(circle,onlinePreview=false) {
  const sample=knownArtwork(circle);
  const preview='<div class="menu-pages">'+menuGallery(circle,onlinePreview)+'</div>';
  const coverArt=circle.personalCover || circle.cover;
  const onlineImages=onlinePreview && !localArtwork('circle',circle.id) && coverArt?.url?
    '<div class="menu-sheet">'+productArtwork({name:tr(circle.bookCover?'New book cover':circle.placementImage?'Booth announcement image':'Circle cover'),art:coverArt},'',true,true,true)+'</div>':'';
  const sources=[[circle.personalCoverSource,tr('Original X post')],[circle.linkedMenuPost,tr('Open the artist’s linked menu')]].filter(([src])=>postUrl(src))
    .map(([src,label])=>'<a class="artwork-source" target="_blank" rel="noopener noreferrer" href="'+esc(postUrl(src))+'">'+esc(label)+' ↗</a>').join('');
  const pending=pendingMenu(circle) || (!localArtwork('circle',circle.id) && (circle.personalCover || circle.cover)) ||
    pendingCrops(circle);
  modal(circle.name+' · '+tr(mediaLabel),'<p class="form-note">'+esc(EVENT+' · '+tr('Add images from this device or look up this circle’s public artwork on X.'))+'</p>'+
    (matchMessages[circle.artworkMatch]?'<p class="form-note">'+tr(matchMessages[circle.artworkMatch])+'</p>':'')+
    (circle.artworkCheckedAt?'<p class="form-note">'+esc(tr('Last checked')+' · '+new Date(circle.artworkCheckedAt).toLocaleString(languageTag))+'</p>':'')+
    revisionButton(circle)+convertButton(circle)+(sample?button(tr('Find this edition’s menu'),'known-menu',{id:circle.id}):'')+
    (viewer.paid!==false && (!liveEdition() || trialService.real(circle))?'<div class="actions">'+button(tr('Find on X'),'x-discover',{id:circle.id,icon:'x',class:'primary'})+button(tr('Check again for menus'),'refresh-menu',{id:circle.id})+'</div>':'')+
    (circle.analysisPending?'<p class="form-note" role="status">'+esc(analysisStatus(circle))+'</p>':'')+
    (!offlineOnly() && viewer.paid!==false && handle(circle.x) && postUrl(circle.menuSource) && needsCrops(circle)?
      button(tr('Retry item analysis'),'retry-menu',{id:circle.id})+
      '<p class="form-note">'+esc(tr(providerCopy.savedPost))+'</p>':'')+
    (circle.personalCoverChoices?.length>1 && postUrl(circle.personalCoverSource)?button(tr('Choose cover image'),'choose-cover',{id:circle.id}):'')+
    (pending?button(tr('Retry image downloads'),'media-retry',{id:circle.id}):'')+
    (pendingPhoto(circle) && !onlinePreview?button(tr('View identified images online'),'media-online',{id:circle.id}):'')+onlineImages+sources+
    recropOptions(circle)+form('circle-media','<div class="artwork-editor">'+cover(circle,true)+'<div class="grow">'+imageFile(tr(circle.shared?'Circle cover':'Circle cover · On this device'),'cover')+officialCatalogLink(circle)+'</div></div>'+
      preview+(postUrl(circle.latestMenuSource || circle.menuSource)?'<a class="artwork-source" href="'+esc(postUrl(circle.latestMenuSource || circle.menuSource))+'" target="_blank" rel="noopener noreferrer">'+tr('Original X post')+' ↗</a>':'')+imageFile(tr(fullMenuLabel),'menu'),tr('Save on this device')),{cid:circle.id,sheet:circle.menuArt?.url,onlinePreview});
}
const demoXHint='Paste an X handle, profile URL or post link to save the circle on this device. In the public demo, enter the day and booth yourself.';
function xDiscoveryForm(circle,account='') {
  const search=!offlineOnly() && viewer.paid!==false;
  if (!search && circle) return flash(tr('Live X and AI access is not enabled for this beta account.'));
  const hint=tr(offlineOnly()?demoXHint:search?'Find a public X account’s merchandise menu for the selected event. The imported circle and items are saved on this device.':'Live X and AI access is not enabled for this beta account.');
  modal(tr(circle?'Find the menu on X':'Add from X'),form('x-discover',
    '<p class="form-note">'+esc(EVENT+' · '+hint)+'</p>'+
    (circle && search?select(tr('Look for'),'asset',option('menu',tr(fullMenuLabel),'menu')+option('cover',tr('Circle cover'),'menu')):'')+
    (search?'<p class="form-note">'+tr(providerCopy.query)+'</p>':'')+
    input(tr('Circle\'s X account'),'account',circle?.x||account?'@'+(circle?.x || account):'','maxlength="110" autocomplete="off" autocapitalize="none" spellcheck="false" '+(circle?.x?'readonly':'placeholder="@artist"'))+
    (search || localDemo?input(tr('X post link (optional)'),'source','','type="url" maxlength="240" placeholder="https://x.com/…/status/…"'):''),tr(circle?'Find on X':'Add from X')),{cid:circle?.id});
}
function extraDays(result,account,day) {
  return (result.placements || []).map(entry=>{
    const p=entry.placement;
    return p.hall?entry:{...entry,placement:{...p,hall:inferredHall(p.day,p.booth,true)}};
  }).filter(e=>e.placement.day!==day && eventDays.includes(e.placement.day) &&
    boothName(e.placement.booth) && hallName(e.placement.hall) && placementSource(e.source,account));
}
function daySummary(entry,name) {
  const p=entry.placement;
  return [dateLabel(p.day),zoneLabel(p.hall),p.booth,entry.circleName || name].join(' · ');
}
function addExtraDay(planner,entry,first,account) {
  const p=entry.placement;
  const draft={day:p.day,hall:hallName(p.hall),booth:boothName(p.booth),name:cleanName(entry.circleName || first.name),x:account};
  const existing=planner.circles.find(c=>c.day===p.day && sameCircleIdentity(c,draft));
  if (existing) return {circle:existing};
  return mergeDiscoveredCircle(planner,draft,{account,extra:true,result:{circle:{...draft,artist:first.artist},items:[],placement:p,placementSource:entry.source}});
}
function discoveryPreview(account,result,circle,placementMessage='') {
  const profile=result.circle;
  const source=postUrl(result.source || result.pendingSource);
  const needsLocation=!circle || placementPending(circle);
  const day=profile.day || circle?.day || 0;
  if (!day && !result.placementConflict && corporateHall(profile.booth,EVENT)) placementMessage=tr('Choose a visit day for this corporate booth.');
  const note=offlineOnly()?'':result.items.length?tr('Check the items, event day, and booth. After saving, pick items and set quantities in prep mode.'):result.accountOnly?tr(canCheckImports()?'After saving, X will be checked once for this circle’s cover and menu.':manualMediaNote):tr('No items were found. Save the account to search again later or paste a link to the original post.');
  modal(tr('Review X import'),form('x-discover-confirm',
    (placementMessage?'<p class="form-note placement-result" role="status">'+esc(placementMessage)+(result.placementSource?' · <a href="'+esc(result.placementSource)+'" target="_blank" rel="noopener noreferrer">'+tr(postUrl(result.placementSource)?'Original X post':'View X profile')+'</a>':'')+'</p>':'')+(note?'<p class="form-note">'+esc(note)+'</p>':'')+cleanupPreview()+
    (result.menuArt?'<div class="menu-pages">'+menuGallery({menuArt:result.menuArt,products:result.items},true)+'</div>':'')+
    (profile.cover?productArtwork({name:profile.name,art:profile.cover},'',true,false,true):'')+
    (circle?'':input(tr('Circle name'),'name',profile.name,'required maxlength="160"'))+
    (needsLocation?'<div class="fields triple">'+select(tr('Date'),'day',option(0,tr('Date unconfirmed'),day)+DAYS.map((d,i)=>option(i+1,d,day)).join(''))+
    select(tr('Hall'),'hall',hallOptions(profile.hall || circle?.hall || inferredHall(day,profile.booth,result.placements?.length>1)))+input(tr('Booth number'),'booth',profile.booth || circle?.booth,'maxlength="16"')+'</div>':'')+
    (circle?'':extraDays(result,account,day).map(entry=>check(esc(tr('Also add this day')+' · '+daySummary(entry,profile.name)),'also-'+entry.placement.day,true)).join(''))+
    (source?'<a class="artwork-source" href="'+esc(source)+'" target="_blank" rel="noopener noreferrer">'+tr('Original X post')+' ↗</a>':'')+
    (result.menuLink?'<a class="artwork-source" href="'+esc(result.menuLink)+'" target="_blank" rel="noopener noreferrer">'+tr('Open the artist’s linked menu')+' ↗</a>':'')+
    analysisNote(result)+
    (result.placements?.length && day?dailyItems(result.items,day):result.items).map(p=>'<div class="payment x-preview-item">'+productArtwork(p,'',!!artworkCrop(p.art),false)+(p.adult?pill('18+','gray'):'')+'<div class="grow"><strong>'+esc(p.name)+'</strong><p>'+esc([p.kind==='set'?tr('Set'):tr('Single'),p.price==null?tr('Price to confirm'):yen(p.price)].join(' · '))+'</p></div></div>').join(''),tr('Save on this device'))+
    '<div class="dialog-actions">'+button(tr('Back to search'),'x-discover',{id:circle?.id})+'</div>',{cid:circle?.id,account,result});
}
function mergeDiscoveredCircle(planner,draft,{cid,account,result,extra=false}) {
  const matches=planner.circles.filter(candidate=>sameCircleIdentity(candidate,draft));
  let circle=planner.circles.find(candidate=>candidate.id===cid) ||
    matches.find(candidate=>sameCircle({...candidate,x:handle(candidate.x)},draft)) ||
    (!extra && matches.find(candidate=>!candidate.day));
  if (!circle && !draft.day && matches.length) {
    if (matches.length>1) throw Error(tr('This account has multiple entries for this edition. Select a day.'));
    [circle]=matches;
  }
  const existing=!!circle;
  if (!circle) {
    circle={...draft,id:id(),products:[],shared:false,priority:'want',memo:'',catalog:''};
    planner.circles.push(circle);
  } else if (!circle.shared) {
    circle.x ||= draft.x;
    if (circle.name.toLowerCase()==='@'+account && result.circle.name!=='@'+account) circle.name=draft.name;
    if (placementPending(circle)) {
      if (draft.day) circle.day=draft.day;
      if (draft.hall) circle.hall=draft.hall;
      if (draft.booth) circle.booth=draft.booth;
    } else {
      if (!circle.hall || draft.hall.startsWith(circle.hall) && (!circle.booth || circle.booth===draft.booth)) circle.hall=draft.hall || circle.hall;
      if (!circle.booth || (/\d$/.test(circle.booth) && /[ab]$/i.test(draft.booth) && compatiblePlacement(circle,draft))) circle.booth=draft.booth;
    }
  }
  if (circle.shared && account && handle(circle.x)===account && accountLabel(circle.name,account) &&
      !result.placementConflict && !result.searchError && result.placement?.day===circle.day &&
      result.placement.hall && result.placement.booth && circle.hall && /[ab]$/i.test(circle.booth) &&
      !differentPlacement(circle,result) && cleanName(result.circle.name) && !accountLabel(result.circle.name,account)) {
    circle.name=cleanName(result.circle.name);
  }
  if (!result.menuArt || !stageMenuRevision(circle,result)) {
    const items=result.items.filter(item=>!circle.products.some(p=>sharedProduct(circle,p) && productKey(p)===productKey(item)));
    putProducts(circle,items,result.source,false);
    if (result.menuArt && (!localArtwork('menu',circle.id) || circle.menuArt?.url===result.menuArt.url && result.menuArt.pages?.length)) { circle.menuArt=result.menuArt; circle.menuSource=postUrl(result.source); }
    if (result.menuArt && result.items.length) { circle.menuAnalyzedPost=postUrl(result.source); recordMenuAnalysis(circle,result); }
  }
  if (result.pendingSource) { circle.pendingArtworkPost=result.pendingSource; delete circle.mediaNextAt; }
  if (result.circle.artist && (!circle.artist || circle.artist==='@'+account)) circle.artist=xDisplayName(result.circle.artist,EVENT).artist;
  tidyCircleNames(circle);
  if (result.circle.cover && !circle.cover && !circle.personalCover && !localArtwork('circle',circle.id) && canUseCover(circle,result)) {
    rememberCover(circle,{...result,coverSource:result.circle.coverSource || result.coverSource},result.circle.cover);
  }
  if (!circle.shared && result.placementSource && circle.day===result.placement.day &&
      (!result.placement.booth || (circle.booth===result.placement.booth && circle.hall===result.placement.hall))) circle.boothSource=result.placementSource;
  if (!circle.shared && draft.day && draft.booth && draft.hall && compatiblePlacement(circle,draft)) {
    circle.placementEdition=EVENT;
    delete circle.reviewBooth;
  }
  return {circle,existing};
}
const profilePhoto=url=>typeof url==='string' && /^https:\/\/pbs\.twimg\.com\/profile_images\/\d{1,24}\/[\w-]{1,160}\.(?:jpg|jpeg|png|webp)$/.test(url);
// Upgrade only a known avatar URL. No author search or timeline reads.
const avatarRequests=new Map(),avatarRetry=new Map();
function largerAvatar(url) {
  if (!profilePhoto(url) || !/_(?:mini|normal|bigger|200x200)\./.test(url) ||
      offlineOnly() || !navigator.onLine || avatarRetry.get(url)>Date.now()) return;
  if (avatarRequests.has(url)) return avatarRequests.get(url);
  const job=(async()=>{
    for (const suffix of ['_400x400','']) {
      const candidate=url.replace(/_(?:mini|normal|bigger|200x200)\./,suffix+'.');
      if (!profilePhoto(candidate)) continue;
      let decoded;
      try {
        const file=await readPhotoFile(candidate);
        decoded=await openArtwork(file);
        if (Math.min(decoded.width,decoded.height)>(url.includes('_200x200.')?200:96)) return file;
      } catch { /* A CDN rendition may not exist. */ }
      finally { decoded?.close(); }
    }
    avatarRetry.set(url,Date.now()+3600000);
  })().finally(()=>avatarRequests.delete(url));
  avatarRequests.set(url,job);
  return job;
}
async function readPublicPhoto(url) {
  return await largerAvatar(url) || readPhotoFile(url);
}

// Repair small local copies as they come into view, including in a zoom dialog.
// The original stays available until a larger file is decoded and committed.
const avatarQueue=new Map(),checkingAvatars=new WeakMap(),sharpAvatars=new WeakSet();
let avatarJobs=0;
function pumpAvatars() {
  while (avatarJobs<2 && avatarQueue.size) {
    const [old,run]=avatarQueue.entries().next().value;
    avatarQueue.delete(old);
    avatarJobs++;
    run().catch(()=>{}).finally(()=>{ avatarJobs--;pumpAvatars(); });
  }
}
function upgradeAvatar(img) {
  if (!img.isConnected || !img.naturalWidth || img.naturalWidth>=300 || !navigator.onLine ||
      offlineOnly() || backupRestoring || !viewer) return;
  const id=img.closest('[data-avatar]')?.dataset.avatar;
  if (!id) return;
  if (localArtwork('circle',id)===img.src) queueAvatar(local.circles.find(c=>c.id===id),img.naturalWidth);
}
function queueAvatar(circle,width=0) {
  const url=circle?.personalCover?.url;
  if (!circle?.avatarCover || !profilePhoto(url)) return;
  const scope=local,id=circle.id,old=localArtworkBlob('circle',id),src=localArtwork('circle',id);
  if (!old || sharpAvatars.has(old)) return;
  if (checkingAvatars.has(old)) return checkingAvatars.get(old);
  const current=()=>scope===local && !backupRestoring && scope.circles.includes(circle) &&
    circle.avatarCover && circle.personalCover?.url===url && localArtworkBlob('circle',id)===old;
  const upgrade=async()=>{
    if (!current() || !navigator.onLine) return;
    if (!width) {
      const cached=await openArtwork(old);
      width=cached.width;
      cached.close();
      if (width>=300) { sharpAvatars.add(old); return; }
      if (!current()) return;
      // A manual update can revisit a failed automatic download.
      avatarRetry.delete(url);
    }
    const file=await largerAvatar(url);
    if (!file || !current()) return;
    const image=await openArtwork(file);
    try {
      if (image.width<=width) return;
      const blob=await image.crop(null,1000,0.95);
      if (!await saveArtworkBatch(new Map([['circle:'+id,blob]]),current)) return;
      if (scope!==local || localArtworkBlob('circle',id)!==blob) return;
      if (circle.shared && circle.avatarCover && circle.personalCover?.url===url) {
        circle.previewChange='replace';
        persist();
        queueTeamImages();
      }
      if (image.width>=300) sharpAvatars.add(blob);
      for (const node of document.images) if (node.src===src) node.src=localArtwork('circle',id);
    } finally { image.close(); }
  };
  const done=new Promise(resolve=>{
    avatarQueue.set(old,()=>upgrade().finally(()=>{ checkingAvatars.delete(old); resolve(); }));
  });
  checkingAvatars.set(old,done);
  pumpAvatars();
  return done;
}
document.addEventListener('load',event=>{
  if (event.target instanceof HTMLImageElement && event.target.closest('[data-avatar]')) upgradeAvatar(event.target);
},true);
window.addEventListener('online',()=>{
  for (const img of document.querySelectorAll('[data-avatar] img,img[data-avatar]')) upgradeAvatar(img);
});
async function readPhotoFile(url) {
  if (offlineOnly()) throw Error(tr(demoApiHelp));
  const options={credentials:'same-origin',referrerPolicy:'no-referrer'};
  try {
    const direct=await fetch(xPhotoSize(url) || url,{...options,...(profilePhoto(url)?{redirect:'error',signal:AbortSignal.timeout(6000)}:{signal:AbortSignal.timeout(24000)})});
    if (direct.ok && Number(direct.headers.get('Content-Length'))<=20_000_000) {
      const file=await direct.blob();
      if (file.size && file.size<=20_000_000 && /^image\/(?:png|jpe?g|webp)$/.test(file.type)) return file;
    } else await direct.body?.cancel();
  } catch { /* Some browsers cannot read cross-origin image pixels. */ }
  if (profilePhoto(url) || /^https:\/\/pbs\.twimg\.com\/media\/[\w-]+(?:\.(?:jpg|jpeg|png|webp))?$/.test(url)) {
    try {
      if (liveEdition() && profilePhoto(url)) throw Error();
      if (liveEdition()) return await trialService.largePhoto(url,options);
      const fallback=await fetch('/api/personal/photo',{...options,method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({url}),cache:'no-store',signal:AbortSignal.timeout(24000)});
      if (fallback.ok) return await fallback.blob();
    } catch { throw artworkConnectionError(); }
  }
  throw Error(tr('Could not save the image on this device.'));
}
async function saveFoundMenu(circle,result,current,reviews,retryMenu=false) {
  const source=postUrl(result.source);
  const newest=postUrl(circle.latestMenuSource || circle.menuSource || circle.menuAnalyzedPost);
  if (source && newest && BigInt(source.split('/').at(-1))<BigInt(newest.split('/').at(-1))) return tr('No newer menu found');
  const installed=!!localArtwork('menu',circle.id);
  const manual=installed && !circle.menuSource && !circle.menuArt;
  const url=result.menuArt?.url;
  if (!/^https:\/\/pbs\.twimg\.com\/media\/[\w-]+(?:\.(?:jpg|jpeg|png|webp))?$/.test(url)) return tr('No menu found for this event yet. Check again later.');
  const review=stageMenuRevision(circle,result,!!reviews || retryMenu);
  if (review) return review;
  if (installed && !manual && circle.menuArt?.url!==url) {
    const image=await openArtwork(await readPublicPhoto(artworkUrl(url)));
    let blob;
    try { blob=await image.menu(); } finally { image.close(); }
    if (!current()) return '';
    const files=new Map([['menu:'+circle.id,blob]]);
    for (const type of savedMenuTypes(circle.id)) files.set(type+':'+circle.id,null);
    if (!await saveArtworkBatch(files,current) || !current()) return '';
  }
  if (!manual) { circle.menuArt=result.menuArt; circle.menuSource=source; }
  if (source) circle.latestMenuSource=source;
  if (reviews) {
    const manual=manualItems(circle);
    const items=(result.items || []).filter(item=>cleanName(item.name) && artworkCrop(item.art) && xPhotoSize(item.art.url) &&
      !circle.products.some(p=>!p.privateHistory && artworkCrop(p.art) && productKey(p)===productKey(item)));
    if (items.length) {
      reviews.push({circle,manual,items,source,result});
      return tr('Identified {count} items',{count:items.length});
    }
    return tr(analysisMessages.get(result.analysisIssue) || 'No matching crops found. Your items were kept.');
  }
  if (result.items?.length) {
    const items=result.items.filter(item=>!circle.products.some(p=>sharedProduct(circle,p) && productKey(p)===productKey(item)));
    putProducts(circle,items,source,false);
    if (source) circle.menuAnalyzedPost=source;
  }
  if (result.unchanged) return tr('No newer menu found');
  const status=recordMenuAnalysis(circle,result);
  if (status) return status;
  if (result.items?.length) return tr('Identified {count} items',{count:result.items.length});
  return manual?tr('Local menu kept. The X post is available.'):tr('Found this event’s menu');
}
// A manual retry can overlap the automatic download on page load.
const pendingArtworkDownloads=new WeakMap();
async function cacheDiscoveryArtwork(circle,items,quiet=false) {
  let job=pendingArtworkDownloads.get(circle);
  if (!job) {
    job=downloadMissingArtwork(circle,items).finally(()=>pendingArtworkDownloads.delete(circle));
    pendingArtworkDownloads.set(circle,job);
  }
  const failed=await job;
  if (!quiet && failed) flash(tr('Some images could not be saved. Open Cover & menu to retry when online.'));
  return failed;
}
async function downloadMissingArtwork(circle,items,localOnly=false) {
  const assets=new Map(),pages=menuPages(circle);
  const queue=(type,key,art)=>{
    if ((!xPhotoSize(art?.url) && !(type==='circle' && profilePhoto(art?.url))) || localArtwork(type,key)) return;
    const page=type==='product' && pages.find(page=>page.url===art.url);
    const sheet=page && localArtworkBlob(page.type,circle.id);
    if (localOnly && !sheet) return;
    const input=sheet || artworkUrl(art.url);
    if (!assets.has(input)) assets.set(input,[]);
    assets.get(input).push({type,key,art});
  };
  queue('circle',circle.id,circle.personalCover || circle.cover);
  queue('menu',circle.id,menuReference(circle));
  for (const page of pages.slice(1)) queue(page.type,circle.id,page);
  for (const p of items) if (!p.privateHistory && artworkCrop(p.art)) queue('product',p.id,p.art);
  // Share a single decode and crop sequentially to bound mobile canvas memory.
  const results=await Promise.allSettled(Array.from(assets,async ([input,jobs])=>{
    const source=await openArtwork(input instanceof Blob?input:await readPublicPhoto(input));
    try {
      for (const {type,key,art} of jobs) {
        if (!local.circles.includes(circle)) return;
        const image=await (type.startsWith('menu')?source.menu():type==='product'?source.product(art.box):source.crop(art.box,1000,profilePhoto(art.url)?0.95:0.86));
        if (type.startsWith('menu_') && !menuPages(circle).some(p=>p.type===type)) continue;
        if (!localArtwork(type,key) && local.circles.includes(circle) && (type!=='product' || circle.products.some(p=>p.id===key && p.art===art))) await saveArtwork(type,key,image);
      }
    } finally { source.close(); }
  }));
  if (!local.circles.includes(circle)) return;
  if (assets.size && !localOnly) {
    if (dialog.open && currentModal.cid===circle.id) {
      const gallery=dialog.querySelector('[data-form=circle-media] .menu-pages');
      if (gallery) gallery.innerHTML=menuGallery(circle,currentModal.onlinePreview);
    }
    artworkRedrawPending=true;
    redrawSavedArtwork();
  }
  return results.some(r=>r.status==='rejected');
}
// @standard analysis
function analysisNote(result) {
  if (result.cached) return '<p class="form-note">'+tr('Used the cached public listing. No new analysis was needed.')+'</p>';
  const usage=result.usage;
  return usage ? '<p class="form-note">'+tr('Estimated analysis cost: US$')+Number(usage.estimatedUsd).toFixed(4)+' '+tr('· Input')+' '+usage.inputTokens+' '+tr('/ output')+' '+usage.outputTokens+' tokens</p>' : '';
}
// @endstandard
const locationChoices = selected => option('',tr('Select a meeting point'),selected)+SUPPORT_ZONES.map(([key,label])=>option(key,tr(label),selected)).join('');
const sourceLabels = {map:tr('Map report'),gps:tr('Estimate with GPS'),completed:tr('Recent shared stop completion'),route:tr('Estimated from shared route')};
function memberClue(candidate) {
  if (!candidate.clue) return tr('No recent location clue');
  const {zone,source,at} = candidate.clue;
  const age = at ? Math.max(0,Math.floor((Date.now()-at)/60000)) : null;
  const elapsed = age===null?'':age===0?(' '+tr('· Just now')):' · '+age+(' '+tr('min ago'));
  return zoneLabel(zone)+' · '+sourceLabels[source]+elapsed+(candidate.overlap?(' '+tr('· Routes may overlap')):'');
}
function targetFields(zone, selected) {
  const {candidates} = nearbyMembers(stateBoard(),reports(),ui.day,zone);
  const suggested = zone ? candidates.find(p=>p.clue && p.score<9 && p.member.activeDays.includes(ui.day) && p.member.tickets?.[ui.day]) : undefined;
  const target = selected ?? (suggested?.member.id || '');
  const choices = option('',tr('Anyone in the group can accept'),target)+candidates.map(({member})=>option(member.id,member.name+(member.id===suggested?.member.id?tr('(may be nearby)'):''),target)).join('');
  const clues = candidates.map(p=>'<div class="support-candidate"><strong>'+esc(p.member.name)+'</strong><span>'+esc(memberClue(p))+'</span></div>').join('');
  return select(tr('Invite'),'target',choices)+'<div class="support-candidates">'+clues+'</div>';
}
function requireSupportGroup() {
  if (token) return true;
  modal(tr('Urgent help'),('<p class="panel-text">'+tr('Join a group to request cash help or share your location.')+'</p><div class="dialog-actions">')+button(tr('Open group'),'support-team',{class:'primary'})+'</div>');
  return false;
}
function supportRequestForm() {
  if (!requireSupportGroup()) return;
  const estimate = nearbyMembers(stateBoard(),reports(),ui.day).meeting;
  const today=eventDays.find(day=>eventClock(EVENT,day).live);
  modal(tr('Request cash help'),form('support-create',
    (today && today!==ui.day?'<p class="form-note">'+esc(tr('Cash confirmed today counts toward {date}.',{date:dateLabel(today)}))+'</p>':'')+
    input(tr('Amount needed (JPY)'),'amount','','required type="number" min="1" max="9999999" inputmode="numeric"')+
    ('<div class="support-location-field"><label>'+tr('Meeting point')+'<select name="zone" required>')+locationChoices(estimate)+'</select></label>'+button(tr('Estimate with GPS'),'support-gps',{icon:'pin'})+'</div>'+
    ('<p class="form-note" id="gps-result" aria-live="polite">'+tr('Confirm the selected meeting point.')+'</p>')+
    input(tr('Meeting instructions (optional)'),'meeting','',('maxlength="100" placeholder="'+tr('Example: inside the East Hall 2 entrance')+'"'))+
    '<div id="support-targets">'+targetFields(estimate)+'</div>'+
    ('<p class="form-note">'+tr('Likely nearby members appear first. Cash is entered in settlement once both sides confirm.')+'</p>'), tr('Send request')),{supportId:id(),supportDay:ui.day});
}
function venueMap(selected) {
  const spot = key=>'<button type="button" class="venue-zone" data-action="support-zone" data-id="'+key+'" aria-pressed="'+(selected===key)+'">'+zoneLabel(key)+'</button>';
  const area = (name,zones)=>'<div class="venue-area venue-'+name+'">'+zones.map(spot).join('')+'</div>';
  return ('<div class="venue-map" role="group" aria-label="'+tr('Venue area map')+'">')+area('west',[venueId.west,venueId.west1,venueId.west2])+area('east',[venueId.east,venueId.east1,venueId.east2,venueId.east3,venueId.east7])+area('south',[venueId.south,venueId.south1,venueId.south2])+area('center',[venueId.center])+'</div>';
}
function reportForm() {
  if (!requireSupportGroup()) return;
  const last = reports().find(r=>r.memberId===me() && r.day===ui.day && r.at>Date.now()-20*60000);
  modal(tr('Report my location'),form('support-report',
    ('<p class="form-note">'+tr('Choose a location on the map or estimate your area with GPS. Your group can see the report for 20 minutes.')+'</p>')+
    venueMap(last?.zone)+('<div class="support-location-field"><label>'+tr('My location')+'<select name="zone" required>')+locationChoices(last?.zone)+'</select></label>'+button(tr('Estimate with GPS'),'support-gps',{icon:'pin'})+'</div>'+
    ('<p class="form-note" id="gps-result" aria-live="polite">'+tr('GPS coordinates stay on the device. The group receives only the area.')+'</p>')+
    '<div class="actions">'+(last?button(tr('Clear my report'),'support-clear'):'')+'<a class="btn link" href="'+editionMap(EVENT)+('" target="_blank" rel="noopener noreferrer">'+tr('Official venue map')+'</a></div>'),
    tr('Share with group')),{supportDay:ui.day,locationSource:last?.method || 'map'});
}
function chooseSupportZone(zone,source) {
  const select = dialog.querySelector('select[name="zone"]');
  if (!select) return;
  select.value=zone;
  currentModal.locationSource=source;
  for (const btn of dialog.querySelectorAll('[data-action="support-zone"]')) btn.setAttribute('aria-pressed',String(btn.dataset.id===zone));
  const estimates=dialog.querySelector('#support-targets');
  if (estimates) estimates.innerHTML=targetFields(zone,currentModal.targetEdited?estimates.querySelector('select').value:undefined);
  const note=dialog.querySelector('#gps-result');
  if (zone) note.textContent=(source==='gps'?tr('GPS estimate'):tr('Selected count'))+zoneLabel(zone)+tr('. Please check before sending.');
}
async function locateSupport() {
  const context=currentModal;
  const message=dialog.querySelector('#gps-result');
  if (!navigator.geolocation) { message.textContent=tr('Location is unavailable in this browser. Select an area manually.'); return; }
  message.textContent=tr('Estimating your area…');
  try {
    const coords=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(position=>resolve(position.coords),reject,{enableHighAccuracy:true,timeout:8000,maximumAge:30000}));
    if (currentModal!==context) return;
    const zone=gpsZone(coords);
    if (zone) chooseSupportZone(zone,'gps');
    else message.textContent=tr('You are outside the venue or near a boundary. Select an area manually.');
  } catch {
    if (currentModal===context) message.textContent=tr('Could not determine your location. Select an area manually.');
  }
}
async function teamMutation(endpoint,data) {
  const needsFresh=endpoint==='settlement' || endpoint==='purchase-task' || endpoint==='day-coordination';
  if (teamMutationBusy) throw Error(tr('The previous group action is still syncing.'));
  if (!navigator.onLine) throw Error(tr(endpoint==='purchase-task'?'Connect to the internet to update purchase assignments.':endpoint==='settlement'?'Connect to the internet to confirm payments.':endpoint==='day-coordination'?'Meetups and shared queue reports need an internet connection.':'Cash help requires a connection.'));
  const active=token;
  teamMutationBusy=true;
  try {
    if (syncPromise) await syncPromise.catch(()=>{});
    if (needsFresh && needsSync()) {
      await sync();
      if (needsSync()) throw Error(tr(endpoint==='purchase-task'?'Sync purchases before changing assignments.':endpoint==='day-coordination'?'Sync the group’s circle data first.':'Sync group purchase records before recording payment.'));
    }
    const next=await request(endpoint,data,{using:active});
    if (active===token) { applySnapshot(next); lastRefresh=Date.now(); }
  } catch (error) {
    teamMutationBusy=false;
    if (error.code===409 && active===token) await refresh();
    throw error;
  } finally { teamMutationBusy=false; }
}
const supportMutation=data=>teamMutation('support',data);
function findTask(key,day,board=stateBoard(day)) {
  for (const circle of board.groups.filter(c=>c.shared)) {
    const product=circle.products.find(p=>purchaseTaskKey(circle,p)===key);
    if (product) return {circle,product,board};
  }
  return {board};
}
function handoverNotice(task,board=stateBoard(task.day)) {
  const {circle,product}=findTask(task.key,task.day,board);
  if (!product) return;
  if (task.taken) {
    const {to,lines}=task.taken;
    return {title:tr('{name} took over from you',{name:person(board.people,to)}),
      place:dateLabel(task.day)+' · '+circle.name,item:product.name+' × '+lines.reduce((sum,l)=>sum+l.qty,0),
      members:lines.map(l=>person(board.people,l.lineId.split(':')[0])+' × '+l.qty).join(' · ')};
  }
  const lines=handoverLines(product);
  let title;
  if (task.requester) {
    if (!lines.length) return;
    title=task.target===me()?tr('{name} wants to take over',{name:person(board.people,task.requester)}):
      tr('Awaiting approval from {name}',{name:person(board.people,task.target)});
  } else {
    const result={accept:'Handover approved. Your route has been updated.',decline:'Handover request declined.',cancel:'Handover request withdrawn.'}[task.outcome];
    if (!result) return;
    title=tr(result);
  }
  return {title,place:dateLabel(task.day)+' · '+circle.name,
    item:product.name+(lines.length?' × '+lines.reduce((sum,l)=>sum+l.qty,0):''),
    members:lines.map(l=>person(board.people,l.owner)+' × '+l.qty).join(' · ')};
}
function refreshHandoverNotices() {
  const panel=dialog.querySelector('[data-handover-notices]');
  if (!panel) return;
  const boards=new Map();
  const tasks=teamTasks().filter(t=>t.requester?t.target===me() || t.requester===me():t.notify===me() && t.outcome!=='take').concat(takeoverAlerts())
    .sort((a,b)=>Number(b.target===me())-Number(a.target===me()) || Number(!!b.requester)-Number(!!a.requester) || b.updatedAt-a.updatedAt);
  const cards=tasks.map(task=>{
    if (!boards.has(task.day)) boards.set(task.day,stateBoard(task.day));
    const detail=handoverNotice(task,boards.get(task.day));
    if (!detail) return '';
    return '<button type="button" class="handover-notice'+(task.target===me()?' incoming':'')+'" data-action="handover-open" data-id="'+esc(task.key)+'"'+dayAttribute(task.day)+'>'+
      '<span><b>'+esc(detail.title)+'</b><small>'+esc(detail.place)+'</small><strong>'+esc(detail.item)+'</strong>'+
      (detail.members?'<small>'+esc(detail.members)+'</small>':'')+'</span>'+icon('chevron')+'</button>';
  }).join('');
  const html=cards?'<h3 class="subheading">'+tr('Purchase handovers')+'</h3>'+cards:'';
  const next=panel.cloneNode(false);
  next.innerHTML=html;
  if (!panel.isEqualNode(next)) panel.replaceChildren(...next.childNodes);
}
function openHandover(key,day) {
  if (!eventDays.includes(day)) return;
  if (dialog.open) return requestDialogClose(()=>{dialog.close();openHandover(key,day);});
  toast.hidden=true;
  pendingAssignmentsFor='';
  ui.day=day; ui.tab='team'; ui.mapHall=''; ui.mapPin=null; ui.mapFocus=null;
  persist(); render();
  requestAnimationFrame(()=>{
    if (ui.tab!=='team' || ui.day!==day) return;
    focusHandover(key,true);
  });
}
function focusHandover(key,scroll) {
  const row=[...root.querySelectorAll('#team-tasks [data-team-product]')].find(el=>el.dataset.teamProduct===key);
  if (!row) {
    if (scroll) {
      root.querySelector('#team-tasks')?.scrollIntoView({block:'start'});
      flash(tr('The purchase assignment changed. Check the latest details.'));
    }
    return;
  }
  const target=row.querySelector('.handover-detail') || row;
  target.focus({preventScroll:true});
  if (!scroll) return;
  target.scrollIntoView({block:'center'});
  // On mobile the previous view's scroll can settle after the first paint.
  requestAnimationFrame(()=>{
    const active=document.activeElement;
    if (active?.closest('[data-team-product]')?.dataset.teamProduct!==key) return;
    const rect=active.getBoundingClientRect();
    if (rect.bottom<80 || rect.top>innerHeight-80) active.scrollIntoView({block:'center'});
  });
}
function openTaskAlert(day,at) {
  if (!at) return act('task-day',day);
  const matches=teamTasks().filter(t=>t.outcome!=='take').concat(takeoverAlerts()).filter(t=>t.day===day && t.updatedAt===at && (t.target===me() || t.notify===me()));
  if (matches.length===1) return openHandover(matches[0].key,day);
  if (!dialog.open) return act('notices');
}
function restoreTaskStop({key,day}) {
  if (!local.visited[day]?.length && !local.routeOrder?.[day]?.later?.length) return;
  const {circle}=findTask(key,day);
  if (circle) {
    local.visited[day]=(local.visited[day] || []).filter(stop=>stop!==circle.key);
    const order=local.routeOrder?.[day];
    if (order?.later) order.later=order.later.filter(entry=>entry.key!==circle.key);
  }
}
function purchaseTaskForm(action,key,day) {
  const {circle,product,board}=findTask(key,day);
  const task=teamTasks().find(task=>task.day===day && task.key===key);
  const label=tr({claim:'Claim purchase',take:'Take over purchase',accept:'Approve handover',decline:'Decline',cancel:'Withdraw request',release:'Release assignment'}[action]);
  const note=tr({
    claim:'Choose how many to buy for each member. These quantities go on your route and are filled in first when recording purchases.',
    take:'Selected copies move to your route immediately. The previous buyer will be notified.',
    accept:'Only the copies shown above will move. Past purchases and costs stay unchanged.',
    decline:'Declining keeps the current assignment.',
    cancel:'Withdrawing keeps the current assignment.',
    release:'Releasing returns the remaining quantity to group assignment.'
  }[action]);
  if (!product) throw Error(tr('The buyer for this item has changed.'));
  const remaining=purchaseTotals(product.lines).remaining;
  const claim=action==='claim',ask=action==='take',picking=claim || ask;
  const pending=pendingAssignments(product);
  const others=new Map();
  if (ask) for (const l of pending) if (l.buyer && l.buyer!==me()) others.set(l.buyer,(others.get(l.buyer)||0)+l.qty);
  if (ask && !others.size) throw Error(tr('The buyer for this item has changed.'));
  const detail='<p class="panel-text">'+esc(dateLabel(day)+' · '+circle.name+' · '+product.name)+'</p>'+
    (ask?select(tr('Current buyer'),'target',[...others].map(([id,n])=>option(id,person(board.people,id)+' × '+n,'')).join('')):'')+
    '<div class="claim-head"><strong>'+tr('Group total')+' · '+tr('To buy')+' × '+remaining+'</strong>'+
    (picking?'<button type="button" class="mini-btn" data-claim-toggle></button>':'')+'</div>'+
    (picking?'':task?.requester?handoverRows(product,board.people):teamDemand(product,board.people))+
    stockInfo(product,remaining);
  const picker=picking?'<div class="allocation-list claim-list"></div><output class="claim-count" aria-live="polite"></output>':'';
  const context={purchaseTask:{action,key,day,revision:task?.revision || 0,buyer:product.buyer || ''}};
  modal(label,form('purchase-task',detail+picker+'<p class="form-note">'+note+'</p>',label),context);
  if (!picking) return;
  const node=dialog.querySelector('[data-form="purchase-task"]');
  const toggle=node.querySelector('[data-claim-toggle]');
  const target=node.elements.namedItem('target');
  let quantities=[];
  const refresh=()=>{
    const total=quantities.reduce((sum,f)=>sum+Number(f.value),0);
    node.querySelector('output').textContent=tr(ask?'Taking over × {count}':'I will buy × {count}',{count:total});
    node.querySelector('[type="submit"]').disabled=!total || quantities.some(f=>f.selectedIndex<0);
    toggle.textContent=tr(total?'Clear quantities':ask?'Take all':'Claim all');
  };
  const populate=()=>{
    const available=pending.filter(l=>ask?l.buyer===target.value:!product.routeLines || !l.buyer);
    context.claimIds=available.map(l=>l.id);
    node.querySelector('.claim-list').innerHTML=
      '<div class="claim-columns"><span>'+tr(ask?'Member · Assigned':'Member · Unclaimed')+'</span><span>'+
      tr(ask?'Take over':'I will buy')+'</span></div>'+available.map(l=>{
        const name=person(board.people,l.owner)+(l.owner===me()?' ('+tr('You')+')':'');
        const initial=claim || (available.length===1 && l.qty===1)?l.qty:0;
        return select(esc(name)+' × '+l.qty,'claim-'+l.id,
          Array.from({length:l.qty+1},(_,qty)=>option(qty,qty,initial)).join(''));
      }).join('');
    quantities=[...node.querySelectorAll('.claim-list select')];
    refresh();
  };
  toggle.onclick=()=>{
    const clear=quantities.some(f=>Number(f.value)>0);
    for (const f of quantities) f.selectedIndex=clear?0:f.options.length-1;
    refresh();
  };
  node.addEventListener('change',event=>event.target===target?populate():refresh());
  populate();
}
function settlementForm(action,target) {
  const active=activeMembers();
  const nameFor=(member,fallback)=>active.find(p=>p.id===member)?.name || fallback || tr('Member');
  const pair=action==='send'?settlement(booksForEvent(),paymentRecords(),me())
    .find(p=>p.status==='due' && p.from===me() && p.to===target):null;
  const payment=action==='send'?pair && {...pair,id:id()}:paymentRecords().find(p=>p.id===target && p.status==='pending');
  if (!token || !payment || (action==='confirm' && payment.to!==me())) return;
  const label=tr({send:'Mark as paid',confirm:'Confirm receipt',cancel:'Cancel payment record'}[action]);
  const note=tr({
    send:'Record this after you pay. The balance updates when the recipient confirms receipt.',
    confirm:'Check the amount you received. Confirming updates both members’ balances.',
    cancel:'Cancelling removes this payment record from the pending list.'
  }[action]);
  const route=esc(nameFor(payment.from,payment.fromName)+' → '+nameFor(payment.to,payment.toName));
  modal(label,form('settlement','<div class="payment"><strong>'+route+'</strong><span class="amount">'+yen(payment.amount)+'</span></div>'+
    '<p class="form-note">'+note+'</p>',label),{settlement:{id:payment.id,action,to:payment.to,amount:payment.amount}});
}

function markStopComplete(key,day) {
  const group=stateBoard(day).groups.find(c=>c.key===key);
  if (!group) return;
  const circleId=group.variants.find(v=>v.owner===me())?.circle.id || group.variants[0].circle.id;
  const teamId=group.shared && token ? snapshot?.team?.id : null;
  local.completed=[{circleId,at:Date.now(),...(teamId?{teamId}:{})},...(local.completed || []).filter(entry=>entry.circleId!==circleId || (entry.teamId || null)!==(teamId || null))].slice(0,60);
  (local.currentSpot ||= {})[day]={at:Date.now(),hall:group.hall,booth:group.booth};
  if (!modify(!!teamId)) return;
  flash(teamId?tr('Stop completed. The group route clue was updated.'):tr('Stop completed.'));
}
function circleAccount(value) {
  const input=norm(value);
  if (!/^@?[a-z0-9_]{1,15}$/i.test(input) &&
      !/^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/@?[a-z0-9_]{1,15}(?:\/status\/\d+)?\/?(?:[?#]\S*)?$/i.test(input)) return '';
  return handle(input);
}
function requestButton(circle) {
  if (!circle?.shared || !hasPlanningGroup()) return '';
  const qty=pendingRequests(circle).reduce((sum,p)=>sum+p.qty-(p.bought || 0),0);
  return qty?mini(tr('Share selected items')+' × '+qty,'share-requests',circle.id):'';
}
function requestChoices(circle,choices=new Map(),only) {
  const products=pendingRequests(circle).filter(p=>!only || p.id===only);
  if (!products.length) return '';
  return '<div class="request-choices"><p class="form-note">'+esc(tr('Group members can see the shared circle cover and selected item images. Notes and full menus stay private.'))+'</p>'+
    products.map(p=>{
      const checked=choices.get(p.id) ?? !p.keepPrivate;
      return '<label class="check"><input type="checkbox" name="request-item" value="'+esc(p.id)+'"'+(checked?' checked':'')+'>'+
        '<span>'+esc(p.name)+'</span><strong>× '+(p.qty-(p.bought || 0))+'</strong></label>';
    }).join('')+'</div>';
}
function refreshShareOptions(circle) {
  const panel=dialog.querySelector('[data-share-options]');
  if (!panel) return;
  const choices=currentModal.requestChecks ??= new Map();
  for (const n of panel.querySelectorAll('input')) choices.set(n.value,n.checked);
  panel.innerHTML=requestChoices(circle,choices);
  panel.hidden=!dialog.querySelector('[name=shared]').checked;
}
function reviewRequests(circle,only) {
  if (!circle || (!circle.shared && !only) || placementPending(circle) || !hasPlanningGroup()) return;
  const choices=requestChoices(circle,new Map(),only);
  if (!choices) return;
  const notice=circle.shared?'':'<p class="form-note">'+esc(tr('Sharing this request will also share this circle’s details with the group.'))+'</p>';
  modal(circle.name+' · '+tr('Share selected items'),form('share-requests',notice+choices,tr('Share selected items')),{cid:circle.id,only});
}
// Only track the edit form itself. Quantity controls outside it save immediately.
// Search and paste forms have no save action: never turn a close into a lookup.
const previewDrafts=new Set(['x-import','try-paste','public-cover','catalog']);
const draftTypes=new Set(['menu-revision','convert-review','circle','product','circle-media','product-conflict','x-confirm','x-cover-confirm',
  'x-discover-confirm','catalog-confirm','gallery-memo','try-save','menu-review','outing-edit',...previewDrafts]);
const initialDrafts=new WeakMap();
function formDraft(node) {
  const fields=new FormData(node);
  if (node.dataset.form==='circle' && !fields.has('shared')) fields.delete('request-item');
  return JSON.stringify([...fields]);
}
function editedForm() {
  if (!dialog.open) return;
  return [...dialog.querySelectorAll('form[data-form]')].find(node=>initialDrafts.has(node) && (
    node.dataset.form==='product-conflict' || // carries an unsaved product from the previous step
    [...node.querySelectorAll('input[type=file]')].some(file=>file.files.length) ||
    formDraft(node)!==initialDrafts.get(node)));
}
function requestDialogClose(discard=()=>dialog.close()) {
  if (document.querySelector('#circle-confirm') ||
      [...workingForms].some(node=>dialog.contains(node) && initialDrafts.has(node))) return;
  const node=editedForm();
  if (!node) return discard();
  const circle=node.dataset.form==='circle';
  const preview=previewDrafts.has(node.dataset.form);
  const title=preview?'Discard this draft?':circle?'Save changes to this circle?':'Save these changes?';
  const save=circle?tr('Save'):node.querySelector('button[type=submit]').textContent;
  // Keep the actual form mounted so files, sharing choices and scroll survive.
  const prompt=document.createElement('dialog');
  prompt.id='circle-confirm';
  prompt.setAttribute('aria-labelledby','circle-confirm-title');
  prompt.innerHTML='<form method="dialog">'+
    '<h2 id="circle-confirm-title">'+esc(tr(title))+'</h2>'+
    (preview?'':'<button class="btn primary" value="save">'+esc(save)+'</button>')+
    '<button class="btn danger" value="discard">'+esc(tr('Close without saving'))+'</button>'+
    '<button class="btn link" value="edit" autofocus>'+esc(tr('Continue editing'))+'</button></form>';
  document.body.append(prompt);
  const dismiss=()=>prompt.close();
  dialog.addEventListener('close',dismiss);
  prompt.addEventListener('click',event=>{ if (event.target===prompt) dismiss(); });
  prompt.addEventListener('close',()=>{
    dialog.removeEventListener('close',dismiss);
    prompt.remove();
    if (!dialog.open || !dialog.contains(node)) return;
    if (prompt.returnValue==='save') node.requestSubmit();
    if (prompt.returnValue==='discard') discard();
  },{once:true});
  prompt.showModal();
}
function circleForm(c) {
  const locked = !!c && c.products.some(p=>p.bought || local.claims[me()+':'+p.id]?.qty);
  const board=stateBoard(c?.day || ui.day);
  const group=board.groups.find(g=>g.shared && g.variants.some(v=>v.circle.id===c?.id));
  const products = c ? ('<div class="product-list"><h3 class="subheading">'+tr('Items and my requests')+'</h3>')+(c.products.length?planProducts(c,c.products,group,{edit:true}):('<p class="panel-text">'+tr('No items imported yet.')+'</p>'))+'<div class="actions">'+button(tr('Add item'),'product',{id:'new',icon:'plus'})+button(tr(localDemo && !(liveEdition() && trialService.real(c))?'Paste an item list':'Import from X or add an item'),'x-import',{icon:'x'})+'</div></div>':'';
  const detailsActions=c?'<div class="actions">'+button(tr(mediaLabel),'circle-media',{id:c.id})+revisionButton(c)+convertButton(c)+outings.circleButton(c.id,c.day)+
    (providerAvailable('x') && viewer.paid!==false && !c.shared && (!liveEdition() || trialService.real(c)) && needsPersonalPlacement(c)?button(tr('Look up this booth'),'personal-booth',{id:c.id,icon:'x'}):'')+'</div>'+boothLookupNote(c):'';
  modal(c?.name || tr('Add circle'),form('circle',
    detailsActions+'<div class="artwork-editor">'+cover(c && group && !c.cover?{...c,cover:group.cover,preview:group.preview}:c,true)+'<div class="grow">'+officialCatalogLink(c)+(c?.shared && token && viewer.paid!==false?button(tr('Import a public X cover'),'public-cover',{icon:'x'}):'')+(placementSource(c?.boothSource,c?.x)?'<a class="artwork-source" href="'+esc(placementSource(c.boothSource,c.x))+'" target="_blank" rel="noopener noreferrer">'+tr(postUrl(c.boothSource)?'View the X booth announcement':'View X profile')+' ↗</a>':'')+(c?.coverSource?'<a class="artwork-source" href="'+esc(c.coverSource)+'" target="_blank" rel="noopener noreferrer">'+tr('Original post ↗')+'</a>':'')+imageFile(tr(hasPlanningGroup()?'Circle cover':'Circle cover · On this device'),'cover')+(localArtwork('circle',c?.id)?check(tr('Remove cover'),'remove-cover'):'')+'</div></div>'+
    '<div class="fields circle-names">'+input(tr('Circle name'),'name',c?.name,'required maxlength="160"')+
    input(tr('Lead creator (pen name)'),'artist',c && circleArtist(c),'maxlength="160"')+'</div>'+
    (c?.reviewBooth?'<p class="form-note">'+esc(tr(priorBoothNote))+'</p>':'')+
    '<div class="fields triple">'+select(tr('Date'),'day',option(0,tr('Date unconfirmed'),c?.day??ui.day)+DAYS.map((d,i)=>option(i+1,d,c?.day??ui.day)).join(''))+
    select(tr('Hall'),'hall',hallOptions(c?.hall))+input(tr('Booth number'),'booth',c?.booth,'placeholder="ア-14a" maxlength="16"')+'</div>'+
    '<div class="fields circle-account-row"><div class="circle-account"><div><label for="circle-x">'+tr('Circle\'s X account')+'</label>'+
    '<a hidden target="_blank" rel="noopener noreferrer">'+tr('Open X')+'</a></div>'+
    '<input id="circle-x" name="x" value="'+esc(c?.x?'@'+c.x:'')+'" placeholder="'+esc(tr('@handle or profile URL'))+'" autocapitalize="none" spellcheck="false" maxlength="110"></div>'+
    select(tr('Visit priority'),'priority',priorityOptions(circlePriority(c?.priority)))+'</div>'+
    (hasPlanningGroup()?'<small class="form-note">'+esc(tr('Shared covers and item previews are saved for the group.'))+'</small>'+check(tr(c && !c.shared?'Share this circle and its requests with the group':'Share this circle’s details with the group'),'shared',c?.shared)+
      (c && !c.shared?'<div data-share-options hidden></div>':''):'')+
    (board.people.length>1?select(tr('Buyer (when shared)'),'assignee',option('',tr('Assign automatically'),c?.assignee)+board.people.map(p=>option(p.id,p.name,c?.assignee)).join('')):'')+
    input(tr('Official catalog URL · On this device'),'catalog',catalogPage(c?.catalog),'type="url" placeholder="https://webcatalog.circle.ms/…" maxlength="250"')+
    textArea(tr('Private notes'),'memo',c?.memo,'rows="1" maxlength="1000"')+
    ('<p class="form-note">'+tr('Imports and new circles are private by default. Unsharing stops future access; members can retain copies they already saved.')+'</p>'),
  c?tr('Save circle'):tr('Add circle'))+products+(c?'<div class="dialog-actions">'+(locateBooth(c,EVENT)?button(tr('View booth map'),'map-circle',{id:c.id,day:c.day,icon:'pin'}):'')+(locked?'':button(tr('Delete circle'),'circle-delete',{id:c.id,class:'danger'}))+'</div>':''),{cid:c?.id});
  const account=dialog.querySelector('#circle-x');
  const profile=dialog.querySelector('.circle-account a');
  const updateProfile=()=>{
    const x=circleAccount(account.value);
    profile.hidden=!x;
    if (x) profile.href='https://x.com/'+x;
    else profile.removeAttribute('href');
  };
  account.addEventListener('input',updateProfile);
  updateProfile();
}
function peerCircle(group) {
  const identity=teamIdentity(group);
  const pending=pendingTeamItems(group);
  modal(identity.title,teamCover(group,true)+identity.meta+'<p class="panel-text">'+esc([DAYS[group.day-1],group.hall?zoneLabel(group.hall):'',group.booth].filter(Boolean).join(' · '))+' · '+pill(tr('Shared'),'blue')+'</p>'+
    group.products.map(p=>'<div class="payment">'+teamProductThumb(group,p)+'<div class="grow"><strong>'+esc(p.name)+'</strong><p>'+[p.kind==='set'?tr('Set'):tr('Single'),p.price==null?tr('Unconfirmed price'):yen(p.price)].join(' · ')+'</p>'+(ui.tab==='team' && !pending.has(p.key)?groupQuantity(group,p):'')+'</div>'+stockBadge(p,true)+'</div>').join('')+
    '<div class="dialog-actions">'+outings.circleButton(group.variants[0].circle.id,group.day)+button(tr('Add to my shopping list'),'follow',{id:group.variants[0].circle.id,day:group.day,class:'primary'})+'</div>');
}
function productForm(c,p) {
  modal(p?.name || tr('Add item'),form('product','<div class="artwork-editor">'+(p?productArtwork(p,p.id,sharedProduct(c,p),true,true):'')+'<div class="grow">'+imageFile(tr(hasPlanningGroup()?'Item image':'Add or replace item image · On this device'),'product-art')+(localArtwork('product',p?.id)?check(tr('Remove local image'),'remove-product-art'):'')+'</div></div>'+input(tr('Item name'),'name',p?.name,'required maxlength="160"')+
    '<div class="fields">'+input(tr('Budgeted unit price (JPY)'),'price',p?.price??'','type="number" min="0" max="9999999" inputmode="numeric"')+input(tr('Desired quantity'),'qty',p?.qty??1,'required type="number" min="0" max="99" inputmode="numeric"')+'</div>'+
    '<div class="fields">'+select(tr('Type'),'kind',option('single',tr('Single'),p?.kind)+option('set',tr('Set'),p?.kind))+select(tr('Stock status'),'stock',Object.entries(stockLabels).map(([key,value])=>option(key,value,p?.stock)).join(''))+'</div>'+
    input(tr('Limit per person (optional)'),'limit',p?.limit ?? '','type="number" min="1" max="99" inputmode="numeric"')+
    input(tr('X post URL'),'source',p?.source,('placeholder="'+tr('Optional field')+'" maxlength="200"'))+
    textArea(tr('Item note · This device only'),'memo',p?.memo,'maxlength="500"')+
    (p?.privateHistory?'':check(tr('Add this item to the group (shares circle details)'),'product-shared',p && sharedProduct(c,p)))+
    '<p class="form-note">'+tr(hasPlanningGroup()?'Shared covers and item previews are saved for the group.':'Private purchase records and locations stay on this device.')+'</p>',p?tr('Save item'):tr('Add item'))+
    '<div class="dialog-actions">'+button(tr('Back to circle'),'circle-open',{id:c.id})+(p && !p.bought && !local.claims[me()+':'+p.id]?.qty?button(tr('Delete item'),'product-delete',{id:p.id,class:'danger'}):'')+'</div>',{cid:c.id,pid:p?.id});
}
function publicCoverForm(c) {
  modal(tr('Import a public X cover'),form('public-cover',
    '<p class="form-note">'+tr('Paste a public image post by the creator. The group sees that public image.')+'</p>'+
    input(tr('X post URL'),'source',c.coverSource,'maxlength="240" placeholder="'+tr('Leave blank to find a cached cover for this edition')+'"'),tr('Import a public X cover')),
    {cid:c.id});
}
function productConflictForm(circle,draft,candidate) {
  const displayPrice=value=>value==null?tr('Price to confirm'):yen(value);
  modal(tr('Review item before sharing'),form('product-conflict',
    '<p class="form-note">'+tr('The public listing differs from your saved item. Your local details are selected by default.')+'</p>'+
    '<div class="payment"><strong>'+tr('Local')+'</strong><span>'+displayPrice(draft.values.price)+'</span></div>'+
    '<div class="payment">'+productArtwork(candidate,'',true)+'<strong>'+tr('Public listing')+'</strong><span>'+displayPrice(candidate.price)+'</span></div>'+
    (candidate.price!=null && candidate.price!==draft.values.price?check(tr('Use the public price'),'use-price',false):'')+
    (candidate.art?check(tr('Use the public image for sharing'),'use-art',false):''),
    tr('Confirm and share'))+'<div class="dialog-actions">'+button(tr('Back to circle'),'circle-open',{id:circle.id})+'</div>',
    {cid:circle.id,draft,candidate});
}
async function findPublicProduct(circle,values) {
  const match=product=>productKey(product)===productKey(values);
  if (values.source && token && navigator.onLine) {
    try {
      const found=(await request('public-catalog/lookup',{source:values.source})).items.find(match);
      if (found) return found;
    } catch { /* The device can still publish its own draft when the cache is unavailable. */ }
  }
  return activeMembers().filter(member=>member.id!==me()).flatMap(member=>member.circles)
    .filter(candidate=>candidate.shared && sameCircle(candidate,circle))
    .flatMap(candidate=>candidate.products.filter(product=>sharedProduct(candidate,product))).find(match);
}
async function storeProduct(circle,draft,candidate={}) {
  const {pid,image,values}=draft;
  const previous=circle.products.find(product=>product.id===pid);
  const product=previous || {id:id(),bought:0,paid:null};
  const wasShared=!!previous && sharedProduct(circle,product);
  const key=me()+':'+product.id;
  await saveArtwork('product',product.id,image);
  if (image!==undefined) product.previewChange=image?'replace':'remove';
  if (previous && wasShared && !values.shared) {
    const claim=local.claims[key];
    if (claim?.qty) storePrivateReceipt(product,packReceiptLots(receiptLots(claim)));
    delete local.claims[key];
    delete local.checks[key];
    for (const entry of local.completed || []) if (entry.circleId===circle.id) delete entry.teamId;
  }
  if (!wasShared && values.shared) splitPrivateReceipt(circle,product,values);
  if (values.shared) delete product.keepPrivate;
  else if (wasShared || circle.shared) product.keepPrivate=true;
  if (riskStock(values.stock) && (product.stock!==values.stock || product.limit!==values.limit)) {
    local.notices.unshift({id:id(),title:circle.name,item:values.name,at:Date.now(),source:values.source,day:circle.day,circleId:circle.id});
  }
  if (product.stock!==values.stock || product.limit!==values.limit || (!wasShared && values.shared)) product.stockAt=Date.now();
  Object.assign(product,values,candidate);
  if (!previous) circle.products.push(product);
  if (product.shared && !circle.shared) {
    for (const other of circle.products) if (other!==product && other.shared===undefined) other.shared=false;
    circle.shared=true;
  }
  const saved=modify(wasShared || product.shared);
  circleForm(circle);
  if (saved) flash(tr('Item saved.'));
}
function importForm() {
  modal(tr('Import Web Catalog favorites'),form('catalog',
    '<p class="form-note">'+tr('Download your favorites CSV from Web Catalog with a Gold account. Follow the Japanese menu below for your event, then choose the downloaded file here to preview it. You can also paste a table or enter one circle per line. The browser reads the file locally.')+'</p>'+
    '<p lang="ja">お気に入り → お気に入りデータ → Webカタログで作成したお気に入りを書き出す</p>'+
    '<p><a href="https://docs.circle.ms/webcatalog/ctn/reader/012_02.html" target="_blank" rel="noreferrer">Circle.ms · CSV ↗</a></p>'+
    input(tr('Choose a CSV / TSV file'),'file','','type="file" accept=".csv,.tsv,.txt,text/csv"')+
    textArea(tr('Or paste your favorites'),'text','','placeholder="2日目 東2 ア-14a Example Circle" maxlength="300000"'), tr('Preview import')));
}
function xForm(c) {
  const trial=liveEdition() && trialService.real(c);
  const online = trial || c.shared && !!token && can.sync && viewer.paid!==false;
  modal(tr(localDemo && !trial?'Paste an item list':'Import from X or add an item'),form('x-import',
    '<p class="form-note">'+(online?tr('Analyze the post, images, or selected items. Review the result before adding.'):tr('For an on-device import, enter one item per line. You can include prices in yen.'))+'</p>'+
    (localDemo && !trial?'':input(tr('X post URL'),'source','','placeholder="https://x.com/…/status/…" maxlength="240"'))+
    textArea(tr('Post text or item description'),'description','','placeholder="新刊セット 3,500円" maxlength="5000"')+
    (trial?trialService.itemOptions(c):online?select(tr('Import method'),'method',option('ai',tr('Reuse a public result or analyze the menu'),'ai')+(c.x&&providerAvailable('x')&&EVENT!=='C108'?option('account',tr('Find @')+c.x+(' '+tr('\'s recent お品書き'))): '')+option('local',tr('Import one item per line on this device'))):'')+
    '<p class="form-note">'+(trial?tr('Trial items'):!c.shared?tr('The name, link, and description of a private circle stay on this device.'):!token?tr('Join a group and share the circle to use X and AI imports.'):viewer.paid===false?tr('Live X and AI access is not enabled for this beta account.'):!providerAvailable('ai')?tr(providerCopy.setup):!providerAvailable('x')?tr('Reading a post and its images from a link requires the X API. You can also paste the text.'):'')+'</p>', tr('Preview items'))+
    '<div class="dialog-actions">'+button(tr('Back to circle'),'circle-open',{id:c.id})+'</div>',{cid:c.id});
}
function monitorForm() {
  if (editionEnded(EVENT)) {
    modal(tr('X sync and notifications'),('<p class="panel-text">'+tr('This event has ended. Paste an original X post in a shared circle to import its お品書き and item images.')+'</p>'));
    return;
  }
  modal(tr('X sync and notifications'),('<p class="panel-text">'+tr(liveEdition()?'Trial watch':'Event mode checks shared circles with X accounts periodically. Limits, low stock, sellouts and restocks update the shopping list and route.')+'</p>')+
    (viewer.paid===false?'<p>'+esc(tr('Live X and AI access is not enabled for this beta account.'))+'</p>':'<div class="payment"><span>X API</span>'+pill(providerAvailable('x')?tr('Connected'):tr('Not configured'),providerAvailable('x')?'green':'gray')+'</div><div class="payment"><span>'+tr('Menu analysis')+'</span>'+pill(providerAvailable('ai')?tr('Connected'):tr('Not configured'),providerAvailable('ai')?'green':'gray')+'</div>') +
    ('<div class="payment"><span>'+tr('Monitoring on this device')+'</span>')+pill(ui.monitor?tr('On'):tr('Off'),ui.monitor?'green':'gray')+'</div>'+
    ('<p class="form-note">'+tr('In-app alerts are always available. Device alerts require browser permission. On iOS they depend on Home Screen installation and browser support.')+'</p>')+
    '<div class="dialog-actions">'+button(tr('Allow device notifications'),'allow-notification')+button(ui.monitor?tr('Stop automatic checks'):tr('Start automatic checks'),'toggle-monitor',{class:'primary'})+button(tr('Check now'),'poll-now')+'</div>');
}
function myReceipt(line) { return line.receipts.find(receipt=>receipt.buyer===me()); }
function maxRecorded(line) {
  const receipt=myReceipt(line);
  const mine=receipt?.rawQty ?? receipt?.qty ?? 0;
  return mine+myOutstanding(line);
}
function myOutstanding(line) {
  if (line.parts) return line.parts.reduce((n,part)=>n+((part.buyer || part.selfBuyer)===me()?part.qty:0),0);
  return line.buyer===me()?line.qty-line.bought:0;
}
function purchaseEntry(count,lot,fullPrice,suffix='',shared=true) {
  const partial=!!lot.partialSet;
  return '<div class="purchase-entry"><div class="fields">'+count+
    input(tr('Actual unit price (JPY)'),'paid'+suffix,lot.paid??'','type="number" inputmode="numeric" min="0" max="9999999"')+'</div>'+
    (shared || partial?'<div class="partial-set" data-full-price="'+esc(fullPrice??'')+'">'+
      check(tr('Partial set'),'partialSet'+suffix,partial)+
      '<div class="actual-items"'+(partial?'':' hidden')+'>'+
        input(tr(shared?'Items purchased (visible to the group)':'Items purchased'),'actualItems'+suffix,lot.actualItems || '',
          'maxlength="160" placeholder="'+esc(tr('For example, just the new book'))+'"')+
      '</div></div>':'')+'</div>';
}
function bindPurchaseEntries(recorded=0) {
  for (const section of dialog.querySelectorAll('.partial-set')) {
    const toggle=section.querySelector('[type=checkbox]');
    const [count,paid]=section.closest('.purchase-entry').querySelectorAll('[type=number]');
    const notes=section.querySelector('.actual-items');
    let full=toggle.checked?section.dataset.fullPrice:paid.value;
    let partial=toggle.checked?paid.value:'';
    const validate=()=>{ paid.required=toggle.checked && Number(count.value)>recorded; };
    toggle.addEventListener('change',()=>{
      // Never charge the displayed full-set price for a substitute by default.
      if (toggle.checked) { full=paid.value; paid.value=partial; }
      else { partial=paid.value; paid.value=full; }
      notes.hidden=!toggle.checked;
      validate();
    });
    count.addEventListener('input',validate);
    validate();
  }
}
function purchaseLot(fields,qty,suffix='') {
  const paid=price(fields.get('paid'+suffix));
  if (!fields.has('partialSet'+suffix)) return {qty,paid};
  if (qty && paid===null) throw Error(tr('Enter the actual unit price for the partial set.'));
  return {qty,paid,partialSet:true,actualItems:String(fields.get('actualItems'+suffix) || '').trim().slice(0,160)};
}
function transferForm(line,product,circle,board) {
  const mine=myReceipt(line);
  const max=maxRecorded(line);
  const boughtByMe=product.lines.reduce((sum,l)=>sum+(myReceipt(l)?.qty || 0),0);
  const suggested=product.limit?Math.min(max,Math.max(0,product.limit-boughtByMe)):max;
  const fullPrice=line.product.price??product.price;
  const lots=mine?.lots?receiptLots(mine,mine.rawQty??mine.qty):
    [{...mine,qty:mine?.rawQty??mine?.qty??suggested,paid:mine?mine.paid:fullPrice}];
  modal(tr('Record a purchase'),form('buy',
    '<p class="panel-text">'+esc(dateLabel(circle.day))+'<br>'+esc(circle.name+' · '+product.name)+'<br>'+esc(person(board.people,line.owner))+(' '+tr('Requested')+' ')+line.qty+(' '+tr('Unit count suffix')+'</p>')+
    (mine?.rawQty>mine?.qty?'<p class="form-note">'+tr('Recorded quantity exceeds demand. Check the count.')+'</p>':'')+
    (line.bought-(mine?.qty || 0)>0?'<p class="form-note">'+tr('Recorded by another buyer')+' × '+(line.bought-(mine?.qty || 0))+'</p>':'')+
    stockInfo(product,line.qty-line.bought)+
    lots.map((lot,i)=>{
      const suffix=i?'-'+i:'';
      return purchaseEntry(input(tr('Quantity bought'),'qty'+suffix,lot.qty,'required type="number" inputmode="numeric" min="0" max="'+max+'"'),
        lot,fullPrice,suffix,circle.shared);
    }).join('')+
    ('<p class="form-note">'+tr('Enter zero to undo this purchase.')+'</p>'),tr('Save purchase')),{lineId:line.id,day:circle.day,lotCount:lots.length});
  bindPurchaseEntries();
}
function purchaseCapacity(product,line) {
  const outstanding=myOutstanding(line);
  if (outstanding || product.stock!=='sold' || !line.parts) return outstanding;
  // A sold-out report releases the original allocation. Only recover unclaimed copies.
  const plan=product.task?.plans?.find(p=>p.lineId===line.id && p.buyer===me());
  if (!plan || !local.shortfalls?.some(r=>r.reason==='sold' && r.day===product.task.day &&
    r.taskRevision===product.task.revision && product.lines.some(l=>l.id===r.lineId))) return 0;
  const available=line.parts.find(part=>!part.buyer)?.qty || 0;
  const alreadyBought=Math.max(0,(myReceipt(line)?.qty || 0)-plan.base);
  return Math.max(0,Math.min(available,plan.qty-alreadyBought));
}
function canRecordPurchase(product) {
  return product?.lines.some(line=>purchaseCapacity(product,line)>0);
}
function purchaseBatchButton(circle,product) {
  return hasPlanningGroup() && circle.shared && canRecordPurchase(product) ?
    '<div class="actions">'+mini(tr(product.stock==='sold'?'Record a partial set':'Record and allocate purchases'),product.stock==='sold'?'purchase-partial':'purchase-batch',purchaseTaskKey(circle,product),circle.day)+'</div>':'';
}
function purchaseBatchRows(product) {
  return product.lines.map(line=>{
    const receipt=myReceipt(line);
    const current=receipt?.qty || 0;
    return {line,current,receipt,max:current+purchaseCapacity(product,line)};
  }).filter(row=>row.max>0);
}
// With no claim, each member shops only for their own outstanding copies.
function selfPurchase(rows) {
  return rows.every(row=>row.current===row.max || row.line.owner===me());
}
function allocationState(rows) {
  return JSON.stringify(rows.map(r=>[r.line.id,r.current,r.max,r.receipt?.rawQty,r.receipt?.paid,r.receipt?.partialSet,r.receipt?.actualItems,r.receipt?.lots]).sort(([a],[b])=>a.localeCompare(b)));
}
function purchaseBatchForm(key,day) {
  const {circle,product,board}=findTask(key,day) || {};
  if (!canRecordPurchase(product)) throw Error(tr('The buyer for this item has changed.'));
  const sold=product.stock==='sold';
  const rows=purchaseBatchRows(product);
  const max=rows.reduce((sum,row)=>sum+row.max,0);
  const recorded=rows.reduce((sum,row)=>sum+row.current,0);
  const own=selfPurchase(rows);
  const autoAllocate=product.routeLines || own;
  const maximum=product.limit && (!recorded || own)?Math.max(recorded,Math.min(product.limit,max)):max;
  const reasonOptions=option('',tr('Leave blank if complete'),'')+
    shortageReasons.map(reason=>option(reason,tr(shortageLabels[reason]),'')).join('');
  modal(tr('Record and allocate purchases'),form('purchase-batch',
    '<p class="panel-text">'+esc(circle.name+' · '+product.name)+'<br>'+esc(dateLabel(day))+'</p>'+
    '<p class="form-note">'+tr('Enter the total you’ve bought so far and allocate it to group members. Previously recorded unit prices are kept.')+'</p>'+
    (recorded?'<p class="form-note">'+tr('Price and contents apply only to newly added units.')+'</p>':'')+
    purchaseEntry(input(tr('Total units I bought'),'total',autoAllocate?maximum:recorded || maximum,'required type="number" inputmode="numeric" min="0" max="'+max+'"'),
      {partialSet:sold,paid:sold?null:product.price},product.price)+
    '<div class="actions">'+button(tr('Allocate in proportion to demand'),'purchase-proportional')+'</div>'+
    '<div class="allocation-list">'+rows.map(({line,current,max:capacity})=>
      input(esc(person(board.people,line.owner))+' · '+tr('Up to {qty}',{qty:capacity}),'allocation-'+line.id,current,
        'required type="number" inputmode="numeric" min="0" max="'+capacity+'"')).join('')+'</div>'+
    select(tr('Reason for shortfall'),'reason',reasonOptions),
    tr(localDemo?'Save purchase':'Save and sync allocation')),{key,day,taskRevision:product.task?.revision,allocationState:allocationState(rows)});
  bindPurchaseEntries(recorded);
  if (autoAllocate) {
    const total=dialog.querySelector('[name="total"]');
    total.addEventListener('input',()=>{ if (total.validity.valid) fillProportionalPurchase(); });
    fillProportionalPurchase();
  }
}
function fillProportionalPurchase() {
  const formNode=dialog.querySelector('[data-form="purchase-batch"]');
  const {product}=findTask(currentModal.key,currentModal.day) || {};
  if (!formNode || !product) return;
  const rows=purchaseBatchRows(product);
  const total=formNode.elements.namedItem('total');
  if (!total.reportValidity()) return;
  const recorded=rows.reduce((sum,row)=>sum+row.current,0);
  const preserve=(product.routeLines || selfPurchase(rows)) && Number(total.value)>=recorded;
  const proportions=preserve
    ?proportionalPurchase(Number(total.value)-recorded,rows.map(r=>r.max-r.current)).map((n,i)=>n+rows[i].current)
    :proportionalPurchase(Number(total.value),rows.map(row=>row.max));
  for (const [i,row] of rows.entries()) {
    const field=formNode.elements.namedItem('allocation-'+row.line.id);
    if (field) field.value=proportions[i];
  }
}
function findLine(lineId,day) {
  const board = stateBoard(day);
  for(const c of board.groups) for(const p of c.products) {
    const line = p.lines.find(l=>l.id===lineId);
    if (line) return {line,p,c,board};
  }
}
// Keep the sender's copy separate from both planner backups and shared snapshots.
// A second device can revoke or replace it, never download the secret.
const inviteKey=()=>localKey+':owner-invite';
function rememberInvite(code) {
  try {
    if (code) localStorage.setItem(inviteKey(),JSON.stringify({memberId,code}));
    else localStorage.removeItem(inviteKey());
    return true;
  } catch { return false; }
}
async function inviteRef(code) {
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code));
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
function teamInviteModal({ref='',legacy=false,code='',stored=true}) {
  const active=!!ref || legacy;
  const link=location.origin+eventPath+'#invite='+code;
  const note=code?'Anyone with site access and this code can join or rejoin until the owner replaces or revokes it. Share privately.':
    ref?'The current code is on the device that created it. You can replace or revoke it here.':
    legacy?'Older invitations are single-use. Creating a reusable code replaces them.':'No active code. Create one to invite multiple people.';
  const copy=code?input(tr('Join code'),'code',code,'readonly id="copy-code"')+
    input(tr('Link'),'url',link,'readonly id="copy-link"')+
    '<div class="dialog-actions">'+button(tr('Copy join code'),'copy',{id:'copy-code'})+
    button(tr('Copy link'),'copy',{class:'primary',id:'copy-link'})+'</div>':'';
  modal(tr('Manage invite code'),'<div class="form"><p class="panel-text">'+esc(tr(note))+'</p>'+copy+
    (!stored?'<p role="alert">'+esc(tr('Copy the code now. This browser could not save it.'))+'</p>':'')+
    '<div class="dialog-actions">'+button(tr(ref?'Replace code':'Create invite'),'invite-issue',{class:active?'':'primary'})+
    (active?button(tr('Revoke invites'),'invite-revoke',{class:'danger'}):'')+'</div></div>',{invitePanel:true,ref,active});
}
let managingInvite=false;
async function manageInvite(action) {
  if (managingInvite || localDemo || !token) return;
  const context=currentModal, session=token;
  const opening=action==='invite', revoke=action==='invite-revoke';
  if (!opening && (!context.invitePanel || !dialog.open)) return;
  if (!opening && context.active && !confirm(tr(revoke?'Revoke all invitations? Existing members will stay.':'Replace all invitations? Old links and codes will stop working.'))) return;
  managingInvite=true;
  try {
    const data=await request('invite',opening?undefined:{action:revoke?'revoke':'issue',ref:context.ref});
    if (session!==token) return;
    if (!opening && (revoke?!data.revoked:!data.reusable)) throw Error(tr('Sync failed.'));
    const stored=opening || rememberInvite(data.invite);
    const savedCode=read(inviteKey());
    const code=opening?(savedCode?.memberId===memberId?savedCode.code:''):data.invite;
    const check=code?await inviteRef(code):'';
    if (session!==token || currentModal!==context || (!opening && !dialog.open)) return;
    const ref=opening?data.ref:check;
    teamInviteModal({ref,legacy:data.legacy,code:ref && check===ref?code:'',stored});
  } finally { managingInvite=false; }
}
const workingForms=new Set();
let pendingActions=0;
function busy(form, enabled) {
  if (enabled) workingForms.add(form); else workingForms.delete(form);
  for (const control of form.elements) if (control.tagName==='BUTTON') control.disabled=enabled;
}
function formError(form,message) {
  const node = form.querySelector('.form-error');
  node.hidden=false;
  node.textContent=message;
}
async function connectTeam(path,payload) {
  const connected = await request(path,payload,{using:''});
  stopSharingCircles();
  snapshot = null; token=connected.token; memberId=connected.myId;
  pendingSave=null; queuedRevision=null; conflict=false;
  local.shortfalls=[];
  can.membership={id:memberId,event:EVENT,name:payload.team};
  pendingRename=null;
  local.name=payload.name;
  writePending=true; ui.tab='team'; status=tr('Syncing');
  persist();
  await sync();
  history.replaceState(null,'',location.pathname+location.search);
  return connected;
}
async function resumeTeam() {
  const membership=can.membership;
  if (token || !membership || membership.event!==EVENT) return;
  const profile=viewer;
  const restored='account:'+membership.id;
  const next=await request('team',undefined,{using:restored});
  if (profile.id!==viewer?.id || token) return;
  const mine=next.members.find(person=>person.id===next.myId);
  if (!mine || next.team.event!==EVENT) return;
  const circles=new Map(mine.circles.map(circle=>[circle.id,circle]));
  local.circles=local.circles.map(circle=>{
    const remote=circles.get(circle.id);
    if (!remote) return circle;
    circles.delete(circle.id);
    const remoteProducts=new Map(remote.products.map(product=>[product.id,product]));
    const products=circle.products.map(product=>{
      const shared=remoteProducts.get(product.id);
      if (!shared) return {...product,shared:false};
      remoteProducts.delete(product.id);
      return {...product,...shared,shared:true};
    });
    return {...circle,...remote,products:[...products,...remoteProducts.values()]};
  });
  local.circles.push(...circles.values());
  local.name=mine.name;
  local.claims={...local.claims,...mine.claims};
  local.checks={...local.checks,...mine.checks};
  local.shortfalls=mine.shortfalls || [];
  local.starts={...local.starts,...mine.starts};
  local.tickets={...local.tickets,...mine.tickets};
  local.activeDays=mine.activeDays || local.activeDays;
  token=restored; memberId=mine.id; status=tr('Synced');
  writePending=false; pendingSave=null; queuedRevision=null; conflict=false;
  applySnapshot(next); rememberTeamSync(); render();
}
let watchIndex=0;
async function runWatch(force=false) {
  if (editionEnded(EVENT)) return;
  if (liveEdition()) return trialService.watch(force);
  if (!force && local.xCreditRetryAt>Date.now()) return;
  if (backupRestoring || watchBusy || !token || !providerAvailable('x') || !providerAvailable('ai') || !navigator.onLine) return;
  if (!force && (!ui.monitor || ui.mode!=='day' || document.visibilityState!=='visible')) return;
  const stillShared = new Set(local.circles.filter(c=>c.shared).map(c=>c.id));
  const selected = (snapshot?.members || []).flatMap(m=>m.circles.filter(c=>m.id!==me() || stillShared.has(c.id))).filter(c=>c.day===ui.day && c.x);
  const candidates = [...new Map(selected.filter(c=>!visitEnded(c,EVENT)).map(c=>[c.id,c])).values()];
  if (selected.length && !candidates.length) { if (force) flash(tr('Stock checks have ended for these booths.')); return; }
  if (!candidates.length) { if(force) flash(tr('There are no shared circles with an X account for this day.')); return; }
  watchBusy=true;
  let errorCount=0, hadRun=false;
  const active=token;
  try {
    const queue = force ? candidates : [...candidates.slice(watchIndex),...candidates.slice(0,watchIndex)].filter(c=>(watchNext.get(c.id)||0)<Date.now()).slice(0,4);
    watchIndex=(watchIndex+queue.length)%candidates.length;
    for (const c of queue) {
      if (active!==token || (!force && (ui.mode!=='day'||!ui.monitor))) break;
      try {
        if (c.day!==ui.day || visitEnded(c,EVENT)) continue;
        const data=await request('watch',{circleId:c.id,initial:force});
        if (backupRestoring || active!==token) break;
        snapshot={...snapshot,watches:{...snapshot.watches,[c.id]:data.events}};
        applySnapshot(snapshot); hadRun=true;
        watchNext.set(c.id,Date.now()+120000);
      } catch (error) {
        errorCount++;
        watchNext.set(c.id,Date.now()+(error.code===429?180000:45000));
        if (force || errorCount===1) flash(error.message);
        if (error.code===429 || error.code===402) break;
      }
    }
    if (force && hadRun && !errorCount) flash(tr('X booth and stock check complete.'));
    // The dialog is outside #app. Refresh the underlying list and route even
    // when the user keeps the manual stock check open until it completes.
    if (dialog.open || !typing()) render();
  } finally { watchBusy=false; }
}
function focusRouteDay(day,point,buyer=ui.buyer) {
  ui.day=day;
  ui.buyer=buyer;
  ui.tab='route';
  ui.mapHall=point?.hall || '';
  ui.mapPin=point || null;
  ui.mapFocus=point?.point || null;
  ui.mapZoom=point?2:1;
  persist();
  render();
  runWatch();
  root.querySelector('.route-map')?.scrollIntoView({block:'start'});
}
// Route positions can change between the jump and the return. Keep the circle key.
function jumpRouteStop(key,toMap,returning=false) {
  const stop=activeRoute.find(c=>c.key===key);
  if (!stop || ui.tab!=='route') return;
  mapReturn=returning?null:{key,day:ui.day,buyer:root.querySelector('#buyer').value,mode:ui.mode,toList:toMap};
  const location=toMap && locateBooth(stop,EVENT);
  if (location) {
    ui.mapHall=location.hall;
    ui.mapPin=null;
    ui.mapZoom=returning?1:Math.max(ui.mapZoom,2);
    ui.mapFocus=returning?null:location.point;
  }
  render();
  const number=activeRoute.findIndex(c=>c.key===key)+1;
  if (!number) return;
  if (!toMap) {
    const row=root.querySelector('#route-stop-'+ui.day+'-'+number);
    if (row?.hidden) { root.querySelector('#route-query').value=''; filterRoute(''); }
    row?.focus({preventScroll:true});
    row?.scrollIntoView({block:'start'});
    return;
  }
  const map=root.querySelector('.route-map');
  const id='[data-id="'+number+'"]';
  const marker=map.querySelector('.venue-marker'+id);
  const dest=marker || map.querySelector('.venue-stop-chip'+id) || map;
  if (marker) {
    // Paint above adjacent or overlapping booth markers.
    marker.parentNode.append(marker);
    marker.classList.add('located');
    setTimeout(()=>marker.classList.remove('located'),2700);
  }
  dest.focus({preventScroll:true});
  if (returning) {
    map.querySelector('.venue-viewport')?.scrollTo(0,0);
    map.scrollIntoView({block:'start'});
  } else dest.scrollIntoView({block:dest===map?'start':'center',inline:'center'});
  const back=map.querySelector('.map-return');
  if (back && back.getBoundingClientRect().top<85) back.scrollIntoView({block:'start'});
}
async function act(action,target,day=ui.day) {
  if (action==='checklist-order') {
    const byBooth=target==='booth';
    if (Boolean(ui.checklistByBooth)===byBooth) return;
    ui.checklistByBooth=byBooth;
    render();
    root.querySelector('.checklist-order [aria-pressed="true"]')?.focus({preventScroll:true});
    return;
  }
  if (action==='filter-assignments') {
    pendingAssignmentsFor=pendingAssignmentsFor?'':assignmentScope();
    render();
    root.querySelector('.assignment-filter')?.focus({preventScroll:true});
    return;
  }
  if (action==='room') return rooms.open(target);
  if (action==='route-search'||action==='route-clear') return focusRouteSearch(action==='route-clear');
// @standard
  if (action==='owner-reads' && viewer?.managesBeta && !viewer.local) {
    const identity=viewer.id;
    const {rows}=await request('owner/x-reads',undefined,{using:''});
    if (viewer?.id!==identity || !viewer.managesBeta) return;
    const reasons={csv:'CSV',added:'Add from X',batch:batchTitle,swipe:'Swipe update',retry:'Retry item analysis',
      artwork:'Cover & menu',watch:'Stock updates',placement:'Booth',passages:'Passage notices',discover:'Add from X','find-cover':'Circle cover',cover:'Circle cover','import-x':'Add from X'};
    const price=r=>(r.posts+2*r.users+r.media)*0.005;
    modal(tr('X read report'),'<p class="form-note">'+tr('Last 7 UTC days. Estimates before deduplication. Accounts use stable aliases.')+'</p>'+
      '<h3>US$ '+rows.reduce((sum,r)=>sum+price(r),0).toFixed(3)+'</h3>'+
      rows.map(r=>'<article class="outing-item"><strong>'+esc(r.date+' · '+(r.actor==='owner'?tr('Site owner'):r.actor))+'</strong>'+
        '<p>'+esc(tr(reasons[r.reason] || 'Cover & menu'))+' · US$ '+price(r).toFixed(3)+'</p>'+
        '<small>'+esc(tr('{calls} calls · {hits} cached · {errors} errors',r))+'<br>'+esc(tr('{posts} posts · {users} users · {media} media',r))+'</small></article>').join(''));
    return;
  }
// @endstandard
  if (action==='changelog') return showChangelog();
  if (action==='close') return requestDialogClose();
  if (!viewer) return;
// @standard actions
  if (action==='menu-image') return menuImageForm();
  if (action==='provider-settings') return providerSettings();
  if (keySetupEnabled() && ['provider-lock','provider-forget'].includes(action)) {
    if (action==='provider-forget') forgetKeys(); else lockKeys();
    return finishKeySetup();
  }
// @endstandard
  if (localDemo && demoOnlineActions.has(action) && !trialService?.supports(action)) return flash(tr(demoApiHelp));
  if (action==='demo-circles' && localDemo) {
    if (local.demoGroup) return;
    enterDemoGroup();
    ui.day=defaultDay;
    ui.tab='circles';
    modify();
  }
  else if (action==='demo-clear' && localDemo) await clearDemo();
  else if (action==='gallery-sign-out') await signOutGallery();
  else if (action==='backup-open') backupForm();
  else if (action==='backup-import') backupImportForm();
  else if (action==='backup-download') {
    try { await downloadPersonalBackup(); }
    catch (error) { flash(tr(error.message)); }
  } else if (action==='email-invites') await emailInviteForm();
  else if (['email-disable-paid','email-enable-paid','email-revoke'].includes(action)) {
    await request('email/invites',{action:action==='email-revoke'?'revoke':'paid',id:target,paid:action==='email-enable-paid'},{using:''});
    await emailInviteForm();
  } else if (action==='outing-meeting-day') {
    dialog.close(); ui.day=Number(target); ui.tab='team'; persist(); render();
  }
  else if (action.startsWith('outing-')) await outings.action(action,target,day);
  else if (action==='purchase-batch' || action==='purchase-partial') purchaseBatchForm(target,day);
  else if (action==='purchase-proportional') fillProportionalPurchase();
  else if (action==='archive-follow' && EVENT==='C108') {
    const sample=c108Samples.find(entry=>entry.id===target);
    if (!sample) return;
    followSample(sample);
    if (modify(false)) flash(tr('Circle followed.'));
  } else if (['open-inherited','list-edition','list-day'].includes(action)) {
    ui.tab='circles';
    ui.allCircles=action!=='list-day';
    if (action==='open-inherited' || target==='management') ui.q='';
    if (action==='open-inherited' || target==='management' || target==='account') {
      ui.visibility='all'; ui.stock='all'; ui.priority='all';
    }
    persist(); render();
    const list=root.querySelector('.circles-card');
    list?.querySelector('h2')?.focus({preventScroll:true});
    list?.scrollIntoView({block:'start'});
  } else if (action==='gallery-preview') galleryPreview(target);
  else if (action==='gallery-memo') galleryMemo(target);
  else if (action==='map-sample') {
    const sample=c108Samples.find(entry=>entry.id===target);
    const point=locateBooth(sample,EVENT);
    if (point) {
      ui.mode='day';
      focusRouteDay(sample.day,point);
    }
  }
  else if (action==='map-gps') { if (!mapGPS?.pending) locateOnMap(); }
  else if (action==='map-claims') {
    claimMapScope=claimMapScope===assignmentScope()?'':assignmentScope();
    render();
    root.querySelector('[data-action=map-claims]')?.focus({preventScroll:true});
  }
  else if (action==='map-claim') mapClaimDetails(target,day);
  else if (action==='map-hall') { ui.mapHall=target; ui.mapZoom=1; ui.mapPin=null; render(); }
  else if (action==='aisle-undo') {
    const hall=root.querySelector('.venue-viewport')?.dataset.hall;
    const marks=activeAisles(local.aisles,null,EVENT);
    const index=marks.findLastIndex(r=>r.hall===hall && r.day===ui.day);
    if (index>=0) {
      marks.splice(index,1);
      local.aisles=marks;
      persist();
    }
    render();
  }
  else if (action==='map-zoom') {
    const viewport=root.querySelector('.venue-viewport');
    const [x,y,w,h]=floorView(viewport.dataset.hall,EVENT).view;
    ui.mapHall=viewport.dataset.hall;
    ui.mapFocus=[x+(viewport.scrollLeft+viewport.clientWidth/2)*w/viewport.scrollWidth,y+(viewport.scrollTop+viewport.clientHeight/2)*h/viewport.scrollHeight];
    ui.mapZoom=integer(ui.mapZoom+Number(target),1,4); render();
    root.querySelector('[data-action="map-zoom"][data-id="'+target+'"]:not(:disabled)')?.focus({preventScroll:true});
  }
  else if (action==='map-stop') {
    const index=Number(target);
    const location=locateBooth(activeRoute[index-1],EVENT);
    const viewport=root.querySelector('.venue-viewport');
    if (!viewport && location) {
      ui.mapHall=location.hall; ui.mapZoom=2; ui.mapFocus=location.point; render();
    } else {
      jumpRouteStop(activeRoute[index-1]?.key,false);
    }
  }
  else if (action==='locate-stop' && day===ui.day) jumpRouteStop(target,true,mapReturn?.key===target && !mapReturn.toList);
  else if (action==='route-map-return' && day===ui.day && mapReturn?.key===target) {
    jumpRouteStop(target,!mapReturn.toList,true);
  }
  else if (action==='handover-open') openHandover(target,day);
  else if (action==='team-stock' || action==='local-stock') boothStockForm(target,day,action==='team-stock');
  else if (action.startsWith('task-') && action!=='task-day') purchaseTaskForm(action.slice(5),target,day);
  else if (action==='task-day') {
    dialog.close(); ui.day=Number(target); ui.tab='team'; ui.mapHall=''; ui.mapPin=null; ui.mapFocus=null; persist(); render();
  } else if (action==='stock-day') {
    dialog.close(); ui.mode='day'; focusRouteDay(Number(target),null,'');
  } else if (action==='view-buyer-route') focusRouteDay(day,null,target);
  else if (action==='map-circle') {
    const group=stateBoard(day).groups.find(c=>c.variants.some(v=>v.circle.id===target));
    const point=locateBooth(group,EVENT);
    if (point) {
      dialog.close();
      focusRouteDay(day,point);
    }
  }
  else if (action==='team-plus' || action==='team-minus') changeGroupQuantity(target,day,action==='team-plus'?1:-1);
  else if (action==='share-item') reviewRequests(local.circles.find(c=>c.products.some(p=>p.id===target)),target);
  else if (action==='share-requests') reviewRequests(local.circles.find(c=>c.id===target));
  else if (action==='manage-group' || (action==='nav' && target==='team')) {
    ui.tab='team';
    render();
    const panel=(action==='nav' && root.querySelector('.room-bar')) || root.querySelector('.team-management');
    panel?.querySelector('h2,.room-news')?.focus({preventScroll:true});
    panel?.scrollIntoView({block:'start'});
  }
  else if (action==='nav') {
    if (target==='circles' && ui.tab!=='circles') ui.allCircles=false;
    ui.tab=target;
    render();
    if (target==='route') showRouteStart();
  }
  else if (action==='mode') {
    ui.allCircles=false;
    ui.mode=target;
    ui.tab=target==='day'?'route':'circles';
    render();
    if (target==='day') showRouteStart();
    runWatch();
  } else if (action==='day') {
    const date=Number(target);
    if (!eventDays.includes(date) || date===ui.day && !ui.allCircles) return;
    // A date selection applies to the circle list even from the route, team or ledger.
    ui.allCircles=false;
    mapGPS=null; ui.day=date; ui.meetingPin=null; ui.mapHall=''; ui.mapZoom=1; ui.mapPin=null; ui.mapFocus=null;
    persist(); render();
    root.querySelector('.day-btn.active')?.focus({preventScroll:true});
    runWatch();
  }
  else if (action.startsWith('settlement-')) {
    settlementForm(action.slice('settlement-'.length),target);
  } else if (action==='notices') {
    ui.seen=Date.now(); persist(); render();
    const incoming=supportRequests().filter(supportVisible);
    const links=incoming.map(r=>'<div class="payment"><div class="grow"><strong>'+esc(r.requester===me()?tr('My cash request'):r.requesterName+(' '+tr('Request cash')))+'</strong><p>'+esc(DAYS[r.day-1]+' · '+zoneLabel(r.zone)+' · '+supportStatuses[r.status])+'</p></div>'+button(tr('View request'),'support-day',{id:r.day})+'</div>').join('');
    modal(tr('Notifications'),'<section data-handover-notices aria-live="polite"></section><section data-quota-notices></section>'+(links?('<h3 class="subheading">'+tr('Cash help')+'</h3>')+links+'<div class="rule"></div>':'')+('<h3 class="subheading">'+tr('Today’s booth and stock updates')+'</h3>')+updateList(100,true));
    refreshHandoverNotices(); refreshQuotaNotices();
  } else if (action==='import') importForm();
  else if (action==='personal-booth') {
    const circle=local.circles.find(c=>c.id===target && !c.shared);
    if (circle && needsPersonalPlacement(circle)) modal(tr('Look up this booth'),form('personal-booth',
      '<p>'+esc(EVENT+' · @'+handle(circle.x))+'</p><p class="form-note">'+tr('The site will look up this account’s public booth announcement on X. Results stay on this device. Group members cannot see your search.')+'</p>',
      tr('Find on X')),{cid:circle.id});
  }
  else if (action==='x-discover') xDiscoveryForm(local.circles.find(c=>c.id===target),dialog.open?currentModal.account:'');
  else if (action==='circle-sort' && Object.hasOwn(sortColumns,target)) {
    ui.sortDesc=ui.sortColumn===target && !ui.sortDesc;
    ui.sortColumn=target;
    modify();
    root.querySelector('[data-action="circle-sort"][data-id="'+target+'"]')?.focus({preventScroll:true});
  }
  else if (action==='known-menu') {
    const circle=local.circles.find(c=>c.id===target);
    const sample=circle && knownArtwork(circle);
    if (sample) discoveryPreview(sample.x,{circle:sample,source:sample.source,items:sample.products,menuArt:{url:sample.products[0].art.url},cached:true},circle);
  }
  else if (action==='choose-cover') {
    const c=local.circles.find(c=>c.id===target);
    if (c) coverSelection(c,c.x,{cover:c.personalCover,coverChoices:c.personalCoverChoices,source:c.personalCoverSource,placementImage:c.placementImage});
  }
  else if (action==='media-online') {
    const circle=local.circles.find(c=>c.id===target);
    if (circle) circleMediaForm(circle,true);
  }
  else if (action==='circle-media' || action==='media-retry') {
    const circle=local.circles.find(c=>c.id===target);
    if (circle && action==='circle-media') circleMediaForm(circle);
    else if (circle) {
      await cacheDiscoveryArtwork(circle,circle.products);
      if (local.circles.includes(circle) && currentModal.cid===target && dialog.open) circleMediaForm(circle);
    }
  }
  else if (action==='gallery-inventory') {
    const profile=viewer;
    let readable=true;
    try { await artworkReady; } catch { readable=false; }
    if (viewer?.id!==profile?.id) return;
    const scope=[...local.circles];
    modal(EVENT+' · '+tr('View this event’s images'),(readable?'':'<p>'+tr('Could not read the images on this device.')+'</p>')+artworkInventory(scope)+
      (readable && scope.some(pendingPhoto)?button(tr('Download identified images without searching X'),'batch-recover'):''),{scope,inventory:true});
  }
  else if (action==='batch-recover') await runArtworkBatch(currentModal.scope.filter(pendingPhoto),{recoverOnly:true});
  else if (action==='menu-revision') {
    const circle=local.circles.find(c=>c.id===target);
    if (circle) reviewRevision(circle);
  }
  else if (action==='convert-items') chooseConversion(target);
  else if (action==='batch-review') {
    const circle=local.circles.find(c=>c.id===target && !isDemoCircle(c) && (!liveEdition() || trialService.real(c)));
    const menuReview=circle && pendingBatchReview(circle);
    if (artworkBatch || !menuReview?.draft) return;
    const run={menuReview};
    modal(circle.name+' · '+tr('Review menu images'),'<div class="batch-results"></div>',{batch:run});
    showMenuReview(run,local,viewer.id);
  }
  else if (action==='batch-open' || action==='batch-restart' || action==='batch-failed') {
    await manualArtwork(null,action==='batch-restart',action==='batch-failed');
  }
  else if (action==='circle-refresh') {
    if (offlineOnly() || viewer.paid===false) return flash(tr('Live X updates are unavailable here.'));
    if (!navigator.onLine) return flash(tr('Offline'));
    if (artworkBatch) return flash(mediaStatus());
    const circle=local.circles.find(c=>c.id===target);
    if (!circle || backupRestoring) return;
    const alternate=alternateHandle(circle);
    if (alternate) return reviewLookupAccount(circle,alternate);
    await runArtworkBatch([circle],{byName:true,refresh:true,refreshCircle:true});
  }
  else if (action==='choose-update-account') {
    const choice=currentModal.lookup;
    if (!choice || artworkBatch || backupRestoring || !navigator.onLine) return;
    const {circle,saved,alternate}=choice;
    if (!local.circles.includes(circle) || handle(circle.x)!==saved || alternateHandle(circle)!==alternate ||
        ![saved,alternate].includes(target)) return;
    circle.x=target;
    circle.name='@'+target;
    if (accountLabel(circle.artist,saved)) circle.artist='';
    resetArtworkLookup(circle);
    if (!modify(false,false)) return;
    await runArtworkBatch([circle],{byName:true,refresh:true,refreshCircle:true});
  }
  else if (action==='use-circle-update') {
    const change=currentModal.batch?.changes?.[target];
    if (!change || !local.circles.includes(change.circle) || change.circle.shared || change.used) return;
    if (change.product && (!change.circle.products.includes(change.product) || change.product.bought)) return;
    if (change.correction) {
      const next=change.correction, circle=change.circle, scope=local;
      if (!verifiedCorrection(circle,next)) return;
      change.used=true;
      circle.x=handle(next.account);
      resetArtworkLookup(circle);
      delete circle.pendingArtworkPost;
      delete circle.linkedMenuPost;
      delete circle.latestMenuSource;
      circle.boothSource=placementSource(next.placementSource || next.source,circle.x);
      const current=()=>scope===local && local.circles.includes(circle) && handle(circle.x)===next.account;
      if (!modify(false,false)) return;
      let note='';
      if (next.menuArt) {
        try { note=await saveFoundMenu(circle,next,current); }
        catch { note=tr('Some images could not be saved. Open Cover & menu to retry when online.'); }
      }
      if (!current()) return;
      persist();
      if (await cacheDiscoveryArtwork(circle,circle.products,true)) note=tr('Some images could not be saved. Open Cover & menu to retry when online.');
      if (current() && currentModal.batch?.changes?.[target]===change) {
        dialog.close(); render(); flash(note || tr('Saved on this device.'));
      }
      return;
    }
    if (change.extra) {
      addExtraDay(local,change.extra,change.circle,handle(change.circle.x));
    } else {
      Object.assign(change.product || change.circle,change.fields);
      if (change.fields.booth && !change.product) {
        change.circle.placementEdition=EVENT;
        delete change.circle.reviewBooth;
      }
    }
    change.used=true;
    artworkRedrawPending=true;
    if (modify(false,false)) {
      const control=dialog.querySelector('[data-action="use-circle-update"][data-id="'+CSS.escape(target)+'"]');
      control.disabled=true;
      control.textContent=tr('Saved on this device.');
    }
  }
  else if (action==='refresh-menu' || action==='retry-menu') {
    const circle=local.circles.find(c=>c.id===target);
    if (artworkBatch) flash(mediaStatus());
    else if (circle) {
      const retryMenu=action==='retry-menu';
      if (retryMenu && (!handle(circle.x) || !postUrl(circle.menuSource) || !needsCrops(circle))) return;
      await runArtworkBatch([circle],{byName:true,refresh:true,retryMenu});
    }
  }
  else if (action==='batch-stop' && artworkBatch) { artworkBatch.stopped=true; dialog.querySelector('[data-action="batch-stop"]').disabled=true; }
  else if (action==='circle-new') circleForm();
  else if (action==='plan-edit') {
    const circle=local.circles.find(c=>c.products.some(p=>p.id===target));
    if (circle) productForm(circle,circle.products.find(p=>p.id===target));
  }
  else if (action==='circle-open') {
    const circle=local.circles.find(c=>c.id===target);
    if (circle) circleForm(circle);
    else {
      const board=stateBoard(day);
      const group=board.groups.find(c=>c.variants.some(v=>v.circle.id===target));
      if (group) peerCircle(group);
    }
  } else if (action==='follow') {
    const group=stateBoard(day).groups.find(c=>c.variants.some(v=>v.circle.id===target));
    if (!group) return;
    const existing=local.circles.find(c=>sameCircle(c,group));
    if (existing) { circleForm(existing); return; }
    const circle=groupListCircle(group);
    putProducts(circle,group.products,'',false);
    local.circles.push(circle); modify(); circleForm(circle);
  } else if (action==='circle-delete') {
    const c=local.circles.find(c=>c.id===target);
    if (c && confirm(tr('Delete “')+c.name+tr('” and its items?'))) {
      const removing=[['circle',c.id],['menu',c.id],...savedMenuTypes(c.id).map(type=>[type,c.id]),...c.products.map(p=>['product',p.id])].filter(([type,key])=>localArtwork(type,key));
      await Promise.all(removing.map(([type,key])=>saveArtwork(type,key,null)));
      local.circles=local.circles.filter(c=>c.id!==target); finish(tr('Circle deleted.'),c.shared);
    }
  } else if (action==='product' || action==='product-delete' || action==='x-import' || action==='public-cover') {
    const c=local.circles.find(c=>c.id===currentModal.cid);
    if (!c) return;
    const p=c.products.find(p=>p.id===target);
    if (action==='x-import') xForm(c);
    else if (action==='public-cover' && c.shared && token) publicCoverForm(c);
    else if (action==='product-delete' && p && confirm(tr('Delete “')+p.name+'」？')) {
      if (localArtwork('product',p.id)) await saveArtwork('product',p.id,null);
      c.products=c.products.filter(item=>item.id!==target); modify(sharedProduct(c,p)); circleForm(c);
    } else if (action==='product') productForm(c,p);
  } else if (['visit','skip-confirm','stop-options','route-restore','route-next','route-auto','route-later'].includes(action)) changeRoute(action,target,day);
  else if (action==='route-restock' || action==='route-restock-confirm') restoreStock(target,day,action==='route-restock-confirm');
  else if (action==='complete-stop') markStopComplete(target,day);
  else if (action==='support-day') {
    dialog.close(); ui.day=Number(target); ui.mode='day'; ui.tab='route'; ui.buyer=''; render(); refresh();
  } else if (action==='support-team') {
    dialog.close(); ui.tab='team'; render();
  } else if (action==='support-create') supportRequestForm();
  else if (action==='support-report') reportForm();
  else if (action==='support-zone') chooseSupportZone(target,'map');
  else if (action==='support-gps') await locateSupport();
  else if (action==='support-clear') {
    await supportMutation({action:'clear-report',day:currentModal.supportDay});
    finish(tr('Location report cleared.'));
  } else if (action==='support-step') {
    const [step,reqId]=target.split(':');
    await supportMutation({action:step,id:reqId});
    render();
    flash({accept:tr('Accepted. Bring the cash to the meeting point.'),handed:tr('Handoff recorded. Waiting for the other member to confirm.'),receive:tr('Receipt confirmed and added to the group balance.'),release:tr('Offer withdrawn.'),cancel:tr('Help request canceled.')}[step]);
  } else if (action==='buy') {
    const result=findLine(target,day);
    if (result && maxRecorded(result.line)>0) transferForm(result.line,result.p,result.c,result.board);
  } else if (action==='monitor') monitorForm();
  else if (action==='toggle-monitor') {
    if (!liveEdition() && !ui.monitor && (!providerAvailable('x') || !providerAvailable('ai') || !token)) { flash(tr(!token?'Join a group first.':viewer.paid===false?'Live X and AI access is not enabled for this beta account.':providerCopy.monitor)); return; }
    ui.monitor=!ui.monitor; persist(); render(); monitorForm(); runWatch();
  } else if (action==='poll-now') {
    if (!liveEdition() && (!token || !providerAvailable('ai') || !providerAvailable('x'))) { flash(tr(!token?'Join a group first.':viewer.paid===false?'Live X and AI access is not enabled for this beta account.':providerCopy.monitor)); return; }
    flash(tr('Checking X…')); await runWatch(true);
  } else if (action==='allow-notification') {
    if (!('Notification' in window) || !navigator.serviceWorker) { flash(tr('Device notifications are unavailable in this browser.')); return; }
    const result=await Notification.requestPermission();
    flash(result==='granted'?tr('Device notifications enabled.'):tr('Notification permission was not granted.'));
    if (!dialog.open) render();
  } else if (action==='resume-team') await resumeTeam();
  else if (action==='create' || action==='join') {
    if (token || can.membership) return act('manage-group');
    const hash=location.hash.match(/^#invite=([a-f0-9]{64})$/)?.[1] || '';
    const groupField=action==='create'?input(tr('Group name'),'team','','required maxlength="48"'):input(tr('Invite link or code'),'invite',hash,'required maxlength="240"');
    modal(action==='create'?tr('Create group'):tr('Join group'),form(action,groupField+input(tr('My nickname'),'name',local.name,'required maxlength="32"'),action==='create'?tr('Create'):tr('Join')));
  } else if (['invite','invite-issue','invite-revoke'].includes(action)) {
    await manageInvite(action);
  } else if (action==='copy') {
    const field=dialog.querySelector(target==='copy-code'?'#copy-code':'#copy-link');
    try { await navigator.clipboard.writeText(field.value); flash(tr(target==='copy-code'?'Join code copied.':'Invite link copied.')); }
    catch { field.focus(); field.select(); flash(tr('Copy the selected link.')); }
  } else if (action==='previous-nickname') {
    const input=dialog.querySelector('form[data-form="profile"] input[name="name"]');
    if (input && token && saved.memberId===memberId && saved.previousNickname) input.value=saved.previousNickname;
  } else if (action==='profile') {
    profileForm();
  } else if (action==='sync') {
    if (localViewOnly) {
      const account=viewer?.id;
      await loadCapabilities();
      if (localViewOnly || !viewer || viewer.id!==account) return flash(tr('Connection unstable'));
    }
    queueMissingImages();
    if (conflict) {
      if (!confirm(tr('Replace the server\'s shared list for this member with the list on this device?'))) return;
      const current=await request('team');
      if (pendingRename && current.members.find(m=>m.id===current.myId)?.name!==pendingRename.from) pendingRename=null;
      queuedRevision=memberRevision(current); conflict=false; applySnapshot(current);
    }
    if (needsSync()) await sync(); else await refresh();
    queueTeamImages();
  } else if (action==='leave') {
    const owner=activeMembers().find(m=>m.id===me())?.role==='owner';
    if (!confirm(owner?tr('Disband this group? All members will lose access to shared data.'):tr('Leave this group?'))) return;
    await request('leave',{});
    rememberInvite('');
    stopSharingCircles();
    token=''; memberId=''; snapshot=null; writePending=false; pendingSave=null; queuedRevision=null; conflict=false; status=''; ui.monitor=false;
    can.membership=null; local.shortfalls=[];
    local.claims={}; local.checks={}; local.notices=local.notices.filter(n=>!n.source || local.circles.some(c=>c.id===n.circleId));
    persist(); render(); flash(owner?tr('Group disbanded.'):tr('You left the group.'));
  }
}
coverPreview.addEventListener('click',event=>{ if (event.target===coverPreview) coverPreview.close(); });
coverPreview.addEventListener('close',()=>{ if (!coverPreview.open) coverPreview.replaceChildren(); });
dialog.addEventListener('click',event=>{ if (event.target===dialog) requestDialogClose(); });
dialog.addEventListener('cancel',event=>{
  event.preventDefault();
  requestDialogClose();
});
// Browser Back / reload can only use the native unload prompt, where supported.
window.addEventListener('beforeunload',event=>{
  if (!editedForm()) return;
  event.preventDefault();
  event.returnValue='';
});
dialog.addEventListener('input',event=>{
  const field=event.target;
  if (field.name!=='booth' || !field.form?.elements.hall) return;
  const hall=corporateHall(boothName(field.value),EVENT);
  if (hall) field.form.elements.hall.value=hall;
},true);
dialog.addEventListener('change',event=>{
  if (currentModal.providerSettings && event.target.name==='remember') {
    const field=event.target.form.querySelector('[data-passphrase]');
    field.hidden=!event.target.checked;
    field.querySelector('input').required=event.target.checked;
  }
  const target=event.target;
  if (target.name==='skip-clear' && currentModal.skip) {
    const warning=dialog.querySelector('[data-skip-warning]');
    if (warning) warning.hidden=!target.checked;
    const confirmButton=dialog.querySelector('[data-action="skip-confirm"]');
    confirmButton.textContent=tr(target.checked && warning?'Delete and skip':'Skip stop');
    confirmButton.className=target.checked && warning?'btn danger':'btn primary';
  }
  if (target.name==='shared' && target.form?.dataset.form==='circle') {
    const circle=local.circles.find(c=>c.id===currentModal.cid);
    if (circle) refreshShareOptions(circle);
  }
  if (target.name==='priority' && target.form?.dataset.form==='circle') {
    // Reveal Save on shorter screens only if the priority label can stay in view.
    const save=target.form.querySelector('[type=submit]');
    const overflow=save.getBoundingClientRect().bottom+12-dialog.getBoundingClientRect().bottom;
    const room=target.closest('label').getBoundingClientRect().top-dialog.querySelector('.dialog-head').getBoundingClientRect().bottom;
    if (overflow>0 && overflow<room) save.scrollIntoView({block:'nearest'});
  }
  if (standalone && target.name==='screen-fit') setFit(target.value==='auto'?'auto':'cover');
  if (target.dataset.planChange) planChange(target,qty=>target.type==='checkbox'?(target.checked?Math.max(1,qty):0):target.value);
  if (event.target.name==='zone') chooseSupportZone(event.target.value,'map');
  if (event.target.name==='target') currentModal.targetEdited=true;
  if (event.target.name?.startsWith('ticket') && event.target.value) {
    dialog.querySelector('[name="day'+event.target.name.slice(6)+'"]').checked=true;
  }
});
// Only the header moves. Let the browser handle vertical scrolling and pinch zoom.
function installCircleSwipe() {
  let drag, suppress;
  const threshold=88;
  function end(commit=false) {
    if (!drag) return;
    const {box,row,id,dragging,ready}=drag;
    drag=null;
    if (!dragging) return;
    if (row.hasPointerCapture(id)) row.releasePointerCapture(id);
    box.classList.remove('dragging','ready');
    box.style.removeProperty('--pull');
    box.style.removeProperty('--scale');
    box.style.removeProperty('--turn');
    // Some engines dispatch a click after pointerup even when the row moved.
    suppress=box;
    if (commit && ready && box.isConnected && !dialog.open && !coverPreview.open) box.querySelector('.circle-refresh').click();
  }
  document.addEventListener('pointerdown',e=>{
    suppress=null;
    if (drag) { end(); return; }
    if (!e.isPrimary || e.button!==0 || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    const row=e.target.closest('#rows .circle-swipe')?.querySelector('.circle-row');
    if (row) drag={row,box:row.parentElement,id:e.pointerId,x:e.clientX,y:e.clientY};
  },true);
  document.addEventListener('pointermove',e=>{
    if (!drag || e.pointerId!==drag.id) return;
    const {row,box,x,y}=drag;
    const dx=x-e.clientX, dy=Math.abs(y-e.clientY);
    if (!row.isConnected) return end();
    if (!drag.dragging) {
      if (Math.max(Math.abs(dx),dy)<9) return;
      if (dx<dy*1.4 || dx<=0) return end();
      drag.dragging=true;
      if (e.isTrusted && e.buttons) row.setPointerCapture(e.pointerId);
      box.classList.add('dragging');
    }
    if (dy>Math.max(48,dx)) return end();
    const distance=Math.min(144,Math.max(0,dx));
    drag.ready=distance>=threshold;
    box.classList.toggle('ready',drag.ready);
    box.style.setProperty('--pull',distance+'px');
    box.style.setProperty('--scale',String(.52+distance/170));
    box.style.setProperty('--turn',distance*1.75+'deg');
  },{passive:true});
  document.addEventListener('pointerup',e=>{
    if (e.pointerId===drag?.id) end(drag.x-e.clientX>=threshold && Math.abs(drag.y-e.clientY)<drag.x-e.clientX);
  });
  for (const type of ['pointercancel','lostpointercapture']) document.addEventListener(type,e=>{
    if (e.pointerId===drag?.id && (type==='pointercancel' || e.target===drag.row)) end();
  });
  window.addEventListener('blur',()=>end());
  document.addEventListener('visibilitychange',()=>end());
  document.addEventListener('click',e=>{
    if (suppress && e.detail && suppress.contains(e.target)) {
      e.preventDefault(); e.stopImmediatePropagation(); suppress=null;
    }
  },true);
}
installCircleSwipe();
document.addEventListener('click',event=>{
  const svg=event.target.closest('#app .venue-floor');
  const mode=svg && root.querySelector('.aisle-controls[open] #aisle-mode')?.value;
  if (mode && event.detail) {
    const hall=svg.closest('.venue-viewport').dataset.hall;
    const matrix=svg.getScreenCTM();
    if (!matrix) return;
    const {x,y}=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
    const point=aislePoint(hall,[x,y],EVENT);
    if (!point) return flash(tr('Tap a clear aisle. Zoom in if needed.'));
    const marks=activeAisles(local.aisles,null,EVENT);
    if (marks.filter(r=>r.day===ui.day && r.hall===hall).length>=12) return flash(tr('Undo a mark before adding another.'));
    local.aisles=[...marks,{hall,point,day:ui.day,mode,until:Date.now()+aisleLifetime}];
    persist();
    render();
    return;
  }
  const btn=event.target.closest('button[data-action],.venue-marker[data-action],.venue-hall-hit[data-action]') ||
    event.target.closest('.circle-row')?.querySelector('button.circle-open');
  if (!btn) return;
  if (btn.dataset.action==='cover-preview') { showCoverPreview(btn); return; }
  if (btn.dataset.action==='toggle-items') { toggleItems(btn); return; }
  if (btn.dataset.action==='plan-step') { planChange(btn,qty=>qty+Number(btn.dataset.delta)); return; }
  const run=()=>{
    pendingActions++;
    act(btn.dataset.action,btn.dataset.id,btn.dataset.day?Number(btn.dataset.day):undefined)
      .catch(error=>flash(error.message)).finally(()=>{ pendingActions--; });
  };
  if (dialog.contains(btn) && ['circle-open','x-discover','product','plan-edit','x-import','circle-media','outing-circle',
      'map-circle','personal-booth','public-cover','menu-revision','convert-items','refresh-menu','retry-menu','media-retry','media-online','choose-cover','known-menu'].includes(btn.dataset.action)) {
    return requestDialogClose(run);
  }
  run();
});
// The worker can change while a purchase or a scan is in progress. Keep using
// this document until the new controller confirms its version and we are idle.
const updateInterval=30*60*1000;
const updateIdle=5000;
let updateTimer, readyVersion=0, lastActivity=Date.now(), reloading=false;
const resumeView=history.state?.comitomoUpdate;
const returningFromUpdate=resumeView?.event===EVENT;
if (resumeView) {
  const {comitomoUpdate,...rest}=history.state;
  history.replaceState(rest,'');
}
function updateBlocked() {
  return checkingVersion || dialog.open || coverPreview.open || typing() || ui.q || routeQuery ||
    document.activeElement?.isContentEditable || workingForms.size || pendingActions ||
    viewerRequest || viewerLoading || emailForCode || root.querySelector('input[name=email]')?.value ||
    saveFailed || needsSync() || conflict || syncPromise || teamMutationBusy ||
    backupExporting || backupRestoring || artworkBatch || watchBusy ||
    hasUnlockedProviders();
}
function applyWhenIdle() {
  clearTimeout(updateTimer);
  if (reloading || readyVersion<=releases[0].version || document.visibilityState!=='visible' || !navigator.onLine) return;
  const idleIn=lastActivity+updateIdle-Date.now();
  if (idleIn>0 || updateBlocked()) {
    updateTimer=setTimeout(applyWhenIdle,Math.max(1000,idleIn));
    return;
  }
  // Save only navigation state. Do not persist drafts, search terms or credentials.
  const {tab,mode,day,allCircles}=ui;
  try {
    history.replaceState({...history.state,comitomoUpdate:{event:EVENT,tab,mode,day,allCircles,scroll:scrollY}},'');
  } catch { return; }
  reloading=true;
  location.reload();
}
function startUpdates(sw) {
  const markActivity=()=>{lastActivity=Date.now();};
  for (const event of ['pointerdown','pointerup','keydown','input','scroll','focusout','close']) {
    document.addEventListener(event,markActivity,{capture:true,passive:true});
  }
  const askVersion=()=>{
    try { sw.controller?.postMessage({type:'comitomo-version'}); } catch { /* Controller being replaced. */ }
  };
  sw.addEventListener('message',event=>{
    const {type,version}=event.data || {};
    if (event.source!==sw.controller || type!=='comitomo-version' || !Number.isSafeInteger(version)) return;
    if (readyVersion!==version) {
      readyVersion=version;
      markActivity();
    }
    applyWhenIdle();
  });
  sw.addEventListener('controllerchange',()=>{
    readyVersion=0;
    clearTimeout(updateTimer);
    askVersion();
  });
  let probe, lastProbe=0;
  async function check() {
    if (document.visibilityState!=='visible' || !navigator.onLine) return;
    askVersion();
    if (probe || checkingVersion || Date.now()-lastProbe<1500) return;
    lastProbe=Date.now();
    try {
      probe=sw.getRegistration(appBase);
      const registration=await probe;
      if (registration?.scope!==new URL(appBase,location.href).href || registration.updateViaCache!=='none') {
        await sw.register('./sw.js',{updateViaCache:'none'});
      } else if (!registration.installing && !registration.waiting) {
        await registration.update();
      }
      askVersion();
    } catch { /* Offline or incomplete rollout: keep the current shell. */ }
    finally { probe=null; }
  }
  const resume=()=>{
    if (document.visibilityState!=='visible') return;
    markActivity();
    void check();
  };
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('pageshow',event=>{ if (event.persisted) resume(); });
  window.addEventListener('online',resume);
  setInterval(check,updateInterval);
  void check();
}

let checkingVersion=false;
async function checkInstalledVersion() {
  const registration=await navigator.serviceWorker.getRegistration(appBase);
  if (!registration) return;
  if (!registration.installing && !registration.waiting) await registration.update();
  const worker=registration.installing || registration.waiting || registration.active;
  if (!worker || worker.state==='activated') return;
  await new Promise((resolve,reject)=>{
    const changed=()=>{
      if (worker.state!=='activated' && worker.state!=='redundant') return;
      worker.removeEventListener('statechange',changed);
      if (worker.state==='activated') resolve(); else reject(Error('Update failed'));
    };
    worker.addEventListener('statechange',changed);
    changed();
  });
}
async function reopenApp() {
  if (checkingVersion) return;
  checkingVersion=true;
  flash(tr('Checking for updates…'));
  let timeout;
  try {
    await Promise.race([checkInstalledVersion(),new Promise((_,reject)=>{
      timeout=setTimeout(()=>reject(Error('Update timed out')),20000);
    })]);
    location.assign(eventPath);
  } catch {
    flash(tr('Could not update. Your offline version is still available. Tap the logo to retry.'));
  } finally {
    clearTimeout(timeout);
    checkingVersion=false;
  }
}
root.addEventListener('click',event=>{
  if (event.target.closest('a.brand') && event.button===0 && !event.metaKey && !event.ctrlKey &&
      !event.shiftKey && !event.altKey && navigator.onLine && navigator.serviceWorker?.controller) {
    event.preventDefault();
    void reopenApp();
    return;
  }
// @standard
  if (event.target.closest('#chatgpt-sign-in')) openAppLogin(event);
// @endstandard
  if (event.target.closest('#email-change')) {
    emailForCode='';
    render();
    root.querySelector('[name=email]')?.focus();
  }
});
root.addEventListener('submit',async event=>{
  const formNode=event.target, type=formNode.dataset.form;
  if (viewer || !['email-request','email-verify'].includes(type)) return;
  event.preventDefault();
  const fields=new FormData(formNode);
  busy(formNode,true);
  try {
    if (type==='email-request') {
      const email=String(fields.get('email') || '').trim();
      await request('email/request',{email,lang:locale},{using:''});
      emailForCode=email;
      render();
      root.querySelector('[name=code]')?.focus();
    } else {
      await request('email/verify',{email:emailForCode,code:String(fields.get('code') || '').trim()},{using:''});
      emailForCode='';
      await loadCapabilities();
    }
  } catch(error) { if (formNode.isConnected) formError(formNode,tr(error.message)); }
  finally { busy(formNode,false); }
});
root.addEventListener('keydown',event=>{
  if (!['Enter',' '].includes(event.key) || !event.target.matches('.venue-marker,.venue-hall-hit')) return;
  event.preventDefault();
  event.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));
});
root.addEventListener('keydown',e=>{
  if (e.target.id==='route-query' && e.key==='Enter' && !e.isComposing) e.target.blur();
});
root.addEventListener('input',e=>{
  if (e.target.id==='route-query') return filterRoute(e.target.value);
  if (e.target.id!=='query') return;
  ui.q=e.target.value;
  const view=document.createElement('template');
  view.innerHTML=circleList(stateBoard());
  root.querySelector('#rows').innerHTML=view.content.querySelector('#rows').innerHTML;
});
root.addEventListener('change',e=>{
  const target=e.target;
  if (target.dataset.planChange) planChange(target,qty=>target.type==='checkbox'?(target.checked?Math.max(1,qty):0):target.value);
  if (['visibility','priority','stock','partner'].includes(target.id)) { ui[target.id]=target.value; render(); }
  if (target.id==='ui-language' && target.value!==locale) {
    rememberLanguage(target.value);
    const url=new URL(location.href);
    url.searchParams.set('lang',target.value);
    location.assign(url);
  }
  if (target.id==='event-selection' && editionExists(target.value) && target.value!==EVENT) location.assign(editionPath(target.value));
  if (target.id==='venue-hall') {
    mapGPS=null; ui.mapHall=target.value;
    ui.mapZoom=1;
    render();
    // Focusing the replacement select can reopen the native picker on iOS.
    root.querySelector('.route-map')?.focus({preventScroll:true});
  }
  if (target.id==='buyer') { ui.buyer=target.value; ui.mapHall=''; ui.mapZoom=1; ui.mapPin=null; render(); }
  if (target.dataset.action==='handoff') {
    if (target.checked) local.checks[target.dataset.id]=true; else delete local.checks[target.dataset.id];
    modify(true);
  }
});
dialog.addEventListener('submit',async event=>{
  event.preventDefault();
  if (!viewer) return;
  const formNode=event.target;
  const type=formNode.dataset.form;
  if (workingForms.has(formNode)) return;
  const fields=new FormData(formNode);
  const field = name=>String(fields.get(name) || '').trim();
  const value=(name,max=9999999)=>integer(field(name),0,max);
  const context=currentModal;
  busy(formNode,true);
  try {
    if (type==='convert-circles') {
      const selected=context.circles.filter((c,i)=>fields.has('circle'+i) && local.circles.includes(c) && canConvert(c));
      if (!selected.length) throw Error(tr('Select at least one circle.'));
      if (artworkBatch) throw Error(mediaStatus());
      return await runArtworkBatch(selected,{byName:true,refresh:true,convert:true});
    }
    if (type==='menu-revision') return await applyRevision(context,field);
    if (type==='convert-review') return await applyConversion(context,field);
// @standard submit
    if (type==='menu-image') return await reviewMenuImage(context,fields,event.submitter?.name==='scan');
    if (type==='menu-review') return await saveTrial(field,context);
    if (type==='provider-save' || type==='provider-unlock') {
      if (!keySetupEnabled()) return;
      const passphrase=String(fields.get('passphrase') || '');
      const active=()=>dialog.open && currentModal===context && keySetupEnabled();
      const applied=type==='provider-save'
        ? await saveKeys(field('x'),field('ai'),passphrase,fields.has('remember'),active)
        : await unlockKeys(passphrase,active);
      if (applied) { finishKeySetup(); flash(tr('Keys ready for this page.')); }
    }
// @endstandard
    else if (type==='backup-file') {
      const backup=await importBackup(fields.get('archive'));
      if (dialog.open && currentModal===context && viewer) previewBackup(backup);
    } else if (type==='backup-restore') await restorePersonalBackup(context.backup,fields);
    else if (type==='email-invite') {
      await request('email/invites',{action:'invite',email:field('email'),paid:fields.has('paid')},{using:''});
      await emailInviteForm();
      flash(tr('Beta email added.'));
    } else if (type==='email-send-code') {
      const statusNode=formNode.querySelector('[role="status"]');
      statusNode.hidden=true;
      formNode.querySelector('.form-error').hidden=true;
      const {result,providerStatus}=await request('email/invites',{action:'send-code',id:field('inviteId'),lang:locale},{using:''});
      if (result==='rejected') throw Error(tr('Brevo rejected the send request (HTTP {status}).',{status:providerStatus}));
      if (result==='cooldown') throw Error(tr('Wait one minute before sending another test code.'));
      if (result==='quota') throw Error(tr('Today\'s verification email limit has been reached.'));
      if (result!=='accepted') throw Error(tr('Email delivery is temporarily unavailable. Try again later.'));
      statusNode.hidden=false;
      statusNode.textContent=tr('Brevo accepted the email. Check the inbox. The code is valid for 10 minutes.');
    } else if (type?.startsWith('outing-')) await outings.submit(type,field,fields,context);
    else if (type==='support-create') {
      await supportMutation({action:'create',id:context.supportId,day:context.supportDay,zone:field('zone'),target:field('target'),amount:value('amount'),meeting:field('meeting')});
      finish(tr('Cash help requested.'));
    } else if (type==='team-stock' || type==='local-stock') {
      if (token!==context.team) throw Error(tr('Invalid stock update.'));
      const changes=context.items.flatMap(({key,at,sold},i)=>{
        const checked=fields.has('sold'+i);
        return checked===sold?[]:[{key,at,status:checked?'sold':'available'}];
      });
      if (!changes.length) return;
      if (type==='local-stock') {
        const booth=stateBoard(context.day).groups.find(row=>row.key===context.key);
        if (!booth || (token && booth.shared)) throw Error(tr('Invalid stock update.'));
        const circle=local.circles.find(c=>c.id===booth.id && c.day===context.day);
        const updates=changes.map(change=>{
          const item=booth.products.find(p=>purchaseTaskKey(booth,p)===change.key);
          const products=circle?.products.filter(p=>productKey(p)===item?.key && (!token || !sharedProduct(circle,p)));
          if (!products?.length || item.stockAt!==change.at) throw Error(tr('Invalid stock update.'));
          return {products,status:change.status};
        });
        for (const {products,status} of updates) for (const p of products) {
          p.stock=status;
          p.stockAt=Date.now();
          p.limit=null;
          delete p.stockSource;
        }
        return finish(tr('Saved on this device.'));
      }
      if (!token) throw Error(tr('Invalid stock update.'));
      if (!navigator.onLine) throw Error(tr('Connect to share stock updates.'));
      await teamMutation('day-coordination',{action:'stock',circleKey:context.key,day:context.day,changes});
      if (currentModal===context) finish(tr('Group stock updated.'));
    } else if (type==='purchase-task') {
      const request={...context.purchaseTask};
      if (context.claimIds) {
        request.allocations=context.claimIds.map(lineId=>({lineId,qty:Number(field('claim-'+lineId))})).filter(row=>row.qty);
        if (!request.allocations.length) throw Error(tr('Select at least one unit.'));
      }
      if (request.action==='take' && field('target')) request.buyer=field('target');
      await teamMutation('purchase-task',request);
      if (['claim','take'].includes(request.action)) restoreTaskStop(context.purchaseTask);
      finish(tr({claim:'Purchase claimed.',take:'Purchase taken over. Previous buyer notified.',accept:'Handover approved.',decline:'Handover declined.',cancel:'Handover withdrawal confirmed.',release:'Assignment released.'}[context.purchaseTask.action]));
    } else if (type==='settlement') {
      await teamMutation('settlement',context.settlement);
      finish(tr({send:'Payment recorded. Waiting for the recipient to confirm.',confirm:'Receipt confirmed and balance updated.',cancel:'Payment record cancelled.'}[context.settlement.action]));
    } else if (type==='support-report') {
      await supportMutation({action:'report',day:context.supportDay,zone:field('zone'),method:context.locationSource});
      finish(tr('Location shared with the group.'));
    } else if (type==='share-requests') {
      const circle=local.circles.find(c=>c.id===context.cid);
      if (!circle || (!circle.shared && !context.only) || placementPending(circle) || !hasPlanningGroup()) throw Error(tr('Share this circle with the group first.'));
      const selected=new Set(fields.getAll('request-item'));
      if (!selected.size) throw Error(tr('Select at least one item.'));
      if (context.only && (!selected.has(context.only) || !pendingRequests(circle).some(p=>p.id===context.only))) {
        throw Error(tr('Select at least one item.'));
      }
      const offered=context.only?[context.only]:[...formNode.querySelectorAll('[name=request-item]')].map(n=>n.value);
      shareRequests(circle,selected,new Set(offered));
      circle.shared=true;
      finish(tr('Circle saved.'),true);
    } else if (type==='circle') {
      const previous=local.circles.find(c=>c.id===context.cid);
      const c=previous || {id:id(),products:[],memo:'',catalog:''};
      const x=editedHandle(previous,field('x'));
      if (field('x')&&!x) throw Error(tr('Enter a valid X handle or profile URL.'));
      const booth=boothName(field('booth'));
      if (field('booth')&&!booth) throw Error(tr('Enter a booth number such as ア-14a or け07b.'));
      const catalog=catalogPage(field('catalog'));
      if (field('catalog')&&!catalog) throw Error(tr('Enter an HTTPS link to the official Circle.ms catalog.'));
      const shared=hasPlanningGroup() && fields.has('shared');
      const share=!!previous?.shared||shared;
      const day=value('day',3), hall=hallName(field('hall'));
      if (shared && (!day || c.inheritedFrom && !(hall && booth))) throw Error(tr('Confirm this edition’s date and booth before sharing the circle.'));
      const image=await prepareArtwork(fields.get('cover'));
      await saveArtwork('circle',c.id,image ?? (fields.has('remove-cover')?null:undefined));
      if (image || fields.has('remove-cover')) c.previewChange=image?'replace':'remove';
      if (image) { delete c.personalCover; delete c.recentCover; delete c.avatarCover; delete c.bookCover; delete c.placementImage; delete c.personalCoverChoices; delete c.personalCoverSource; }
      if (previous?.shared && (!shared || c.day!==day || c.hall!==hall || c.booth!==booth)) {
        for (const entry of local.completed || []) if (entry.circleId===c.id) delete entry.teamId;
      }
      if (previous?.shared && !shared) stopSharingCircle(c);
      if (!previous?.shared && shared) {
        const offered=new Set([...formNode.querySelectorAll('[name=request-item]')].map(n=>n.value));
        shareRequests(c,new Set(fields.getAll('request-item')),offered);
      }
      const priority=circlePriority(field('priority'));
      const edited=priority!==circlePriority(c.priority) || c.priorityEdited===true;
      if (c.boothSource && (c.day!==day || c.hall!==hall || c.booth!==booth || c.x!==x)) delete c.boothSource;
      let name=cleanName(field('name'));
      if (x && handle(c.x)!==x && accountLabel(name,c.x) && accountLabel(c.name,c.x)) name='@'+x;
      if (handle(c.x)!==x || (!x && (c.name!==name || circleArtist(c)!==cleanName(field('artist'))))) resetArtworkLookup(c);
      Object.assign(c,{name,artist:cleanName(field('artist')),day,hall,booth,x,catalog,memo:field('memo'),priority,priorityEdited:edited,shared,assignee:field('assignee')});
      delete c.reviewBooth;
      if (day && hall && booth) c.placementEdition=EVENT;
      else delete c.placementEdition;
      tidyCircleNames(c);
      if (!previous) local.circles.push(c);
      if (day) ui.day=day;
      else ui.allCircles=true;
      finish(tr('Circle saved.'),share);
    } else if (type==='gallery-memo') {
      const entry=planningItem(context.key);
      const memo=field('memo').slice(0,500);
      const product=entry.product || (memo && entry.original ? saveSampleItem(entry).product : null);
      if (product) product.memo=memo;
      finish(tr('Note saved.'));
    } else if (type==='product') {
      const c=local.circles.find(c=>c.id===context.cid);
      const previous=c.products.find(p=>p.id===context.pid);
      const values={name:cleanName(field('name')),kind:field('kind'),source:postUrl(field('source')),
        price:price(field('price')),qty:value('qty',99),stock:field('stock'),limit:['limited','low'].includes(field('stock'))?stockLimit(value('limit',99)):null,
        memo:field('memo').slice(0,500),
        shared:!previous?.privateHistory && fields.has('product-shared')};
      if (field('source')&&!values.source) throw Error(tr('Enter a valid X post URL.'));
      if (!previous?.privateHistory && c.products.some(p=>!p.privateHistory && p.id!==previous?.id && productKey(p)===productKey(values))) {
        throw Error(tr('An item with the same name and type already exists.'));
      }
      const line=previous && findLine(me()+':'+previous.id,c.day)?.line;
      if (values.qty<(line?.bought || 0)) throw Error(tr('Desired quantity cannot be below the quantity already bought.'));
      const image=await prepareArtwork(fields.get('product-art'));
      const draft={pid:previous?.id,values,image:image ?? (fields.has('remove-product-art')?null:undefined)};
      if (values.shared && !(previous && sharedProduct(c,previous))) {
        const candidate=await findPublicProduct(c,values);
        if (currentModal!==context) return;
        const differentImage=candidate?.art && JSON.stringify(candidate.art)!==JSON.stringify(previous?.art);
        if (candidate && ((candidate.price!=null && candidate.price!==values.price) || differentImage)) {
          productConflictForm(c,draft,candidate);
          return;
        }
      }
      await storeProduct(c,draft);
    } else if (type==='product-conflict') {
      const c=local.circles.find(c=>c.id===context.cid);
      const candidate=context.candidate;
      await storeProduct(c,context.draft,{
        ...(fields.has('use-price')?{price:candidate.price}:{}),
        ...(fields.has('use-art')?{art:candidate.art}:{})
      });
    } else if (type==='public-cover') {
      const c=local.circles.find(c=>c.id===context.cid);
      if (!c?.shared || !token) throw Error(tr('Online analysis is available for shared circles only.'));
      const source=postUrl(field('source'));
      if (field('source') && !source) throw Error(tr('Enter a valid X post URL.'));
      if (needsSync()) await sync();
      const result=await requestPublic('public-catalog/cover',{circleId:c.id,source});
      if (currentModal!==context || !c.shared) return;
      c.cover=result.cover; c.coverSource=result.source;
      const saved=modify(true); circleForm(c);
      if (saved) flash(tr(result.cached?'Used the cached public listing.':'Saved the public cover.'));
    } else if (type==='catalog') {
      const upload=fields.get('file');
      if (upload?.size>5_000_000) throw Error(tr('The file is over 5 MB. Split it before importing.'));
      const text=upload?.size?decodeCatalog(await upload.arrayBuffer()):field('text');
      if (!text) throw Error(tr('Choose a file or paste your favorites.'));
      const parsed=parseCatalog(text,ui.day,EVENT);
      if (!parsed.circles.length) throw Error(tr('No circles found. Check the headers or ensure each row contains a hall, booth, and circle name.'));
      catalogPreview(parsed);
    } else if (type==='catalog-confirm') {
      const {selected,mapping}=catalogSelection(context,fields);
      if (!selected.length) throw Error(tr('Select at least one circle.'));
      for (const c of selected) tidyCircleNames(c);
      const touched=new Set();
      const apply=planner=>{
        planner.catalogColors={...planner.catalogColors,...Object.fromEntries([...mapping].filter(([color])=>color))};
        return mergeCatalogCircles(planner.circles,selected,mapping,fields.has('overwrite-labels'),touched);
      };
      let changes,removed=false;
      const nextDay=days=>days.length && !days.includes(ui.day)?days[0]:ui.day;
      const clearSamples=localDemo || containsDemoData();
      if (clearSamples) {
        const cleanup=await savePlannerChanges(viewer,{clearSamples:true,editActive:doc=>{
          changes=apply(doc.local);
          doc.day=nextDay(changes.days);
        }});
        removed=cleanup.removed;
      } else {
        changes=apply(local);
        ui.day=nextDay(changes.days);
      }
      ui.tab='circles';
      const message=tr('Added {added}, updated {updated}, already registered {unchanged}.',changes);
      if (clearSamples) { dialog.close(); render(); flash(removed?message+' '+tr(importCleanupDone):message); }
      else { dialog.close(); if (!modify(false)) return; flash(message); }
      const ids=local.circles.filter(c=>{
        if (!touched.has(c.id)) return false;
        if (!c.artworkCheckedAt || pendingPhoto(c)) return true;
        const missing=missingArtwork(c);
        return (missing.cover || missing.menu || needsCrops(c) || !c.day || c.reviewBooth) &&
          (c.mediaNextAt || 0)<=Date.now();
      }).map(c=>c.id);
      if (ids.length) checkImported(ids,true);
    } else if (type==='personal-booth') {
      const circle=local.circles.find(c=>c.id===context.cid && !c.shared);
      if (!circle || !needsPersonalPlacement(circle)) return;
      const account=handle(circle.x);
      const result=await request('personal/placement',{event:EVENT,account,allowDayOnly:true},{using:''});
      if (currentModal!==context || !local.circles.includes(circle) || circle.shared || handle(circle.x)!==account) return;
      const entry=result.placements?.find(e=>e.placement.day===circle.day);
      const status=entry || result.status==='found'?fillInheritedBooth(circle,entry || result):result.placements?'ambiguous':result.status;
      (local.boothSearch ||= {})[account]={status,retryAt:result.retryAt};
      if (status==='found') ui.day=circle.day;
      finish(tr(status==='found'?'Saved on this device.':boothLookupLabels[status]));
    } else if (type==='recrop-menu') {
      await refreshSheet(local.circles.find(c=>c.id===context.cid),fields,context);
    } else if (type==='circle-media') {
      const circle=local.circles.find(c=>c.id===context.cid);
      if (!circle) return;
      if (!fields.get('cover')?.size && !fields.get('menu')?.size) throw Error(tr('Choose an image.'));
      const [coverFile,menuFile]=await Promise.all([prepareArtwork(fields.get('cover')),prepareArtwork(fields.get('menu'),undefined,3200)]);
      if (currentModal!==context || !local.circles.includes(circle)) return;
      const files=new Map();
      if (coverFile) files.set('circle:'+circle.id,coverFile);
      if (menuFile) {
        files.set('menu:'+circle.id,menuFile);
        for (const type of savedMenuTypes(circle.id)) files.set(type+':'+circle.id,null);
      }
      await saveArtworkBatch(files);
      if (coverFile) { circle.previewChange='replace'; queueTeamImages(); }
      if (coverFile) { delete circle.personalCover; delete circle.recentCover; delete circle.avatarCover; delete circle.bookCover; delete circle.placementImage; delete circle.personalCoverChoices; delete circle.personalCoverSource; }
      if (menuFile) {
        delete circle.menuRevision; delete circle.reviewedMenuSource; delete circle.menuSource; delete circle.menuArt; delete circle.localMenuCount;
        delete circle.analysisPending; delete circle.analysisIssue; delete circle.analysisRetryAt;
      }
      if (currentModal===context) finish(tr('Saved on this device.'));
    } else if (type==='x-cover-confirm') {
      const circle=local.circles.find(c=>c.id===context.cid);
      if (!circle) return;
      const selected=context.choices[Number(field('photo'))];
      const blob=await prepareArtwork(await readPublicPhoto(artworkUrl(selected.url)),selected.box);
      if (currentModal!==context || !local.circles.includes(circle)) return;
      await saveArtwork('circle',circle.id,blob);
      if (currentModal!==context) return;
      rememberCover(circle,context.result,selected);
      circle.previewChange='replace';queueTeamImages();
      if (!circle.shared) circle.x ||= context.account;
      finish(tr('Saved on this device.'));
    } else if (type==='x-discover') {
      const inputAccount=field('account');
      const accountIsPost=!!postUrl(inputAccount);
      const inputPost=field('source') || (accountIsPost?inputAccount:'');
      const source=postUrl(inputPost);
      const postAccount=inputPost.match(/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/(\w{1,15})\/status\//i)?.[1];
      const account=handle(inputAccount && !accountIsPost?inputAccount:source && postAccount);
      if (!account) throw Error(tr('Enter a valid X handle or profile URL.'));
      if (field('source') && !source) throw Error(tr('Enter a valid X post URL.'));
      const circle=local.circles.find(c=>c.id===context.cid);
      const lookup=!offlineOnly() && viewer.paid!==false;
      if (liveEdition() && !circle) return await trialService.preview(account,source,context);
      if (lookup && circle && !navigator.onLine) throw Error(tr('Connect to search X, or save the account first.'));
      if (lookup && field('asset')==='cover' && circle) {
        const result=await requestPublic('public-catalog/find-cover',{account,event:EVENT,...(source?{source}:{})},{using:''});
        if (currentModal===context) coverSelection(circle,account,result);
        return;
      }
      const known=EVENT==='C108' && c108Samples.find(s=>s.x===account && (!source || postUrl(s.source)===source));
      if (!circle) {
        const result=known?{circle:known,source:known.source,menuArt:{url:known.products[0].art.url},items:known.products,cached:true}:
          {circle:{name:'@'+account},items:[],accountOnly:true,pendingSource:source};
        let message;
        if (offlineOnly()) message=tr('Date unconfirmed');
        else if (!lookup) message=tr('Live X and AI access is not enabled for this beta account.');
        else if (!navigator.onLine) message=tr('Offline');
        else {
          try {
            let found=await request('personal/placement',{event:EVENT,account,allowDayOnly:true},{using:''});
            if (found.placements?.length) {
              result.placements=found.placements;
              found={...found,...found.placements[0],status:'found'};
            }
            if (found.artist && !result.circle.artist) result.circle={...result.circle,artist:xDisplayName(found.artist,EVENT).artist};
            if (found.status==='found' && placementSource(found.source,account) &&
                (eventDays.includes(found.placement?.day) || (!found.placement?.day && corporateHall(found.placement?.booth,EVENT)))) {
              result.circle={...result.circle,...(result.circle.day && result.circle.day!==found.placement.day?{booth:'',hall:''}:{}),...found.placement};
              if (found.circleName && result.circle.name==='@'+account) result.circle.name=cleanName(found.circleName);
              result.placementSource=placementSource(found.source,account);
              result.placement=found.placement;
              if (found.placement.day) message=tr(postUrl(found.source)?'Attendance day announced on X: {date}':'Attendance day in the X display name: {date}',{date:dateLabel(found.placement.day)});
            } else message=tr(found.status==='ambiguous'?'X has conflicting booth announcements. Check the posts.':'No X announcement confirmed an attendance day for this edition.');
          } catch (error) {
            message=tr('The attendance day lookup on X could not be completed.')+' '+error.message;
          }
        }
        if (currentModal===context) discoveryPreview(account,result,null,message);
        return;
      }
      const result=lookup ? await requestPublic('public-catalog/discover',{account,event:EVENT,...(source?{source}:{})},{using:''}) : {circle:{name:'@'+account},items:[],accountOnly:true};
      if (currentModal===context) discoveryPreview(account,result,circle || local.circles.find(c=>placementPending(c) && c.x===account));
    } else if (type==='x-discover-confirm') {
      const {account,result}=context;
      const draft={name:cleanName(field('name') || result.circle.name || '@'+account),x:account,day:value('day',DAYS.length),hall:hallName(field('hall')),booth:boothName(field('booth'))};
      if (field('booth') && !draft.booth) throw Error(tr('Enter a booth number such as ア-14a or け07b.'));
      if (!context.cid && alternateHandle({...draft,products:[]})) {
        throw Error(tr('To change the X account, go back to search and enter the new handle.'));
      }
      if (result.placements && result.menuArt && result.menuDay && result.menuDay!==draft.day) {
        throw Error(tr('Check the booth before updating the menu.'));
      }
      const clearSamples=localDemo || containsDemoData();
      const importedIds=new Set(),albums=new Map();
      const save=planner=>{
        const selected=result.placements?.length && result.menuArt?{...context,result:{...result,items:dailyItems(result.items,draft.day)}}:context;
        const first=mergeDiscoveredCircle(planner,draft,selected);
        importedIds.add(first.circle.id);
        for (const entry of extraDays(result,account,draft.day)) {
          if (fields.has('also-'+entry.placement.day)) {
            if (first.circle.excludedDays) first.circle.excludedDays=first.circle.excludedDays.filter(day=>day!==entry.placement.day);
            const extra=addExtraDay(planner,entry,first.circle,account);
            if (extra) {
              importedIds.add(extra.circle.id);
              const sheet=artworkForDay(result,entry.placement.day);
              if (liveEdition() && !result.postOnly && handle(result.account)===account && handle(extra.circle.x)===account &&
                  sheet.menuArt && !differentPlacement(extra.circle,sheet)) albums.set(extra.circle,result);
            }
          } else {
            first.circle.excludedDays ||= [];
            if (!first.circle.excludedDays.includes(entry.placement.day)) first.circle.excludedDays.push(entry.placement.day);
          }
        }
        return first;
      };
      let imported,removed=false;
      if (clearSamples) {
        const cleanup=await savePlannerChanges(viewer,{clearSamples:true,editActive:doc=>{
          imported=save(doc.local);
          doc.day=imported.circle.day || ui.day;
          doc.allCircles=!imported.circle.day;
        }});
        removed=cleanup.removed;
      } else imported=save(local);
      const {circle,existing}=imported;
      if (circle.day) ui.day=circle.day;
      ui.tab='circles'; ui.mode='prep'; ui.allCircles=!circle.day; ui.q=''; ui.visibility='all'; ui.stock='all'; ui.priority='all';
      dialog.close();
      if (clearSamples) { render(); if (liveEdition()) trialService.saved(circle,result); }
      else if (!modify(false)) return;
      if (circle.shared) queueTeamImages();

      const pending=!circle.day;
      const row=root.querySelector('#rows [data-action="circle-open"][data-id="'+CSS.escape(circle.id)+'"]');
      row?.focus({preventScroll:true});
      row?.scrollIntoView({block:'center'});
      flash([circle.name,tr(existing?'Already in this edition’s list.':'Circle saved.'),pending?tr('Confirm this edition'):dateLabel(circle.day),removed && tr(importCleanupDone)].filter(Boolean).join(' · '));

      // The live account preview already fetched both assets in one quota slot.
      if (albums.size) await runArtworkBatch([...albums.keys()],{background:true,checkLatest:true,albums});
      if (!context.cid && (!liveEdition() || result.postOnly)) checkImported(importedIds);
    } else if (type==='x-import') {
      const c=local.circles.find(c=>c.id===context.cid);
      const source=postUrl(field('source')), description=field('description');
      if (field('source')&&!source) throw Error(tr('Enter a valid X post URL.'));
      const method=field('method')||'local';
      let result;
      if (method==='local') result={items:localItems(description),source};
      else if (liveEdition() && trialService.real(c)) result=await trialService.items(c,method,source,description);
      else {
        if (!c.shared || !token) throw Error(tr('Online analysis is available for shared circles only.'));
        if (needsSync()) await sync();
        result=await requestPublic('import-x',{circleId:c.id,source:method==='account'?'':source,description,account:method==='account'});
      }
      if (currentModal!==context) return;
      if (!result.items.length) throw Error(tr('No items found. Try a more specific description and prices.'));
      modal(tr('Confirm items to add'),form('x-confirm',('<p class="form-note">'+tr('Review the item names and prices and select what to add. Each selected item defaults to one.')+'</p>')+
        analysisNote(result)+
        result.items.map((p,i)=>'<label class="transfer"><input type="checkbox" name="item'+i+'" checked>'+productArtwork(p,'',true,false)+'<span class="grow"><strong>'+esc(p.name)+'</strong><p>'+esc([p.kind==='set'?tr('Set'):tr('Single'),p.price==null?tr('Price to confirm'):yen(p.price),p.stock==='sold'?tr('sold out'):''].filter(Boolean).join(' · '))+'</p></span></label>').join(''),tr('Add selected items')),{cid:c.id,items:result.items,source:result.source,shared:!liveEdition() && method!=='local',savePhotos:liveEdition() && method!=='local'});
    } else if (type==='x-confirm') {
      const c=local.circles.find(c=>c.id===context.cid);
      const selected=context.items.filter((_,i)=>fields.has('item'+i));
      if (!selected.length) throw Error(tr('Select at least one item.'));
      if (context.shared && !c.shared) throw Error(tr('Online analysis is available for shared circles only.'));
      putProducts(c,selected,context.source,context.shared);
      for (const item of selected) {
        const p=c.products.find(p=>!p.privateHistory && productKey(p)===productKey(item));
        if (!p.qty) p.qty=1;
      }
      modify(context.shared && c.shared); if (context.savePhotos) await cacheDiscoveryArtwork(c,c.products);
      if (currentModal!==context) return;
      circleForm(c); flash((tr('Added')+' ')+selected.length+(' '+tr('items.')));
    } else if (type==='purchase-batch') {
      const {circle,product}=findTask(context.key,context.day) || {};
      if (!canRecordPurchase(product)) throw Error(tr('The buyer for this item has changed.'));
      if (product.stock==='sold' && !fields.has('partialSet')) throw Error(tr('Sold out'));
      const rows=purchaseBatchRows(product);
      if (context.taskRevision!==product.task?.revision || context.allocationState!==allocationState(rows) || rows.some(r=>!fields.has('allocation-'+r.line.id))) throw Error(tr('The remaining quantity changed. Check it before recording.'));
      const total=Number(field('total'));
      const max=rows.reduce((sum,row)=>sum+row.max,0);
      const allocations=rows.map(row=>({...row,qty:Number(field('allocation-'+row.line.id))}));
      if (!Number.isInteger(total) || total<0 || total>max || allocations.some(row=>!Number.isInteger(row.qty) || row.qty<0 || row.qty>row.max)) {
        throw Error(tr('The remaining quantity changed. Check it before recording.'));
      }
      if (allocations.reduce((sum,row)=>sum+row.qty,0)!==total) throw Error(tr('The allocated quantities must add up to the total bought.'));
      const reason=field('reason');
      if (total<max && !shortageReasons.includes(reason)) throw Error(tr('Choose a reason for the shortfall. Group members will see what is still needed.'));
      const added=purchaseLot(fields,allocations.reduce((n,r)=>n+Math.max(0,r.qty-r.current),0));
      const stamp=Date.now();
      const changes=allocations.filter(row=>row.qty!==row.current).map(row=>{
        const old=local.claims[row.line.id];
        const lots=row.receipt?receiptLots(row.receipt,Math.min(row.qty,row.current)):[];
        if (row.qty>row.current) lots.push({...added,qty:row.qty-row.current});
        return [row.line.id,row.qty?{...packReceiptLots(lots),at:old?.at || stamp,part:old?old.part===true:true}:null];
      });
      for (const [key,claim] of changes) {
        if (claim) local.claims[key]=claim;
        else delete local.claims[key];
      }
      const lines=new Set(product.lines.map(line=>line.id));
      const gap=allocations.find(row=>row.qty<row.max);
      const shortfalls=(local.shortfalls || []).filter(report=>report.day!==circle.day || !lines.has(report.lineId) ||
        (!gap && product.stock==='sold' && report.reason==='sold'));
      if (gap) shortfalls.unshift({id:id(),lineId:gap.line.id,day:circle.day,reason,at:stamp,taskRevision:product.task?.revision || 0});
      local.shortfalls=shortfalls.slice(0,100);
      if (total) (local.currentSpot ||= {})[circle.day]={at:Date.now(),hall:circle.hall,booth:circle.booth};
      finish(tr('Purchase quantities and allocation recorded.'),true);
    } else if (type==='buy') {
      const result=findLine(context.lineId,context.day);
      if (!result || !maxRecorded(result.line)) throw Error(tr('The buyer for this item has changed.'));
      const {line,c}=result;
      const lots=Array.from({length:context.lotCount},(_,i)=>{
        const suffix=i?'-'+i:'';
        return purchaseLot(fields,Number(field('qty'+suffix)),suffix);
      });
      if (lots.some(lot=>!Number.isInteger(lot.qty) || lot.qty<0)) throw Error(tr('The remaining quantity changed. Check it before recording.'));
      const purchase=packReceiptLots(lots.filter(lot=>lot.qty));
      const {qty}=purchase;
      if (qty>maxRecorded(line)) throw Error(tr('The remaining quantity changed. Check it before recording.'));
      if (qty) (local.currentSpot ||= {})[c.day]={at:Date.now(),hall:c.hall,booth:c.booth};
      if (c.shared) {
        const old=local.claims[line.id];
        if (qty) local.claims[line.id]={...purchase,at:old?.at || Date.now(),part:old?old.part===true:true};
        else delete local.claims[line.id];
      } else storePrivateReceipt(line.product,purchase);
      finish(tr('Purchase updated.'),c.shared);
    } else if (type==='profile') {
      const name=field('name').slice(0,32);
      if (!name) throw Error(tr('Enter the group name and your nickname.'));
      const original=formNode.elements.namedItem('name').defaultValue;
      const attendance=()=>JSON.stringify([local.activeDays,local.tickets || {},local.starts || {}]);
      const before=attendance();
      if (name!==original) local.name=name;
      local.attendanceSet=true;
      local.activeDays=eventDays.filter(n=>fields.has('day'+n));
      local.tickets=Object.fromEntries(eventDays.map(day=>[day,entryTicket(field('ticket'+day))]).filter(([,ticket])=>ticket));
      local.starts=Object.fromEntries(eventDays.map(day=>[day,hallName(field('start'+day))]).filter(([,hall])=>hall));
      const rename=name!==original && snapshot?{from:original,only:before===attendance()}:null;
      finish(tr('Attendance, tickets and starting halls saved.'),true,rename);
    } else if (type==='create' || type==='join') {
      const invite=field('invite').match(/(?:^|#invite=)([a-f0-9]{64})$/)?.[1];
      if (type==='join'&&!invite) throw Error(tr('Enter a valid invite link or code.'));
      if (type==='join' && field('invite').includes('#invite=')) {
        const link=new URL(field('invite'),location.origin);
        const event=link.searchParams.get('event')||defaultEdition;
        if (event!==EVENT && editionExists(event)) {
          location.assign(appBase+'?event='+event+'#invite='+invite);
          return;
        }
      }
      let connected;
      try {
        connected=await connectTeam(type==='create'?'team':'join',type==='create'?{team:field('team'),name:field('name'),event:EVENT,inviteMode:'reusable'}:{invite,name:field('name'),event:EVENT});
      } catch (error) {
        const target=error.data?.event;
        if (type!=='join' || error.code!==409 || target===EVENT || !editionExists(target)) throw error;
        location.assign(editionPath(target)+'#invite='+invite);
        return;
      }
      finish(type==='create'?tr('Group created.'):tr('Group joined.'));
      if (connected.invite && connected.reusable) {
        const stored=rememberInvite(connected.invite);
        const ref=await inviteRef(connected.invite);
        if (token===connected.token && !dialog.open) teamInviteModal({code:connected.invite,ref,stored});
      }
    }
  } catch(error) { if (dialog.contains(formNode)) formError(formNode,tr(error.message)); }
  finally { busy(formNode,false); }
});
function redrawSavedArtwork() {
  if (artworkRedrawPending && !dialog.open && !coverPreview.open && !typing()) render();
}
dialog.addEventListener('close',()=>{
  if (!dialog.open && currentModal.groupRoom) { rooms.close();render(); }
  if (!dialog.open) { if (currentModal.providerSettings || currentModal.invitePanel) dialog.replaceChildren(); currentModal={}; redrawSavedArtwork(); }
});
coverPreview.addEventListener('close',redrawSavedArtwork);
root.addEventListener('focusout',()=>{ if (artworkRedrawPending) setTimeout(redrawSavedArtwork,0); });
function clearViewer() {
// @standard
  lockKeys();
// @endstandard
  if (artworkBatch) artworkBatch.stopped=true;
  viewer=null;
  token=''; memberId=''; snapshot=null;
  resetPreviews();
  local=blank(); saved={local,token:''};
  localKey=''; priorKey=''; snapshotKey=''; teamVisit=''; syncedMembership='';
  foldedItems.clear();
  if (coverPreview.open) coverPreview.close();
  if (dialog.open) dialog.close();
  dialog.replaceChildren();
  currentModal={};
  toast.hidden=true;
  clearArtwork();
  render();
}
function forgetGallerySession() {
  try { sessionStorage.removeItem(gallerySession); } catch {}
}
function changeGallerySession(account,auth) {
  const revision=id();
  try { localStorage.setItem(gallerySessionChange,JSON.stringify({account,revision,auth})); } catch {}
  return revision;
}
function rememberGallerySession(profile) {
  const active=read(gallerySessionChange);
  const rev=active?.account===profile.id && active.auth===profile.auth?active.revision:changeGallerySession(profile.id,profile.auth);
  try { sessionStorage.setItem(gallerySession,JSON.stringify({viewer:profile,rev})); } catch {}
}
async function signOutGallery() {
  if (viewer.auth==='email') {
    await request('email/sign-out',{},{using:''});
    signedOutHere=true;
    forgetGallerySession();
    changeGallerySession(null);
    clearViewer();
    location.assign(editionPath(EVENT));
    return;
  }
  signedOutHere=true;
  forgetGallerySession();
  changeGallerySession(null);
  clearViewer();
// @standard
  location.assign('/signout-with-chatgpt?return_to='+encodeURIComponent(editionPath(EVENT)));
// @endstandard
}
function offlineViewer() {
  try {
    const session=read(gallerySession,sessionStorage), active=read(gallerySessionChange);
    if (!active?.account || !active.revision) return null;
    const id=active.account;
    const auth=active.auth || (session?.rev===active.revision?session.viewer?.auth:undefined);
    // This only selects an existing device cache. Network privileges require a fresh server response.
    const profile={id,auth,local:id==='local',paid:false};
    return localStorage.getItem(profileEditionKey(EVENT,profile))?profile:null;
  } catch { return null; }
}
let restoredView=false;
function openViewer(profile) {
  if (viewer?.id===profile.id) { viewer=profile; return; }
  if (previousViewer) {
    clearViewer();
    location.reload();
    return;
  }
  viewer=profile;
  previousViewer=viewer.id;
  try { moveLegacyEditions(localStorage,Object.keys(editions),viewer); } catch {}
  localKey=profileEditionKey(EVENT,viewer);
  restoreFolds();
  priorKey=priorEdition && profileEditionKey(priorEdition,viewer);
  snapshotKey=localKey+':team-cache';
  const stored=read(localKey);
  saved=stored || {local:blank(randomNickname()),token:''};
  const inherited=carryFromPrevious(saved.local);
  local=saved.local;
  token=localDemo?'':saved.token || '';
  snapshot=token?saved.snapshot || read(snapshotKey):null;
  memberId=snapshot?.myId || saved.memberId || '';
  writePending=!!saved.pending;
  pendingRename=token && saved.memberId===memberId && (writePending || saved.pendingSave)?saved.pendingRename || null:null;
  conflict=!!saved.conflict;
  pendingSave=saved.pendingSave || null;
  queuedRevision=saved.queuedRevision ?? (writePending?memberRevision(snapshot):null);
  syncNickname(snapshot);
  ui.day=eventDays.includes(saved.day)?saved.day:defaultDay;
  // Keep undated imports discoverable, but discard stale all-days filters on a dated list.
  ui.allCircles=saved.allCircles!==false && local.circles.some(circle=>!circle.day);
  ui.seen=Number(saved.seen) || 0;
  ui.monitor=!!saved.monitor;
  ui.sortColumn=Object.hasOwn(sortColumns,saved.sortColumn)?saved.sortColumn:'';
  ui.sortDesc=!!saved.sortDesc;
  if (location.hash==='#team') ui.tab='team';
  // Older demo versions could save a blank planner before sample groups existed.
  const seedDemo=localDemo && !local.demoGroup && local.circles.length===0 && !read(demoOptOutKey);
  if (seedDemo) enterDemoGroup();
  else if (localDemo && local.demoGroup) snapshot=demoGroup(EVENT).snapshot;
  if (repairArtworkMatches(local) || seedDemo || !stored) persist();
  const stoppedSharing=!hasPlanningGroup() && stopSharingCircles();
  if (inherited.changed || stoppedSharing) modify(inherited.shared,false);
  if (returningFromUpdate && !restoredView) {
    restoredView=true;
    if (['circles','team','ledger','route'].includes(resumeView.tab)) ui.tab=resumeView.tab;
    if (['prep','day'].includes(resumeView.mode)) ui.mode=resumeView.mode;
    if (eventDays.includes(resumeView.day)) ui.day=resumeView.day;
    ui.allCircles=ui.tab==='circles' && ui.mode==='prep' && ui.allCircles && !!resumeView.allCircles;
    requestAnimationFrame(()=>window.scrollTo(0,resumeView.scroll || 0));
  }
  render();
  // Older versions skipped some crops. Recover them from the matching saved sheet
  // before scheduling any network work, including when launched offline.
  const planner=local;
  artworkReady=loadArtwork(viewer).then(async()=>{
    await repairMultiDayProfiles(planner,profile.id);
    let repairing=false;
    for (const circle of planner.circles) {
      if (local!==planner || viewer?.id!==profile.id || backupRestoring) return;
      if (circle.menuArt?.url && localArtwork('menu',circle.id) && pendingCrops(circle)) {
        if (!repairing && !dialog.open && !typing()) render();
        repairing=true;
        await downloadMissingArtwork(circle,circle.products,true);
      }
    }
  });
  artworkReady.then(()=>{ if (viewer?.id===profile.id) { if (!dialog.open && !typing()) render(); } }).catch(()=>{});
  if (!localDemo && location.hash.startsWith('#invite=')) act('join').catch(error=>flash(error.message));
  const link=location.hash.match(/^#(support|task|stock|meeting)=([123])(?:&at=(\d{13}))?$/);
  if (link && eventDays.includes(Number(link[2]))) {
    if (link[1]==='task') {
      history.replaceState(history.state,'',location.pathname+location.search);
      openTaskAlert(Number(link[2]),Number(link[3]));
    } else act(link[1]==='meeting'?'outing-meeting-day':link[1]+'-day',link[2]);
  }
  if (token && !localViewOnly) reconnect();
}
function loadCapabilities(background=false) {
  if (localDemo) {
    can = {x:false, ai:false, sync:false, emailLogin:false};
    viewerLoading = false;
// @standard start
    openViewer({id:'pages-demo:'+appBase, paid:false});
// @endstandard
    return Promise.resolve();
  }
  if (signedOutHere || viewerRequest) return viewerRequest;
  if (viewer && (!navigator.onLine || (background && Date.now()-verifiedAt<300000))) return Promise.resolve();
  viewerRequest=(async()=>{
    let profile;
    try {
      if (!navigator.onLine) throw Error('offline');
      const data=await request('capabilities',undefined,{using:''});
      if (signedOutHere) return;
      if (data?.viewer!==null && !data?.viewer?.id) throw Error('Invalid session response');
      can=data;
      profile=can.viewer;
      verifiedAt=Date.now();
      networkDown=false;
      if (profile) rememberGallerySession(profile);
      else {
        if (viewer || offlineViewer()) changeGallerySession(null);
        forgetGallerySession();
      }
    } catch(error) {
      if (error.code===401 || error.code===403) {
        if (viewer || offlineViewer()) changeGallerySession(null);
        forgetGallerySession();
      } else {
        if (viewer) { networkDown=true; return; }
        profile=offlineViewer();
      }
    }
    if (signedOutHere) return;
    viewerLoading=false;
    const resumed=localViewOnly;
    localViewOnly=!!profile && can.viewer?.id!==profile.id;
    if (profile) {
      openViewer(profile);
      if (resumed && !localViewOnly && token && viewer?.id===profile.id) reconnect();
      if (viewer?.id===profile.id) restoreQuotaNotices(can.viewer?.id===profile.id?can.creditAlertWindow:0);
      if (viewer?.id===profile.id && can.viewer?.id===profile.id && updateArtworkAllowance(local,can.xManualDailyLimit)) {
        persist();
      }
    }
    else if (viewer) { clearViewer(); return; }
    if (!dialog.open && !typing()) render();
  })().finally(()=>{
    viewerRequest=null;
  });
  return viewerRequest;
}
const cachedProfile=!localDemo && offlineViewer();
if (cachedProfile) {
  localViewOnly=true;
  viewerLoading=false;
  openViewer(cachedProfile);
} else render();
void loadCapabilities();
if ('serviceWorker' in navigator) {
  startUpdates(navigator.serviceWorker);
  navigator.serviceWorker.addEventListener('message',event=>{
    const {type,event:edition,day}=event.data || {};
    const action={cash:'support-day','cash-support':'support-day',task:'task-day',stock:'stock-day',meeting:'outing-meeting-day'}[type];
    if (action && edition===EVENT && eventDays.includes(day)) {
      if (type==='task') openTaskAlert(day,event.data.taskAt);
      else act(action,day);
    }
  });
}
function reconnect() {
  if (!viewer || localViewOnly) return;
  if (needsSync() && !conflict) quietlySync(); else refresh();
}
setInterval(()=>{
  if (!token || localViewOnly || !navigator.onLine || document.visibilityState!=='visible') return;
  if (teamMutationBusy || Date.now()-lastRefresh < (ui.mode==='day' || ['route','team'].includes(ui.tab) ? 3800 : 11500)) return;
  if (needsSync() && !conflict) quietlySync(); else refresh(true);
},4000);
setInterval(()=>{
  refreshDayHint();
  runWatch();
  if (!dialog.open && !typing() && ui.tab==='route' && document.visibilityState==='visible') {
    const due=root.querySelector('.route-change[data-remind-at]');
    if (due && Number(due.dataset.remindAt)<=Date.now()) {
      render();
      flash(tr('Time to revisit')+' · '+due.querySelector('b').textContent);
    } else if (outings.timed() || root.querySelector('[data-aisle-expiry]')) render();
  }
},30000);
window.addEventListener('online',()=>{
  networkDown=false;
  queueMissingImages();
  void loadCapabilities()?.then(()=>reconnect());
});
window.addEventListener('offline',()=>render());
window.addEventListener('pagehide',()=>{
// @standard
  lockKeys();
// @endstandard
  if (currentModal.providerSettings && dialog.open) { dialog.replaceChildren(); dialog.close(); }
});
window.addEventListener('hashchange',()=>{
  if (!localDemo && viewer && !dialog.open && /^#invite=[a-f0-9]{64}$/.test(location.hash)) {
    act('join').catch(error=>flash(error.message));
  }
});
window.addEventListener('storage',event=>{
  if (localKey && event.key===foldKey()) restoreFolds();
  if (currentModal.invitePanel && event.key===inviteKey()) {
    dialog.close();
    flash(tr('The code changed. Open invite management again.'));
  }
  if (localDemo && event.key===localKey && hasDemoData(local) && event.newValue) {
    const updated=JSON.parse(event.newValue);
    if (updated.local && !hasDemoData(updated.local)) { location.reload(); return; }
  }
// @standard
  if (keySetupEnabled() && (event.key===vaultName || event.key===null)) {
    lockKeys(); void loadCapabilities(); return;
  }
// @endstandard
  if (!localDemo && (event.key===gallerySessionChange || event.key===null)) {
    const active=read(gallerySessionChange);
    if (!viewer || active?.account===viewer.id) return;
    signedOutHere=true;
    forgetGallerySession();
    viewerLoading=false;
    clearViewer();
    return;
  }
  if (!viewer || !priorKey || event.key!==priorKey) return;
  const changed=carryFromPrevious(saved.local);
  if (!changed.changed) return;
  modify(changed.shared,false);
  if (!dialog.open && !typing()) render();
});
document.addEventListener('visibilitychange',()=>{
  if (document.visibilityState!=='visible') return;
  restoreFolds();
  refreshDayHint();
  if (ui.tab==='route' && !dialog.open && !typing() && root.querySelector('[data-aisle-expiry]')) render();
  void loadCapabilities(true)?.then(()=>reconnect());
});
window.addEventListener('pageshow',event=>{ restoreFolds(); refreshDayHint(); if (event.persisted) void loadCapabilities(true); });
