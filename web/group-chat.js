import {receiptLots} from './core.js';
import {t} from './locale.js';
import {queueLifetime} from './day-plans.js';

const clock=at=>new Date(at+9*3600000).toISOString().slice(11,16);
const queueLabels={queued:'In queue',outside:'Queue ends outside',paused:'Queue paused',clear:'No queue'};
const marks={chat:'Group chat',note:'Note board',route:'Route report',circle:'Circle chat'};
const photoPrefix='data:image/jpeg;base64,';

// Re-encode the pixels locally, stripping metadata. The original file never leaves the browser.
export async function compactPhoto(file) {
  const src=URL.createObjectURL(file),image=new Image();
  try {
    image.src=src;
    await image.decode();
    const canvas=document.createElement('canvas');
    const longest=Math.max(image.naturalWidth,image.naturalHeight);
    for (let n=Math.min(1440,longest);n>0;n=Math.floor(n*.72)) {
      canvas.width=Math.max(1,Math.round(image.naturalWidth*n/longest));
      canvas.height=Math.max(1,Math.round(image.naturalHeight*n/longest));
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='white';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      for (const quality of [.84,.65,.48]) {
        const data=canvas.toDataURL('image/jpeg',quality);
        // Keep even the encoded upload under 100 KB with space for the caption and JSON.
        if (data.startsWith(photoPrefix) && data.length<=97000 && data.length>photoPrefix.length) return data.slice(photoPrefix.length);
      }
    }
    throw Error();
  } finally { URL.revokeObjectURL(src); }
}

