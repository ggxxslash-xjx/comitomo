import assert from 'node:assert/strict';
import test from 'node:test';
import { demoGroup } from '../web/demo-group.js';
import { buildBoard, ledger } from '../web/core.js';
import { locateBooth } from '../web/venue.js';

for (const [event, day] of [['C108', 1], ['C109', 2]]) {
  test(event+' demo has distinct mapped stops, shared orders and receipts', () => {
    const { circles, claims, snapshot } = demoGroup(event);
    assert.equal(new Set(circles.map(c => c.name)).size, 36);
    assert.equal(new Set(circles.map(c => [c.day, c.hall, c.booth].join(' '))).size, circles.length);
    assert.equal(circles.flatMap(c => c.products).length, 72);
    for (const c of circles) assert.equal(locateBooth(c,event)?.hall, c.hall);
    const members = snapshot.members.map(m => m.id===snapshot.myId ? {...m, claims} : m);
    const board = buildBoard({circles, claims}, members, snapshot.myId, day);
    assert.equal(board.people.length, 4);
    assert.ok(board.groups.some(c => c.products.some(p => p.lines.length > 1)));
    assert.ok(ledger(board, []).transfers.length > 0);
  });
}
