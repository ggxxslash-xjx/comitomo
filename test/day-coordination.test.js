import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {api} from '../worker/api.js';
import {queueLifetime} from '../web/day-plans.js';
import {buildBoard,ledger,makeRoute,proportionalPurchase,purchaseTaskKey,purchaseTotals} from '../web/core.js';

async function fixture(t,config={},beforeWrite) {
  const sqlite=new DatabaseSync(':memory:');
  t.after(()=>sqlite.close());
  sqlite.exec('PRAGMA foreign_keys=ON;');
  const migrations=new URL('../drizzle/',import.meta.url);
  for (const file of (await readdir(migrations)).filter(name=>name.endsWith('.sql')).sort()) {
    sqlite.exec(await readFile(new URL(file,migrations),'utf8'));
  }
  const db={
    prepare(sql) {
      const stmt=sqlite.prepare(sql);
      return {bind:(...args)=>({first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>{beforeWrite?.(sql,sqlite);return {meta:stmt.run(...args)};}})};
    },
    batch:async commands=>commands.map(command=>command.run())
  };
  const files=new Map();
  const BUCKET={put:async(k,v)=>files.set(k,v),get:async k=>files.has(k)?{text:()=>files.get(k)}:null,
    delete:async keys=>keys.forEach(k=>files.delete(k))};
  async function call(path,who,input,expected=200,method=input?'POST':'GET',extra={}) {
    const route='/api/'+path;
    const request=new Request('https://test.example'+route,{method,
      headers:{...extra,...(who?{Authorization:'Bearer '+who.token}:{}),...(input?{'Content-Type':'application/json'}:{})},
      body:input?JSON.stringify(input):undefined});
    const res=await api(request,{COMITOMO_LOCAL_DEVELOPMENT:true,DB:db,BUCKET,...config},route);
    const data=await res.json();
    assert.equal(res.status,expected,data.error);
    return data;
  }
  return {call,sqlite,files};
}

test('group names come from the server even after legacy writes and concurrent renames',async t=>{
  const {call}=await fixture(t);
  const a=await call('team',null,{event:'C109',team:'Group',name:'Alpha'},201);
  const b=await call('join',null,{event:'C109',invite:a.invite,name:'Old'},201);
  const member=data=>data.members.find(m=>m.id===b.myId);
  const put=(input,code=200)=>call('member',b,{writeId:crypto.randomUUID(),...input},code,'PUT');
  const state=await call('team',a);
  const doc={name:'Old',circles:[],activeDays:[2],tickets:{2:'am'}};
  await put({revision:0,doc,rename:{from:'Old',to:'New'}});
  const refreshed=await call('team',a,null,200,'GET',{'X-Team-Version':state.version});
  assert.equal(member(refreshed).name,'New');
  const legacy=await put({revision:1,doc});
  assert.equal(member(legacy).name,'New');
  const renamed=await put({revision:1,rename:{from:'New',to:'Next'}});
  assert.equal(member(renamed).tickets[2],'am');
  const conflict=await put({revision:2,rename:{from:'New',to:'Other'}},409);
  assert.equal(member(conflict.current).name,'Next');
  assert.equal(member(await call('team',a)).name,'Next');
});

test('reusable group codes survive joins and exits until explicitly rotated, revoked or disbanded',async t=>{
  const {call,sqlite}=await fixture(t);
  const owner=await call('team',null,{event:'C109',team:'group',name:'Owner',inviteMode:'reusable'},201);
  const invite=owner.invite;
  const {ref}=await call('invite',owner);
  assert.equal(owner.reusable,true);
  assert.equal(sqlite.prepare('SELECT expires FROM invites').get().expires,0);
  assert.notEqual(ref,invite);
  const join=(code,status=201)=>call('join',null,{event:'C109',invite:code,name:'Peer'},status);
  const peer=await join(invite);
  await call('invite',peer,undefined,403);
  await call('invite',peer,{action:'revoke'},403);
  await call('invite',peer,{action:'issue',ref},403);
  const info=JSON.stringify(await call('team',peer));
  assert.ok(!info.includes(ref) && !info.includes(invite));
  await call('leave',peer,{});
  await join(invite);
  const rotated=await call('invite',owner,{action:'issue',ref});
  await call('invite',owner,{action:'issue',ref},409);
  await call('invite',owner,{action:'issue',ref:''},409);
  await call('invite',owner,{action:'revoke',ref},409);
  await join(invite,410);
  const newPeer=await join(rotated.invite);
  await call('invite',owner,{action:'revoke',ref:(await call('invite',owner)).ref});
  await join(rotated.invite,410);
  assert.equal((await call('team',newPeer)).members.length,3);
  const fresh=await call('invite',owner,{action:'issue',ref:''});
  await join(fresh.invite);
  await call('leave',owner,{});
  await join(fresh.invite,410);
});

test('older codes expire or are consumed exactly once, full groups retain their reusable code',async t=>{
  const {call,sqlite}=await fixture(t);
  const owner=await call('team',null,{event:'C109',team:'group',name:'Owner'},201);
  const join=(invite,status=201)=>call('join',null,{event:'C109',invite,name:'Peer'},status);
  sqlite.exec('UPDATE invites SET expires=1');
  assert.match((await join(owner.invite,410)).error,/expired/);
  const old=await call('invite',owner,{});
  await join(old.invite);
  await join(old.invite,410);
  const legacy=await call('invite',owner,{});
  assert.equal((await call('invite',owner)).legacy,true);
  const {invite}=await call('invite',owner,{action:'issue',ref:''});
  await join(legacy.invite,410);
  const peers=await Promise.all(Array.from({length:18},()=>join(invite)));
  assert.match((await join(invite,409)).error,/full/);
  await call('leave',peers[0],{});
  await join(invite);
});

