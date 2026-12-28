import {t} from './locale.js';
import {circleInitial} from './artwork.js';
import {giftPolicies,scheduleStates,queueStates,queueLifetime,meetingPoints,clockMinutes,publicLink,effectiveBoothInfo,visitPlan,eventClock} from './day-plans.js';
import {id,person,postUrl,priorityRank,yen} from './core.js';
import {zoneLabel} from './support.js';
import {venueRoute,hallsFor} from './venue.js';
import {bindMeetingPicker,pinLabel} from './venue-view.js';
import {sheetThumbnailer,renderHallMap,exportPlanImage} from './day-export.js';

const giftLabel={unknown:'Unconfirmed',accept:'Gifts accepted',letters:'Letters only',decline:'Gifts declined'};
const timingLabel={open:'Sales open or resumed',opens:'Sales start delayed',closes:'Closing early',absent:'Absent',away:'Creator temporarily away'};
const queueLabel={queued:'In queue',outside:'Queue ends outside',paused:'Queue paused',clear:'No queue'};
const blockLabel={waiting:'Waiting for sales to open',closed:'Booth closed',absent:'Absent'};
const meetingReply={going:'Confirmed attendance',arrived:'At the meeting point'};
const kindLabel={gift:'Gift or letter',reservation:'Reservation pickup',timing:'Booth hours',queue:'Queue status'};
const officialPoints='https://www.comiket.co.jp/info-c/C109/C109AppealEnclosure.pdf#page=2';
const emptyCoordination={queues:[],meetings:[],replies:[]};
const timeLabel=time=>time?time+' JST':'';
const timingText=info=>[t(info.estimated?'Estimated closing':timingLabel[info.status]),timeLabel(info.time)].filter(Boolean).join(' · ');
export const outingNoticeText=notice=>notice.type==='timing'?timingText(notice):t(giftLabel[notice.policy]);

// Price the outstanding copies at each member's planned price, like the route.
// An unknown amount must not be mistaken for a free copy.
function sheetTotal(items) {
  let amount=0, unknown=0, qty=0;
  for (const item of items) if (!item.sold) {
    amount+=item.amount;
    unknown+=item.unknown;
    qty+=item.qty;
  }
  if (!qty) return '';
  return unknown===qty?t('Price to confirm'):yen(amount)+(unknown?' + '+t('{count} unpriced',{count:unknown}):'');
}

export function sheetItem(p,lines,people,me,personal) {
  const units=new Map(), owners=new Map();
  let amount=0, qty=0, unknown=0;
  for (const line of lines) {
    const n=line.qty-line.bought, unit=line.product.price ?? p.price ?? null;
    qty+=n;
    units.set(unit,(units.get(unit)||0)+n);
    owners.set(line.owner,(owners.get(line.owner)||0)+n);
    if (unit===null) unknown+=n;
    else amount+=n*unit;
  }
  const sold=p.stock==='sold';
  const terms=Array.from(units,([unit,n])=>(unit===null?t('Price to confirm'):yen(unit))+' × '+n);
  const price=terms.join(' + ')+(qty>1 && !unknown && !sold?' = '+yen(amount):'');
  const notes=[];
  if (sold) notes.push(t('Sold out'));
  else if (p.routeLines) {
    for (const l of lines) if (l.claimed) {
      if (personal && l.buyer!==me) notes.push(t('{name} buys for me',{name:person(people,l.buyer)})+' × '+l.qty);
      if (!personal && l.owner!==me) notes.push(t('I buy for {name}',{name:person(people,l.owner)})+' × '+l.qty);
    }
    if (!personal && notes.length && owners.has(me)) notes.unshift(t('For myself')+' × '+owners.get(me));
  }
  else if (p.task?.buyer && p.task.buyer===p.buyer) {
    if (personal && p.buyer!==me) notes.push(t('{name} buys for me',{name:person(people,p.buyer)})+' × '+qty);
    if (!personal && p.buyer===me) {
      for (const [owner,n] of owners) if (owner!==me) notes.push(t('I buy for {name}',{name:person(people,owner)})+' × '+n);
      if (notes.length && owners.has(me)) notes.unshift(t('For myself')+' × '+owners.get(me));
    }
  }
  return {name:p.name,qty,unknown,amount,price,sold,note:notes.join(' · ')};
}

// A followed circle can have separate shared and personal groups on the board.
function browsingStops(board,buyer) {
  const followed=new Map();
  for (const group of board.groups) {
    const mine=group.variants.find(variant=>variant.owner===buyer);
    if (!mine) continue;
    const groups=followed.get(mine.circle.id) || [];
    groups.push(group);
    followed.set(mine.circle.id,groups);
  }
  const stops=new Set();
  for (const groups of followed.values()) {
    const products=groups.flatMap(group=>group.products);
    const shopping=products.some(p=>p.routeLines?.some(l=>l.buyer===buyer) || p.lines.some(line=>line.owner===buyer || line.buyer===buyer || line.receipts.some(r=>r.buyer===buyer)));
    if (shopping || products.length && products.every(p=>p.stock==='sold')) continue;
    stops.add((groups.find(group=>!group.shared) || groups[0]).key);
  }
  return stops;
}

