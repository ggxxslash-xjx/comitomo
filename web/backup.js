import {menuPages,boothName,circlePriority,entryTicket,hallName,handle,postUrl,stockLimit,stockState} from './core.js';
import {publicLink,giftPolicies,scheduleStates,clockMinutes} from './day-plans.js';
import {editions,editionExists} from './events.js';
import {readZip,writeZip} from './zip.js';

const manifestPath='comitomo-backup.json';
const manifestLimit=5*1024*1024;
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
  const art=imageMetadata(source.art);
  return {id:source.id,name:text(source.name),kind:opts(source.kind,['single','set']),
    qty:Math.max(number(source.qty,99) || 0,purchased),bought:purchased,paid:number(personalReceipt?claim.paid:source.paid,9999999),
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
export function backupEdition(event,saved) {
  if (!editionExists(event) || !object(saved) || !object(saved.local) || !Array.isArray(saved.local.circles)) throw invalid();
  const local=saved.local,days=editions[event].days.map((_,i)=>i+1);
  const dayKey=key=>days.some(day=>String(day)===key);
  const receiptFor=id=>saved.memberId?local.claims?.[saved.memberId+':'+id]:null;
  const circles=local.circles.map(circle=>circleRecord(circle,days,receiptFor));
  const circleIds=new Set(circles.map(circle=>circle.id)),products=circles.flatMap(circle=>circle.products);
  if (circleIds.size!==circles.length || new Set(products.map(p=>p.id)).size!==products.length) throw invalid();
  const notes=list(local.notices).filter(n=>n && circleIds.has(n.circleId) && days.includes(n.day)).slice(0,100);
  return {day:days.includes(saved.day)?saved.day:days[0],local:{
    name:text(local.name,32),circles,
    activeDays:Array.isArray(local.activeDays)?days.filter(day=>local.activeDays.includes(day)):days,
    starts:mapFields(local.starts,hallName,dayKey),tickets:mapFields(local.tickets,entryTicket,dayKey),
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
export async function exportBackup(source,artwork) {
  const chapters=Object.fromEntries(pairs(source).map(([event,state])=>[event,backupEdition(event,state)]));
  const index=new Set(backupArtworkKeys(chapters));
  const manifest={format:'comitomo-personal',version:1,createdAt:new Date().toISOString(),editions:chapters};
  if (!Object.keys(chapters).length) throw invalid();
  const serialized=new TextEncoder().encode(JSON.stringify(manifest));
  if (serialized.length>manifestLimit) throw Error('The lists in this backup exceed 5 MB.');
  const entries=new Map([[manifestPath,serialized]]);
  for (const [key,blob] of artwork) {
    const type=Object.keys(mediaTypes).find(ext=>mediaTypes[ext]===blob.type);
    if (type && index.has(key)) entries.set('artwork/'+key.replace(':','/')+'.'+type,blob);
  }
  return writeZip(entries);
}
function verifyImage(bytes,ext) {
  if (!bytes.length || bytes.length>20_000_000) return false;
  const signature=start=>String.fromCharCode(...bytes.subarray(start,start+4));
  if (ext==='jpg') return bytes[0]===255 && bytes[1]===216 && bytes[2]===255;
  if (ext==='png') return bytes[0]===137 && signature(1)==='PNG\r' && bytes[5]===10 && bytes[6]===26 && bytes[7]===10;
  return signature(0)==='RIFF' && signature(8)==='WEBP';
}
export async function importBackup(file) {
  let entries;
  try { entries=await readZip(file); }
  catch(error) { throw error instanceof TypeError?invalid():error; }
  const content=entries.get(manifestPath);
  if (!content || content.length>manifestLimit) throw invalid();
  let meta;
  try { meta=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(content)); }
  catch { throw invalid(); }
  if (meta?.format!=='comitomo-personal' || meta.version!==1 || !object(meta.editions)) throw invalid();
  const chapters=Object.fromEntries(pairs(meta.editions).map(([event,entry])=>[event,backupEdition(event,entry)]));
  if (!Object.keys(chapters).length) throw invalid();
  const known=new Set(backupArtworkKeys(chapters)), artwork=new Map();
  for (const [path,bytes] of entries) {
    if (path===manifestPath) continue;
    const found=path.match(imagePath);
    if (!found) throw invalid();
    const [,kind,id,ext]=found;
    const key=kind+':'+id;
    if (!known.has(key) || artwork.has(key) || !verifyImage(bytes,ext)) throw invalid();
    artwork.set(key,new Blob([bytes],{type:mediaTypes[ext]}));
  }
  return {editions:chapters,artwork};
}
function uniqueEntries(items,key) {
  return [...new Map(items.map(item=>[key(item),item])).values()];
}
export function mergeBackup(current,incoming) {
  if (!current?.local) return incoming;
  const before=current.local, after=incoming.local;
  const productIds=new Set(before.circles.flatMap(circle=>circle.products.map(product=>product.id)));
  const circles=new Map(before.circles.map(circle=>[circle.id,circle]));
  for (const circle of after.circles) {
    const existing=circles.get(circle.id);
    const fresh=circle.products.filter(product=>!productIds.has(product.id));
    fresh.forEach(product=>productIds.add(product.id));
    circles.set(circle.id,existing?{...existing,artist:existing.artist || circle.artist,products:[...existing.products,...fresh]}:{...circle,products:fresh});
  }
  const keys=['starts','tickets','visited','currentSpot','catalogColors'];
  const parts=Object.fromEntries(keys.map(key=>[key,{...after[key],...before[key]}]));
  const outings={...before.outings};
  for (const kind of Object.keys(after.outings)) outings[kind]={...after.outings[kind],...before.outings?.[kind]};
  return {...current,local:{...before,...parts,outings,circles:[...circles.values()],
    inheritedCircleIds:[...new Set([...after.inheritedCircleIds,...(before.inheritedCircleIds || [])])],
    completed:uniqueEntries([...after.completed,...list(before.completed)],entry=>(entry.teamId || '')+':'+entry.circleId).slice(-60),
    notices:uniqueEntries([...after.notices,...list(before.notices)],entry=>entry.id).sort((a,b)=>b.at-a.at).slice(0,100)
  }};
}