test('shares fresh queue reports only for public circles and limits pair meetups to invitees',async t=>{
  const {call,sqlite}=await fixture(t);
  const owner=await call('team',null,{event:'C109',team:'group',name:'Owner'},201);
  const join=async name=>call('join',null,{event:'C109',invite:(await call('invite',owner,{})).invite,name},201);
  const peer=await join('Peer'), other=await join('Other');
  const circleId=crypto.randomUUID(), unknown=crypto.randomUUID();
  const doc={name:'Owner',activeDays:[2],circles:[{
    id:circleId,day:2,shared:true,name:'Shared',hall:'东1',booth:'A-14a',products:[],
    schedule:{status:'opens',time:'12:30',note:'private note',source:'https://x.com/i/web/status/12345678910'}
  }],outings:{reservation:{[circleId]:{credential:'private credential'}}}};
  const firstWrite={revision:0,writeId:crypto.randomUUID(),doc};
  const firstSave=await call('member',owner,firstWrite,200,'PUT');
  const repeated=await call('member',owner,firstWrite,200,'PUT');
  assert.equal(repeated.writeId,firstWrite.writeId);
  assert.equal(repeated.members.find(m=>m.id===owner.myId).rev,firstSave.members.find(m=>m.id===owner.myId).rev);
  const stale=await call('member',owner,{...firstWrite,writeId:crypto.randomUUID()},409,'PUT');
  assert.equal(stale.current.writeId,firstWrite.writeId);
  const initial=await call('team',peer);
  const stored=initial.members.find(m=>m.id===owner.myId);
  assert.equal(stored.circles[0].schedule.time,'12:30');
  assert.ok(!JSON.stringify(initial).includes('private'));
  await call('day-coordination',owner,{action:'queue',circleId:unknown,day:2,status:'paused'},403);
  await call('day-coordination',owner,{action:'queue',circleId,day:1,status:'paused'},403);
  await call('day-coordination',peer,{action:'queue',circleId,day:2,status:'outside',note:'East door'});
  assert.equal((await call('team',owner)).coordination.queues[0].memberId,peer.myId);
  sqlite.prepare('UPDATE booth_queues SET at=?').run(Date.now()-queueLifetime);
  assert.deepEqual((await call('team',owner)).coordination.queues,[]);
  await call('day-coordination',peer,{action:'queue',circleId,day:2,status:'clear'});
  await call('day-coordination',peer,{action:'clear-queue',circleId,day:2});
  assert.deepEqual((await call('team',owner)).coordination.queues,[]);

  const id=crypto.randomUUID(), groupId=crypto.randomUUID();
  const meet={action:'meet',id,day:2,time:'14:30',point:'east',note:'Private pair meetup',invitee:peer.myId};
  await call('day-coordination',owner,meet);
  await call('day-coordination',owner,{...meet,id:groupId,invitee:'',note:'Group meetup'});
  assert.deepEqual((await call('team',other)).coordination.meetings.map(m=>m.id),[groupId]);
  await call('day-coordination',other,{action:'reply-meet',id,status:'arrived'},403);
  await call('day-coordination',peer,{action:'cancel-meet',id},403);
  await call('day-coordination',peer,{action:'reply-meet',id,status:'arrived'});
  assert.equal((await call('team',owner)).coordination.replies[0].status,'arrived');
  assert.deepEqual((await call('team',other)).coordination.replies,[]);
  await call('day-coordination',owner,{action:'cancel-meet',id});
  const ended=(await call('team',peer)).coordination;
  assert.deepEqual(ended.meetings.map(m=>m.id),[groupId]);
  assert.deepEqual(ended.replies,[]);

  await t.test('shares allocated quantities with the shortfall and lets another member claim the remainder',async ()=>{
    assert.deepEqual(proportionalPurchase(3,[2,3,2]),[1,1,1]);
    const privateProduct=crypto.randomUUID();
    const purchases=new Map();
    for (const [buyer,name] of [[peer,'Peer'],[other,'Other']]) {
      const product={id:crypto.randomUUID(),name:'Book',price:500,qty:2,stock:'available'};
      const memberDoc={name,activeDays:[2],circles:[{
        id:crypto.randomUUID(),day:2,shared:true,name:'Shared',hall:'东1',booth:'A-14a',
        assignee:owner.myId,products:[product,{id:privateProduct,name:'Secret',qty:1,shared:false}]
      }]};
      purchases.set(buyer.myId,{lineId:buyer.myId+':'+product.id,memberDoc});
      await call('member',buyer,{doc:memberDoc,revision:0},200,'PUT');
    }
    const {lineId:peerLine}=purchases.get(peer.myId), {lineId:otherLine,memberDoc}=purchases.get(other.myId);
    const report={id:crypto.randomUUID(),lineId:otherLine,day:2,reason:'limited',at:Date.now(),taskRevision:0};
    await call('member',owner,{revision:1,doc:{...doc,
      claims:{[peerLine]:{qty:1,paid:500,part:true,at:Date.now()}},
      shortfalls:[report,{...report,id:crypto.randomUUID(),lineId:peer.myId+':'+privateProduct}]
    }},200,'PUT');
    const boardFor=(state,member)=>buildBoard(state.members.find(person=>person.id===member.myId),state.members,member.myId,2,{},state.tasks);
    const state=await call('team',other);
    const published=state.members.find(person=>person.id===owner.myId).shortfalls;
    assert.equal(published.length,1);
    const {publishedAt,...savedReport}=published[0];
    assert.ok(publishedAt>=report.at);
    assert.deepEqual(savedReport,report);
    const circle=boardFor(state,other).groups.find(group=>group.shared);
    const product=circle.products.find(item=>item.name==='Book');
    assert.deepEqual(purchaseTotals(product.lines),{wanted:4,bought:1,remaining:3});
    assert.equal(product.buyer,'');
    assert.equal(product.lines.find(line=>line.id===otherLine).bought,0);
    const key=purchaseTaskKey(circle,product);
    const claimed=await call('purchase-task',peer,{action:'claim',day:2,key,revision:0,buyer:''});
    assert.equal(boardFor(claimed,peer).groups[0].products[0].buyer,peer.myId);
    const sold={...report,id:crypto.randomUUID(),reason:'sold',at:report.at+1,taskRevision:1};
    await call('member',peer,{revision:1,doc:{...purchases.get(peer.myId).memberDoc,shortfalls:[sold]}},200,'PUT');
    const soldBoard=boardFor(await call('team',other),other);
    assert.equal(soldBoard.groups[0].products[0].stock,'sold');
    assert.equal(makeRoute(soldBoard,peer.myId,{day:2,hall:'东1',booth:''},new Set()).length,0);
    memberDoc.circles[0].products[0].stockAt=sold.at+1;
    await call('member',other,{revision:1,doc:memberDoc},200,'PUT');
    assert.equal(boardFor(await call('team',other),other).groups[0].products[0].stock,'available');
  });

  await t.test('nets a later cash delivery against a purchase and confirms a retried settlement only once',async ()=>{
    const id=crypto.randomUUID(), payment=crypto.randomUUID();
    const cash=(who,action,status=200)=>call('support',who,{id,action},status);
    const pay=(who,action,expected=200,extra={})=>call('settlement',who,{id:payment,action,...extra},expected);
    await call('support',owner,{id,action:'create',target:peer.myId,amount:2000,day:3,zone:'西1',meeting:'QA point'});
    await cash(other,'accept',409);
    await cash(peer,'accept');
    await cash(owner,'receive',409);
    await cash(peer,'handed');
    await pay(owner,'send',409,{to:peer.myId,amount:1500});
    await cash(owner,'receive');
    await cash(owner,'receive');
    const records=(await call('team',peer)).support.requests.filter(r=>r.id===id);
    assert.equal(records.length,1);
    assert.equal(records[0].status,'received');
    assert.equal(records[0].meeting,'');
    assert.equal(records[0].zone,'');
    await pay(owner,'send',409,{to:peer.myId,amount:2000});
    await pay(owner,'send',200,{to:peer.myId,amount:1500});
    await pay(owner,'send',200,{to:peer.myId,amount:1500});
    await pay(owner,'confirm',403);
    await pay(other,'confirm',403);
    await pay(peer,'confirm');
    await pay(peer,'confirm');
    const payments=(await call('team',owner)).payments.filter(p=>p.id===payment);
    assert.equal(payments.length,1);
    assert.equal(payments[0].amount,1500);
    assert.equal(payments[0].status,'confirmed');
    await call('settlement',owner,{id:crypto.randomUUID(),action:'send',to:peer.myId,amount:1500},409);
  });
});

