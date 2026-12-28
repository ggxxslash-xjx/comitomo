import {venueId} from './venue-ids.js';
import {t} from './locale.js';
import {makeRoute} from './core.js';

export const SUPPORT_ZONES = [
  [venueId.east,'East area'],[venueId.east1,'East Hall 1'],[venueId.east2,'East Hall 2'],[venueId.east3,'East Hall 3'],[venueId.east7,'East Hall 7'],
  [venueId.west,'West area'],[venueId.west1,'West Hall 1'],[venueId.west2,'West Hall 2'],[venueId.center,'Central entrance'],
  [venueId.south,'South area'],[venueId.south1,'South Hall 1'],[venueId.south2,'South Hall 2']
];
const upperHalls=new Map([['西3','West Hall 3'],['西4','West Hall 4'],['南3','South Hall 3'],['南4','South Hall 4']]);
export const zoneLabel = zone => t(upperHalls.get(zone) || SUPPORT_ZONES.find(([value])=>value===zone)?.[1] || 'Location not set');
const minute = 60000;

// Approximate exhibition building centers from OpenStreetMap ways 543048841,
// 577366022, 154080995, and 740163677, plus the central entrance area.
const districtPoints = [
  [venueId.east,35.63138,139.79762,235],[venueId.east,35.63315,139.79946,155],
  [venueId.west,35.62886,139.79472,140],[venueId.south,35.62792,139.79457,125],
  [venueId.center,35.62976,139.79398,140]
];
export function gpsZone({latitude,longitude,accuracy}) {
  if (![latitude,longitude,accuracy].every(Number.isFinite) || accuracy<0 || accuracy>120) return '';
  const distances = new Map();
  for (const [zone,lat,lon,radius] of districtPoints) {
    const distance = Math.hypot((latitude-lat)*111200,(longitude-lon)*90400);
    const previous = distances.get(zone);
    if (!previous || previous.distance>distance) distances.set(zone,{zone,distance,radius});
  }
  const [closest,next] = [...distances.values()].sort((a,b)=>a.distance-b.distance);
  if (closest.distance>closest.radius || next.distance-closest.distance<Math.max(28,accuracy)) return '';
  return closest.zone;
}
function proximity(a,b) {
  if (!a || !b) return 14;
  if (a===b) return 0;
  if (a[0]===b[0]) {
    if (a.length===1 || b.length===1) return 1;
    return a===venueId.east7 || b===venueId.east7 ? 4 : 2;
  }
  if (a===venueId.center || b===venueId.center) return a[0]===venueId.east || b[0]===venueId.east ? 6 : 4;
  return a[0]===venueId.east || b[0]===venueId.east ? 9 : 5;
}
function routesAndSignals(board, reports, day, now) {
  const groups = board.groups.filter(c=>c.shared);
  const sharedBoard = {...board,groups};
  return new Map(board.people.map(member=>{
    const completedKeys = new Set();
    let lastPurchase;
    const remember = (group,at)=>{
      if (group.hall && Number.isFinite(at) && at<=now+minute && (!lastPurchase || at>lastPurchase.at)) {
        lastPurchase = {zone:group.hall,source:'completed',at};
      }
    };
    for (const group of groups) {
      const explicit = member.completed.filter(entry=>entry.shared===true && group.variants.some(v=>v.circle.id===entry.circleId));
      if (explicit.length) {
        completedKeys.add(group.key);
        for (const entry of explicit) remember(group,entry.at);
      }
      const pending = group.products.some(p=>p.stock!=='sold' && (p.shoppingLines || p.lines).some(line=>line.buyer===member.id && line.bought<line.qty));
      if (!pending) for (const product of group.products) for (const line of product.lines) {
        for (const receipt of line.receipts) if (receipt.buyer===member.id && receipt.qty) remember(group,receipt.at);
      }
    }
    if (lastPurchase && now-lastPurchase.at>30*minute) lastPurchase=undefined;
    const reported = reports.find(item=>item.memberId===member.id && item.day===day && item.at>now-20*minute);
    const report = reported ? {zone:reported.zone,source:reported.method,at:reported.at} : undefined;
    const signal = report && (!lastPurchase || lastPurchase.at<report.at+2*minute) ? report : lastPurchase;
    const route = makeRoute(sharedBoard,member.id,{hall:signal?.zone || member.starts[day]},completedKeys)
      .map(c=>c.hall).filter(Boolean).filter((zone,index,zones)=>zones.indexOf(zone)===index).slice(0,3);
    return [member.id,{signal,route}];
  }));
}
export function nearbyMembers(board, reports, day, meetingZone='', now=Date.now()) {
  const predictions = routesAndSignals(board,reports,day,now);
  const mine = predictions.get(board.myId);
  const meeting = meetingZone || mine?.signal?.zone || mine?.route[0] || '';
  const candidates = board.people.filter(p=>p.id!==board.myId).map(member=>{
    const {signal,route} = predictions.get(member.id);
    const overlap = route.find(zone=>meeting && proximity(meeting,zone)<=1);
    const clue = signal || (route.length && {zone:route[0],source:'route'});
    const confidence = {map:0,gps:1,completed:2,route:5}[clue?.source] ?? 8;
    const age = clue?.at ? Math.max(0,now-clue.at)/minute : 0;
    const score = proximity(meeting,clue?.zone)+confidence+age/16-(overlap?1.5:0)+(member.activeDays.includes(day)?0:10);
    return {member,clue:clue || null,overlap:overlap || '',score};
  }).sort((a,b)=>a.score-b.score || a.member.name.localeCompare(b.member.name));
  return {meeting,candidates};
}
