import {venueId} from './venue-ids.js';
import {meetingPoints} from './day-plans.js';
import {t,locale} from './locale.js';
import {zoneLabel,gpsZone} from './support.js';
import {defaultEdition,editions} from './events.js';
import {aisleSymbols,aisleRadius,floorView,mapPage,regionImage,hallsFor,venueRoute,regionBounds} from './venue.js';

const halls = {
  [venueId.east7]:[53,196,70,39], [venueId.east3]:[129,78,65,54], [venueId.east2]:[200,78,65,54], [venueId.east1]:[271,78,65,54],
  [venueId.west1]:[418,101,62,53], [venueId.west2]:[487,101,62,53], [venueId.south1]:[503,40,46,47], [venueId.south2]:[503,5,46,31]
};
// Upper-floor selectors are separate from the ground-floor corridor diagram.
// Route lines are only drawn for passages represented by the ground plan.
const upperHalls={'西3':[125,13,72,43],'西4':[203,13,72,43],'南3':[281,13,72,43],'南4':[359,13,72,43]};
const overviewHalls=event=>event==='C109'?{...halls,...upperHalls}:halls;
const nodes = {[venueId.east7]:[93,189], [venueId.east3]:[161,132], [venueId.east2]:[232,132], [venueId.east1]:[303,132], g3:[161,153],
  g2:[232,153], g1:[303,153], g7:[125,153], bridge:[373,204], entry:[406,170],
  atrium:[483,167], [venueId.west1]:[449,154], [venueId.west2]:[518,154], [venueId.south1]:[548,66], [venueId.south2]:[548,20], south:[562,167]};
const passages = [[venueId.east7,'g7'],[venueId.east3,'g3'],[venueId.east2,'g2'],[venueId.east1,'g1'],['g7','g3'],['g3','g2'],['g2','g1'],
  ['g1','bridge'],['bridge','entry'],['entry','atrium'],['atrium',venueId.west1],['atrium',venueId.west2],['atrium','south'],['south',venueId.south1],[venueId.south1,venueId.south2]];
const paths = passages.map(([a,b])=>[nodes[a],nodes[b]]);
function connection(start,end) {
  if (!nodes[start] || !nodes[end]) return [];
  const queue=[[start]];
  const seen=new Set([start]);
  while (queue.length) {
    const path=queue.shift();
    const last=path.at(-1);
    if (last===end) return path.map(hall=>nodes[hall]);
    for (const pair of passages.filter(pair=>pair.includes(last))) {
      const next=pair.find(hall=>hall!==last);
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push([...path,next]);
    }
  }
  return [];
}

const svgPath = points => points.length ? 'M'+points.map(([x,y])=>x+','+y).join('L') : '';
const line = (points,style) => points.length>1 ? '<path d="'+svgPath(points)+'" class="'+style+'" vector-effect="non-scaling-stroke"/>' : '';
const mapText = (x,y,value,style='venue-label')=>'<text x="'+x+'" y="'+y+'" class="'+style+'">'+value+'</text>';
const floorLabel = zoneLabel;
const overviewLabel = hall => locale==='en' ? zoneLabel(hall).replace(' Hall','') : zoneLabel(hall);