test('ordinary members can mark a drawing for the group or a single invitee without sending GPS data',async t=>{
  const {call}=await fixture(t);
  const owner=await call('team',null,{event:'C109',team:'Map QA',name:'A',inviteMode:'reusable'},201);
  const join=name=>call('join',null,{event:'C109',name,invite:owner.invite},201);
  const member=await join('B'),guest=await join('C');
  const other=await call('team',null,{event:'C109',team:'Separate',name:'D'},201);
  const pin={hall:'东1',x:0,y:10000};
  const meet={action:'meet',id:crypto.randomUUID(),day:1,time:'12:00',point:'other',pin,invitee:owner.myId};
  const list=async who=>(await call('team',who)).coordination.meetings;
  for(const invalid of [null,{...pin,hall:'东'},{...pin,hall:'北7'},{...pin,x:-1},{...pin,y:10001},{...pin,x:1.5},
    {...pin,x:'0'},{...pin,latitude:1},{...pin,y:undefined}]) {
    await call('day-coordination',member,{...meet,pin:invalid},400);
  }
  await call('day-coordination',member,{...meet,point:'east'},400);
  await call('day-coordination',member,meet);
  assert.deepEqual((await list(owner))[0].pin,pin);
  assert.deepEqual(await list(guest),[]);
  const shared={...meet,id:crypto.randomUUID(),invitee:'',pin:{hall:'all',x:4800,y:3200}};
  await call('day-coordination',member,shared);
  assert.deepEqual((await list(guest))[0].pin,shared.pin);
  assert.deepEqual(await list(other),[]);
  await call('day-coordination',member,{action:'cancel-meet',id:shared.id});
  assert.deepEqual(await list(guest),[]);
});

test('shared corporate stands keep their upper-floor hall and numeric booth',async t=>{
  const {call}=await fixture(t);
  const owner=await call('team',null,{event:'C109',team:'group',name:'Owner'},201);
  const peer=await call('join',null,{event:'C109',invite:owner.invite,name:'Peer'},201);
  const circle={id:crypto.randomUUID(),day:2,shared:true,name:'Star',hall:'西4',booth:'1271',
    products:[{id:crypto.randomUUID(),name:'Set',qty:1,price:500}]};
  await call('member',owner,{doc:{name:'Owner',activeDays:[2],circles:[circle]},revision:0},200,'PUT');
  const stored=(await call('team',peer)).members.find(m=>m.id===owner.myId);
  assert.equal(stored.circles[0].hall,'西4');
  assert.equal(stored.circles[0].booth,'1271');
});

