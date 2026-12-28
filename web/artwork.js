import {t,matchesTranslation} from './locale.js';
// Only small group previews live here. Keep them out of personal artwork and backups.
let previewDatabase;
export async function groupImages(scope,allowed,loaded,writes,current) {
  const found=new Map();
  if (!scope) return found;
  try {
    previewDatabase??=new Promise((resolve,reject)=>{
      const open=indexedDB.open('comitomo-group-images',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('images');
      open.onsuccess=()=>resolve(open.result);
      open.onerror=()=>reject(open.error);
    });
    const db=await previewDatabase;
    if (!current()) return found;
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('images','readwrite'), store=tx.objectStore('images');
      tx.oncomplete=resolve;
      tx.onabort=()=>reject(tx.error);
      const prefix=scope+':';
      if (writes) {
        for (const [tag,bytes] of writes) if (allowed.has(tag)) store.put(bytes,prefix+tag);
        return;
      }
      const keys=store.getAllKeys(IDBKeyRange.bound(prefix,prefix+'\uffff'));
      keys.onsuccess=()=>{
        for (const key of keys.result) {
          const tag=key.slice(prefix.length);
          if (!allowed.has(tag)) store.delete(key);
          else if (!loaded.has(tag)) {
            const file=store.get(key);
            file.onsuccess=()=>{ if (file.result?.byteLength) found.set(tag,file.result); };
          }
        }
      };
    });
  } catch { /* Private browsing or full storage: keep the in-memory previews. */ }
  return found;
}

// Display only. A monogram is never a cached image or a completed cover lookup.
const graphemes=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
export function circleInitial(name) {
  const text=String(name ?? '').trim();
  return graphemes?.segment(text).containing(0)?.segment ?? Array.from(text)[0] ?? '';
}

export const xCreditNotice='Live searches are paused because the site has run out of X API credits or usage allowance.';
export const hasCreditPause=local=>matchesTranslation(local.mediaError,xCreditNotice);

export const dailyXMessages=[
  'This account has reached the site’s daily X allowance.',
  'The site has reached its daily X allowance.',
  'The site has reached its daily artwork search allowance.'
];
export function clearXCreditAlert(local,at=Date.now()) {
  const paused=hasCreditPause(local);
  let changed=paused || !!local.xCreditRetryAt;
  for (const notice of local.notices) {
    if (notice.type==='x-credits' && !notice.resolvedAt) {
      notice.resolvedAt=at;
      changed=true;
    }
  }
  delete local.xCreditRetryAt;
  if (paused) {
    delete local.mediaRetryAt;
    delete local.mediaError;
  }
  return changed;
}