// A pin is relative to a drawing. Geolocation is only used to highlight a
// district on the schematic, never to infer a precise indoor position.
const overviewBox=[28,-3,551,250];
const drawing=(hall,event)=>hall==='all'?overviewBox:floorView(hall,event)?.view;
export function pinPosition(pin,event) {
  if (!pin || ![pin.x,pin.y].every(n=>Number.isInteger(n) && n>=0 && n<=10000)) return;
  const box=drawing(pin.hall,event);
  if (!box) return;
  const [x,y,w,h]=box;
  return [x+w*pin.x/10000,y+h*pin.y/10000];
}
export function pinLabel(pin,event,day) {
  const point=pinPosition(pin,event);
  if (!point) return '';
  const {hall}=pin;
  const [x,y]=point;
  const distance=([a,b])=>Math.hypot(x-a,y-b);
  if (hall==='all') {
    for (const [key,[a,b,w,h]] of Object.entries(overviewHalls(event))) {
      if (x>=a && x<=a+w && y>=b && y<=b+h) return zoneLabel(key);
    }
    const landmarks=[['Entrance',[408,214]],['Atrium',[483,167]],['Bridge',[373,204]],['Galleria',[221,153]]];
    const nearest=landmarks.sort((a,b)=>distance(a[1])-distance(b[1]))[0];
    return distance(nearest[1])<31?t(nearest[0]):t('All halls');
  }
  const plan=floorView(hall,event);
  let near='',best=plan.region==='east7'?19:9;
  for (const [code,pos] of Object.entries(plan.stalls)) {
    const d=distance(pos);
    if (d<best && !editions[event].absent[day]?.includes(hall+':'+code[0])) {
      near=/^\d+$/.test(code)?code:code[0]+'-'+code.slice(1); best=d;
    }
  }
  if (!near && distance(plan.entry)<plan.view[2]*.045) near=t('Hall access');
  return [zoneLabel(hall),near?t('Near {place}',{place:near}):''].filter(Boolean).join(' · ');
}
function mapMarker(pin,hall,event) {
  const point=pinPosition(pin,event);
  if (!point || hall!==pin.hall) return '';
  const [x,y]=point,r=drawing(hall,event)[2]/50;
  return '<g class="meet-mark" role="img" aria-label="'+t('Meeting point')+'" transform="translate('+x+' '+y+')">'+
    '<circle r="'+r*1.5+'" opacity=".22"/><circle r="'+r+'" stroke="white" stroke-width="'+r*.22+'"/>'+
    '<circle r="'+r*.36+'" fill="white"/></g>';
}
function districtOverlay(zone) {
  if (!zone) return '';
  const areas=zone===venueId.center?[[383,147,45,70]]:Object.entries(halls).filter(([k])=>k[0]===zone).map(([,box])=>box);
  return '<g class="gps-area" aria-label="'+zoneLabel(zone)+'">'+areas.map(([x,y,w,h])=>
    '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="5"/>').join('')+'</g>';
}
export function estimateDistrict(done) {
  const finish=coords=>done(coords?gpsZone(coords):'');
  try {
    if (!navigator.geolocation) return finish();
    navigator.geolocation.getCurrentPosition(p=>finish(p.coords),()=>finish(),
      {enableHighAccuracy:true,timeout:10000,maximumAge:15000});
  } catch { finish(); }
}
export function districtMessage(zone) {
  return zone?t('GPS estimate · {zone}. Check the hall and floor.',{zone:zoneLabel(zone)}):t('Choose your hall manually');
}

