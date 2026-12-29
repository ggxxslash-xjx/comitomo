import {receiptLots,packReceiptLots,buildBoard,menuPages,boothName,circlePriority,entryTicket,hallName,handle,postUrl,stockLimit,stockState} from './core.js';
import {publicLink,giftPolicies,scheduleStates,clockMinutes} from './day-plans.js';
import {editions,editionExists} from './events.js';
import {readZip,writeZip} from './zip.js';

const manifestPath='comitomo-backup.json';
const mediaTypes={jpg:'image/jpeg',png:'image/png',webp:'image/webp'};
const imagePath=/^artwork\/(circle|product|menu(?:_[\w-]+)?)\/([a-z0-9][a-z0-9_-]{0,79})\.(jpg|png|webp)$/i;
const idPattern=/^[a-z0-9][a-z0-9_-]{0,79}$/i;
const invalid=()=>Error('Choose a valid コミとも backup.');
const object=value=>!!value && typeof value==='object' && !Array.isArray(value);
const validId=value=>typeof value==='string' && idPattern.test(value);
const text=(value,max=160)=>typeof value==='string'?value.slice(0,max):'';
const number=(value,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(value) && value>=0 && value<=max?value:null;
const bool=value=>value===true;
const list=value=>Array.isArray(value)?value:[];
const opts=(value,values)=>values.includes(value)?value:values[0];
const pairs=value=>object(value)?Object.entries(value):[];
const safeKey=key=>key && key.length<=500 && !['__proto__','constructor','prototype'].includes(key);
function mapFields(value,read,allowed=safeKey) {
  return Object.fromEntries(pairs(value).flatMap(([key,item])=>{
    if (!allowed(key)) return [];
    const entry=read(item);
    return entry===null?[]:[[key,entry]];
  }));
}
function imageMetadata(value) {
  if (!/^https:\/\/pbs\.twimg\.com\/media\/[\w-]+\.(?:jpg|jpeg|png|webp)$/.test(text(value?.url,300))) return undefined;
  const width=number(value.width,20000),height=number(value.height,20000),box=value.box;
  const cropped=width && height && Array.isArray(box) && box.length===4 && box.every(n=>number(n,1000)!==null) &&
    box[2] && box[3] && box[0]+box[2]<=1000 && box[1]+box[3]<=1000;
  return {url:value.url,...(cropped?{width,height,box:[...box]}:{})};
}
function menuMetadata(circle) {
  const pages=menuPages(circle);
  if (!pages.length) return {};
  if(!pages[0].url)return {localMenuCount:pages.length};
  return {menuArt:{url:pages[0].url,...(pages.length>1?{pages:pages.slice(1).map(p=>p.url)}:{})}};
}
function itemRecord(source,claim) {
  if (!object(source) || !validId(source.id) || !text(source.name).trim()) throw invalid();
  const bought=number(source.bought,99) || 0;
  const personalReceipt=number(claim?.qty,99)>bought;
  const purchased=personalReceipt?claim.qty:bought;
  const record=personalReceipt?claim:source;
  const {qty, ...details}=packReceiptLots(receiptLots({...record,qty:purchased}));
  const art=imageMetadata(source.art);
  return {id:source.id,name:text(source.name),kind:opts(source.kind,['single','set']),
    qty:Math.max(number(source.qty,99) || 0,purchased),bought:purchased,...details,
    price:number(source.price,9999999),shared:false,memo:text(source.memo,500),stock:stockState(source.stock),limit:stockLimit(source.limit),
    stockAt:number(source.stockAt) || 0,source:postUrl(source.source),
    ...(art?{art}:{}),...(bool(source.adult)?{adult:true}:{}),...(bool(source.keepPrivate)?{keepPrivate:true}:{}),...(bool(source.privateHistory)?{privateHistory:true}:{})};
}
function circleRecord(source,days,receiptFor) {
  if (!object(source) || !validId(source.id) || !text(source.name).trim() || !Array.isArray(source.products)) throw invalid();
  const cover=imageMetadata(source.cover);
  const inherited=editionExists(source.inheritedFrom)?source.inheritedFrom:'';
  const carried=editionExists(source.carriedFrom)?source.carriedFrom:'';
  const catalog=publicLink(source.catalog);
  return {id:source.id,name:text(source.name),artist:text(source.artist,160),x:handle(source.x),day:days.includes(source.day)?source.day:0,hall:hallName(source.hall),
    booth:boothName(source.booth),priority:circlePriority(source.priority),priorityEdited:bool(source.priorityEdited),shared:false,
    memo:text(source.memo,1000),catalog:/^https:\/\/(?:webcatalog\.|www\.)?circle\.ms\//.test(catalog)?catalog:'',
    ...(editionExists(source.placementEdition)?{placementEdition:source.placementEdition}:{}),...(source.reviewBooth?{reviewBooth:true}:{}),
    boothSource:postUrl(source.boothSource),menuSource:postUrl(source.menuSource),
    personalCoverSource:postUrl(source.personalCoverSource),linkedMenuPost:postUrl(source.linkedMenuPost),placementImage:bool(source.placementImage),
    latestMenuSource:postUrl(source.latestMenuSource),menuAnalyzedPost:postUrl(source.menuAnalyzedPost),artworkCheckedAt:number(source.artworkCheckedAt) || 0,
    ...menuMetadata(source),
    ...(imageMetadata(source.personalCover)?{personalCover:imageMetadata(source.personalCover)}:{}),
    ...(cover?{cover,coverSource:postUrl(source.coverSource)}:{}),...(inherited?{inheritedFrom:inherited}:{}),...(carried?{carriedFrom:carried}:{}),
    products:source.products.map(product=>itemRecord(product,source.shared && product?.shared!==false?receiptFor(product?.id):null))};
}
function outingRecords(data) {
  const time=value=>clockMinutes(value)===null?'':value;
  const read=(field,project,keys=validId)=>mapFields(data?.[field],value=>object(value)?project(value):null,keys);
  return {
    gift:read('gift',r=>({item:text(r.item),recipient:text(r.recipient,80),kind:opts(r.kind,['gift','letter']),
      policy:opts(r.policy,giftPolicies),source:publicLink(r.source),packed:bool(r.packed),done:bool(r.done),later:bool(r.later)})),
    reservation:read('reservation',r=>({item:text(r.item),deadline:time(r.deadline),credential:text(r.credential,500),done:bool(r.done)})),
    timing:read('timing',r=>({status:opts(r.status,scheduleStates),time:time(r.time),source:publicLink(r.source),
      note:text(r.note,160),at:number(r.at) || 0})),
    later:read('later',r=>({item:text(r.item),circle:text(r.circle),url:publicLink(r.url),source:publicLink(r.source),
      day:number(r.day,3) || 0,done:bool(r.done),at:number(r.at) || 0}),safeKey)
  };
}
// A portable record of my part of the group, never a membership or sync document.
// Project again on import: even a hand-edited ZIP cannot introduce a live task or identity.
function cleanGroup(record,days) {
  if (!object(record) || !number(record.at,8640000000000000)) return undefined;
  const items=list(record.items).filter(row=>object(row) && days.includes(row.day) && text(row.circle) && text(row.item)).map(row=>{
    const wanted=number(row.wanted)||0;
    return {day:row.day,circle:text(row.circle),item:text(row.item),wanted,bought:Math.min(wanted,number(row.bought)||0),
      assigned:bool(row.assigned),helped:number(row.helped)||0,remaining:number(row.remaining)||0};
  });
  return {at:record.at,name:text(record.name,80),members:number(record.members)||0,owner:bool(record.owner),
    shared:number(record.shared)||0,items};
}
export function backupGroup(event,state) {
  const {local,memberId:id,snapshot}=state;
  const days=editions[event].days.map((_,i)=>i+1);
  const mine=state.token && id && snapshot?.myId===id && snapshot.team?.event===event &&
    list(snapshot.members).find(m=>m.id===id);
  const circles=local.circles.filter(c=>c.shared);
  if (local.demoGroup || (!mine && !circles.length)) return cleanGroup(local.groupArchive,days);
  const members=mine?snapshot.members.map(m=>m.id===id?{...m,claims:local.claims,activeDays:local.activeDays}:m):[];
  const items=[];
  for (const day of days) {
    const board=buildBoard({...local,circles},members,id || 'self',day,{},mine?list(snapshot.tasks):[]);
    for (const group of board.groups.filter(g=>g.shared)) for (const product of group.products) {
      let wanted=0,bought=0,helped=0,remaining=0;
      for (const line of product.lines) {
        if (line.owner===board.myId) {
          wanted+=line.qty;
          bought+=line.bought;
        } else {
          for (const receipt of line.receipts) if (receipt.buyer===id) helped+=receipt.qty;
          if (line.parts) remaining+=line.parts.find(part=>part.buyer===id)?.qty || 0;
          else if (product.explicit && product.buyer===id) remaining+=line.qty-line.bought;
        }
      }
      if (wanted || helped || remaining) items.push({day,circle:group.name,item:product.name,wanted,bought,
        assigned:product.explicit || remaining>0,helped,remaining});
    }
  }
  return cleanGroup({at:Date.now(),name:mine?snapshot.team.name:'',members:members.length,
    owner:mine?.role==='owner',shared:circles.length,items},days);
}
export function backupEdition(event,saved) {
  if (!editionExists(event) || !object(saved) || !object(saved.local) || !Array.isArray(saved.local.circles)) throw invalid();
  const local=saved.local,days=editions[event].days.map((_,i)=>i+1);
  const dayKey=key=>days.some(day=>String(day)===key);
  const groupArchive=cleanGroup(local.groupArchive,days);
  const receiptFor=id=>saved.memberId?local.claims?.[saved.memberId+':'+id]:null;
  const circles=local.circles.map(circle=>circleRecord(circle,days,receiptFor));
  const circleIds=new Set(circles.map(circle=>circle.id)),products=circles.flatMap(circle=>circle.products);
  if (circleIds.size!==circles.length || new Set(products.map(p=>p.id)).size!==products.length) throw invalid();
  const notes=list(local.notices).filter(n=>n && circleIds.has(n.circleId) && days.includes(n.day)).slice(0,100);
  return {day:days.includes(saved.day)?saved.day:days[0],local:{
    name:text(local.name,32),circles,
    activeDays:Array.isArray(local.activeDays)?days.filter(day=>local.activeDays.includes(day)):days,
    starts:mapFields(local.starts,v=>hallName(text(v))||null,dayKey),tickets:mapFields(local.tickets,v=>entryTicket(v)||null,dayKey),
    ...(groupArchive?{groupArchive}:{}),
    claims:{},checks:{},
    visited:mapFields(local.visited,items=>list(items).map(item=>text(item,500)).filter(Boolean),dayKey),
    currentSpot:mapFields(local.currentSpot,item=>object(item)?{hall:hallName(item.hall),booth:boothName(item.booth)}:null,dayKey),
    completed:list(local.completed).filter(item=>item && circleIds.has(item.circleId) && number(item.at))
      .map(({circleId,at})=>({circleId,at})).slice(0,60),
    notices:notes.map(n=>({id:text(n.id,500),circleId:n.circleId,day:n.day,at:number(n.at) || 0,title:text(n.title),item:text(n.item),
      source:postUrl(n.source),stock:stockState(n.stock),limit:stockLimit(n.limit),
      ...(n.type==='timing'?{type:'timing',status:opts(n.status,scheduleStates),time:clockMinutes(n.time)===null?'':n.time}:{}),
      ...(n.type==='gift'?{type:'gift',policy:opts(n.policy,giftPolicies)}:{})})),
    inheritedCircleIds:list(local.inheritedCircleIds).filter(validId),
    catalogColors:mapFields(local.catalogColors,item=>typeof item==='string'?circlePriority(item):null),
    outings:outingRecords(local.outings)
  }};
}
export function backupArtworkKeys(editions) {
  return [...new Set(Object.values(editions).flatMap(entry=>entry.local.circles.flatMap(circle=>
    ['circle:'+circle.id,'menu:'+circle.id,...menuPages(circle).slice(1).map(p=>p.type+':'+circle.id),...circle.products.map(product=>'product:'+product.id)])))];
}
export async function exportBackup(source,artwork,{includeGroup=true}={}) {
  const chapters=Object.fromEntries(pairs(source).map(([event,state])=>{
    const chapter=backupEdition(event,state);
    if (includeGroup) chapter.local.groupArchive=backupGroup(event,state);
    else delete chapter.local.groupArchive;
    return [event,chapter];
  }));
  const index=new Set(backupArtworkKeys(chapters));
  const manifest={format:'comitomo-personal',version:1,createdAt:new Date().toISOString(),editions:chapters};
  if (!Object.keys(chapters).length) throw invalid();
  const serialized=new TextEncoder().encode(JSON.stringify(manifest));
  const entries=new Map([[manifestPath,serialized]]);
  for (const [key,blob] of artwork) {
    const type=Object.keys(mediaTypes).find(ext=>mediaTypes[ext]===blob.type);
    if (type && index.has(key)) entries.set('artwork/'+key.replace(':','/')+'.'+type,blob);
  }
  return writeZip(entries);
}
function verifyImage(bytes,ext) {
  if (!bytes.length) return false;
  const signature=start=>String.fromCharCode(...bytes.subarray(start,start+4));
  if (ext==='jpg') return bytes[0]===255 && bytes[1]===216 && bytes[2]===255;
  if (ext==='png') return bytes[0]===137 && signature(1)==='PNG\r' && bytes[5]===10 && bytes[6]===26 && bytes[7]===10;
  return signature(0)==='RIFF' && signature(8)==='WEBP';
}
export async function importBackup(file) {
  let entries;
  try { entries=await readZip(file,{asBlobs:true}); }
  catch(error) { throw error instanceof TypeError?invalid():error; }
  const content=entries.get(manifestPath);
  if (!content) throw invalid();
  let meta;
  try { meta=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await content.arrayBuffer())); }
  catch { throw invalid(); }
  if (meta?.format!=='comitomo-personal' || meta.version!==1 || !object(meta.editions)) throw invalid();
  const chapters=Object.fromEntries(pairs(meta.editions).map(([event,entry])=>[event,backupEdition(event,entry)]));
  if (!Object.keys(chapters).length) throw invalid();
  const known=new Set(backupArtworkKeys(chapters)), artwork=new Map();
  for (const [path,blob] of entries) {
    if (path===manifestPath) continue;
    const found=path.match(imagePath);
    if (!found) throw invalid();
    const [,kind,id,ext]=found;
    const key=kind+':'+id;
    if (!known.has(key) || artwork.has(key) || !verifyImage(new Uint8Array(await blob.slice(0,12).arrayBuffer()),ext)) throw invalid();
    artwork.set(key,blob.slice(0,blob.size,mediaTypes[ext]));
  }
  return {editions:chapters,artwork};
}
function uniqueEntries(items,key) {
  return [...new Map(items.map(item=>[key(item),item])).values()];
}
export function hasEntryPlan(event,state) {
  const local=state?.local;
  return !!(state?.token || local?.attendanceSet || Object.values(local?.starts || {}).some(Boolean) ||
    Object.values(local?.tickets || {}).some(entryTicket) ||
    (Array.isArray(local?.activeDays) && local.activeDays.length!==editions[event].days.length));
}
export function mergeBackup(current,incoming,{replacePlan=false}={}) {
  if (!current?.local) return {...incoming,local:{...incoming.local,attendanceSet:true}};
  const before=current.local, after=incoming.local;
  const productIds=new Set(before.circles.flatMap(circle=>circle.products.map(product=>product.id)));
  const circles=new Map(before.circles.map(circle=>[circle.id,circle]));
  for (const circle of after.circles) {
    const existing=circles.get(circle.id);
    const fresh=circle.products.filter(product=>!productIds.has(product.id));
    fresh.forEach(product=>productIds.add(product.id));
    circles.set(circle.id,existing?{...existing,artist:existing.artist || circle.artist,products:[...existing.products,...fresh]}:{...circle,products:fresh});
  }
  const keys=['visited','currentSpot','catalogColors'];
  const parts=Object.fromEntries(keys.map(key=>[key,{...after[key],...before[key]}]));
  // A connected account's attendance is shared. Never change it during a file import.
  if (!current.token) {
    for (const key of ['starts','tickets']) {
      const known=pairs(before[key]).filter(([,v])=>v);
      parts[key]=replacePlan?after[key]:{...after[key],...Object.fromEntries(known)};
    }
    if (replacePlan || !Array.isArray(before.activeDays)) parts.activeDays=after.activeDays;
    if (replacePlan) parts.attendanceSet=true;
  }
  if (after.groupArchive && !(before.groupArchive?.at>=after.groupArchive.at)) parts.groupArchive=after.groupArchive;
  const outings={...before.outings};
  for (const kind of Object.keys(after.outings)) outings[kind]={...after.outings[kind],...before.outings?.[kind]};
  return {...current,local:{...before,...parts,outings,circles:[...circles.values()],
    inheritedCircleIds:[...new Set([...after.inheritedCircleIds,...(before.inheritedCircleIds || [])])],
    completed:uniqueEntries([...after.completed,...list(before.completed)],entry=>(entry.teamId || '')+':'+entry.circleId).slice(-60),
    notices:uniqueEntries([...after.notices,...list(before.notices)],entry=>entry.id).sort((a,b)=>b.at-a.at).slice(0,100)
  }};
}