test('team previews backfill only shared slots, preserve the first contribution and revoke reads',async t=>{
  const {call,files}=await fixture(t);
  const create=()=>call('team',null,{event:'C109',team:'Group',name:'Owner',inviteMode:'reusable'},201);
  const owner=await create(), other=await create();
  const peer=await call('join',null,{event:'C109',invite:owner.invite,name:'Peer'},201);
  const uid=()=>crypto.randomUUID();
  const item={id:uid(),name:'Book',kind:'single',qty:1,price:300,preview:uid(),sharedAt:2};
  const circle={id:uid(),name:'Garden',hall:'东1',day:1,booth:'コ-01a',shared:true,products:[item,{id:uid(),name:'Local',shared:false}]};
  const save=(who,c,revision)=>call('member',who,{revision,doc:{name:'Guest',circles:c?[c]:[]}},200,'PUT');
  const a=await save(owner,circle,0);
  const original=a.members.find(m=>m.id===owner.myId).circles[0];
  assert.equal(original.products[0].preview,undefined);
  assert.ok(original.products[0].sharedAt>2);
  const route='team/previews';
  const data=Buffer.from([255,216,255,224,0,2,255,217]).toString('base64');
  const cover='circle:'+circle.id,slot='product:'+item.id;
  const rows=[cover,slot].map(slot=>({slot,data,previous:''}));
  await call(route,peer,{write:rows,revision:0},403);
  await call(route,owner,{revision:1,write:[{slot:'product:'+circle.products[1].id,data,previous:''}]},403);
  await call(route,owner,{revision:1,write:[{slot,data:'not an image',previous:''}]},400);
  await call(route,owner,{revision:1,write:[...rows,...rows,...rows,...rows]},400);
  const {tags}=await call(route,owner,{revision:1,write:rows});
  assert.equal(files.size,2);
  await call(route,owner,{revision:1,write:rows},409);
  const read={read:[tags[cover],tags[slot]]};
  assert.deepEqual(Object.values((await call(route,peer,read)).images),[data,data]);
  await call(route,other,read,404);
  await call(route,null,read,401);
  const second={...circle,id:uid(),products:[{...item,id:uid(),price:900}]};
  await save(peer,second,0);
  const peerImages=(await call(route,peer,{revision:1,write:[{slot:'product:'+second.products[0].id,data,previous:''}]})).tags;
  const state=await save(owner,circle,1);
  const view=who=>buildBoard(state.members.find(m=>m.id===who.myId),state.members,who.myId,1).groups[0];
  for (const who of [owner,peer]) {
    const group=view(who);
    assert.equal(group.preview,tags[cover]);
    assert.equal(group.products[0].preview,tags[slot]);
    assert.equal(group.products[0].price,300);
    assert.equal(group.products[0].lines.length,2);
  }
  // Both contributors replace the same title concurrently. The first contribution
  // still wins for both viewers, and neither previous image remains accessible.
  const peerSlot='product:'+second.products[0].id;
  const [firstUpdate,secondUpdate]=await Promise.all([
    call(route,owner,{revision:2,write:[{slot,data,previous:tags[slot]}]}),
    call(route,peer,{revision:1,write:[{slot:peerSlot,data,previous:peerImages[peerSlot]}]})
  ]);
  const updated=await call('team',peer);
  for (const who of [owner,peer]) {
    const group=buildBoard(updated.members.find(m=>m.id===who.myId),updated.members,who.myId,1).groups[0];
    assert.equal(group.products[0].preview,firstUpdate.tags[slot]);
    assert.equal(group.products[0].lines.length,2);
  }
  for (const old of [tags[slot],peerImages[peerSlot]]) await call(route,peer,{read:[old]},404);
  await call(route,owner,{revision:2,write:[{slot,data,previous:tags[slot]}]},409);
  assert.equal(files.size,3);
  await save(owner,{...circle,products:[]},2);
  await call(route,peer,{read:[firstUpdate.tags[slot]]},404);
  assert.equal(files.size,2);
  await save(owner,null,3);
  await call(route,peer,{read:[tags[cover]]},404);
  assert.equal(files.size,1);
  await call('leave',peer,{});
  await call(route,owner,{read:Object.values(secondUpdate.tags)},404);
  assert.equal(files.size,0);
});

