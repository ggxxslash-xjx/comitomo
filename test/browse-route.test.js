import assert from 'node:assert/strict';
import test from 'node:test';
import {buildBoard,ledger,makeRoute} from '../web/core.js';
import {createOutings} from '../web/outings.js';

const product=(qty,changes={})=>({id:'p',name:'新刊',qty,stock:'available',price:500,...changes});
const circle=(id,day,products=[],changes={})=>({id,name:id,day,hall:'东2',booth:'ア-12a',products,...changes});
function plan(circles,{day=1,buyer='self',skipped=[],peers=[]}={}) {
  const local={circles};
  const board=buildBoard(local,[{id:'self',circles},...peers],'self',day);
  const outings=createOutings({me:()=>'self',event:'C109',local:()=>local,snapshot:()=>null,watches:()=>({})},{});
  const visits=outings.visits(day,board,buyer);
  const route=makeRoute(board,buyer,{},new Set(skipped),()=>1,visits);
  return {board,keys:route.map(c=>c.key),browse:route.filter(c=>visits.get(c.key).browse).map(c=>c.name)};
}
test('a followed circle with no order becomes a personal browse stop on its own day',()=>{
  const circles=[circle('with-menu',1,[product(0)]),circle('no-menu',1),circle('tomorrow',2),circle('unknown-day',0)];
  const first=plan(circles);
  assert.deepEqual(first.browse,['no-menu','with-menu']);
  assert.equal(ledger(first.board).totals.self.budget,0);
  assert.deepEqual(plan(circles,{day:2}).browse,['tomorrow']);
  assert.deepEqual(plan(circles,{skipped:['local:no-menu']}).browse,['with-menu']);
  circles[0].products[0].qty=2;
  const ordered=plan(circles);
  assert.deepEqual(ordered.keys,['local:with-menu','local:no-menu']);
  assert.deepEqual(ordered.browse,['no-menu']);
  assert.equal(ledger(ordered.board).totals.self.budget,1000);
});
test('browse stops respect booth closures, purchases, sellouts and team boundaries',()=>{
  const circles=[circle('private',1),circle('absent',1,[],{schedule:{status:'absent',at:1}}),
    circle('bought',1,[product(1,{bought:1})]),circle('sold',1,[product(0,{stock:'sold'})]),
    circle('split',1,[product(0,{shared:false})],{shared:true})];
  const peers=[{id:'peer',circles:[circle('peer-only',1,[],{shared:true,booth:'ア-14a'})]}];
  assert.deepEqual(plan(circles,{peers}).browse,['private','split']);
  assert.deepEqual(plan(circles,{peers,buyer:'peer'}).keys,[]);
  circles.at(-1).products[0].qty=1;
  assert.equal(plan(circles,{peers}).keys.filter(k=>k==='local:split').length,1);
  assert.deepEqual(plan(circles,{peers}).browse,['private']);
});