// The picker has its own zoom and selection, independent of the route and
// temporary aisle restrictions. Screen transforms account for scrolling.
export function bindMeetingPicker(form,event,context,initial) {
  let hall=hallsFor(event).includes(initial)?initial:'all', zoom=1, generation=0, zone='';
  const field=form.elements.point, picker=form.querySelector('.meet-picker');
  const area=picker.querySelector('select'), canvas=picker.querySelector('.meet-canvas');
  const status=picker.querySelector('[role=status]'), gps=picker.querySelector('[data-locate]');
  const result=picker.querySelector('output');
  const message=()=>{ result.textContent=pinLabel(context.pin,event,context.day)||t('Tap a booth or a spot near an entrance or exit.'); };
  const draw=()=>{
    area.value=hall;
    picker.querySelector('[data-zoom="-1"]').disabled=zoom===1;
    picker.querySelector('[data-zoom="1"]').disabled=zoom===4;
    const mark=mapMarker(context.pin,hall,event);
    const html=hall==='all'?overview([],null,zone,mark,event):
      detailed(hall,{mapped:[],legs:[],rules:[]},zoom,null,event,null,mark,true);
    canvas.innerHTML=html;
    if (hall==='all') {
      const svg=canvas.querySelector('svg');
      svg.style.width=[0,100,155,215,300][zoom]+'%';
      for (const el of svg.querySelectorAll('[data-action]')) el.removeAttribute('data-action');
    }
    message();
  };
  const switchArea=value=>{
    hall=value; zoom=1; context.pin=null;
    canvas.scrollTo(0,0);
    draw();
  };
  const show=()=>{
    form.querySelector('.form-error').hidden=true;
    const note=form.elements.note;
    note.required=field.value==='other';
    note.parentElement.firstChild.textContent=t(note.required?'Meeting details (required for a custom point)':'Meeting notes (optional)');
    picker.hidden=field.value!=='map';
    if (picker.hidden) { generation++; gps.disabled=false; }
    else draw();
  };
  field.addEventListener('change',show);
  area.onchange=()=>{ generation++; gps.disabled=false; zone='';status.textContent='';switchArea(area.value); };
  gps.onclick=()=>{
    const seq=++generation;
    gps.disabled=true; status.textContent=t('Locating…');
    estimateDistrict(value=>{
      if (seq!==generation || !form.isConnected || !form.closest('dialog[open]')) return;
      gps.disabled=false; zone=value; status.textContent=districtMessage(value);
      if (value && !context.pin) switchArea('all');
      else draw();
    });
  };
  const tap=e=>{
    const svg=e.target.closest('svg');
    if (!svg) return;
    const chosen=e.target.closest('.venue-hall-hit');
    if (chosen) return switchArea(chosen.dataset.id);
    const matrix=svg.getScreenCTM();
    if (!matrix) return;
    const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
    const [left,top,w,h]=drawing(hall,event);
    const x=Math.round((point.x-left)/w*10000),y=Math.round((point.y-top)/h*10000);
    if (x<0||x>10000||y<0||y>10000) return;
    form.querySelector('.form-error').hidden=true;
    context.pin={hall,x,y};
    svg.querySelector('.meet-mark')?.remove();
    svg.insertAdjacentHTML('beforeend',mapMarker(context.pin,hall,event));
    message();
  };
  canvas.onclick=tap;
  canvas.onkeydown=e=>{
    if (['Enter',' '].includes(e.key) && e.target.closest('.venue-hall-hit')) {
      e.preventDefault();e.stopPropagation();tap(e);
    }
  };
  for (const b of picker.querySelectorAll('[data-zoom]')) b.onclick=()=>{
    const scroller=()=>canvas.querySelector('.venue-viewport')||canvas;
    const prev=scroller();
    const cx=(prev.scrollLeft+prev.clientWidth/2)/prev.scrollWidth;
    const cy=(prev.scrollTop+prev.clientHeight/2)/prev.scrollHeight;
    zoom=Math.min(4,Math.max(1,zoom+Number(b.dataset.zoom)));
    draw();
    const next=scroller();
    next.scrollTo(cx*next.scrollWidth-next.clientWidth/2,cy*next.scrollHeight-next.clientHeight/2);
  };
  show();
}

