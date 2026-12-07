import assert from 'node:assert/strict';
import test from 'node:test';
import { demoArtwork, demoGroup, hasDemoData, removeDemoData } from '../web/demo-group.js';
import { buildBoard, ledger } from '../web/core.js';
import { locateBooth } from '../web/venue.js';

for (const [event, day] of [['C108', 1], ['C109', 2]]) {
  test(event+' demo has distinct mapped stops, shared orders and receipts', () => {
    const { circles, claims, snapshot } = demoGroup(event);
    assert.equal(new Set(circles.map(c => c.name)).size, 36);
    assert.equal(new Set(circles.map(c => [c.day, c.hall, c.booth].join(' '))).size, circles.length);
    assert.equal(circles.flatMap(c => c.products).length, 72);
    const illustrations=new Set();
    for (const c of circles) {
      assert.equal(locateBooth(c,event)?.hall,c.hall);
      for (const {id} of [c,...c.products]) {
        const tile=demoArtwork(id);
        assert.ok(tile);
        assert.deepEqual(demoArtwork('sora-'+id),tile);
        illustrations.add([tile.file,tile.column,tile.row].join('/'));
      }
    }
    assert.equal(illustrations.size,108);
    const members = snapshot.members.map(m => m.id===snapshot.myId ? {...m, claims} : m);
    const board = buildBoard({circles, claims}, members, snapshot.myId, day);
    assert.equal(board.people.length, 4);
    assert.ok(board.groups.some(c => c.products.some(p => p.lines.length > 1)));
    assert.ok(ledger(board, []).transfers.length > 0);
  });
}

test('removing samples keeps personal additions and removes sample receipts and reminders', () => {
  const {circles,claims}=demoGroup('C109');
  const [first,second]=circles;
  first.products.push({id:'my-zine',name:'My zine',qty:1});
  const personal={...second,id:'my-circle',name:'My circle',products:[]};
  const local={circles:[...circles,personal],claims:{...claims,'self:my-zine':{qty:1}},demoGroup:true,
    outings:{gift:{[second.id]:{item:'Demo gift'},'my-circle':{item:'My letter'}}}};
  removeDemoData(local,'C109');
  assert.equal(hasDemoData(local),false);
  assert.deepEqual(local.circles.map(c=>c.id),[first.id,'my-circle']);
  assert.deepEqual(first.products.map(p=>p.id),['my-zine']);
  assert.deepEqual(local.outings.gift,{'my-circle':{item:'My letter'}});
  assert.deepEqual(local.claims,{'self:my-zine':{qty:1}});
});
