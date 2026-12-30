import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildBoard,ledger,settlement,cashLedgerDay} from '../web/core.js';
import {gpsZone,nearbyMembers} from '../web/support.js';

const now = 1798614000000;
const members = [
  {id:'a',name:'甲',circles:[],starts:{},claims:{},activeDays:[2]},
  {id:'b',name:'乙',circles:[],starts:{},claims:{},activeDays:[2]},
  {id:'c',name:'丙',circles:[],starts:{},claims:{},activeDays:[2]},
];
const stop = (id,hall,assignee,shared=true)=>({
  id,day:2,hall,assignee,shared,name:id,booth:'A-12a',priority:'normal',
  products:[{id:id+'-book',name:'本',kind:'single',stock:'available',qty:1,price:500,bought:0}]
});

test('uses coarse GPS zones and rejects ambiguous or distant fixes',()=>{
  assert.equal(gpsZone({latitude:35.63138,longitude:139.79762,accuracy:15}),'东');
  assert.equal(gpsZone({latitude:35.62886,longitude:139.79472,accuracy:15}),'西');
  assert.equal(gpsZone({latitude:35.62792,longitude:139.79457,accuracy:15}),'南');
  assert.equal(gpsZone({latitude:35.62792,longitude:139.79457,accuracy:200}),'');
  assert.equal(gpsZone({latitude:35.62839,longitude:139.79464,accuracy:50}),'');
  assert.equal(gpsZone({latitude:35.69,longitude:139.69,accuracy:9}),'');
});

test('ranks recent reports and shared completion, with a shared-route fallback',()=>{
  const [a,b,c]=structuredClone(members);
  b.tickets={2:'am'}; c.tickets={2:'pm'};
  a.circles=[stop('sharedWest','西1','b'),stop('sharedEast','东2','c')];
  b.completed=[{circleId:'sharedWest',at:now-120000,shared:true}];
  c.circles=[stop('private','东7','c',false)];
  const board=buildBoard(a,[a,b,c],'a',2);
  const reports=[
    {memberId:'b',day:2,zone:'东2',method:'map',at:now-21*60000},
    {memberId:'c',day:2,zone:'西1',method:'gps',at:now-60000},
  ];
  const hint=nearbyMembers(board,reports,2,'西1',now);
  assert.deepEqual(hint.candidates.map(p=>[p.member.id,p.clue.source,p.clue.zone]),[['c','gps','西1'],['b','completed','西1']]);
  const bWithLocalHistory={...b,completed:[{circleId:'sharedWest',at:now}]};
  const staleHistory=nearbyMembers(buildBoard(a,[a,bWithLocalHistory,c],'a',2),[],2,'西1',now);
  assert.equal(staleHistory.candidates.find(entry=>entry.member.id==='b').clue.source,'route');
  const byRoute=nearbyMembers(board,[],2,'东2',now);
  assert.deepEqual([byRoute.candidates[0].member.id,byRoute.candidates[0].clue.source,byRoute.candidates[0].overlap],['c','route','东2']);
  const ownPrivate = {...a,circles:[stop('secret','东7','a',false)],completed:[{circleId:'secret',at:now}]};
  assert.equal(nearbyMembers(buildBoard(ownPrivate,[ownPrivate,b,c],'a',2),[],2,'',now).meeting,'');
  const oldBuyer={...b,completed:[],claims:{'a:sharedWest-book':{qty:1,paid:500,at:now-120000,part:true}}};
  const byReceipt=nearbyMembers(buildBoard(a,[a,oldBuyer,c],'a',2),[],2,'西1',now);
  assert.equal(byReceipt.candidates.find(entry=>entry.member.id==='b').clue.source,'completed');
});

test('counts only received cash and nets it against an opposite purchase debt',()=>{
  const [a,b]=structuredClone(members);
  a.circles=[stop('a-book','东2','b')];
  b.claims={'a:a-book-book':{qty:1,paid:500,at:now}};
  const board=buildBoard(a,[a,b],'a',2);
  const request={id:'cash',requester:'b',supporter:'a',amount:2000,status:'handed'};
  assert.deepEqual(ledger(board,[request]).offsets,[{from:'a',to:'b',amount:500,unknown:0}]);
  request.status='received';
  const result=ledger(board,[request]);
  assert.deepEqual(result.offsets,[{from:'b',to:'a',amount:1500,unknown:0}]);
  assert.equal(result.cash.length,1);
  assert.equal(result.totals.a.spent,500);
});

test('cash on a different route tab is booked once on the actual Tokyo day for both members',()=>{
  const r={id:'cash',day:3,requester:'b',supporter:'a',amount:2000,status:'received',
    createdAt:Date.parse('2026-12-29T15:00:00Z'),updatedAt:Date.parse('2026-12-30T14:59:59Z')};
  assert.equal(cashLedgerDay(r,'C109'),2);
  assert.equal(cashLedgerDay({...r,updatedAt:r.updatedAt+1000},'C109'),3);
  assert.equal(cashLedgerDay({...r,createdAt:undefined},'C109'),3);
  assert.equal(cashLedgerDay({...r,day:1},'C108'),1);
  const [a,b,c]=structuredClone(members);
  a.circles=[stop('one','东2','b')];
  b.claims={'a:one-book':{qty:1,paid:500,at:now}};
  const records=[r,...['handed','accepted','cancelled','open','expired'].map(status=>({...r,id:status,status}))];
  const daily=[1,2,3].map(day=>({day,books:ledger(buildBoard(a,[a,b,c],'a',day),
    records.filter(row=>cashLedgerDay(row,'C109')===day))}));
  assert.deepEqual(daily.map(d=>d.books.cash.length),[0,1,0]);
  assert.deepEqual(daily[1].books.offsets,[{from:'b',to:'a',amount:1500,unknown:0}]);
  assert.deepEqual(settlement(daily,[],c.id),[]);
  for (const person of [a,b]) {
    const [pair]=settlement(daily,[],person.id);
    assert.deepEqual([pair.from,pair.to,pair.amount,pair.days.length],['b','a',1500,1]);
    const [paid]=settlement(daily,[{status:'confirmed',from:'b',to:'a',amount:1500}],person.id);
    assert.equal(paid.status,'settled');
    assert.equal(paid.amount,0);
  }
});
