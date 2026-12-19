import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pendingRequests,shareRequests,sharedProduct,buildBoard} from '../web/core.js';

test('only reviewed quantities move to the group and local receipts remain separate',()=>{
  const p=(id,qty,extra={})=>({id,name:id,kind:'single',qty,price:500,shared:false,...extra});
  const circle={id:'fixture',name:'Circle',day:3,hall:'',booth:'',shared:false,products:[
    p('partial',4,{bought:2,paid:850}),p('local',1),p('zero',0),p('done',2,{bought:2}),
    p('history',4,{privateHistory:true}),p('new',1,{shared:undefined})]};
  const allowed=new Set(['partial','local','zero','done','history']);
  shareRequests(circle,new Set(['partial','zero','done','history','new']),allowed);
  circle.shared=true;
  assert.deepEqual(circle.products.filter(item=>sharedProduct(circle,item)).map(p=>[p.name,p.qty,p.bought,p.paid]),[['partial',2,0,null]]);
  const history=circle.products.at(-1);
  assert.ok(history.privateHistory && !history.shared);
  assert.deepEqual([history.qty,history.paid],[2,850]);
  assert.deepEqual(pendingRequests(circle).map(item=>item.id),['local','new']);
  assert.equal(circle.products[1].keepPrivate,true);
  const board=buildBoard({circles:[circle],name:'Owner'},[],'owner',3);
  assert.equal(board.groups.find(g=>g.shared).products[0].lines[0].qty,2);
  shareRequests(circle,new Set(['partial','local']),new Set(['partial','local']));
  assert.equal(circle.products.filter(p=>p.privateHistory).length,2);
  assert.equal(circle.products[1].keepPrivate,undefined);
  assert.equal(circle.products[1].shared,true);
  assert.equal(circle.products[5].shared,false);
});