function overview(visits,point,zone,mark,event) {
  const meeting=meetingPoints[point];
  const pin=meeting?.point ? '<g class="meeting-pin" role="img" aria-label="'+t(meeting.label)+'"><title>'+t(meeting.label)+
    '</title><circle cx="'+meeting.point[0]+'" cy="'+meeting.point[1]+'" r="9"/>'+
    mapText(meeting.point[0],meeting.point[1]+3,'◆','meeting-symbol')+'</g>' : '';
  const route = visits.flatMap((hall,i)=>i ? [connection(visits[i-1],hall)] : []);
  return ('<svg class="venue-overview" viewBox="28 -3 551 250" role="group" aria-label="'+t('Tokyo Big Sight halls and connecting passages')+'">')+
    '<path d="M125 153H305L373 204L405 171H565V23" class="venue-corridor-bg"/>'+
    paths.map(points=>line(points,'venue-connection')).join('')+
    route.map(points=>line(points,'venue-overview-route')).join('')+
    (event==='C109'?mapText(99,40,'4F'):'')+
    Object.entries(overviewHalls(event)).map(([hall,[x,y,w,h]])=>'<g data-action="map-hall" data-id="'+hall+'" class="venue-hall-hit" role="button" tabindex="0" aria-label="'+floorLabel(hall)+'"><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="4" class="'+(visits.includes(hall)?'visited-hall':'')+'"/>'+mapText(x+w/2,y+h/2+5,(upperHalls[hall]?(locale==='en'?(hall[0]==='西'?'W':'S')+hall[1]:hall):overviewLabel(hall)))+'</g>').join('')+
    mapText(221,174,t('Galleria'),'venue-note')+mapText(328,200,t('Bridge'),'venue-note')+
    mapText(408,229,t('Entrance'),'venue-note')+mapText(477,192,t('Atrium'),'venue-note')+districtOverlay(zone)+pin+mark+
    '</svg>';
}

function aisleControls(hall,rules) {
  const marks=rules.filter(r=>r.hall===hall);
  const expiry=marks.length?Math.min(...marks.map(r=>r.until)):0;
  const summary=marks.length?' · '+t('{count} marks · next expiry in {minutes} min',{count:marks.length,minutes:Math.ceil((expiry-Date.now())/60000)}):'';
  return '<details class="aisle-controls" data-book-details="aisles-'+hall+'">'+
    '<summary>'+t('Temporary detour')+summary+'</summary>'+
    '<p>'+t('Choose a restriction, then tap an aisle. Marks last 20 minutes on this device for this day and hall. Arrows show the allowed direction.')+'</p>'+
    '<div><select id="aisle-mode" aria-label="'+t('Temporary detour')+'"><option value="">'+t('View map')+'</option>'+
    Object.entries(aisleSymbols).map(([mode,symbol])=>'<option value="'+mode+'">'+symbol+' '+t(mode==='closed'?'Aisle closed':mode==='slow'?'Crowded aisle':'One-way')+'</option>').join('')+
    '</select>'+(marks.length?'<button class="mini-btn" data-action="aisle-undo">'+t('Undo last mark')+'</button>':'')+'</div></details>';
}

