import {venueId} from './venue-ids.js';
import {meetingPoints} from './day-plans.js';
import {t,locale} from './locale.js';
import {zoneLabel} from './support.js';
import {defaultEdition} from './events.js';
import {aisleSymbols,aisleRadius,floorView,mapPage,venueHalls,venueRoute,regionBounds} from './venue.js';

const halls = {
  [venueId.east7]:[53,196,70,39], [venueId.east3]:[129,78,65,54], [venueId.east2]:[200,78,65,54], [venueId.east1]:[271,78,65,54],
  [venueId.west1]:[418,101,62,53], [venueId.west2]:[487,101,62,53], [venueId.south1]:[503,40,46,47], [venueId.south2]:[503,5,46,31]
};
const nodes = {[venueId.east7]:[93,189], [venueId.east3]:[161,132], [venueId.east2]:[232,132], [venueId.east1]:[303,132], g3:[161,153],
  g2:[232,153], g1:[303,153], g7:[125,153], bridge:[373,204], entry:[406,170],
  atrium:[483,167], [venueId.west1]:[449,154], [venueId.west2]:[518,154], [venueId.south1]:[548,66], [venueId.south2]:[548,20], south:[562,167]};
const passages = [[venueId.east7,'g7'],[venueId.east3,'g3'],[venueId.east2,'g2'],[venueId.east1,'g1'],['g7','g3'],['g3','g2'],['g2','g1'],
  ['g1','bridge'],['bridge','entry'],['entry','atrium'],['atrium',venueId.west1],['atrium',venueId.west2],['atrium','south'],['south',venueId.south1],[venueId.south1,venueId.south2]];