test('group names recover old account labels only for matching event, day, hall, booth and account',async t=>{
  const config={COMITOMO_CIRCLE_DIRECTORY:JSON.stringify({
    'C109:1:东:ア-14a:qa_fiction':{name:'Studio',artist:'Creator',hall:'东1',memo:'not shared'},
    'C108:1:东:ア-15a:qa_fiction':{name:'Old',hall:'东1'}
  })};
  const {call}=await fixture(t,config);
  const owner=await call('team',null,{event:'C109',team:'Group',name:'Owner'},201);
  const peer=await call('join',null,{event:'C109',invite:owner.invite,name:'Peer'},201);
  const first={name:'@Qa_Fiction',x:'qa_fiction',day:1,hall:'东1',booth:'ア-14a',shared:true,products:[]};
  const circles=[{},{day:2},{hall:'东2'},{booth:'ア-14b'},{booth:'ア-15a'},{name:'@other',x:'other'},
    {name:'Manual',artist:'My Pen'}].map(row=>({...first,id:crypto.randomUUID(),...row,memo:'not shared',directory:{name:'not shared'}}));
  await call('member',owner,{revision:0,doc:{name:'Guest',circles}},200,'PUT');
  const read=async()=> (await call('team',peer)).members.find(m=>m.id===owner.myId).circles;
  const rows=await read();
  assert.doesNotMatch(JSON.stringify(rows),/not shared/);
  assert.deepEqual(rows[0].directory,{name:'Studio',artist:'Creator'});
  assert.ok(rows.slice(1).every(c=>!c.directory));
  assert.equal(rows.at(-1).artist,'My Pen');
  const member={id:owner.myId,circles:[rows[0]],joined:1,activeDays:[1]};
  const board=(mine=[],source=member)=>buildBoard({name:'Peer',circles:mine},[source,{id:peer.myId,circles:mine,joined:2,activeDays:[1]}],peer.myId,1).groups[0];
  assert.equal(board().name,'Studio');
  assert.equal(board().artist,'Creator');
  assert.equal(buildBoard({circles:[circles[0]]},[member],owner.myId,1).groups[0].name,'Studio');
  assert.equal(board([rows.at(-1)]).name,'Manual');
  assert.equal(board([rows.at(-1)]).artist,'My Pen');
  assert.equal(board([rows.at(-1)]).key,board().key);
  assert.equal(board([rows[5]]).name,'Studio');
  config.COMITOMO_CIRCLE_DIRECTORY='invalid';
  const [legacy]=await read();
  assert.equal(legacy.directory,undefined);
  const patch={...first,id:legacy.id,name:'Restored',artist:'Pen',memo:'not shared',products:[{name:'not shared'}]};
  const update=(who,revision,labels,status=200)=>call('team/labels',who,{revision,labels},status);
  assert.deepEqual((await update(peer,0,[patch])).updated,[]);
  await update(owner,0,[patch],409);
  assert.deepEqual((await update(owner,1,[{...patch,x:'other'},{...patch,day:2},{...patch,booth:'ア-14b'}])).updated,[]);
  assert.deepEqual((await update(owner,1,[patch])).updated,[{id:legacy.id,name:'Restored',artist:'Pen'}]);
  assert.deepEqual((await update(owner,1,[{...patch,name:'Overwrite',artist:'Overwrite'}])).updated,[]);
  const [fixed]=await read();
  assert.deepEqual(fixed,{...legacy,name:'Restored',artist:'Pen'});
  assert.equal(board([rows.at(-1)],{...member,circles:[legacy]}).name,'Manual');
  assert.equal(board([rows.at(-1)],{...member,circles:[{...legacy,name:'First'}]}).name,'First');
  assert.equal(board([{...rows.at(-1),x:'other'}],{...member,circles:[legacy]}).name,legacy.name);
});

test('day room deltas, private photos, note ownership and group changes',async t=>{
  const {call,files}=await fixture(t);
  const create=()=>call('team',null,{event:'C109',team:'Group',name:'Owner'},201);
  const owner=await create(),other=await create();
  const peer=await call('join',null,{event:'C109',invite:owner.invite,name:'Peer'},201);
  const circle=crypto.randomUUID(),day=2;
  const doc={name:'Owner',activeDays:[day],circles:[{id:circle,day,shared:true,name:'Circle',hall:'东1',booth:'ア-14a',products:[]}]};
  await call('member',owner,{revision:0,doc},200,'PUT');
  const read=(actor,last={},date=day)=>call('team',actor,undefined,200,'GET',{
    'X-Room-Day':String(date),'X-Room-Epoch':String(last.room?.epoch ?? -1),
    'X-Room-Since':String(last.room?.cursor || 0),'X-Team-Version':last.version || ''
  });
  const start=await read(peer);
  assert.ok(start.version && start.room.reset);
  const photo=btoa('\xff\xd8\xff'+'a'.repeat(99995)+'\xff\xd9');
  const post={kind:'circle',circle,day,photo,text:'hello',id:crypto.randomUUID()};
  await call('team/chat',other,post,403);
  await call('team/chat',owner,{...post,day:1},403);
  await call('team/chat',owner,{...post,photo:btoa(atob(photo)+'x')},400);
  await call('team/chat',owner,{...post,photo:'bad'},400);
  const first=await call('team/chat',owner,post);
  assert.deepEqual(await call('team/chat',owner,post),first);
  assert.equal(files.size,1);
  const delta=await read(peer,start);
  assert.ok(delta.unchanged && !delta.members);
  assert.deepEqual(delta.room.rows,[first.row]);
  assert.ok(!JSON.stringify(delta).includes(photo));
  assert.equal((await call('team',peer)).room,undefined);
  assert.deepEqual((await read(peer,delta)).room.rows,[]);
  assert.deepEqual((await read(peer,{},1)).room.rows,[]);
  assert.deepEqual((await read(other)).room.rows,[]);
  await call('team/chat',other,{day,read:post.id},404);
  assert.equal((await call('team/chat',peer,{day,read:post.id})).photo,photo);
  await call('day-coordination',peer,{action:'queue',day,circleId:circle,status:'outside'});
  const changed=await read(peer,start);
  assert.notEqual(changed.version,start.version);
  assert.equal(changed.coordination.queues.length,1);
  const note={id:crypto.randomUUID(),kind:'note',day,photo};
  await call('team/chat',peer,note);
  await call('team/chat',owner,{day,remove:note.id},404);
  await call('team/chat',peer,{day,remove:note.id});
  assert.ok((await read(owner,changed)).room.reset);
  assert.equal(files.size,1);
  await call('member',owner,{revision:1,doc:{...doc,circles:[]}},200,'PUT');
  assert.deepEqual((await read(peer)).room.rows,[]);
  await call('team/chat',peer,{day,read:post.id},404);
  await call('leave',owner,{});
  assert.equal(files.size,0);
});