// Older versions saved the localized reason and reset time, but not the limit.
export function updateArtworkAllowance(local,limit) {
  // An explicit null is a server policy. Missing capabilities (offline) do not lift a pause.
  if (limit===null) {
    let changed=local.mediaXDailyLimit!==null;
    local.mediaXDailyLimit=null;
    if (dailyXMessages.some(reason=>matchesTranslation(local.mediaError,reason))) {
      delete local.mediaError;
      delete local.mediaRetryAt;
      changed=true;
    }
    for (const notice of local.notices || []) {
      if (notice.type==='x-site-limit' && !notice.resolvedAt && notice.retryAt>Date.now()) {
        notice.resolvedAt=Date.now();
        notice.read=true;
        changed=true;
      }
    }
    return changed;
  }
  if (!Number.isSafeInteger(limit) || limit<1 || local.mediaXDailyLimit===limit) return false;
  const previous=local.mediaXDailyLimit || 30;
  local.mediaXDailyLimit=limit;
  if (limit>previous && dailyXMessages.some(reason=>matchesTranslation(local.mediaError,reason))) {
    delete local.mediaError;
    delete local.mediaRetryAt;
  }
  return true;
}
const artworks = new Map();
let opening, profilePrefix='';
const prefixFor=viewer=>viewer.local?'':'viewer:'+viewer.id+':';
const asBlob=value=>value instanceof Blob?value:new Blob([value.bytes],{type:value.type});
function database() {
  if (!opening) opening = new Promise((resolve,reject)=>{
    const request=indexedDB.open('comitomo-artwork',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('art');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  return opening;
}
function updateUrl(key,blob) {
  const previous=artworks.get(key);
  if (previous) URL.revokeObjectURL(previous.url);
  if (blob) artworks.set(key,{url:URL.createObjectURL(blob),blob});
  else artworks.delete(key);
}
export const localArtwork = (type,id) => artworks.get(type+':'+id)?.url || '';
export const localArtworkBlob = (type,id) => artworks.get(type+':'+id)?.blob;
export function savedMenuTypes(id) {
  return [...artworks.keys()].filter(key=>key.startsWith('menu_') && key.endsWith(':'+id)).map(key=>key.split(':')[0]);
}
export function clearArtwork() {
  for (const {url} of artworks.values()) URL.revokeObjectURL(url);
  artworks.clear();
  profilePrefix='';
}
export async function loadArtwork(viewer) {
  clearArtwork();
  const prefix=prefixFor(viewer);
  profilePrefix=prefix;
  const db=await database();
  const migrate=!!prefix && viewer.importLegacy;
  const transaction=db.transaction('art',migrate?'readwrite':'readonly');
  const store=transaction.objectStore('art');
  const request=store.openCursor();
  return new Promise((resolve,reject)=>{
    request.onsuccess=()=>{
      const cursor=request.result;
      if (!cursor) return;
      const key=cursor.key;
      const legacy=typeof key==='string' && /^(circle|product|menu(?:_[\w-]+)?):/.test(key);
      const scoped=typeof key==='string' && !!prefix && key.startsWith(prefix);
      if ((legacy && (!prefix || migrate)) || scoped) {
        const value=cursor.value;
        const blob=asBlob(value);
        const localKey=scoped?key.slice(prefix.length):key;
        if ((!prefix || scoped) && profilePrefix===prefix) updateUrl(localKey,blob);
        if (migrate && legacy) {
          const existing=store.get(prefix+key);
          existing.onsuccess=()=>{
            if (existing.result===undefined) {
              store.put(value,prefix+key);
              if (profilePrefix===prefix) updateUrl(key,blob);
              store.delete(key);
            }
          };
        }
      }
      cursor.continue();
    };
    transaction.oncomplete=resolve;
    transaction.onabort=transaction.onerror=()=>reject(transaction.error);
  });
}

// Decode a sheet once. Normalized boxes are always applied to the source pixels.
export async function openArtwork(file) {
  if (!file?.size || file.size>20_000_000 || !/^image\/(?:png|jpe?g|webp|heic|heif|avif)$/.test(file.type)) {
    throw Error(t('Choose a supported image smaller than 20 MB.'));
  }
  const source=URL.createObjectURL(file);
  const img=new Image();
  img.src=source;
  try { await img.decode(); }
  catch { URL.revokeObjectURL(source); throw Error(t('Could not open this image. Try JPEG or PNG.')); }
  const width=img.naturalWidth, height=img.naturalHeight;
  async function crop(box,maxSide=1000,quality=0.86) {
    const [left,top,cropWidth,cropHeight]=box ? box.map((edge,index)=>edge*(index%2?height:width)/1000) : [0,0,width,height];
    const scale=Math.min(1,maxSide/Math.max(cropWidth,cropHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(cropWidth*scale));
    canvas.height=Math.max(1,Math.round(cropHeight*scale));
    try {
      const context=canvas.getContext('2d');
      context.imageSmoothingQuality='high';
      context.fillStyle='#fff';
      context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(img,left,top,cropWidth,cropHeight,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
      if (!blob || blob.size>20_000_000) throw Error(t('Could not process this image. Choose a different one.'));
      return blob;
    } finally { canvas.width=canvas.height=0; }
  }
  return {
    width,height,crop,
    // Only keep original bytes for public sheets. Local uploads are re-encoded.
    menu:()=>Math.max(width,height)<=4096 && /^image\/(?:png|jpeg|webp)$/.test(file.type)?file:crop(null,4096,0.95),
    product:box=>crop(box,1600,0.95),
    close:()=>URL.revokeObjectURL(source)
  };
}
export async function prepareArtwork(file,box,maxSide=1000) {
  if (!file?.size) return undefined;
  const image=await openArtwork(file);
  try { return await image.crop(box,maxSide); }
  finally { image.close(); }
}

export async function saveArtwork(type,id,blob) {
  if (blob!==undefined) await saveArtworkBatch(new Map([[type+':'+id,blob]]));
}

// One transaction keeps the previous sheet and all its crops intact on storage failure.
export async function saveArtworkBatch(files,current=()=>true) {
  const prefix=profilePrefix;
  const db=await database();
  const entries=[];
  for (const [key,blob] of files) entries.push({key,blob,value:blob && {bytes:await blob.arrayBuffer(),type:blob.type}});
  if (profilePrefix!==prefix || !current()) return false;
  await new Promise((resolve,reject)=>{
    const transaction=db.transaction('art','readwrite');
    const store=transaction.objectStore('art');
    for (const {key,value} of entries) {
      if (value) store.put(value,prefix+key);
      else store.delete(prefix+key);
    }
    transaction.oncomplete=resolve;
    transaction.onabort=transaction.onerror=()=>reject(Error(t('Could not save the image on this device.')));
  });
  if (profilePrefix!==prefix) return false;
  for (const {key,blob} of entries) updateUrl(key,blob);
  return true;
}

export async function backupArtwork(viewer,keys) {
  const files=new Map();
  if (!keys.length) return files;
  const db=await database(), prefix=prefixFor(viewer), transaction=db.transaction('art');
  const store=transaction.objectStore('art');
  return new Promise((resolve,reject)=>{
    for (const key of keys) {
      const request=store.get(prefix+key);
      request.onsuccess=()=>{ if (request.result) files.set(key,asBlob(request.result)); };
    }
    transaction.oncomplete=()=>resolve(files);
    transaction.onerror=transaction.onabort=()=>reject(Error(t('Could not read the images on this device.')));
  });
}
export async function restoreBackupArtwork(viewer,files,commit,deletions=new Set(),{replace=false}={}) {
  if (!files.size && !deletions.size) { commit(); return; }
  const entries=[];
  for (const [key,blob] of files) {
    if (deletions.has(key)) continue;
    entries.push({key,blob,value:{bytes:await blob.arrayBuffer(),type:blob.type}});
  }
  const prefix=prefixFor(viewer);
  const db=await database();
  const transaction=db.transaction('art','readwrite');
  const store=transaction.objectStore('art');
  return new Promise((resolve,reject)=>{
    const added=new Map();
    let remaining=entries.length+deletions.size, rollback, error;
    const settled=()=>{
      if (--remaining) return;
      try { rollback=commit(); }
      catch (failed) { error=failed; transaction.abort(); }
    };
    for (const key of deletions) store.delete(prefix+key).onsuccess=settled;
    for (const {key,blob,value} of entries) {
      const request=store.getKey(prefix+key);
      request.onsuccess=()=>{
        if (request.result!==undefined && !replace) { settled(); return; }
        const write=replace?store.put(value,prefix+key):store.add(value,prefix+key);
        write.onsuccess=()=>{ added.set(key,blob); settled(); };
      };
    }
    transaction.oncomplete=()=>{
      if (profilePrefix===prefix) {
        for (const key of deletions) updateUrl(key,null);
        for (const [key,blob] of added) updateUrl(key,blob);
      }
      resolve();
    };
    transaction.onabort=()=>{
      try { rollback?.(); } catch {}
      reject(error || Error(t('Could not save the image on this device.')));
    };
  });
}

export function catalogPage(value) {
  try {
    const url=new URL(String(value || ''));
    if (url.protocol==='https:' && ['webcatalog.circle.ms','circle.ms','www.circle.ms'].includes(url.hostname) && !url.username && !url.password) return url.href;
  } catch {}
  return '';
}
