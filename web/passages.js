import {passageMap,floor} from './passage-map.js';
import {passageDay} from './events.js';
import {gpsZone,zoneLabel} from './support.js';
import {venueId as v} from './venue-ids.js';
import {t} from './locale.js';

const east=[v.east1,v.east2,v.east3,v.east7],west=[v.west1,v.west2],south=[v.south1,v.south2];
const halls=[...east,...west,...south];
const upper=new Map([['西3','upperWest'],['西4','west4'],['南3','upperSouth'],['南4','south4']]);
const passageHall=hall=>upper.get(hall) || (halls.includes(hall)?hall:'');
const labels={
  eastGate:'East 3-D / outer gates',westWalk:'Outside West 1',southWalk:'South 2 outdoor walkway',temporary:'Temporary East exit',
  east8:'East 8 indoor & outdoor',antenna:'Outside East 7 · Antenna',garden:'Conference Tower garden',
  link:'Link Space',gallery:'East Galleria',bridge:'North Concourse / bridge',
  dining:'North restaurants / garden',central:'Entrance Hall',concourse:'South Concourse',atrium:'West Atrium',
  crossing:'West–South outdoor passage',upperWest:'West 3',west4:'West 4',roof:'Rooftop exhibition area',
  upperSouth:'South 3',south4:'South 4',near:'South 1 side · escalator / lift',middle:'South centre · stairs / escalator',
  far:'South 2 side · stairs / escalator',connector:'South connecting passage',event:'Event Plaza',
  exit:'Entrance Plaza',rinkai:'Yagura Bridge → Kokusai-tenjijo',yuri:'Yurikamome → Tokyo Big Sight',
  bus:'Bus terminal',taxi:'Taxi stand'
};
const places=[...halls,...Object.keys(labels)];
const title=id=>halls.includes(id)?zoneLabel(id):t(labels[id]);
const location=id=>title(id)+' · '+floor(id)+'F';
// C109 catalogue pp. 12–16 and the C109 international map. Respect marked
// escalator directions. A station exit or the previous event's truck yard
// detour must never become an indoor shortcut.
const twoWay=[
  ...east.slice(0,3).map(h=>[h,'gallery']),[v.east7,'link'],['east8','link'],['link','gallery'],
  [v.east7,'antenna'],['dining','garden'],
  ['gallery','bridge'],['bridge','central'],['bridge','dining'],['central','concourse'],
  ['concourse','atrium'],...west.map(h=>['atrium',h]),
  ['atrium','crossing'],['crossing',v.south1],[v.south1,v.south2],
  ['upperWest','west4'],['west4','roof'],['upperWest','roof'],['roof','upperSouth'],['upperSouth','south4'],
  [v.south1,'near'],[v.south2,'far'],
  [v.south1,'middle'],[v.south2,'middle'],['middle','upperSouth'],['middle','south4'],
  ['near','middle'],['middle','far'],['near','connector']
];
const directed=[
  ['far','south4'],['upperSouth','near'],[v.east7,'temporary'],
  ['atrium','roof'],['upperWest','concourse'],['connector','event'],['event','roof'],
  ['central','exit'],['event','exit'],['exit','rinkai'],['exit','yuri'],['exit','taxi'],['exit','bus']
];
const connections=[...directed,...twoWay,...twoWay.map(([a,b])=>[b,a])];
// Use exterior legs only for the indicated destination. They must never
// become shortcuts around a restriction or a way to re-enter after exiting.
const gates=['eastGate','westWalk','southWalk'];
const selectable=places.filter(id=>gates.includes(id)||connections.some(([a])=>a===id));
function instruction(a,b) {
  if (a===v.east7&&b==='link') return 'East 7-C via the Galleria';
  if (b==='temporary') return 'East 7 exit toward the park';
  if (b==='eastGate'||a==='eastGate') return 'Outside via East 3-D and East 8-A';
  if (b==='westWalk'||a==='westWalk') return 'West 1 outside to East 1';
  if (b==='southWalk'||a==='southWalk') return 'South 2 via the outdoor bridge';
  if ((a==='middle'&&floor(b)===4)||(b==='middle'&&floor(a)===4)) return 'Check the centre stairs';
  if (a==='gallery'&&b==='bridge') return 'Keep right on the second-floor bridge';
  if (a==='gallery'&&b==='link') return 'Indoor Galleria alternative';
  if (a===v.west2&&b==='crossing') return 'West 2 outside or central aisle';
  if ((a==='far'&&b==='south4')||(a==='upperSouth'&&b==='near')) return 'South 2 up and South 1 down';
  if (a==='atrium'&&b==='roof') return 'West escalator sighting';
  if (a==='antenna'||b==='antenna') return 'Follow outdoor signs at East 7';
  if (a==='garden'||b==='garden') return 'Follow garden signs outside Conference Tower 1F';
  if(a==='atrium' && b==='concourse') return 'Use the stairs up if permitted';
  if(a==='event' && b==='roof') return 'Check the rooftop stairs';
  if(a==='upperWest' && b==='concourse') return 'Follow the escalator direction';
  if(a==='crossing'||b==='crossing'||(a==='roof'&&b==='upperSouth')||(a==='upperSouth'&&b==='roof')) return 'Check the outdoor crossing';
  if(b==='exit'||(a==='exit'&&b)) return 'Check exit signs and re-entry';
  return '';
}
function directions(start,end,avoid,indoor) {
  const eastMain=east.slice(0,3), annex=[v.east7,'east8','antenna','temporary'];
  const towardEast=[...eastMain,...annex,'link','gallery','eastGate'].includes(end);
  const fromWest=[...west,'westWalk','atrium','upperWest','west4','concourse'].includes(start);
  const fromSouth=[...south,'upperSouth','south4','near','middle','far','southWalk'].includes(start);
  const outside=[], skip=new Set();
  const viaEast8=annex.includes(end) && !indoor && !avoid.has('eastGate') && !avoid.has('east8') &&
    (eastMain.includes(start)||start==='eastGate'||fromWest);
  if (end==='eastGate'||viaEast8) {
    outside.push(...eastMain.map(id=>[id,'eastGate']),['eastGate','east8'],['east8',v.east7]);
    if (end!=='eastGate') skip.add('gallery');
  }
  if ((towardEast && fromWest) || end==='westWalk') {
    outside.push([v.west1,'westWalk'],['westWalk',v.east1]);
    if (towardEast) skip.add('central');
  }
  if ((towardEast && fromSouth) || end==='southWalk') {
    if (['central','concourse','connector'].some(id=>avoid.has(id))) return [];
    outside.push(['far','southWalk'],['southWalk','bridge']);
    if (towardEast) skip.add('central');
  }
  const toSouth=[...south,'near','far','middle'].includes(end);
  const transfers=['near','middle','far'];
  const southUp=[...south,...transfers].includes(start)&&['upperSouth','south4'].includes(end);
  const southDown=['upperSouth','south4'].includes(start)&&toSouth;
  const preferEscalator=(southUp && !avoid.has('far')&&!avoid.has('south4')) ||
    (southDown && !avoid.has('near')&&!avoid.has('upperSouth'));
  if (toSouth && start!=='crossing') outside.push([v.west2,'crossing']);
  return [...outside,...connections.filter(([a,b])=>{
    if (skip.has(b)) return false;
    if (a==='atrium'&&b==='crossing'&&toSouth&&start!=='crossing') return false;
    if (preferEscalator && (a==='middle'&&floor(b)===4 || b==='middle'&&floor(a)===4)) return false;
    if ((southUp||southDown) && ['crossing','roof','connector'].includes(b)) return false;
    return true;
  })];
}
export function passageRoute(start,end,avoid=new Set(),indoor=false) {
  if (!selectable.includes(start)||!places.includes(end)) return [];
  if (((start==='southWalk'||end==='southWalk') && avoid.has('bridge')) ||
      (end==='temporary' && avoid.has('exit'))) return [];
  const edges=directions(start,end,avoid,indoor);
  const seen=new Set([start]),queue=[[start]];
  for (const path of queue) {
    const last=path.at(-1);
    if (last===end) return path;
    if (avoid.has(last)) continue;
    for (const [a,next] of edges) {
      if (a===last&&!seen.has(next)&&!avoid.has(next)) { seen.add(next); queue.push([...path,next]); }
    }
  }
  return [];
}
export function passageOrigin(zone,spot,stamp=Date.now()) {
  const recent=spot?.at<=stamp && stamp-spot.at<1200000?passageHall(spot.hall):'';
  if (!zone) return recent;
  if (recent && spot.hall[0]!==zone) return '';
  return recent; // A coarse district is not proof of a floor or a specific hall.
}
const clock=at=>new Date(at+9*3600000).toISOString().slice(11,16);
const action=(id,key,attr='')=>'<button type="button" data-path="'+id+'" '+attr+'>'+t(key)+'</button>';
const link=(url,text)=>'<a rel="noopener noreferrer" target="_blank" href="'+url+'">'+text+' ↗</a>';
const official='https://x.com/comiketofficial';
const status={closed:'Closure alert',oneway:'One-way alert',busy:'Crowding alert',check:'Check original'};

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
    const scroll=box().querySelector('.stack-scroll')?.scrollLeft||0;
    box().innerHTML=body(state);
    if (state.zoom) box().querySelector('.stack-scroll').scrollLeft=scroll;
  }
  function refresh(s) {
    if (s.pending || !s.enabled || !navigator.onLine || s.day!==passageDay()) return;
    s.pending=true;
    paint();
    request('personal/passages',{event:'C109',day:s.day}).then(data=>{
      if (!Number.isFinite(data?.checked)||!Array.isArray(data.notices)) throw Error();
      feeds.set(s.day,data);
      s.feed=data;
      s.failed=false;
    }).catch(error=>{s.failed=true;s.limited=error.code===429;})
      .finally(()=>{s.pending=false;if(state===s) paint();});
  }
  function tick() {
    const s=state;
    if (!s?.open||!box()||document.hidden) return;
    if (!box().contains(document.activeElement) || document.activeElement.tagName!=='SELECT') paint();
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
    const blocked=passageRoute(s.start,s.end,new Set(),s.indoor).filter(id=>avoided.has(id));
    const route=passageRoute(s.start,s.end,avoided,s.indoor);
    const canSwitch=east.slice(0,3).includes(s.start)&&['east8',v.east7,'antenna','temporary'].includes(s.end)&&
      route.length && !avoided.has('eastGate') && !avoided.has('east8') && !avoided.has('gallery') && !avoided.has('link');
    const next=route[1];
    const tips=[...new Set(route.slice(1).map((b,i)=>instruction(route[i],b)).filter(Boolean))];
    if (tips.includes('West 2 outside or central aisle') && tips.includes('Check the outdoor crossing')) {
      tips.splice(tips.indexOf('Check the outdoor crossing'),1);
    }
    const warning=!navigator.onLine?'Offline · check signs':!today?'Event hours only':
      s.limited?'Daily limit reached':s.failed?'Cannot check notices':!fresh?'No fresh notices':'Limited official feed';
    const alerts=notices.filter(n=>/^\d{5,24}$/.test(n.id) && (n.general || n.sections.some(key=>labels[key])));
    const steps=route.length>1?'<details class="guide-list"'+(s.listOpen?' open':'')+'><summary>'+t('Route details')+' · '+route.length+'</summary>'+
      '<ol class="guide-steps">'+route.map((id,i)=>'<li data-node="'+id+'"'+(i===1?' aria-current="step"':'')+'><span>'+floor(id)+'F</span><strong>'+title(id)+'</strong>'+
        (i && floor(id)!==floor(route[i-1])?' <b>'+(floor(id)>floor(route[i-1])?'↑':'↓')+'</b>':'')+'</li>').join('')+'</ol></details>':'';
    const direction=next ? '<div class="stack-next"><div><small>'+t('Next landmark')+'</small><strong>'+
      (floor(next)===floor(s.start)?'':floor(next)>floor(s.start)?'↑ ':'↓ ')+location(next)+'</strong></div>'+
      (!selectable.includes(next)?'':action('arrive','Reached next landmark','class="guide-next"'))+'</div>':route.length?'<p>'+t('Destination reached')+'</p>':
      s.start&&s.end?'<p class="guide-note">'+(blocked.length?esc(blocked.map(title).join(' / '))+' · ':'')+t('No verified bypass')+'</p>':'';
    return '<div class="guide-fields">'+picker('start','My location',s.start,selectable)+picker('end','Destination',s.end,places)+'</div>'+
      passageMap(s,route,avoided,location,selectable,
        (canSwitch?action('indoor',s.indoor?'Show outside route':'Show indoor route'):'')+
        tips.map(key=>'<p class="crossing-note">'+t(key)+'</p>').join(''))+direction+steps+
      '<p class="guide-note">'+t('Follow staff first')+'</p>'+
      '<div class="guide-actions">'+action('gps',s.finding?'Locating…':'Locate once',s.finding||s.watch!=null?'disabled':'')+
      action('track',s.watch!=null?'Stop location':'Track area while open','aria-pressed="'+(s.watch!=null)+'"')+
      (recent?'<button type="button" data-path="recent">'+t('Last stop')+' · '+esc(s.spot.booth)+' '+clock(s.spot.at)+' JST</button>':'')+'</div>'+
      '<p class="form-note">'+t('Private position')+'</p>'+
      (s.zone?'<p>'+t('Approximate area')+' · '+zoneLabel(s.zone)+' · '+clock(s.located)+' JST · '+t(s.mismatch?'Locations disagree':'Confirm your hall')+'</p>':
        s.gpsFailed?'<p>'+t('Choose your hall manually')+'</p>':'')+
      '<div class="guide-status" role="status">'+t(warning)+(s.feed?' · '+clock(s.feed.checked)+' JST':'')+'</div>'+
      (alerts.length?'<div class="guide-alerts">'+alerts.map(n=>link(official+'/status/'+n.id,clock(n.at)+' JST · '+(n.sections.filter(k=>labels[k]).map(title).join(' / ')||t('Passage notice'))+' · '+t(status[n.kind]))).join('')+'</div>':'')+
      '<div class="guide-actions">'+link(official,'@comiketofficial')+link('https://www.comiket.co.jp/info-a/C109/C109CtlgNotes.pdf#page=12',t('Venue guide'))+
      link('https://comiket.co.jp/info-a/TAFO/C109TAFO/C109_InternationalMap.pdf',t('C109 access map'))+
      (today&&s.enabled?action('refresh',s.pending?'Checking…':s.trial?'Check X (1 use)':'Check X',s.pending||!navigator.onLine?'disabled':''):'')+'</div>'+
      '<details class="guide-avoid"'+(s.expanded?' open':'')+'><summary>'+t('Avoid for 20 min')+' · '+avoided.size+'</summary><div class="guide-actions">'+
      Object.keys(labels).map(id=>'<button type="button" data-path="avoid" data-node="'+id+'" aria-pressed="'+(s.avoid.get(id)>now)+'">'+title(id)+(s.avoid.get(id)>now?' · '+clock(s.avoid.get(id)):'')+'</button>').join('')+'</div></details>';
  }
  root.addEventListener('change',event=>{
    const key=event.target.dataset.pathSelect;
    if (state && ['start','end'].includes(key)) {
      state[key]=event.target.value;
      state.indoor=false;
      state.pin='';
      state.level=0;
      if (key==='start') {state.zone='';state.autoOrigin=false;state.gpsFailed=false;}
      paint();
    }
  });
  root.addEventListener('toggle',e=>{
    if (state && e.target.matches('.guide-list') && root.contains(e.target)) state.listOpen=e.target.open;
    if (state && e.target.matches('.guide-avoid') && root.contains(e.target)) state.expanded=e.target.open;
  },true);
  root.addEventListener('keydown',event=>{
    if (event.target.matches('[data-landmark]') && ['Enter',' '].includes(event.key)) {
      event.preventDefault();
      event.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));
    }
  });
  root.addEventListener('click',event=>{
    const b=event.target.closest('[data-path]'),s=state;
    if (!b||!s) return;
    const key=b.dataset.path;
    if (key==='toggle') {
      s.open=!s.open;
      stopGPS();
      clearInterval(timer);
      if (s.open) timer=setInterval(tick,30000);
      b.setAttribute('aria-expanded',String(s.open));
      box().hidden=!s.open;
      if (!s.open) box().replaceChildren();
    }
    if (key==='depart' && places.includes(b.dataset.exit)) {
      s.end=b.dataset.exit; s.pin=''; s.level=0; s.zoom=false;
    }
    if (key==='cosplay' && places.includes(b.dataset.area)) {
      s.end=b.dataset.area; s.pin=''; s.level=0; s.zoom=false; s.history=false;
    }
    if (key==='history') {
      s.history=!s.history;
      if(s.history) { s.level=0; s.zoom=false; s.pin=''; }
    }
    if (key==='indoor') {s.indoor=!s.indoor; s.pin='';}
    if (key==='zoom') s.zoom=!s.zoom;
    if (key==='level') {
      s.level=Number(b.dataset.level);
      s.pin='';
    }
    if (key==='pin') s.pin=s.pin===b.dataset.landmark?'':b.dataset.landmark;
    if (key==='origin'||key==='target') {
      if (!places.includes(s.pin)) return;
      if (key==='origin' && selectable.includes(s.pin)) {
        s.start=s.pin; s.zone=''; s.autoOrigin=false; s.gpsFailed=false;
      } else s.end=s.pin;
      s.pin=''; s.level=0;
    }
    if (key==='recent') {s.start=passageOrigin('',s.spot);s.pin='';s.level=0;s.autoOrigin=true;s.zone='';}
    if (key==='arrive') {
      const id=box().querySelector('.guide-steps [aria-current]')?.dataset.node;
      if (selectable.includes(id)) {s.start=id; if (s.level) s.level=floor(id);s.pin='';}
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
          s.level=0; s.pin='';
          s.autoOrigin=true;
          s.mismatch=!!passageOrigin('',s.spot)&&!s.start;
        } else if (previous!==zone) {
          const expected=halls.includes(s.start)?s.start[0]:[...upper].find(([,id])=>id===s.start)?.[0][0];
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
    if (event.detail===0 && s.open && (key==='pin'||key==='level'||key==='zoom')) {
      const selector=key==='pin'?'[data-landmark="'+b.dataset.landmark+'"]':key==='level'?'.stack-tabs [data-level="'+s.level+'"]':'.stack-zoom';
      box().querySelector(selector)?.focus({preventScroll:true});
    }
    if (s.zoom && (key==='zoom'||key==='level'||key==='arrive')) {
      const view=box().querySelector('.stack-scroll');
      const chosen=[...view.querySelectorAll('[data-landmark]')].find(el=>el.dataset.landmark===s.start);
      if (chosen) {
        const el=chosen.getBoundingClientRect(),rect=view.getBoundingClientRect();
        view.scrollLeft+=(el.left+el.width/2)-(rect.left+rect.width/2);
      } else view.scrollLeft=(view.scrollWidth-view.clientWidth)/2;
    }
  });
  return {reset,updates(day) {
    const feed=feeds.get(day);
    if (!feed || Date.now()-feed.checked>=240000) return [];
    return feed.notices.filter(n=>['closed','oneway','busy'].includes(n.kind)).map(n=>({
      at:n.at,expires:feed.checked+240000,text:'@comiketofficial · '+n.sections.filter(k=>labels[k]).map(title).join(' / ')+' · '+t(status[n.kind])
    }));
  },html(owner,day,spot,targets,enabled,trial){
    if (state?.day!==day||state.owner!==owner) {
      reset();
      const start=passageOrigin('',spot);
      state={owner,day,start,end:targets.map(passageHall).find(id=>id&&id!==start)||'exit',
        open:false,autoOrigin:true,feed:feeds.get(day),
        avoid:new Map(Object.entries(owner.passageAvoid?.[day]||{}).filter(([k,at])=>Object.hasOwn(labels,k)&&Number.isFinite(at)&&at>Date.now()&&at<=Date.now()+1200000))};
    }
    if (state.autoOrigin && state.spot?.at!==spot?.at) state.start=passageOrigin(state.zone,spot);
    Object.assign(state,{spot,enabled,trial});
    return '<section class="passage-guide">'+action('toggle','Hall & exit guide','aria-expanded="'+state.open+'"')+
      '<div data-guide-body'+(state.open?'':' hidden')+'>'+(state.open?body(state):'')+'</div></section>';
  }};
}