const paths = passages.map(([a,b])=>[nodes[a],nodes[b]]);
function connection(start,end) {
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

function overview(visits,point) {
  const meeting=meetingPoints[point];
  const pin=meeting?.point ? '<g class="meeting-pin" role="img" aria-label="'+t(meeting.label)+'"><title>'+t(meeting.label)+
    '</title><circle cx="'+meeting.point[0]+'" cy="'+meeting.point[1]+'" r="9"/>'+
    mapText(meeting.point[0],meeting.point[1]+3,'◆','meeting-symbol')+'</g>' : '';
  const route = visits.flatMap((hall,i)=>i ? [connection(visits[i-1],hall)] : []);
  return ('<svg class="venue-overview" viewBox="28 -3 551 250" role="group" aria-label="'+t('Tokyo Big Sight halls and connecting passages')+'">')+
    '<path d="M125 153H305L373 204L405 171H565V23" class="venue-corridor-bg"/>'+
    paths.map(points=>line(points,'venue-connection')).join('')+
    route.map(points=>line(points,'venue-overview-route')).join('')+
    Object.entries(halls).map(([hall,[x,y,w,h]])=>'<g data-action="map-hall" data-id="'+hall+'" class="venue-hall-hit" role="button" tabindex="0" aria-label="'+floorLabel(hall)+'"><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="4" class="'+(visits.includes(hall)?'visited-hall':'')+'"/>'+mapText(x+w/2,y+h/2+5,overviewLabel(hall))+'</g>').join('')+
    mapText(221,174,t('Galleria'),'venue-note')+mapText(328,200,t('Bridge'),'venue-note')+
    mapText(408,229,t('Entrance'),'venue-note')+mapText(477,192,t('Atrium'),'venue-note')+pin+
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

function detailed(hall,route,zoom,pin,event,risk) {
  const plan=floorView(hall,event);
  const width=plan.view[2], height=plan.view[3];
  const [sx,sy,sw,sh]=regionBounds(plan.region,event);
  const radius=Math.max(5,width/57);
  const markers = route.mapped.filter(({location})=>location?.hall===hall);
  let prevPoint = '';
  if (route.initial?.hall===hall) {
    const [x,y]=route.initial.point;
    prevPoint='<circle class="venue-start" cx="'+x+'" cy="'+y+'" r="'+radius*.72+'"/>';
  }
  return '<div class="venue-viewport" data-hall="'+hall+'" tabindex="0" aria-label="'+floorLabel(hall)+(t('booth map, scroll to explore')+'"><svg class="venue-floor zoom-')+zoom+'" viewBox="'+plan.view.join(' ')+'" width="'+width+'" height="'+height+'" aria-label="'+floorLabel(hall)+(t('booths and stops')+'">')+
    '<image href="./'+event.toLowerCase()+'-'+plan.region+'.svg" x="'+sx+'" y="'+sy+'" width="'+sw+'" height="'+sh+'"/>'+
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
    route.rules.filter(r=>r.hall===hall).map(({point:[x,y],mode})=>
      '<g class="aisle-mark" transform="translate('+x+' '+y+')"><circle r="'+aisleRadius+'"/><text font-size="'+aisleRadius*1.8+'">'+aisleSymbols[mode]+'</text></g>').join('')+
    (pin?.hall===hall?'<circle class="venue-start" cx="'+pin.point[0]+'" cy="'+pin.point[1]+'" r="'+radius+'"/>':'')+
    '</svg></div>';
}

export function venuePanel(stops,start,options,escape) {
  const event=options.event || defaultEdition;
  const route=venueRoute(stops,start,event,options.aisles);
  const risk=options.risk || (()=>'');
  const mark=stop=>({limited:t('Purchase limit'),low:t('Low stock')}[risk(stop)] || '');
  const hall=options.hall || route.mapped.find(p=>p.location)?.location.hall || 'all';
  const choices = ['all',...venueHalls];
  const unmatched=route.mapped.filter(p=>!p.location);
  const unavailable=route.legs.filter(leg=>!leg.path.length);
  const pending=route.mapped.filter(({location})=>hall==='all' || !location || location.hall===hall);
  const expires=route.rules.length?Math.min(...route.rules.map(r=>r.until)):0;
  return ('<div class="venue-panel"'+(expires?' data-aisle-expiry="'+expires+'"':'')+'><div class="venue-controls"><label>'+t('Map area')+'<select id="venue-hall">')+
    choices.map(choice=>'<option value="'+choice+'"'+(choice===hall?' selected':'')+'>'+(choice==='all'?t('All halls'):floorLabel(choice))+'</option>').join('')+
    '</select></label>'+
    (hall==='all'?'':('<div class="venue-zoom" aria-label="'+t('Map zoom')+'"><button type="button" class="mini-btn" data-action="map-zoom" data-id="-1" aria-label="'+t('Zoom out')+'"')+(options.zoom<=1?' disabled':'')+('>−</button><button type="button" class="mini-btn" data-action="map-zoom" data-id="1" aria-label="'+t('Zoom in')+'"')+(options.zoom>=4?' disabled':'')+'>+</button></div>')+
    '<a href="'+mapPage(hall,event)+('" target="_blank" rel="noopener noreferrer">'+t('Official map ↗')+'</a></div>')+
    (options.returnButton || '')+
    (hall==='all'?'':aisleControls(hall,route.rules))+
    (hall==='all'?overview(route.visits,options.meetingPoint):detailed(hall,route,options.zoom,options.pin,event,risk))+
    (hall==='all' && route.visits.length>1?'<p class="venue-trail">'+route.visits.map(floorLabel).join(' → ')+'</p>':'')+
    (pending.length?('<div class="venue-stops" aria-label="'+t('Map stops')+'">')+pending.map(({stop,index,location})=>
      '<button type="button" class="venue-stop-chip" data-action="map-stop" data-id="'+index+'"><span>'+index+'</span><b>'+escape(stop.booth || t('Booth not set'))+'</b> '+escape(stop.name)+(options.browse?.(stop)?' · '+t('Browse only'):'')+(mark(stop)?'<small class="venue-stock">'+mark(stop)+'</small>':'')+(location?'':(' '+t('· Not located')))+'</button>').join('')+'</div>':'')+
    ('<p class="venue-caption">'+t('Blue lines are suggestions without live traffic updates. Follow signs and staff instructions.'))+(hall==='all'?(' '+t('Select a hall to view its booths.')):(' '+t('Zoom or scroll the map.')))+'</p>'+
    (unmatched.length?'<p class="venue-caption venue-alert">'+unmatched.length+(' '+t('stops could not be located. Check the hall, date, and booth number.')+'</p>'):'')+
    (unavailable.length?'<p class="venue-caption venue-alert">'+unavailable.map(leg=>t('Stop {number}',{number:leg.index})).join('、')+' '+t('could not be routed inside the hall. See the official map.')+'</p>':'')+
    '</div>';
}
