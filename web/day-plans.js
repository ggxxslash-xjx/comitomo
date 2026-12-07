import {editions} from './events.js';

export const giftPolicies=['unknown','accept','letters','decline'];
export const scheduleStates=['open','opens','closes','absent','away'];
export const queueStates=['queued','outside','paused','clear'];
export const queueLifetime=20*60*1000;
export const meetingPoints={
  east:{label:'Red ball · East area 2F',point:[186,119]},
  entrance:{label:'Gray ball · Entrance Hall',point:[407,205]},
  west:{label:'Blue ball · West Atrium',point:[483,170]},
  other:{label:'Custom meeting point'}
};

const tokyoParts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',hourCycle:'h23'});
export function clockMinutes(value) {
  const match=typeof value==='string' && value.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  return match?Number(match[1])*60+Number(match[2]):null;
}
export function eventClock(event,day,ticket,now=Date.now()) {
  const date=Object.fromEntries(tokyoParts.formatToParts(now).map(part=>[part.type,Number(part.value)]));
  const edition=editions[event];
  const live=date.year===edition.year && date.month===edition.month && date.day===edition.dates[day-1];
  const planned={am:660,pm:750}[ticket] || 630;
  return {live,minutes:live?date.hour*60+date.minute:planned};
}
export function publicLink(value) {
  try {
    const url=new URL(value);
    return url.protocol==='https:' && !url.username && !url.password && url.href.length<=500?url.href:'';
  } catch { return ''; }
}
export function effectiveBoothInfo(group,watches,personalTiming,localGift) {
  const variants=group.variants || [{circle:group}];
  const updates=variants.flatMap(({circle})=>watches[circle.id] || []);
  const schedules=[...variants.map(({circle})=>circle.schedule).filter(Boolean),...updates.filter(update=>update.type==='timing')];
  if (personalTiming) schedules.unshift(personalTiming);
  const timing=schedules.sort((a,b)=>b.at-a.at)[0];
  const announced=updates.filter(update=>update.type==='gift').sort((a,b)=>b.at-a.at)[0];
  const policy=localGift?.policy && localGift.policy!=='unknown' ?
    {policy:localGift.policy,source:localGift.source} : (announced || {policy:'unknown'});
  return {timing,policy};
}
export function visitPlan({clock,timing,policy,gift,reservation,queue}) {
  const opens=timing?.status==='opens'?clockMinutes(timing.time):null;
  const closes=timing?.status==='closes'?clockMinutes(timing.time):null;
  const deadline=clockMinutes(reservation?.deadline);
  const reserved=!!reservation && !reservation.done;
  const pickupExpired=reserved && deadline!==null && deadline<=clock.minutes;
  const plannedGift=!!gift && !gift.done && !gift.later;
  const giftAllowed=policy?.policy!=='decline' && (policy?.policy!=='letters' || gift?.kind==='letter');
  const awayUntil=clockMinutes(timing?.time);
  const away=timing?.status==='away' && (awayUntil===null || clock.minutes<awayUntil);
  const blocked=timing?.status==='absent'?'absent':closes!==null && !timing.estimated && clock.minutes>=closes?'closed':
    opens!==null && clock.live && clock.minutes<opens?'waiting':'';
  const deadlineScore=reserved && deadline!==null && !pickupExpired?Math.max(0,80-(deadline-clock.minutes)*0.8):0;
  const closeScore=closes!==null && !blocked?Math.max(0,55-Math.max(0,closes-clock.minutes)*0.55):0;
  const waitingCost=opens!==null && clock.minutes<opens?Math.min(100,(opens-clock.minutes)*1.5):0;
  const queueCost=queue?.status==='paused'?28:queue?.status==='outside'?10:queue?.status==='queued'?7:0;
  return {
    extra:(reserved && !pickupExpired) || (plannedGift && giftAllowed && !away),
    blocked,pickupExpired,away,giftAllowed,
    score:deadlineScore+closeScore-waitingCost-queueCost
  };
}
