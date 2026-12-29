const basePath = new URL(self.registration.scope).pathname;
const prefix = basePath === '/' ? 'comike-shell-v' : 'comitomo:' + basePath + ':shell-v';
const releaseHash = '';
const releaseVersion = 0;
self.addEventListener('message',event=>{
  if (event.data?.type==='comitomo-version') {
    event.source?.postMessage({type:'comitomo-version',version:releaseVersion});
  }
});
const cacheName = prefix + (releaseHash || 'dev');
const artworkCache = 'comike-c108-art';
const shell = ['/', '/style.css', '/app.js', '/group-chat.js', '/passages.js', '/passage-map.js', '/screen-fit.js', '/releases.js', '/outings.js', '/demo-group.js', '/provider-keys.js', '/day-plans.js', '/day-export.js', '/locale.js', '/translations.js', '/core.js', '/deployment.js', '/support.js', '/events.js', '/c108-samples.js', '/c108-data.js', '/c108-east.svg', '/c108-east7.svg', '/c108-west.svg', '/c108-south.svg', '/venue.js', '/venue-ids.js', '/venue-view.js', '/artwork.js', '/backup.js', '/zip.js', '/profile-storage.js', '/c109-data.js', '/c109-corporate.js', '/c109-east.svg', '/c109-east7.svg', '/c109-west.svg', '/c109-south.svg', '/hinata-64.png', '/hinata-180.png', '/hinata-192.png', '/hinata-512.png', '/app.webmanifest'].map(path => basePath + path.slice(1));
self.addEventListener('install',event=>{
  event.waitUntil(installShell());
});
async function installShell() {
  const url=basePath+'releases.js';
  const file=await fetch(url,{cache:'reload'});
  if (!file.ok) throw Error('Release unavailable');
  // A CDN may still be serving the previous release during rollout. Keep the
  // active worker and its offline data until the entire new shell is ready.
  if (releaseHash) {
    const digest=await crypto.subtle.digest('SHA-256',await file.clone().arrayBuffer());
    const actual=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
    if (actual!==releaseHash) throw Error('Offline release mismatch');
  }
  const cache=await caches.open(cacheName);
  await cache.addAll(shell.filter(path=>path!==url).map(path=>new Request(path,{cache:'reload'})));
  await cache.put(url,file);
  await self.skipWaiting();
}
async function activateShell() {
  const names=await caches.keys();
  await Promise.all(names.filter(name=>name.startsWith(prefix) && name!==cacheName).map(name=>caches.delete(name)));
  // Retire only the former built-in gallery, never user imports or other apps.
  if (basePath==='/' && names.includes(artworkCache)) {
    const cache=await caches.open(artworkCache);
    for (const key of await cache.keys()) {
      const url=new URL(key.url);
      if (url.origin===self.location.origin && url.pathname.startsWith('/api/c108-art/')) await cache.delete(key);
    }
    if (!(await cache.keys()).length) await caches.delete(artworkCache);
  }
  await self.clients.claim();
}
self.addEventListener('activate',event=>event.waitUntil(activateShell()));
self.addEventListener('fetch',event=>{
  if (event.request.method!=='GET') return;
  const url=new URL(event.request.url);
  if (url.origin!==self.location.origin) return;
  const path = url.pathname === basePath+'index.html' ? basePath : url.pathname;
  if (shell.includes(path)) {
    event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(path)) || fetch(event.request)));
  }
});
self.addEventListener('notificationclick',event=>{
  const data=event.notification.data || {};
  const day=data.supportDay ?? data.taskDay ?? data.meetingDay ?? data.stockDay;
  const type=data.supportDay?'cash':data.taskDay?'task':data.meetingDay?'meeting':'stock';
  const taskAt=type==='task' && Number.isSafeInteger(data.taskAt)?data.taskAt:0;
  const edition=data.event==='C108'?'C108':'C109';
  if (!data.provider && ![1,2,3].includes(day)) return;
  event.notification.close();
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(clients=>{
    const client=clients.find(window=>{
      const url=new URL(window.url);
      return url.origin===self.location.origin && url.pathname.startsWith(basePath) && (url.searchParams.get('event')||'C109')===edition;
    });
    if (client) {
      if (!data.provider) client.postMessage({type,day,event:edition,...(taskAt?{taskAt}:{})});
      return client.focus();
    }
    if (data.provider) return self.clients.openWindow(basePath+'?event='+edition);
    return self.clients.openWindow(basePath+'?event='+edition+'#'+(type==='cash'?'support':type)+'='+day+(taskAt?'&at='+taskAt:''));
  }));
});