export function groupChat({root,dialog,esc,modal,context,request,board,alerts,refresh}) {
  let team='',rooms=new Map(),active,observer,rotation=0;
  const cache=new Map();
  function state() {
    const {key,day}=context();
    if (key!==team) {
      team=key; rooms.clear(); cache.clear();
      if (active) dialog.close();
      close();
    }
    if (!team) return;
    if (!rooms.has(day)) {
      const storage='group-read:'+key+':'+day;
      let read={};
      try { read=JSON.parse(localStorage.getItem(storage)) || {}; } catch {}
      rooms.set(day,{day,storage,read,cursor:0,epoch:-1,rows:[],queues:new Map()});
    }
    return rooms.get(day);
  }
  function close() {
    if (!active) return;
    observer?.disconnect();
    active=null;
    if (!dialog.open) dialog.replaceChildren();
  }
  function poll() {
    const room=state();
    if (!room || !context().show || context().demo) return;
    const headers={'X-Room-Day':String(room.day),'X-Room-Since':String(room.cursor),'X-Room-Epoch':String(room.epoch)};
    return {headers,apply(data) {
      if (!data || room!==state() || !Array.isArray(data.rows) || data.cursor<room.cursor || data.epoch<room.epoch) return false;
      room.checked=Date.now();
      const changed=data.reset || data.rows.length>0;
      room.cursor=data.cursor;
      room.epoch=data.epoch;
      if (data.reset) { room.rows=[]; room.queues.clear(); cache.clear(); }
      if (changed) merge(room,data.rows);
      return changed;
    }};
  }
  function merge(room,rows) {
    const merged=new Map(room.rows.map(row=>[row.id,row]));
    for (const row of rows) merged.set(row.id,row);
    const all=[...merged.values()].sort((a,b)=>a.seq-b.seq);
    room.rows=[...all.filter(r=>r.kind!=='note').slice(-300),...all.filter(r=>r.kind==='note').slice(-32)];
  }
  const threadIds=c=>c.variants.map(v=>v.circle.id);
  const visible=(row,ids)=>ids.includes(row.circle || row.kind);
  function badge(ids) {
    const room=state();
    const me=context().me;
    const count=room.rows.filter(r=>visible(r,ids) && r.author!==me && r.seq>(room.read[r.circle || r.kind] || 0)).length;
    if (count) return '<b class="room-count">'+count+'</b>';
    const label=esc(t('Has messages'));
    return room.rows.some(r=>visible(r,ids))?'<span class="has-content" role="img" aria-label="'+label+'" title="'+label+'"></span>':'';
  }
  function circleButton(c) {
    if (!context().show || !context().key || !c.shared) return '';
    return '<button type="button" class="room-circle" data-action="room" data-id="'+esc(threadIds(c)[0])+'">'+esc(t('Circle chat'))+badge(threadIds(c))+'</button>';
  }
  function history(b) {
    const room=state(), rows=[], groups=new Map();
    const name=id=>b.people.find(p=>p.id===id)?.name || t('Group member');
    for (const c of b.groups.filter(c=>c.shared)) {
      for (const id of threadIds(c)) groups.set(id,c);
      for (const p of c.products) {
        for (const line of p.lines) for (const r of line.receipts || []) {
          if (r.at && r.qty) for (const lot of receiptLots(r)) {
            rows.push({at:r.at,text:[name(r.buyer),t('Bought'),c.name,p.name+' × '+lot.qty,lot.partialSet?t('Partial set'):''].filter(Boolean).join(' · ')});
          }
        }
        if (p.stockReporter || p.stock==='sold' && p.stockAt) rows.push({at:p.stockAt,
          text:[p.stockReporter && name(p.stockReporter),c.name,p.name,t(p.stock==='sold'?'Sold out':'Available')].filter(Boolean).join(' · ')});
      }
    }
    // Preserve reports seen in this session for history, even after a line clears.
    const current=new Set();
    for (const q of context().queues) if (q.day===room.day && groups.has(q.circleId)) {
      const key=q.circleId+':'+q.memberId+':'+q.at;
      room.queues.set(key,q);
      current.add(key);
    }
    while (room.queues.size>100) room.queues.delete(room.queues.keys().next().value);
    for (const [key,q] of room.queues) {
      if (!groups.has(q.circleId) || !b.people.some(m=>m.id===q.memberId)) { room.queues.delete(key); continue; }
      rows.push({at:q.at,expires:current.has(key)?q.at+queueLifetime:0,
        text:[name(q.memberId),groups.get(q.circleId).name,t(queueLabels[q.status]),q.note].filter(Boolean).join(' · ')});
    }
    for (const row of room.rows) {
      if (row.circle && !groups.has(row.circle)) continue;
      const label=groups.get(row.circle)?.name || t(marks[row.kind]);
      rows.push({at:row.at,text:[label,name(row.author),row.text,row.photo?t('Photo'):''].filter(Boolean).join(' · '),
        target:row.circle || (row.kind==='note'?'note':'chat'),expires:row.kind==='route'?row.at+queueLifetime:undefined});
    }
    return [...rows,...alerts(room.day)].sort((a,b)=>b.at-a.at);
  }
  let headlines=[];
  const fresh=r=>r.expires===undefined || r.expires>Date.now();
  function header(b) {
    const room=state();
    if (!room || !context().show) { headlines=[]; return ''; }
    headlines=history(b).filter(fresh).slice(0,12);
    const first=headlines[0];
    rotation=0;
    const tab=(key,ids)=>'<button type="button" data-action="room" data-id="'+key+'">'+esc(t(marks[key]))+badge(ids)+'</button>';
    return '<section class="room-bar"><button type="button" class="room-news" data-action="room" data-id="history">'+
      '<b>'+esc(t('Group updates'))+'</b><span>'+esc(first?clock(first.at)+'  '+first.text:t('View history'))+'</span><i aria-hidden="true">›</i></button>'+
      '<div>'+tab('chat',['chat','route'])+tab('note',['note'])+tab('route',[])+'</div></section>';
  }
  setInterval(()=>{
    const node=root.querySelector('.room-news span');
    if (!node || document.hidden || dialog.open) return;
    if (headlines.some(r=>!fresh(r))) {
      headlines=headlines.filter(fresh);
      rotation=0;
      node.textContent=headlines.length?clock(headlines[0].at)+'  '+headlines[0].text:t('View history');
      return;
    }
    if (headlines.length<2 || (matchMedia('(hover: hover)').matches && node.parentNode.matches(':hover')) ||
        matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    rotation=(rotation+1)%headlines.length;
    const row=headlines[rotation];
    node.textContent=clock(row.at)+'  '+row.text;
    node.animate?.([{transform:'translateY(85%)',opacity:0},{transform:'none',opacity:1}],{duration:310});
  },5500);
  function paintBadges() {
    for (const node of root.querySelectorAll('[data-action="room"]')) {
      const id=node.dataset.id;
      if (!active?.ids.includes(id) || id==='route') continue;
      node.querySelector('.room-count,.has-content')?.remove();
      node.insertAdjacentHTML('beforeend',badge(active.ids));
    }
  }
  function markRead() {
    if (!active || !dialog.open || document.hidden || active.type==='history') return;
    const {room,ids,list}=active;
    if (list.scrollHeight-list.scrollTop-list.clientHeight>15) return;
    let changed=false;
    for (const r of room.rows) if (visible(r,ids) && r.seq>(room.read[r.circle || r.kind] || 0)) {
      room.read[r.circle || r.kind]=r.seq;
      changed=true;
    }
    if (changed) try { localStorage.setItem(room.storage,JSON.stringify(room.read)); } catch {}
    paintBadges();
  }
  function remember(id,data) {
    cache.set(id,data);
    if (!context().demo && cache.size>24) cache.delete(cache.keys().next().value);
  }
  async function loadPhoto(node) {
    const session=active, id=node.dataset.photo;
    observer?.unobserve(node);
    try {
      const data=cache.get(id) || (!context().demo && (await request('team/chat',{read:id,day:session.room.day})).photo);
      if (session!==active || !node.isConnected || !data) return;
      remember(id,data);
      const image=new Image();
      image.alt=t('Photo');
      image.src=photoPrefix+data;
      node.replaceChildren(image);
    } catch { node.textContent=t('Retry'); }
  }
  function update(force=false) {
    const session=active;
    if (!session || !dialog.open || !session.list.isConnected || state()!==session.room) return;
    const {type,room,ids,list}=active,b=board(),me=context().me;
    if (type==='circle' && !b.groups.some(c=>c.shared && threadIds(c).some(id=>ids.includes(id)))) { dialog.close(); return; }
    const bottom=force || list.scrollHeight-list.scrollTop-list.clientHeight<=15;
    const rows=type==='history'?history(b):room.rows.filter(r=>visible(r,ids));
    const html=rows.map(row=>{
      if (type==='history') {
        const content='<time>'+clock(row.at)+'</time> '+esc(row.text);
        return row.target?'<button data-action="room" data-id="'+esc(row.target)+'">'+content+' ›</button>':'<div>'+content+'</div>';
      }
      const own=row.author===me;
      return '<article class="'+(own?'mine':'')+'"><small>'+esc(b.people.find(p=>p.id===row.author)?.name || t('Group member'))+' · '+clock(row.at)+
        (row.kind==='route'?' · '+esc(t('Route report')):'')+'</small>'+
        (row.text?'<p>'+esc(row.text)+'</p>':'')+
        (row.photo?'<button type="button" class="room-photo" data-photo="'+esc(row.id)+'">'+esc(t('Photo'))+'</button>':'')+
        (own && type==='note'?'<button type="button" class="room-remove" data-remove="'+esc(row.id)+'">'+esc(t('Remove note'))+'</button>':'')+'</article>';
    }).join('') || '<p class="empty">'+esc(t('No messages yet'))+'</p>';
    if (active.html===html && !force) return;
    active.html=html;
    const top=list.scrollTop;
    observer?.disconnect();
    list.innerHTML=html;
    if (type!=='history') list.scrollTop=bottom?list.scrollHeight:top;
    for (const node of list.querySelectorAll('[data-photo]')) observer.observe(node);
    markRead();
  }
  function open(key) {
    const room=state();
    if (!room || !context().show) return;
    const c=board().groups.find(c=>c.shared && threadIds(c).includes(key));
    if (!c && !['history','chat','route','note'].includes(key)) return;
    const type=c?'circle':key,ids=c?threadIds(c):['chat','route'].includes(type)?['chat','route']:[type];
    const history=type==='history';
    close();
    const note=t('Only this group')+' · '+context().date+' · JST';
    modal(c?c.name+' · '+t('Circle chat'):t(history?'Group updates':marks[type]),
      '<div class="room-panel"><small>'+esc(note)+'</small>'+
      (history || type==='route' || type==='chat'?'<small class="room-warning">'+esc(t('Member reports may be outdated. Follow venue staff.'))+'</small>':'')+
      '<div class="room-log '+type+'" tabindex="0"></div>'+
      (history?'':'<div class="room-compose"><textarea maxlength="300" rows="2" aria-label="'+esc(t('Message'))+'" placeholder="'+esc(t(type==='route'?'Which passage? What changed?':'Message'))+'"></textarea>'+
       '<div><label>'+esc(t('Photo'))+'<input type="file" accept="image/*"></label><button type="button" data-clear hidden>×</button>'+
       '<span role="status"></span><button type="button" class="btn primary" data-send>'+esc(t('Send'))+'</button></div></div>')+'</div>',{groupRoom:true});
    const list=dialog.querySelector('.room-log');
    const session=active={room,type,ids,list};
    observer=new IntersectionObserver(entries=>{
      for (const e of entries) if (e.isIntersecting && active===session && e.target.isConnected) loadPhoto(e.target);
    },{root:list,rootMargin:'80px'});
    list.addEventListener('scroll',markRead);
    list.addEventListener('click',async e=>{
      const image=e.target.closest('[data-photo]');
      if (image) {
        if (image.firstElementChild) image.classList.toggle('wide');
        else loadPhoto(image);
      }
      const remove=e.target.closest('[data-remove]')?.dataset.remove;
      if (!remove || !confirm(t('Remove note')+'?')) return;
      try {
        if (!context().demo) await request('team/chat',{day:room.day,remove});
        room.rows=room.rows.filter(r=>r.id!==remove);
        cache.delete(remove);
        if (active===session) update();
      } catch { if (active===session) alert(t('Sync failed.')); }
    });
    update(true);
    if (!history) compose(session);
    if (!context().demo && Date.now()-(room.checked || 0)>3500) refresh(true);
  }
  function compose(session) {
    const {room,type,ids}=session;
    const field=dialog.querySelector('.room-compose textarea'),file=dialog.querySelector('.room-compose input');
    const send=dialog.querySelector('[data-send]'),clear=dialog.querySelector('[data-clear]'),info=dialog.querySelector('.room-compose span');
    let photo='',attempt;
    const reset=()=>{ attempt=null; photo=''; file.value=''; info.textContent=''; clear.hidden=true;clear.replaceChildren(); };
    clear.onclick=reset;
    field.oninput=()=>{attempt=null;};
    file.onchange=async()=>{
      const source=file.files[0];
      reset();
      if (!source) return;
      send.disabled=file.disabled=true;
      try {
        photo=await compactPhoto(source);
        const thumb=new Image();
        thumb.alt=t('Photo'); thumb.src=photoPrefix+photo;
        clear.replaceChildren(thumb,' ×');clear.hidden=false;
        info.textContent=Math.ceil(atob(photo).length/1000)+' KB';
      } catch { info.textContent=t('Cannot compress this photo. Choose another.'); }
      finally { send.disabled=file.disabled=false; }
    };
    send.onclick=async()=>{
      const text=field.value.trim();
      if ((!text && !photo) || active!==session || room!==state()) return;
      attempt ||= crypto.randomUUID();
      send.disabled=field.disabled=file.disabled=clear.disabled=true;
      try {
        const payload={day:room.day,kind:type,circle:type==='circle'?ids[0]:'',id:attempt,text,photo};
        const row=context().demo?{...payload,seq:++room.cursor,author:context().me,photo:!!photo,at:Date.now()}:
          (await request('team/chat',payload)).row;
        if (room!==state()) return;
        if (photo) remember(row.id,photo);
        merge(room,[row]);
        if (active===session) { field.value='';reset();update(true); }
      } catch (err) { info.textContent=t(err.code===429?'Too many messages. Try later.':'Send failed. Tap to retry.'); }
      finally { send.disabled=field.disabled=file.disabled=clear.disabled=false; }
    };
  }
  return {header,circleButton,open,poll,update,close,state};
}