function detailed(hall,route,zoom,pin,event,risk,mark='',picker=false,claims=[],escape=String) {
  const plan=floorView(hall,event);
  const width=plan.view[2], height=plan.view[3];
  const [sx,sy,sw,sh]=regionBounds(plan.region,event);
  const radius=Math.max(5,width/57);
  const markers = route.mapped.filter(({location})=>location?.hall===hall);
  const occupied=new Map();
  for (const {location} of markers) {
    const key=location.point.join();
    occupied.set(key,(occupied.get(key)||0)+1);
  }
  const plus=claims.filter(c=>c.location?.hall===hall).map(c=>{
    const [x,y]=c.location.point, key=c.location.point.join();
    const n=occupied.get(key)||0;
    occupied.set(key,n+1);
    const cx=x+(x>plan.view[0]+width/2?-1:1)*n*radius*1.9;
    return '<g class="venue-marker claim-pin" data-action="map-claim" data-id="'+escape(c.key)+'" role="button" tabindex="0" aria-label="'+
      escape(t('Claim purchase')+' · '+c.booth+' '+c.name)+'"><circle cx="'+cx+'" cy="'+y+'" r="'+radius+'"/><text x="'+cx+'" y="'+y+'" font-size="'+radius*1.55+'">+</text></g>';
  }).join('');
  let prevPoint = '';
  if (route.initial?.hall===hall) {
    const [x,y]=route.initial.point;
    prevPoint='<circle class="venue-start" cx="'+x+'" cy="'+y+'" r="'+radius*.72+'"/>';
  }
  return '<div class="venue-viewport" data-hall="'+hall+'" tabindex="0" aria-label="'+floorLabel(hall)+(t('booth map, scroll to explore')+'"><svg class="venue-floor zoom-')+zoom+'" viewBox="'+plan.view.join(' ')+'" width="'+width+'" height="'+height+'" aria-label="'+floorLabel(hall)+(t('booths and stops')+'">')+
    '<image href="'+regionImage(plan.region,event)+'" x="'+sx+'" y="'+sy+'" width="'+sw+'" height="'+sh+'"/>'+
    route.legs.filter(leg=>leg.hall===hall).map(leg=>line(leg.path,'venue-route-outline')+line(leg.path,'venue-route-line')).join('')+
    prevPoint+
    markers.map(({location,index,stop})=>{
      const [x,y]=location.point;
      const same=markers.filter(marker=>marker.index<index && marker.location.point.join()===location.point.join()).length;
      const pointX=x+same*radius*1.4;
      const urgency=risk(stop);
      const tick = route.legs.find(leg=>leg.index===index)?.path.at(-1);
      return (tick ? line([tick,[x,y]],'venue-table-pointer') : '')+
        '<g class="venue-marker'+(index===1?' first':'')+(urgency?' stock-'+urgency:'')+'" data-action="map-stop" data-id="'+index+'" role="button" tabindex="0" aria-label="'+t('Stop {number}',{number:index})+'"><circle cx="'+pointX+'" cy="'+y+'" r="'+radius+'"/><text x="'+pointX+'" y="'+y+'" font-size="'+radius*1.25+'">'+index+'</text></g>';
    }).join('')+
    plus+route.rules.filter(r=>r.hall===hall).map(({point:[x,y],mode})=>
      '<g class="aisle-mark" transform="translate('+x+' '+y+')"><circle r="'+aisleRadius+'"/><text font-size="'+aisleRadius*1.8+'">'+aisleSymbols[mode]+'</text></g>').join('')+
    (pin?.hall===hall?'<circle class="venue-start" cx="'+pin.point[0]+'" cy="'+pin.point[1]+'" r="'+radius+'"/>':'')+
    (picker?'<g class="meet-entry" transform="translate('+plan.entry.join(' ')+')"><circle r="'+radius+'"/>'+
      '<title>'+t('Hall access')+'</title></g>':'')+mark+'</svg></div>';
}

