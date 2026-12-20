import {passageDay} from './events.js';
import {gpsZone,zoneLabel} from './support.js';
import {venueId as v} from './venue-ids.js';
import {t} from './locale.js';

const east=[v.east1,v.east2,v.east3,v.east7],west=[v.west1,v.west2],south=[v.south1,v.south2];
const halls=[...east,...west,...south];
const labels={
  gallery:'East Galleria',link:'Link Space',bridge:'North Concourse / bridge',
  central:'Entrance Hall',concourse:'South Concourse',atrium:'West Atrium',
  connector:'South connecting passage',upperWest:'West 3–4',upperSouth:'South 3–4',exit:'Exit · follow exit signs'
};
const places=[...halls,...Object.keys(labels)];
const floor=id=>['upperWest','upperSouth'].includes(id)?4:
  ['central','bridge','concourse','connector','exit'].includes(id)?2:1;
const title=id=>halls.includes(id)?zoneLabel(id):t(labels[id]);
const location=id=>title(id)+' · '+floor(id)+'F';
// Landmarks only. In particular no through-route via truck yards, re-entry gates,
// staff-only passages or East 4–6. Exit is a destination, never a shortcut.
const connections=[
  ...east.slice(0,3).map(h=>[h,'gallery']),[v.east7,'link'],['link','gallery'],
  ['gallery','bridge'],['bridge','central'],['central','exit'],['central','concourse'],
  ['concourse','atrium'],['concourse','upperWest'],['concourse','connector'],
  ...west.map(h=>['atrium',h]),...south.map(h=>['connector',h]),['connector','upperSouth']
];
export function passageRoute(start,end,avoid=new Set()) {
  if (!places.includes(start)||!places.includes(end)||start==='exit') return [];
  const seen=new Set([start]),queue=[[start]];
  for (const path of queue) {
    const last=path.at(-1);
    if (last===end) return path;
    if (avoid.has(last)||last==='exit') continue;
    for (const [a,b] of connections) {
      const next=a===last?b:b===last?a:null;
      if (next&&!seen.has(next)&&!avoid.has(next)) { seen.add(next); queue.push([...path,next]); }
    }
  }
  return [];
}
export function passageOrigin(zone,spot,stamp=Date.now()) {
  const recent=spot?.at<=stamp && stamp-spot.at<1200000 && halls.includes(spot.hall)?spot.hall:'';
  if (!zone) return recent;
  if (recent && recent[0]!==zone) return '';
  return recent; // A coarse district is not proof of a floor or a specific hall.
}
const clock=at=>new Date(at+9*3600000).toISOString().slice(11,16);
const action=(id,key,attr='')=>'<button type="button" data-path="'+id+'" '+attr+'>'+t(key)+'</button>';
const link=(url,text)=>'<a rel="noopener noreferrer" target="_blank" href="'+url+'">'+text+' ↗</a>';
const official='https://x.com/comiketofficial';
const status={closed:'Closure alert',oneway:'One-way alert',busy:'Crowding alert',check:'Check original'};
const selectable=places.filter(key=>key!=='exit');
function picker(id,label,selected,choices) {
  return '<label>'+t(label)+'<select data-path-select="'+id+'"><option value="">—</option>'+
    choices.map(key=>'<option value="'+key+'"'+(selected===key?' selected':'')+'>'+location(key)+'</option>').join('')+'</select></label>';
}