export function createOutings(app,markup) {
  const {esc,button,mini,pill,option,modal,form,input,select,textArea,check}=markup;
  const rows=kind=>app.local().outings?.[kind] || {};
  const demo=()=>app.localDemo && app.local().demoGroup;
  const current=()=>demo()?app.local().demoMeetings || emptyCoordination:app.snapshot()?.coordination || emptyCoordination;
  async function meetingMutation(data) {
    if (!demo()) return app.mutate(data);
    const state=app.local().demoMeetings??={queues:[],meetings:[],replies:[]};
    const me=app.me();
    if (data.action==='meet') state.meetings.push({...data,creator:me,createdAt:Date.now()});
    else if (data.action==='cancel-meet') {
      state.meetings=state.meetings.filter(m=>m.id!==data.id);
      state.replies=state.replies.filter(r=>r.meetingId!==data.id);
    } else {
      state.replies=state.replies.filter(r=>r.meetingId!==data.id || r.memberId!==me);
      state.replies.push({meetingId:data.id,memberId:me,status:data.status});
    }
  }
  const link=(url,label)=>url?'<a class="outing-link" href="'+esc(url)+'" rel="noopener noreferrer" target="_blank">'+esc(t(label))+' ↗</a>':'';
  const fieldOptions=(items,labels,value)=>items.map(item=>option(item,t(labels[item]),value)).join('');
  const save=(kind,key,value)=>{
    const local=app.local();
    const outings=local.outings ||= {};
    const records=outings[kind] ||= {};
    if (value) records[key]=value;
    else delete records[key];
  };
  const find=(board,target)=>board.groups.find(g=>g.key===target || g.variants.some(v=>v.circle.id===target));
  const circleId=(group,kind)=>group.variants.find(v=>Object.hasOwn(rows(kind),v.circle.id))?.circle.id ||
    group.variants.find(v=>v.owner===app.me())?.circle.id || group.variants[0]?.circle.id;
  const sharedId=group=>group.shared?group.variants.find(v=>v.circle.shared)?.circle.id:null;
  const knownRecords=(board,kind)=>new Map(board.groups.flatMap(group=>{
    const key=circleId(group,kind), record=rows(kind)[key];
    return record?[[key,{...record,circle:group.name,group}]]:[];
  }));
  function visits(day,board,buyer) {
    const ticket=board.people.find(p=>p.id===buyer)?.tickets?.[day];
    const clock=eventClock(app.event,day,ticket);
    const mine=buyer===app.me();
    const browsing=mine?browsingStops(board,buyer):new Set();
    const stamp=Date.now();
    const own=(group,kind)=>mine?rows(kind)[circleId(group,kind)]:null;
    return new Map(board.groups.map(group=>{
      const gift=own(group,'gift'), reservation=own(group,'reservation'), timing=own(group,'timing');
      const info=effectiveBoothInfo(group,app.watches(),timing,gift);
      const ids=new Set(group.shared?group.variants.filter(v=>v.circle.shared).map(v=>v.circle.id):[]);
      const reports=current().queues.filter(q=>ids.has(q.circleId) && q.day===day && q.at>stamp-queueLifetime);
      const personalQueue=own(group,'queue');
      if (personalQueue?.at>stamp-queueLifetime) reports.push(personalQueue);
      reports.sort((a,b)=>b.at-a.at);
      const browse=browsing.has(group.key) && !gift && !reservation;
      return [group.key,{gift,reservation,browse,...info,reports,...visitPlan({clock,...info,gift,reservation,queue:reports[0]})}];
    }));
  }
  function queueText(visit,board) {
    return visit.reports.slice(0,4).map(r=>'<div class="outing-meta">'+pill(t(queueLabel[r.status]),r.status==='paused'?'orange':'gray')+
      '<span>'+esc([r.memberId?person(board.people,r.memberId):t('On this device'),app.formatDate(r.at),r.note].filter(Boolean).join(' · '))+'</span></div>').join('');
  }
  function boothStatus(visit,board) {
    const {timing,away,blocked,policy}=visit;
    return '<div class="outing-status">'+(timing && (timing.status!=='away' || away)?
      '<div class="outing-meta">'+pill(blocked?t(blockLabel[blocked]):timingText(timing),blocked?'red':'orange')+
      (blocked && timing.time?'<span>'+esc(timeLabel(timing.time))+'</span>':'')+link(timing.source,'Original X post')+
      (timing.note?'<span>'+esc(timing.note)+'</span>':'')+'</div>':'')+
      (policy.policy!=='unknown'?'<div class="outing-meta">'+pill(t(giftLabel[policy.policy]),'gray')+link(policy.source,'View original announcement')+'</div>':'')+
      queueText(visit,board)+'</div>';
  }
  function remindRows(group,day,visit,showDone=false) {
    const {gift,reservation}=visit;
    const control=(label,kind)=>mini(t(label),'outing-toggle',JSON.stringify([kind,group.key]),day);
    let content='';
    if (gift && (showDone || !gift.done && !gift.later)) {
      const status=gift.done?'Delivered':gift.later?'Postponed':!visit.giftAllowed?'The circle is declining this kind of gift':visit.away?'Creator temporarily away':gift.packed?'Packed':'Pack before leaving';
      content+='<div class="outing-reminder"><div class="grow"><strong>'+esc(t(kindLabel.gift)+' · '+gift.item)+'</strong><p>'+esc([gift.recipient,t(status)].filter(Boolean).join(' · '))+'</p></div>'+
        '<div class="actions">'+(gift.done?control('Restore reminder','gift-done'):gift.later?control('Restore reminder','gift-later'):
          control(gift.packed?'Mark as unpacked':'Packed','gift-packed')+control('Delivered','gift-done')+control('Visit later','gift-later'))+'</div></div>';
    }
    if (reservation && (showDone || !reservation.done)) {
      content+='<div class="outing-reminder"><div class="grow"><strong>'+esc(t(kindLabel.reservation)+' · '+reservation.item)+'</strong><p>'+
        esc([timeLabel(reservation.deadline),reservation.done?t('Picked up'):visit.pickupExpired?t('Pickup deadline passed'):''].filter(Boolean).join(' · '))+'</p></div>'+
        '<div class="actions">'+mini(t('View pickup credentials'),'outing-edit',JSON.stringify(['reservation',group.key]),day)+
        control(reservation.done?'Restore reminder':'Picked up','reservation-done')+'</div></div>';
    }
    return content;
  }
  function circleButton(target,day,visit) {
    if (!day) return '';
    if (!visit) {
      const board=app.board(day),group=find(board,target);
      if (group) visit=visits(day,board,app.me()).get(group.key);
    }
    const control=mini(t('Booth visit notes'),'outing-circle',target,day);
    if (!visit || !(visit.gift || visit.reservation || visit.timing || visit.reports.length || visit.policy.policy!=='unknown')) return control;
    const label=esc(t('Has visit notes'));
    return control.replace('</button>','<span class="has-content" role="img" aria-label="'+label+'" title="'+label+'"></span></button>');
  }
  const actionBar=()=>button(t('Post-event shopping'),'outing-later')+button(t('Offline day sheet'),'outing-export');
  function preparation(board,day) {
    const each=visits(day,board,app.me());
    const content=board.groups.filter(g=>each.get(g.key).gift || each.get(g.key).reservation).map(g=>
      '<article class="outing-item"><div class="outing-title"><strong>'+esc(g.name)+'</strong>'+circleButton(g.key,day,each.get(g.key))+'</div>'+
      remindRows(g,day,each.get(g.key),true)+'</article>').join('');
    return '<section class="card outing-card"><div class="card-head"><div><h2>'+t('Packing and booth visit reminders')+'</h2><p>'+esc(app.dateLabel(day))+'</p></div>'+
      '<div class="actions">'+actionBar()+'</div></div><div class="panel">'+(content || '<p class="panel-text">'+t('Open a circle’s booth visit notes to add a gift, letter, or reservation.')+'</p>')+'</div></section>';
  }
  function stop(group,day,board,visit,mine) {
    return boothStatus(visit,board)+(mine?remindRows(group,day,visit):'');
  }
  function nextReminder(route) {
    if (route.buyer!==app.me() || !route.open.length) return '';
    const first=route.open[0], visit=route.visits.get(first.key);
    const reminders=[
      visit.gift && !visit.gift.done && !visit.gift.later && !visit.away && visit.giftAllowed?visit.gift.item:'',
      visit.reservation && !visit.reservation.done && !visit.pickupExpired?visit.reservation.item+' · '+timeLabel(visit.reservation.deadline):''
    ].filter(Boolean);
    return reminders.length?'<aside class="outing-next" role="status"><strong>'+esc(t('Next-stop reminder')+' · '+first.name)+'</strong><p>'+
      esc(reminders.join(' / '))+'</p>'+circleButton(first.key,route.day,visit)+'</aside>':'';
  }
  function unavailable(route,fields) {
    const {board,buyer,day,open,visits:plans}=route;
    const mine=buyer===app.me();
    const blocked=board.groups.filter(g=>{
      const v=plans.get(g.key);
      const pending=g.products.some(p=>p.stock!=='sold' && (p.routeLines || p.lines).some(l=>l.buyer===buyer && l.bought<l.qty));
      return (v.blocked && (pending || v.extra || v.browse)) || (mine && !open.includes(g) &&
        (!route.deferred.includes(g) && (v.gift && !v.gift.done || v.reservation && !v.reservation.done)));
    });
    return blocked.length?'<h4 class="subheading">'+t('Visits on hold or to confirm')+'</h4>'+blocked.map(group=>
      '<article class="outing-item"'+fields(group,group.products.filter(p=>(p.routeLines || p.lines).some(l=>l.buyer===buyer && l.bought<l.qty)).map(p=>p.name))+'><div class="outing-title"><strong>'+esc(group.name)+'</strong>'+
      (mine?circleButton(group.key,day,plans.get(group.key)):'')+'</div>'+boothStatus(plans.get(group.key),board)+
      (mine?remindRows(group,day,plans.get(group.key),true):'')+'</article>').join(''):'';
  }
  function showCircle(group,board,day) {
    const visit=visits(day,board,app.me()).get(group.key);
    modal(t('Booth visit notes')+' · '+group.name,boothStatus(visit,board)+remindRows(group,day,visit,true)+
      '<div class="actions">'+Object.entries(kindLabel).map(([kind,label])=>
        button(t(label),'outing-edit',{id:JSON.stringify([kind,group.key]),day})).join('')+'</div>');
  }
  const sourceField=value=>input(t('Original announcement URL'),'source',value,'type="url" maxlength="500"');
  function editCircle(group,board,day,kind) {
    const key=circleId(group,kind), value=rows(kind)[key] || {};
    const publicId=sharedId(group), actual=app.local().circles.find(c=>c.id===publicId);
    const shared=!!(publicId && app.token());
    const visit=visits(day,board,app.me()).get(group.key);
    let body='';
    if (kind==='gift') body=
      input(t('Gift or letter item'),'item',value.item,'required maxlength="160"')+
      select(t('Reminder type'),'kind',option('gift',t('Gift'),value.kind)+option('letter',t('Letter'),value.kind))+
      input(t('Recipient (optional)'),'recipient',value.recipient,'maxlength="80"')+
      select(t('Circle’s gift policy'),'policy',fieldOptions(giftPolicies,giftLabel,value.policy || 'unknown'))+sourceField(value.source || visit.policy.source);
    if (kind==='reservation') body=
      input(t('Reserved items or pickup name'),'item',value.item,'required maxlength="160"')+
      input(t('Pickup deadline (Japan time)'),'deadline',value.deadline,'type="time" required')+
      textArea(t('Pickup credentials · This device only'),'credential',value.credential,'maxlength="500"');
    if (kind==='timing') body=
      select(t(kindLabel.timing),'status',fieldOptions(scheduleStates,timingLabel,value.status || visit.timing?.status))+
      input(t('Opening, closing, or return time (JST)'),'time',value.time || visit.timing?.time,'type="time"')+
      sourceField(value.source || visit.timing?.source)+textArea(t('Private notes'),'note',value.note,'maxlength="160"')+
      (shared && actual?.shared?check(t('Share booth hours and X announcement with the group'),'shared',!!actual.schedule):'');
    if (kind==='queue') {
      const report=visit.reports.find(r=>r.memberId===app.me());
      body=select(t(kindLabel.queue),'status',fieldOptions(queueStates,queueLabel,value.status || report?.status))+
        input(t('Queue-tail details (optional)'),'note',value.note || report?.note,'maxlength="140"')+
        '<p class="form-note">'+t('Queue reports expire after 20 minutes. Check the booth and note before sharing.')+'</p>'+
        (shared?check(t('Share this queue report with the group'),'shared',false):'')+
        (report?mini(t('Retract shared queue report'),'outing-unshare',publicId,day):'');
    }
    if (!body) return;
    modal(t(kindLabel[kind])+' · '+group.name,form('outing-edit',body,t('Save'))+
      '<div class="dialog-actions">'+circleButton(group.key,day)+(Object.hasOwn(rows(kind),key) || kind==='timing' && actual?.schedule?
        mini(t('Remove this entry'),'outing-remove',JSON.stringify([kind,group.key]),day):'')+'</div>',
      {outing:{kind,key,publicId,actualId:actual?.id,day}});
  }
  const dayMeetings=day=>current().meetings.filter(m=>m.day===day);
  const meetingName=m=>pinLabel(m.pin,app.event,m.day) || t(meetingPoints[m.point]?.label || meetingPoints.other.label);
  function meetingsCard(board,day) {
    if (!app.token() && !demo()) return '';
    const meetings=dayMeetings(day);
    const content=meetings.map(m=>{
      const replies=current().replies.filter(r=>r.meetingId===m.id);
      const me=app.me(), own=replies.find(r=>r.memberId===me), peer=m.invitee?(m.creator===me?m.invitee:m.creator):'';
      const control=(label,action)=>mini(t(label),action,m.id,day);
      return '<article class="outing-item"><div class="outing-title"><strong>'+esc(timeLabel(m.time)+' · '+meetingName(m))+'</strong>'+
        pill(peer?person(board.people,peer):t('All members'),'blue')+'</div>'+
        (m.note?'<p>'+esc(m.note)+'</p>':'')+
        (replies.length?'<p>'+esc(replies.map(r=>person(board.people,r.memberId)+' · '+t(meetingReply[r.status])).join('、'))+'</p>':'')+
        '<div class="actions">'+(!own?control(meetingReply.going,'outing-going'):'')+
        (own?.status!=='arrived'?control(meetingReply.arrived,'outing-arrived'):'')+
        (m.pin || m.point!=='other'?control('Show on venue map','outing-map'):'')+control('View handoff checklist','outing-handoff')+
        (m.creator===me?control('Cancel meetup','outing-cancel'):'')+'</div></article>';
    }).join('');
    return '<section class="card outing-card"><div class="card-head"><div><h2>'+t('Meetups and handoffs')+'</h2><p>'+esc(app.dateLabel(day))+'</p></div>'+
      button(t('Schedule a meetup'),'outing-meet',{day,icon:'pin'})+'</div><div class="panel">'+
      (demo()?'<p class="form-note">'+t('Sample group · Only on this device')+'</p>':'')+(content ||
        '<p class="panel-text">'+t('Choose a time and place so group members can confirm or check in.')+'</p>')+'</div></section>';
  }
  function meetForm(board,day,initial) {
    const context={day,id:id(),pin:null};
    const picker='<div class="meet-picker" hidden><div class="meet-controls">'+
      select(t('Map area'),'meetHall',option('all',t('All halls'),'all')+hallsFor(app.event).map(h=>option(h,zoneLabel(h),'')).join(''))+
      '<button type="button" class="mini-btn" data-locate>'+t('GPS location')+'</button>'+
      '<div class="venue-zoom">'+[-1,1].map(n=>'<button type="button" class="mini-btn" data-zoom="'+n+'" aria-label="'+t(n<0?'Zoom out':'Zoom in')+'">'+(n<0?'−':'+')+'</button>').join('')+'</div></div>'+
      '<p class="form-note" role="status"></p><div class="meet-canvas"></div><output aria-live="polite"></output>'+
      '<p class="form-note">'+t('GPS stays on this device. Only the pin you select is shared when you send.')+'</p></div>';
    const members=board.people.filter(p=>p.id!==app.me());
    const points=app.event==='C109'?Object.keys(meetingPoints):['other'];
    const selected=(initial || app.event==='C109')?'map':'other';
    modal(t('Schedule a meetup'),form('outing-meet',
      '<div class="meet-fields"><p class="form-note">'+esc(app.dateLabel(day))+(points.length>1?' · '+link(officialPoints,'Official meetup guide'):'')+'</p>'+
      '<div class="meet-who">'+input(t('Meetup time (Japan time)'),'time','','type="time" required')+
      select(t('Invite'),'invitee',option('',t('All members'),'')+members.map(p=>option(p.id,p.name,'')).join(''))+'</div>'+
      select(t('Meeting point'),'point',option('map',t('Pick on map'),selected)+points.map(point=>option(point,t(meetingPoints[point].label),selected)).join(''))+
      picker+(demo()?'<p class="form-note">'+t('Sample group · Only on this device')+'</p>':'')+
      textArea(t('Meeting notes (optional)'),'note','','rows="1" maxlength="180"')+'</div>',t(demo()?'Save on this device':'Send meetup invitation')),{outing:context});
    bindMeetingPicker(document.querySelector('#dialog [data-form="outing-meet"]'),app.event,context,initial);
  }
  function laterCard() {
    const entries=Object.entries(rows('later')).sort(([,a],[,b])=>Number(!!a.done)-Number(!!b.done) || b.at-a.at);
    modal(t('Post-event shopping'),'<p class="form-note">'+t('Post-event purchases stay on this device and outside group settlement.')+'</p>'+
      (entries.length?entries.map(([key,item])=>'<article class="outing-item"><div class="outing-title"><strong>'+esc(item.item)+'</strong>'+
        pill(t(item.done?'Purchased after event':'To buy after event'),item.done?'green':'orange')+'</div><p>'+esc([item.circle,app.dateLabel(item.day)].filter(Boolean).join(' · '))+'</p>'+
        '<div class="actions">'+link(item.source,'View original announcement')+link(item.url,'Open shop link')+
        mini(t('Edit post-event entry'),'outing-later-edit',key)+mini(t(item.done?'Mark as to buy':'Purchased after event'),'outing-later-done',key)+'</div></article>').join(''):'<p class="empty">'+t('No post-event purchases yet.')+'</p>')+
      '<div class="dialog-actions">'+button(t('Add post-event item'),'outing-later-edit',{id:'new',icon:'plus'})+'</div>');
  }
  function laterForm(key,day,entry={}) {
    const value=rows('later')[key] || entry;
    modal(t('Post-event shopping'),form('outing-later',
      input(t('Item name'),'item',value.item,'required maxlength="160"')+
      input(t('Circle name'),'circle',value.circle,'maxlength="160"')+
      input(t('Shop URL (optional)'),'url',value.url,'type="url" maxlength="500"')+
      sourceField(value.source),t('Save'))+'<div class="dialog-actions">'+button(t('Post-event shopping'),'outing-later')+
      (rows('later')[key]?mini(t('Remove this entry'),'outing-later-remove',key):'')+'</div>',
      {outing:{key,day:value.day || day}});
  }
  const laterButton=(group,product,day)=>mini(t('Add to post-event list'),'outing-later-add',JSON.stringify([group.key,product.key]),day);
  async function sheet(day,board) {
    const me=app.me();
    // A proposed buyer may never accept the task. Recompute the route with
    // each outstanding copy assigned to its owner until an item claim exists.
    // Keep the live board intact, including its suggestions for the team UI.
    const member=board.people.find(p=>p.id===me);
    const attending=member?.activeDays.includes(day) && member.tickets?.[day];
    const groupsForSheet=board.groups.map(group=>({...group,products:group.products.map(p=>{
      if (p.routeLines) {
        const lines=p.routeLines.map(l=>({...l,buyer:l.buyer || (attending?l.owner:'')}));
        return {...p,lines,routeLines:lines};
      }
      const claimed=p.task?.buyer && p.task.buyer===p.buyer;
      return {...p,lines:p.lines.map(line=>({...line,buyer:claimed?p.buyer:group.shared && !attending?'':line.owner}))};
    })}));
    const ownRoute=app.route(day,{...board,groups:groupsForSheet},me);
    const {open,start}=ownRoute;
    const route=venueRoute(open,start,app.event,app.local().aisles);
    await app.artworkReady()?.catch(()=>{});
    const thumbnail=sheetThumbnailer(app.localDemo);
    const byHall=new Map();
    async function stopCard(group,hall,index,personal) {
      const items=[];
      for (const p of group.products) {
        const lines=(p.routeLines || p.lines).filter(l=>(personal?l.owner:l.buyer)===me && l.qty>l.bought);
        if (!lines.length || !personal && p.stock==='sold') continue;
        const ids=app.localDemo?[...lines.map(l=>l.product.id),p.id]:[app.localProductId(group,p)];
        const image=p.adult || lines.some(l=>l.product.adult)?'':await thumbnail('product',ids,app.previewUrl(p.preview));
        items.push({...sheetItem(p,lines,board.people,me,personal),image});
      }
      if (personal && !items.length) return null;
      const booth=[hall?zoneLabel(hall):'',group.booth].filter(Boolean).join(' · ') || t('Booth not set');
      const badge=personal && group.priority==='must'?t('Must buy'):ownRoute.visits.get(group.key)?.browse?t('Browse only'):'';
      const circles=app.localDemo?group.variants.map(v=>v.circle):[app.localForGroup(group)];
      const cover=await thumbnail('circle',circles.filter(c=>c && !c.bookCover).map(c=>c.id),app.previewUrl(group.preview));
      return {name:group.name,index,booth,badge,cover,total:sheetTotal(items),initial:cover?'':circleInitial(group.name),items};
    }
    for (const {stop,index,location} of route.mapped) {
      const hall=location?.hall || '';
      if (!byHall.has(hall)) byHall.set(hall,[]);
      byHall.get(hall).push(stopCard(stop,hall || stop.hall,index,false));
    }
    const floors=await Promise.all([...byHall].map(async ([hall,pending])=>{
      const map=hall?await renderHallMap(hall,route,app.event).catch(()=>null):null;
      return {heading:hall?zoneLabel(hall):t('Unmapped stops'),map,cards:await Promise.all(pending),
        rows:hall && !map?[t('Hall map unavailable')]:[
          ...(route.rules.some(r=>r.hall===hall)?[t('Detours reflect the time of export. Follow signs and staff instructions.')]:[]),
          ...route.legs.filter(l=>l.hall===hall && !l.path.length).map(l=>t('Stop {number}',{number:l.index})+' '+t('could not be routed inside the hall. See the official map.'))
        ]};
    }));
    const groups=[...board.groups].sort((a,b)=>priorityRank(a.priority)-priorityRank(b.priority));
    const personal=await Promise.all(groups.map(g=>stopCard(g,g.hall,null,true)));
    // Keep accepted orders visible even if a stop was skipped or is blocked.
    const onRoute=new Set(open.map(c=>c.key));
    const outside=await Promise.all(groupsForSheet.filter(g=>!onRoute.has(g.key) && g.products.some(p=>
      p.stock!=='sold' && p.lines.some(l=>l.owner!==me && l.buyer===me && l.qty>l.bought)
    )).map(g=>stopCard(g,g.hall,null,false)));
    // These are overlapping views, so never add their totals together.
    const atBooths=sheetTotal([...floors.flatMap(f=>f.cards),...outside].flatMap(c=>c.items));
    const mine=sheetTotal(personal.flatMap(c=>c?.items || []));
    const sections=[
      {heading:t('Estimated remaining costs'),rows:[
        atBooths && t('I pay at booths (including orders for others)')+' · '+atBooths,
        mine && t('My items (including orders placed with others)')+' · '+mine
      ].filter(Boolean)},
      ...floors,
      {heading:t('Accepted requests outside the route'),cards:outside,rows:[]},
      {heading:t('My remaining purchases'),cards:personal.filter(Boolean),rows:[]},
      {heading:t('Packing and booth visit reminders'),rows:[
        ...ownRoute.revisits.map(({at,name})=>t('Revisit at {time}',{time:new Date(at).toTimeString().slice(0,5)})+' · '+name),
        ...[...knownRecords(board,'gift').values()].filter(r=>!r.done).map(r=>[r.circle,r.item,r.recipient,t(r.packed?'Packed':'Pack before leaving'),r.later?t('Postponed'):''].filter(Boolean).join(' · ')),
        ...[...knownRecords(board,'reservation').values()].filter(r=>!r.done).map(r=>[r.circle,r.item,timeLabel(r.deadline)].join(' · '))
      ]},
      {heading:t('Meetups and handoffs'),rows:dayMeetings(day).map(m=>[timeLabel(m.time),meetingName(m),m.note].filter(Boolean).join(' · '))}
    ].filter(section=>section.rows.length || section.cards?.length);
    return {title:'コミとも · '+app.event,subtitle:app.dateLabel(day)+' · '+t('Offline day sheet')+' · '+t('Static copy. Follow on-site signs and staff instructions.'),
      sections:sections.length?sections:[{heading:t('Event route'),rows:[t('No stops left to shop.')]}]};
  }
  function sheetMarkup(plan) {
    const thumb=(src,cls)=>src?'<img class="'+cls+'" src="'+src+'" alt="">':'';
    const cover=c=>thumb(c.cover,'sheet-cover') || '<span class="sheet-cover empty-cover" aria-hidden="true"><b>'+esc(c.initial)+'</b></span>';
    const card=c=>'<article class="sheet-card"><header>'+cover(c)+'<div>'+
      '<small>'+esc([c.booth,c.badge].filter(Boolean).join(' · '))+'</small><h3>'+
      (c.index?'<span class="sheet-index">'+c.index+'</span>':'')+esc(c.name)+'</h3>'+
      (c.total?'<span class="sheet-price">'+esc(t('To buy total')+' '+c.total)+'</span>':'')+'</div></header>'+
      c.items.map(p=>'<div class="sheet-item">'+thumb(p.image,'sheet-thumb')+'<div><b>'+esc(p.name)+'</b>'+
        '<span class="sheet-price">'+esc(p.price)+'</span>'+
        (p.note?'<small>'+esc(p.note)+'</small>':'')+'</div><strong>× '+p.qty+'</strong></div>').join('')+'</article>';
    return '<h1>'+esc(plan.title)+'</h1><p>'+esc(plan.subtitle)+'</p>'+plan.sections.map(s=>
      '<section><h2>'+esc(s.heading)+'</h2>'+(s.map?'<img class="outing-floor" src="'+s.map.src+'" width="'+s.map.width+'" height="'+s.map.height+'" alt="'+esc(s.heading)+'">':'')+
      (s.rows.length?'<ul>'+s.rows.map(row=>'<li>'+esc(row)+'</li>').join('')+'</ul>':'')+
      (s.cards || []).map(card).join('')+'</section>').join('');
  }
  async function action(action,target,day) {
    const board=app.board(day);
    if (action==='outing-export') {
      const plan=await sheet(day,board);
      modal(t('Offline day sheet'),'<p class="form-note">'+t('This export includes personal plans. Save it on your device and review it before sharing.')+'</p>'+
        '<div class="actions">'+button(t('Save tall PNG'),'outing-png')+button(t('Print / save PDF'),'outing-print')+'</div>'+
        '<div class="outing-sheet">'+sheetMarkup(plan)+'</div>',{outing:{plan,day}});
    } else if (action==='outing-png') {
      const {plan,day:date}=app.context().outing;
      try { await exportPlanImage(plan,'comitomo-'+app.event+'-day-'+date+'.png'); }
      catch { throw Error(t('Couldn’t export the image. Use Print or Save as PDF.')); }
    } else if (action==='outing-print') {
      // Some print dialogs capture the page after print() returns. Keep one
      // copy for this preview, including retries, until the user closes it.
      const context=app.context();
      let node=context.outing.paper;
      if (!node) {
        node=context.outing.paper=document.createElement('main');
        node.id='printed-day-plan';
        node.innerHTML=sheetMarkup(context.outing.plan);
        document.body.append(node);
        document.querySelector('#dialog').addEventListener('close',()=>node.remove(),{once:true});
      }
      await Promise.all([...node.querySelectorAll('img')].map(img=>img.decode()));
      if (app.dialogOpen() && app.context()===context) window.print();
    } else if (action==='outing-later') laterCard();
    else if (action==='outing-later-edit') laterForm(target==='new'?id():target,day);
    else if (action==='outing-later-done' || action==='outing-later-remove') {
      const entry=rows('later')[target];
      if (!entry) return;
      save('later',target,action.endsWith('-remove')?null:{...entry,done:!entry.done});
      app.modify(false); laterCard();
    } else if (action==='outing-later-add') {
      const [key,productKey]=JSON.parse(target), group=find(board,key);
      const product=group?.products.find(p=>p.key===productKey);
      if (product) laterForm(group.key+':'+product.key,day,{item:product.name,circle:group.name,source:product.stockSource || product.source});
    } else if (action==='outing-circle') {
      const group=find(board,target);
      if (group) showCircle(group,board,day);
    } else if (['outing-edit','outing-toggle','outing-remove'].includes(action)) {
      const [name,key]=JSON.parse(target), group=find(board,key);
      if (!group) return;
      if (action==='outing-edit') editCircle(group,board,day,name);
      else if (action==='outing-remove') {
        const actual=app.local().circles.find(c=>c.id===sharedId(group));
        const unshare=name==='timing' && !!actual?.schedule;
        if (unshare) delete actual.schedule;
        save(name,circleId(group,name),null);
        app.modify(unshare); showCircle(group,board,day);
      } else {
        const [kind,field]=name.split('-'), record=rows(kind)[circleId(group,kind)];
        if (!record) return;
        record[field]=!record[field];
        if (field==='done' && !record.done) record.later=false;
        app.modify(false);
        if (app.dialogOpen()) showCircle(group,board,day);
      }
    } else if (action==='outing-unshare') {
      await app.mutate({action:'clear-queue',circleId:target,day});
      app.finish(t('Shared queue report retracted.'));
    } else if (action==='outing-meet' || action==='outing-pick') meetForm(board,day,target);
    else {
      const meeting=dayMeetings(day).find(m=>m.id===target);
      if (!meeting) return;
      if (action==='outing-map') app.mapMeeting(meeting);
      else if (action==='outing-handoff') app.handoff(meeting);
      else {
        const update=action.slice('outing-'.length);
        await meetingMutation(update==='cancel'?{action:'cancel-meet',id:meeting.id}:{action:'reply-meet',id:meeting.id,status:update});
        app.modify(false);
      }
    }
  }
  function requiredLink(raw) {
    const result=publicLink(raw);
    if (raw && !result) throw Error(t('Enter a valid HTTPS URL.'));
    return result;
  }
  async function submit(type,field,fields,context) {
    const {kind,key,publicId,actualId,day,id:meetingId}=context.outing;
    if (type==='outing-meet') {
      const point=field('point'),note=field('note'),pin=point==='map'?context.outing.pin:null;
      if (point==='map' && !pin) throw Error(t('Tap a booth or a spot near an entrance or exit.'));
      if (point==='other' && !note) throw Error(t('Meeting details (required for a custom point)'));
      await meetingMutation({action:'meet',id:meetingId,day,time:field('time'),point:pin?'other':point,
        ...(pin?{pin}:{}),note,invitee:field('invitee')});
      app.finish(t(demo()?'Sample group · Only on this device':'Meetup invitation sent.'));
      return;
    }
    if (type==='outing-later') {
      const item=field('item');
      if (!item) throw Error(t('Enter an item or reminder.'));
      save('later',key,{...rows('later')[key],item,day,circle:field('circle'),url:requiredLink(field('url')),source:requiredLink(field('source')),at:Date.now()});
      app.finish(t('Post-event entry saved.'));
      laterCard();
      return;
    }
    const previous=rows(kind)[key] || {};
    const source=requiredLink(field('source'));
    const item=field('item');
    if (['gift','reservation'].includes(kind) && !item) throw Error(t('Enter an item or reminder.'));
    let share=false;
    if (kind==='gift') save(kind,key,{...previous,item,source,kind:field('kind'),recipient:field('recipient'),policy:field('policy')});
    else if (kind==='reservation') {
      if (clockMinutes(field('deadline'))===null) throw Error(t('Enter a valid time in Japan time.'));
      save(kind,key,{...previous,item,deadline:field('deadline'),credential:field('credential')});
    } else if (kind==='timing') {
      const {status,time}=Object.fromEntries(fields);
      if (['opens','closes'].includes(status) && clockMinutes(time)===null) throw Error(t('Enter a valid time in Japan time.'));
      const actual=app.local().circles.find(c=>c.id===actualId && c.shared);
      const publish=actual && app.token() && fields.has('shared');
      if (publish && source && !postUrl(source)) throw Error(t('Use an X post URL for a shared booth announcement.'));
      const info={status,time,source,at:Date.now()};
      if (actual && (publish || actual.schedule)) {
        share=true;
        if (publish) actual.schedule={...info,source:postUrl(source)};
        else delete actual.schedule;
      }
      save(kind,key,{...info,note:field('note')});
    } else if (kind==='queue') {
      const queue={status:field('status'),note:field('note')};
      if (fields.has('shared') && publicId) {
        await app.mutate({action:'queue',circleId:publicId,day,...queue});
        save(kind,key,null);
      } else save(kind,key,{...queue,at:Date.now()});
    }
    app.finish(t('Booth visit notes saved.'),share);
  }
  return {action,submit,dayMeetings,visits,stop,nextReminder,unavailable,preparation,circleButton,meetingsCard,laterButton,actionBar,
    queueInTeam:(group,board,day,visit)=>queueText(visit,board)+circleButton(group.key,day,visit),
    timed:()=>Object.keys(rows('reservation')).length || Object.keys(rows('timing')).length || Object.keys(rows('queue')).length ||
      current().queues.length || Object.values(app.watches()).some(events=>events.some(event=>event.type==='timing'))};
}