export function venuePanel(stops,start,options,escape) {
  const event=options.event || defaultEdition;
  const route=venueRoute(stops,start,event,options.aisles);
  const risk=options.risk || (()=>'');
  const mark=stop=>({limited:t('Purchase limit'),low:t('Low stock')}[risk(stop)] || '');
  const hall=options.hall || route.mapped.find(p=>p.location)?.location.hall || 'all';
  const selection=mapMarker(options.meetingPin,hall,event);
  const claimable=options.claimable || [];
  const inHall=claimable.filter(c=>hall==='all' || (c.location?.hall || c.hall)===hall);
  const claims=options.showClaims?inHall:[];
  const extra=new Map();
  if (options.showClaims) for (const c of claimable) {
    const key=c.location?.hall || c.hall;
    extra.set(key,(extra.get(key)||0)+1);
  }
  const claimPanel=options.claimable?'<div class="claim-map"><button type="button" data-action="map-claims" aria-pressed="'+!!options.showClaims+'">'+
    '<span aria-hidden="true">+</span>'+escape(t('Show unclaimed group booths'))+' · '+inHall.length+'</button>'+
    (claims.length?'<div class="venue-stops">'+claims.map(c=>
      '<button type="button" class="venue-stop-chip" data-action="map-claim" data-id="'+escape(c.key)+'">'+
      escape([c.location?floorLabel(c.location.hall):t('· Not located'),c.booth,c.name].filter(Boolean).join(' · '))+'</button>').join('')+
      '</div>':'')+(options.showClaims && claimable.length>inHall.length?
        '<button type="button" class="mini-btn" data-action="map-hall" data-id="all">'+escape(t('All halls'))+'</button>':'')+'</div>':'';
  const choices = ['all',...hallsFor(event)];
  const counts=new Map([['all',route.mapped.length]]);
  for (const {location,stop} of route.mapped) {
    const key=location?.hall || stop.hall;
    if (key && key!=='all') counts.set(key,(counts.get(key)||0)+1);
  }
  const unmatched=route.mapped.filter(p=>!p.location);
  const unavailable=route.legs.filter(leg=>!leg.path.length);
  const pending=route.mapped.filter(({location})=>hall==='all' || !location || location.hall===hall);
  const expires=route.rules.length?Math.min(...route.rules.map(r=>r.until)):0;
  return ('<div class="venue-panel"'+(expires?' data-aisle-expiry="'+expires+'"':'')+'><div class="venue-controls"><label>'+t('Map area')+'<select id="venue-hall">')+
    choices.map(choice=>'<option value="'+choice+'"'+(choice===hall?' selected':'')+'>'+(choice==='all'?t('All halls'):floorLabel(choice))+' ('+(counts.get(choice)||0)+')'+(extra.has(choice)?'  +'+extra.get(choice):'')+'</option>').join('')+
    '</select></label>'+
    (hall==='all'?'':('<div class="venue-zoom" aria-label="'+t('Map zoom')+'"><button type="button" class="mini-btn" data-action="map-zoom" data-id="-1" aria-label="'+t('Zoom out')+'"')+(options.zoom<=1?' disabled':'')+('>−</button><button type="button" class="mini-btn" data-action="map-zoom" data-id="1" aria-label="'+t('Zoom in')+'"')+(options.zoom>=4?' disabled':'')+'>+</button></div>')+
    '<a href="'+mapPage(hall,event)+('" target="_blank" rel="noopener noreferrer">'+t('Official map ↗')+'</a></div>')+
    (options.meetingTools || '')+(options.returnButton || '')+
    (hall==='all'?'':aisleControls(hall,route.rules))+
    (hall==='all'?overview(route.visits,options.meetingPoint,options.zone,selection,event):detailed(hall,route,options.zoom,options.pin,event,risk,selection,false,claims,escape))+claimPanel+
    (hall==='all' && route.visits.length>1?'<p class="venue-trail">'+route.visits.map(floorLabel).join(' → ')+'</p>':'')+
    (pending.length?('<div class="venue-stops" aria-label="'+t('Map stops')+'">')+pending.map(({stop,index,location})=>
      '<button type="button" class="venue-stop-chip" data-action="map-stop" data-id="'+index+'"><span>'+index+'</span><b>'+escape(stop.booth || t('Booth not set'))+'</b> '+escape(stop.name)+(options.browse?.(stop)?' · '+t('Browse only'):'')+(mark(stop)?'<small class="venue-stock">'+mark(stop)+'</small>':'')+(location?'':(' '+t('· Not located')))+'</button>').join('')+'</div>':'')+
    ('<p class="venue-caption">'+t('Blue lines are suggestions without live traffic updates. Follow signs and staff instructions.'))+(hall==='all'?(' '+t('Select a hall to view its booths.')):(' '+t('Zoom or scroll the map.')))+'</p>'+
    (unmatched.length?'<p class="venue-caption venue-alert">'+unmatched.length+(' '+t('stops could not be located. Check the hall, date, and booth number.')+'</p>'):'')+
    (unavailable.length?'<p class="venue-caption venue-alert">'+unavailable.map(leg=>t('Stop {number}',{number:leg.index})).join('、')+' '+t('could not be routed inside the hall. See the official map.')+'</p>':'')+
    '</div>';
}