export function passageGuide(root,request,esc,persist) {
  let state, timer;
  const feeds=new Map();
  function stopGPS() {
    if (state?.watch!=null) navigator.geolocation?.clearWatch(state.watch);
    if (state) { state.watch=null; state.finding=false; state.geoRequest=null; }
  }
  function reset() { clearInterval(timer); stopGPS(); state=null; }
  const box=()=>root.querySelector('[data-guide-body]');
  function paint() {
    if (!box() || !state?.open) return;
    box().innerHTML=body(state);
  }
  function refresh(s) {
    if (s.pending || !s.enabled || !navigator.onLine || s.day!==passageDay()) return;
    s.pending=true;
    s.attempt=Date.now();
    paint();
    request('personal/passages',{event:'C109',day:s.day}).then(data=>{
      if (!Number.isFinite(data?.checked)||!Array.isArray(data.notices)) throw Error();
      feeds.set(s.day,data);
      s.feed=data;
      s.failed=false;
    }).catch(error=>{s.failed=true;s.auto=false;s.limited=error.code===429;})
      .finally(()=>{s.pending=false;if(state===s) paint();});
  }
  function tick() {
    const s=state;
    if (!s?.open||!box()||document.hidden) return;
    if (s.auto && Date.now()-s.attempt>=180000 && navigator.onLine && passageDay()===s.day) refresh(s);
    else if (!box().contains(document.activeElement) || document.activeElement.tagName!=='SELECT') paint();
  }
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden) stopGPS();
    else tick();
  });
  window.addEventListener('pagehide',stopGPS);
  window.addEventListener('offline',tick);
  window.addEventListener('online',tick);
  function body(s) {
    const now=Date.now(),today=passageDay()===s.day;
    const fresh=today && !s.failed && navigator.onLine && s.feed?.checked<=now && now-s.feed.checked<240000;
    const recent=passageOrigin('',s.spot,now);
    const avoided=new Set([...s.avoid].filter(([,until])=>until>now).map(([key])=>key));
    const notices=s.feed?.notices||[];
    // Keep prior restrictions visible on loss of connectivity. A reopening post
    // never silently overrides an earlier restriction or the user's own mark.
    for (const note of notices) if (['closed','oneway'].includes(note.kind)) {
      for (const key of note.sections) avoided.add(key);
    }
    if (s.autoOrigin && !recent) s.start='';
    const blocked=passageRoute(s.start,s.end).filter(id=>avoided.has(id));
    const route=passageRoute(s.start,s.end,avoided);
    const next=route[1];
    const warning=!navigator.onLine?'Offline · check signs':!today?'Event hours only':
      s.limited?'Daily limit reached':s.failed?'Cannot check notices':!fresh?'No fresh notices':'Limited official feed';
    const alerts=notices.filter(n=>/^\d{5,24}$/.test(n.id) && (n.general || n.sections.some(key=>labels[key])));
    return '<p class="guide-note">'+t('Follow staff first')+'</p>'+
      '<div class="guide-fields">'+picker('start','My location',s.start,selectable)+picker('end','Destination',s.end,places)+'</div>'+
      '<div class="guide-actions">'+action('gps',s.finding?'Locating…':'Locate once',s.finding||s.watch!=null?'disabled':'')+
      action('track',s.watch!=null?'Stop location':'Track area while open','aria-pressed="'+(s.watch!=null)+'"')+
      (recent?'<button type="button" data-path="recent">'+t('Last stop')+' · '+esc(s.spot.booth)+' '+clock(s.spot.at)+' JST</button>':'')+'</div>'+
      '<p class="form-note">'+t('Private position')+'</p>'+
      (s.zone?'<p>'+t('Approximate area')+' · '+zoneLabel(s.zone)+' · '+clock(s.located)+' JST · '+t(s.mismatch?'Locations disagree':'Confirm your hall')+'</p>':
        s.gpsFailed?'<p>'+t('Choose your hall manually')+'</p>':'')+
      '<div class="guide-status" role="status">'+t(warning)+(s.feed?' · '+clock(s.feed.checked)+' JST':'')+'</div>'+
      (alerts.length?'<div class="guide-alerts">'+alerts.map(n=>link(official+'/status/'+n.id,clock(n.at)+' JST · '+(n.sections.filter(k=>labels[k]).map(title).join(' / ')||t('Passage notice'))+' · '+t(status[n.kind]))).join('')+'</div>':'')+
      '<div class="guide-actions">'+link(official,'@comiketofficial')+link('https://www.comiket.co.jp/info-a/C109/C109CtlgNotes.pdf',t('Venue guide'))+
      (today&&s.enabled?action('refresh',s.pending?'Checking…':s.trial?'Check X (1 use)':'Check X',s.pending||!navigator.onLine?'disabled':'')+
      (!s.trial?action('auto',s.auto?'Stop automatic checks':'Check every 3 min','aria-pressed="'+s.auto+'"'):''):'')+'</div>'+
      '<details class="guide-avoid"'+(s.expanded?' open':'')+'><summary>'+t('Avoid for 20 min')+' · '+avoided.size+'</summary><div class="guide-actions">'+
      Object.keys(labels).map(id=>'<button type="button" data-path="avoid" data-node="'+id+'" aria-pressed="'+(s.avoid.get(id)>now)+'">'+title(id)+(s.avoid.get(id)>now?' · '+clock(s.avoid.get(id)):'')+'</button>').join('')+'</div></details>'+
      (s.start&&s.end?(route.length?'<ol class="guide-steps">'+route.map((id,i)=>'<li data-node="'+id+'"'+(i===1?' aria-current="step"':'')+'><span>'+floor(id)+'F</span><strong>'+title(id)+'</strong>'+
        (i && floor(id)!==floor(route[i-1])?' <b>'+(floor(id)>floor(route[i-1])?'↑':'↓')+'</b>':'')+'</li>').join('')+'</ol>'+
        (next==='exit'?'<p>'+t('Exit · follow exit signs')+'</p>':next?action('arrive','Reached next landmark','class="guide-next"'):'<p>'+t('Destination reached')+'</p>'):
        '<p class="guide-note">'+esc(blocked.map(title).join(' / '))+' · '+t('No verified bypass')+'</p>'):'');
  }
  root.addEventListener('change',event=>{
    const key=event.target.dataset.pathSelect;
    if (state && ['start','end'].includes(key)) {
      state[key]=event.target.value;
      if (key==='start') {state.zone='';state.autoOrigin=false;state.gpsFailed=false;}
      paint();
    }
  });
  root.addEventListener('toggle',e=>{
    if (state && e.target.matches('.guide-avoid') && root.contains(e.target)) state.expanded=e.target.open;
  },true);
  root.addEventListener('click',event=>{
    const b=event.target.closest('[data-path]'),s=state;
    if (!b||!s) return;
    const key=b.dataset.path;
    if (key==='toggle') {
      s.open=!s.open;
      s.auto=false;
      stopGPS();
      clearInterval(timer);
      if (s.open) timer=setInterval(tick,30000);
      b.setAttribute('aria-expanded',String(s.open));
      box().hidden=!s.open;
      if (!s.open) box().replaceChildren();
    }
    if (key==='recent') {s.start=passageOrigin('',s.spot);s.autoOrigin=true;s.zone='';}
    if (key==='arrive') {
      const id=box().querySelector('.guide-steps [aria-current]')?.dataset.node;
      if (id && id!=='exit') s.start=id;
      s.autoOrigin=false; s.zone='';
    }
    if (key==='avoid') {
      const id=b.dataset.node;
      if (s.avoid.get(id)>Date.now()) s.avoid.delete(id); else s.avoid.set(id,Date.now()+1200000);
      s.owner.passageAvoid={...s.owner.passageAvoid,[s.day]:Object.fromEntries(s.avoid)};
      persist();
      s.expanded=true;
    }
    if (key==='refresh') refresh(s);
    if (key==='auto'&&!s.trial) { s.auto=!s.auto; if(s.auto) refresh(s); }
    if (key==='gps'||key==='track') {
      if (s.watch!=null) { stopGPS();paint();return; }
      const ticket=s.geoRequest={};
      s.finding=true;
      const done=zone=>{
        if (state!==s||s.geoRequest!==ticket||!s.open) return;
        const first=s.finding;
        s.finding=false;
        const previous=s.zone;
        s.zone=zone;
        s.located=Date.now();
        s.gpsFailed=!zone;
        if (!zone) stopGPS();
        else if (first && (!s.start||s.autoOrigin)) {
          s.start=passageOrigin(zone,s.spot);
          s.autoOrigin=true;
          s.mismatch=!!passageOrigin('',s.spot)&&!s.start;
        } else if (previous!==zone) {
          const expected=halls.includes(s.start)?s.start[0]:null;
          s.mismatch=!!expected&&expected!==zone;
          if (s.mismatch) {s.start='';s.autoOrigin=false;}
        }
        if (first || previous!==zone || !zone) paint();
      };
      const gps=navigator.geolocation;
      const args=[p=>done(gpsZone(p.coords)),()=>done(''),{timeout:10000,maximumAge:15000}];
      try {
        if (!gps) done('');
        else if (key==='track') s.watch=gps.watchPosition(...args);
        else gps.getCurrentPosition(...args);
      } catch { done(''); }
    }
    paint();
  });
  return {reset,html(owner,day,spot,targets,enabled,trial){
    if (state?.day!==day||state.owner!==owner) {
      reset();
      const start=passageOrigin('',spot);
      state={owner,day,start,end:targets.find(id=>halls.includes(id)&&id!==start)||'exit',
        open:false,auto:false,autoOrigin:true,feed:feeds.get(day),
        avoid:new Map(Object.entries(owner.passageAvoid?.[day]||{}).filter(([k,at])=>Object.hasOwn(labels,k)&&Number.isFinite(at)&&at>Date.now()&&at<=Date.now()+1200000))};
    }
    if (state.autoOrigin && state.spot?.at!==spot?.at) state.start=passageOrigin(state.zone,spot);
    Object.assign(state,{spot,enabled,trial});
    return '<section class="passage-guide">'+action('toggle','Hall & exit guide','aria-expanded="'+state.open+'"')+
      '<div data-guide-body'+(state.open?'':' hidden')+'>'+(state.open?body(state):'')+'</div></section>';
  }};
}