test('day room rate limits apply across channels and retries are idempotent',async t=>{
  const {call}=await fixture(t);
  const owner=await call('team',null,{event:'C109',team:'Group',name:'Owner'},201);
  const msg=()=>({id:crypto.randomUUID(),kind:'chat',day:2,text:'Hi'});
  const last=msg();
  for (let i=0;i<19;i++) await call('team/chat',owner,msg());
  const saved=await call('team/chat',owner,last);
  await call('team/chat',owner,{...msg(),kind:'route'},429);
  assert.deepEqual(await call('team/chat',owner,last),saved);
});

test('handover reserves only the requested copies, keeping receipts and invalidating stale requests',async t=>{
  const {call}=await fixture(t);
  const a=await call('team',null,{event:'C109',team:'Group',name:'Alpha',inviteMode:'reusable'},201);
  const join=name=>call('join',null,{event:'C109',invite:a.invite,name},201);
  const b=await join('Beta'),c=await join('Gamma');
  const docs=[];
  for (const [who,name] of [[a,'Alpha'],[b,'Beta'],[c,'Gamma']]) {
    const doc={name,activeDays:[2],tickets:{2:'am'},circles:[{id:crypto.randomUUID(),day:2,shared:true,
      name:'Shared',hall:'东1',booth:'ア-14a',products:[{id:crypto.randomUUID(),name:'Book',qty:3,price:500}]}]};
    docs.push(doc);
    await call('member',who,{revision:0,doc},200,'PUT');
  }
  const read=async()=>{
    const state=await call('team',a);
    const board=buildBoard(state.members.find(m=>m.id===a.myId),state.members,a.myId,2,{},state.tasks);
    const circle=board.groups[0],p=circle.products[0];
    return {board,p,key:purchaseTaskKey(circle,p)};
  };
  const {key,p}=await read();
  const line=(owner,qty)=>({lineId:p.lines.find(l=>l.owner===owner.myId).id,qty});
  const update=(who,revision,action,allocations,status=200,buyer=a.myId)=>call('purchase-task',who,
    {day:2,key,revision,action,buyer,allocations},status);
  await update(a,0,'claim',[line(a,3),line(b,3),line(c,2)],200,p.buyer);
  await update(b,1,'ask',[],400);
  await update(b,1,'ask',[line(c,3)],409);
  await update(b,1,'ask',[line(c,1),line(c,1)],400);
  await update(b,1,'ask',[line(b,1),line(c,2)]);
  const requested=(await read()).p;
  assert.equal(requested.task.transfer.length,2);
  assert.equal(requested.routeLines.filter(r=>r.buyer===b.myId).length,0);
  await update(c,2,'accept',undefined,403);
  await update(a,2,'accept',[line(a,3)]);
  const moved=(await read()).p;
  const qty=(buyer,owner)=>moved.routeLines.find(r=>r.buyer===buyer.myId && r.owner===owner.myId)?.qty || 0;
  assert.deepEqual([qty(a,a),qty(a,b),qty(b,b),qty(b,c),moved.openQty],[3,2,1,2,1]);
  await update(b,3,'ask',[line(b,2)]);
  await call('member',a,{revision:1,doc:{...docs[0],claims:{[line(b).lineId]:{qty:1,paid:500,part:true,at:Date.now()}}}},200,'PUT');
  const changed=await read();
  assert.equal(changed.p.task.requester,'');
  assert.equal(ledger(changed.board).offsets[0].amount,500);
  await update(a,4,'accept',undefined,403);
  await update(b,4,'ask',[line(b,1)]);
  await update(a,5,'accept');
  const after=await read();
  assert.equal(after.p.routeLines.find(r=>r.buyer===b.myId && r.owner===b.myId).qty,2);
  assert.equal(ledger(after.board).offsets[0].amount,500);
});

