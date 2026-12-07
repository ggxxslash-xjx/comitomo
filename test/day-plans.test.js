import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eventClock,visitPlan,effectiveBoothInfo} from '../web/day-plans.js';
import {makeRoute} from '../web/core.js';

test('uses Japan local time on the event day and the ticket time when planning',()=>{
  assert.deepEqual(eventClock('C109',2,'pm',Date.parse('2026-12-30T02:45:00Z')),{live:true,minutes:705});
  assert.deepEqual(eventClock('C109',1,'pm',Date.parse('2026-12-30T02:45:00Z')),{live:false,minutes:750});
});
test('retains gift and pickup stops after sellout and temporarily removes delayed and absent booths',()=>{
  const circle=(key,stock='sold')=>({key,products:[{stock,lines:[{buyer:'me',qty:1,bought:0}]}]});
  const groups=[circle('gift'),circle('pickup'),circle('regular','available'),circle('away','available'),
    circle('wait','available'),circle('closed','available'),circle('absent','available')];
  const clock={live:true,minutes:720};
  const plan=options=>visitPlan({clock,...options});
  const plans=new Map([
    ['gift',plan({gift:{kind:'letter'},policy:{policy:'letters'}})],
    ['pickup',plan({reservation:{deadline:'12:05'}})],
    ['away',plan({timing:{status:'away'},gift:{kind:'gift'}})],
    ['wait',plan({timing:{status:'opens',time:'12:15'}})],
    ['closed',plan({timing:{status:'closes',time:'12:00'}})],
    ['absent',plan({timing:{status:'absent'}})]
  ]);
  const route=makeRoute({groups},'me',{},new Set(),()=>1,plans);
  assert.equal(route[0].key,'pickup');
  assert.deepEqual(new Set(route.map(g=>g.key)),new Set(['pickup','gift','away','regular']));
  assert.equal(plans.get('away').away,true);
  assert.equal(plans.get('away').extra,false);
  assert.equal(plan({reservation:{deadline:'11:30'}}).pickupExpired,true);
  assert.equal(plan({gift:{kind:'gift'},policy:{policy:'letters'}}).extra,false);
  assert.equal(plan({gift:{kind:'letter',later:true}}).extra,false);
  assert.equal(plan({queue:{status:'paused'}}).blocked,'');
  assert.ok(plan({queue:{status:'paused'}}).score<plan({queue:{status:'clear'}}).score);
});
test('a newer verified timing update supersedes an older local schedule',()=>{
  const group={variants:[{circle:{id:'circle',schedule:{status:'opens',time:'12:30',at:12}}}]};
  const watches={circle:[{type:'timing',status:'open',at:16},{type:'gift',policy:'letters',at:12}]};
  assert.equal(effectiveBoothInfo(group,watches,{status:'absent',at:10}).timing.status,'open');
  assert.equal(effectiveBoothInfo(group,watches,undefined,{policy:'unknown'}).policy.policy,'letters');
  assert.equal(effectiveBoothInfo(group,watches,undefined,{policy:'decline'}).policy.policy,'decline');
});
