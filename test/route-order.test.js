import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRoute} from '../web/core.js';

test('pin changes the starting leg and recalculates subsequent legs without altering priorities',()=>{
  const stop=(key,x,stock='available')=>({key,x,priority:'want',products:[{stock,lines:[{qty:1,bought:0,buyer:'self'}]}]});
  const board={groups:[stop('A',1),stop('B',6),stop('C',9),stop('D',3,'sold')]};
  const original=structuredClone(board);
  const order=(key,visited=new Set(),visits)=>makeRoute(board,'self',{x:0},visited,(a,b)=>Math.abs(a.x-b.x),visits,key).map(c=>c.key).join('');
  assert.equal(order(),'ABC');
  assert.equal(order('C'),'CBA');
  assert.equal(order('C',new Set(['C'])),'AB');
  assert.equal(order('C',new Set(),new Map([['C',{blocked:true}]])),'AB');
  assert.equal(order('D'),'ABC');
  assert.equal(order('deleted'),'ABC');
  assert.deepEqual(board,original);
});