test('six copies can be shared by recipient, purchased, handed over and released independently',async t=>{
  const {call}=await fixture(t);
  const a=await call('team',null,{event:'C109',team:'Group',name:'Alpha'},201);
  const b=await call('join',null,{event:'C109',invite:a.invite,name:'Beta'},201);
  const doc=(name,qty)=>({name,activeDays:[2],circles:[{id:crypto.randomUUID(),day:2,shared:true,name:'Shared',
    hall:'东1',booth:'ア-14a',products:[{id:crypto.randomUUID(),name:'Book',qty,price:500}]}]});
  const da=doc('Alpha',4),db=doc('Beta',2);
  await call('member',a,{revision:0,doc:da},200,'PUT');
  await call('member',b,{revision:0,doc:db},200,'PUT');
  const first=a.myId+':'+da.circles[0].products[0].id,second=b.myId+':'+db.circles[0].products[0].id;
  const read=async()=>{
    const state=await call('team',a);
    const board=buildBoard(state.members.find(m=>m.id===a.myId),state.members,a.myId,2,{},state.tasks);
    const circle=board.groups[0],p=circle.products[0];
    return {board,p,key:purchaseTaskKey(circle,p)};
  };
  const {key,p}=await read();
  assert.equal(purchaseTotals(p.lines).remaining,6);
  const claim=(who,revision,allocations,status)=>call('purchase-task',who,{key,day:2,revision,buyer:'',action:'claim',allocations},status);
  const one={lineId:first,qty:1},two={lineId:second,qty:1};
  await claim(a,0,[one,one],400);
  await claim(a,0,[{...one,qty:0}],400);
  await claim(a,0,[one,two]);
  assert.equal((await read()).p.openQty,4);
  await claim(b,0,[two],409);
  await claim(b,1,[{...two,qty:2}],409);
  await claim(b,1,[{...one,qty:3},two]);
  const full=await read();
  assert.equal(full.p.openQty,0);
  assert.equal(full.p.explicit,true);
  for (const who of [a,b]) assert.equal(makeRoute(full.board,who.myId,{},new Set()).length,1);
  const receipt={qty:1,paid:500,partialSet:true,actualItems:'Book',part:true,at:Date.now()};
  for (const invalid of [{...receipt,paid:null},{...receipt,paid:-1},{qty:2,lots:[receipt]}]) {
    await call('member',a,{revision:1,doc:{...da,claims:{[second]:invalid}}},400,'PUT');
  }
  await call('member',a,{revision:1,doc:{...da,claims:{[second]:receipt}}},200,'PUT');
  const partial=await read();
  assert.equal(ledger(partial.board).offsets[0].amount,500);
  assert.deepEqual(ledger(partial.board).transfers[0].lots,[{qty:1,paid:500,partialSet:true,actualItems:'Book'}]);
  assert.equal(purchaseTotals(partial.p.lines).remaining,5);
  assert.deepEqual(partial.p.routeLines.filter(l=>l.buyer===a.myId).map(l=>l.id),[first]);
  const update=(who,revision,action,status)=>call('purchase-task',who,{day:2,key,revision,action,buyer:b.myId},status);
  await update(a,2,'ask');
  await update(a,3,'accept',403);
  await update(b,3,'accept');
  const moved=await read();
  assert.equal(moved.p.buyer,a.myId);
  assert.equal(moved.p.routeLines.reduce((n,l)=>n+l.qty,0),5);
  assert.equal(makeRoute(moved.board,b.myId,{},new Set()).length,0);
  await update(a,4,'release');
  assert.equal((await read()).p.openQty,5);
  await claim(a,5,[one]);
  await claim(b,6,[two]);
  await update(a,7,'release');
  const last=await read();
  assert.equal(last.p.openQty,4);
  assert.equal(last.p.routeLines.find(l=>l.buyer)?.buyer,b.myId);
  assert.equal(ledger(last.board).offsets[0].amount,500);
  await claim(a,8,[one]);
  await call('member',a,{revision:2,doc:{...da,claims:{[second]:receipt},shortfalls:[
    {id:crypto.randomUUID(),lineId:first,day:2,reason:'limited',at:Date.now(),taskRevision:9}
  ]}},200,'PUT');
  const gap=await read();
  assert.equal(gap.p.openQty,4);
  assert.equal(gap.p.routeLines.find(l=>l.buyer)?.buyer,b.myId);
  await claim(b,9,[one]);
  const recovered=await read();
  assert.equal(recovered.p.openQty,3);
  assert.deepEqual(recovered.p.routeLines.filter(l=>l.buyer).map(l=>l.buyer),[b.myId,b.myId]);
});

async function sharedBook(t,beforeWrite) {
  const {call}=await fixture(t,{},beforeWrite);
  const a=await call('team',null,{event:'C109',team:'Group',name:'Alpha'},201);
  const b=await call('join',null,{event:'C109',invite:a.invite,name:'Beta'},201);
  const item={id:crypto.randomUUID(),name:'Book',qty:3,price:500};
  const doc={name:'Alpha',activeDays:[2],circles:[{id:crypto.randomUUID(),day:2,shared:true,name:'Shared',
    hall:'东1',booth:'ア-14a',products:[item]}]};
  await call('member',a,{revision:0,doc},200,'PUT');
  const lineId=a.myId+':'+item.id;
  const {members}=await call('team',a);
  const circle=buildBoard(members.find(m=>m.id===a.myId),members,a.myId,2).groups[0];
  const task={key:purchaseTaskKey(circle,circle.products[0]),day:2,buyer:''};
  const claim={...task,action:'claim',allocations:[{lineId,qty:1}]};
  const record=paid=>({name:'Beta',circles:[],activeDays:[2],claims:{[lineId]:{qty:1,paid,part:true,at:Date.now()}}});
  return {call,a,b,claim,task,record,doc};
}

test('completing a split purchase during handover frees the rest for other volunteers',async t=>{
  const {call,a,b,claim,task,record}=await sharedBook(t);
  await call('purchase-task',b,{...claim,revision:0});
  await call('purchase-task',a,{...task,action:'ask',buyer:b.myId,revision:1});
  assert.equal((await call('team',b)).tasks[0].requester,a.myId);
  await call('member',b,{revision:0,doc:record(500)},200,'PUT');
  assert.equal((await call('team',a)).tasks[0].requester,'');
  await call('purchase-task',a,{...claim,revision:2});
  const state=await call('team',a);
  const board=buildBoard(state.members.find(m=>m.id===a.myId),state.members,a.myId,2,{},state.tasks);
  assert.equal(board.groups[0].products[0].openQty,1);
  assert.equal(ledger(board).offsets[0].amount,500);
});

test('a legacy buyer cancelling attendance no longer blocks partial claims',async t=>{
  const {call,a,b,claim,task}=await sharedBook(t);
  await call('purchase-task',b,{...task,action:'claim',revision:0});
  await call('member',b,{revision:0,doc:{name:'Beta',circles:[],activeDays:[1]}},200,'PUT');
  await call('purchase-task',a,{...claim,revision:1});
});

test('a concurrent receipt correction invalidates a stale settlement before insertion',async t=>{
  let corrected=false;
  const {call,a,b,record}=await sharedBook(t,(sql,sqlite)=>{
    if (!corrected && sql.includes('INSERT OR IGNORE INTO settlement_payments')) {
      corrected=true;
      sqlite.prepare('UPDATE members SET doc=?,revision=revision+1 WHERE id=?').run(JSON.stringify(record(600)),b.myId);
    }
  });
  await call('member',b,{revision:0,doc:record(500)},200,'PUT');
  const send={id:crypto.randomUUID(),action:'send',to:b.myId,amount:500};
  await call('settlement',a,send,409);
  assert.ok(corrected);
  assert.equal((await call('team',a)).payments.length,0);
  await call('settlement',a,{...send,amount:600});
  await call('settlement',a,{...send,amount:600});
  assert.deepEqual((await call('team',a)).payments.map(p=>p.amount),[600]);
});

test('a requester cancelling attendance cannot receive the task or keep the buyer locked',async t=>{
  const {call,a,b,claim,task,doc}=await sharedBook(t);
  await call('purchase-task',b,{...claim,revision:0});
  await call('purchase-task',a,{...task,action:'ask',buyer:b.myId,revision:1});
  await call('member',a,{revision:1,doc:{...doc,activeDays:[1]}},200,'PUT');
  const {tasks}=await call('team',b);
  assert.equal(tasks[0].target,'');
  await call('purchase-task',b,{...task,action:'accept',revision:2},403);
  await call('purchase-task',b,{...task,action:'release',revision:2});
  assert.deepEqual((await call('team',b)).tasks[0].plans,[]);
});

test('missing prices count as unpriced and do not corrupt known budgets',()=>{
  const a={id:'owner',name:'Alpha',circles:[{id:'a',name:'Circle',day:2,shared:true,products:[
    {id:'a',name:'Known',qty:1,price:500},{id:'b',name:'Unknown',qty:2}
  ]}]};
  const {totals}=ledger(buildBoard(a,[a],a.id,2));
  assert.equal(totals.owner.budget,500);
  assert.equal(totals.owner.unknown,2);
});

test('any teammate can mark shared items sold and restore them without changing requests or purchases',async t=>{
  const {call}=await fixture(t);
  const create=name=>call('team',null,{event:'C109',team:name,name},201);
  const a=await create('Alpha'),outside=await create('Outside');
  const b=await call('join',null,{event:'C109',invite:a.invite,name:'Beta'},201);
  const item=name=>({id:crypto.randomUUID(),name,qty:2,price:500});
  const circle=day=>({id:crypto.randomUUID(),shared:true,day,hall:'东1',booth:'ア-14a',name:'Test',products:[item('Book'),item('Pin')]});
  const circles=[circle(1),circle(2)];
  const doc={name:'Alpha',activeDays:[1,2],tickets:{1:'am'},circles};
  const data=await call('member',a,{revision:0,doc},200,'PUT');
  const board=(state,day=1)=>buildBoard(state.members.find(m=>m.id===a.myId),state.members,a.myId,day,{},state.tasks,state.stockReports);
  const first=board(data).groups[0];
  const changes=first.products.map(p=>({key:purchaseTaskKey(first,p),at:p.stockAt,status:'sold'}));
  const update={action:'stock',day:1,circleKey:first.key,changes};
  const before=await call('team',a);
  await call('day-coordination',outside,update,403);
  await call('day-coordination',b,{...update,day:3},403);
  await call('day-coordination',b,{...update,changes:[changes[0],{...changes[1],key:'unshared'}]},400);
  assert.equal((await call('team',a,null,200,'GET',{'X-Team-Version':before.version})).unchanged,true);
  await call('day-coordination',b,update);
  const saved=await call('team',a,null,200,'GET',{'X-Team-Version':before.version});
  assert.deepEqual(saved.members,before.members);
  const route=state=>makeRoute(board(state),a.myId,{},new Set());
  assert.equal(route(before).length,1);
  assert.equal(route(saved).length,0);
  assert.deepEqual(saved.stockReports.map(r=>r.reporter),[b.myId,b.myId]);
  assert.deepEqual(board(saved).groups[0].products.map(p=>p.stock),['sold','sold']);
  assert.deepEqual(board(saved,2).groups[0].products.map(p=>p.stock),['unknown','unknown']);
  await call('day-coordination',a,update,409);
  await call('purchase-task',a,{action:'claim',day:1,key:changes[0].key,buyer:'',revision:0},409);
  const restore={...update,changes:[{...changes[0],at:board(saved).groups[0].products[0].stockAt,status:'available'}]};
  const back=await call('day-coordination',a,restore);
  assert.deepEqual(board(back).groups[0].products.map(p=>p.stock),['available','sold']);
  assert.deepEqual(back.members,before.members);
  assert.equal(route(back).length,1);
  await call('day-coordination',b,restore,409);
  const withdrawn=await call('member',a,{revision:1,doc:{...doc,circles:circles.slice(1)}},200,'PUT');
  assert.deepEqual(withdrawn.stockReports,[]);
});

test('direct takeover moves only the specified outstanding units and retains notice after another claim',async t=>{
  const {call,a,b,claim}=await sharedBook(t);
  const [{lineId}]=claim.allocations;
  await call('purchase-task',b,{...claim,revision:0,allocations:[{lineId,qty:2}]});
  const take={...claim,revision:1,action:'take',buyer:b.myId};
  await call('purchase-task',b,take,409);
  await call('purchase-task',a,{...take,allocations:[{lineId,qty:3}]},409);
  await call('purchase-task',a,take);
  await call('purchase-task',a,take,409);
  const [task]=(await call('team',b)).tasks;
  assert.equal(task.requester,'');
  assert.equal(task.notify,b.myId);
  assert.equal(task.plans.find(p=>p.buyer===a.myId).qty,1);
  assert.equal(task.plans.find(p=>p.buyer===b.myId).qty,1);
  await call('purchase-task',a,{...claim,revision:2});
  const [after]=(await call('team',b)).tasks;
  assert.equal(after.handovers[0].to,a.myId);
  assert.deepEqual(after.handovers[0].lines,claim.allocations);
  assert.equal(after.plans.find(p=>p.buyer===a.myId).qty,2);
});
