import test from 'node:test';
import assert from 'node:assert/strict';
import {menuSources,watchObservations} from '../worker/announcements.js';
import {announcedPlacement,xDisplayName,observedStock,buildBoard,routeRisk,makeRoute} from '../web/core.js';
import {visitPlan} from '../web/day-plans.js';

const post=(id,day,time,text,images=[])=>({id,at:'2026-08-'+day+'T'+time+':00+09:00',text,images});
const item=(name,kind='single')=>({id:name,name,kind,qty:1,stock:'unknown'});
const watch=(posts,items,day)=>watchObservations(posts,items,[],[],'C108',day);

test('C108 gallery ranks a native summer poster above a FANBOX announcement and keeps X evidence for link-only menus',()=>{
  const linked=post('80000000096',10,'11:08','C108 お品書き https://example.test/menu');
  const native=post('80000000095','08','19:15','夏コミ お品書き',['a','b','c']);
  assert.deepEqual(menuSources([linked,native,{...native,text:'C107 お品書き'}],'C108'),[native]);
  const source=post('80000000097',13,'23:38','C108 お品書き https://example.test/menu');
  const sale=post('80000000101',16,'11:49','見本ポーチ完売。\n新刊セット2限、新刊単品3限です。');
  assert.deepEqual(menuSources([source,sale,{...sale,text:'C107 新刊セット完売'}],'C108'),[source,sale]);
  for (const known of [[],[item('新刊セット','set'),item('新刊単品')]]) {
    const events=watch([sale],known,2);
    assert.deepEqual(events.map(e=>[e.name,e.limit,!!e.unlisted]),[['新刊セット',2,!known.length],['新刊単品',3,!known.length]]);
    assert.deepEqual(watch([sale],known,1),[]);
  }
});

test('C108 notices preserve successive stock changes in one poll and route only remaining selected products',()=>{
  const products=[item('見本タペストリー'),item('見本グッズセット','set'),{...item('C103セット','set'),qty:0}];
  const circle={id:'y',x:'fixture_05',name:'Fixture Circle 05',hall:'东7',booth:'A-04b',day:1,shared:true,products};
  const posts=[
    post('80000000098',15,'11:12','タペストリー残り少量。'),
    post('80000000099',15,'11:41','タペストリー完売。\n見本グッズセット残り少量。'),
    post('80000000100',15,'11:55','グッズセット完売。')
  ];
  const events=watch(posts.toReversed(),products,1);
  assert.equal(events.length,4);
  for (const [i,states,risk,length] of [[0,['low','unknown'],'low',1],[1,['sold','low'],'low',1],[2,['sold','sold'],'',0]]) {
    const seen=events.filter(e=>e.at<=Date.parse(posts[i].at));
    const updated=observedStock(circle,seen);
    assert.deepEqual(updated.products.slice(0,2).map(p=>p.stock),states);
    const board=buildBoard({name:'Aoi',circles:[updated],activeDays:[1]},[],'self',1);
    assert.equal(routeRisk(board.groups[0],'self'),risk);
    assert.equal(makeRoute(board,'self',{day:1,hall:'东7'},new Set()).length,length);
  }
  assert.deepEqual(watch([posts[0]],[...products,item('別柄タペストリー')],1),[]);
});

test('A tentative closure raises urgency until actual withdrawal, using original post time in Japan',()=>{
  const plan=post('80000000103',16,'13:42','1時間後に撤収予定です。');
  const done=post('80000000104',16,'15:33','撤収しました。');
  const [estimate,closed]=watch([plan,done],[],2);
  assert.equal(estimate.time,'14:42');
  assert.equal(estimate.estimated,true);
  for (const minutes of [13*60+45,15*60]) {
    const visit=visitPlan({clock:{minutes,live:true},timing:estimate});
    assert.ok(visit.score>0);
    assert.equal(visit.blocked,'');
  }
  assert.equal(closed.time,'15:33');
  assert.equal(visitPlan({clock:{minutes:15*60+34,live:true},timing:closed}).blocked,'closed');
  assert.deepEqual(watch([{...plan,text:'1時間後には撤収しません。'}],[],2),[]);
});

test('a mixed C108 announcement keeps a single available when only another item sold out',()=>{
  const goods=[item('新刊セット','set'),item('新刊単品')];
  const sale=post('80000000101',16,'11:49','見本ポーチ完売。 新刊セット2限、新刊単品3限です。');
  const next=post('80000000102',16,'13:20','新刊セット完売！ 新刊単品はまだあります！');
  const proposals=[sale,next].flatMap(post=>goods.map(p=>({...p,postId:post.id,stock:'sold',evidence:post.text})));
  const events=watchObservations([sale,next],goods,proposals,[],'C108',2);
  assert.deepEqual(events.filter(e=>e.stock==='sold').map(e=>[e.name,e.source]),[['新刊セット','https://x.com/i/web/status/'+next.id]]);
  assert.ok(events.some(e=>e.name==='新刊単品' && e.limit===3));
});

test('same artist, separate events: COMITIA menus, booth numbers and sellouts cannot update Comiket',()=>{
  const comiket=post('80000110001',15,'10:00','C108 1日目 東2 ア49a お品書き',['book']);
  const unmarked=post('80000110002',15,'10:20','お品書き',['poster']);
  assert.deepEqual(menuSources([unmarked],'C108'),[]);
  assert.deepEqual(menuSources([unmarked,comiket],'C108'),[comiket]);
  for (const marker of ['COMITIA158','ＣＯＭＩＴＩＡ','ｺﾐﾃｨｱ','コミティア','関西ティア','#ティア158']) {
    const text=marker+' 1日目 東2 ア49a お品書き C108にも参加。\nタペストリー完売。';
    const other=post('80000110003',15,'11:30',text,['foreign']);
    assert.deepEqual(menuSources([other,comiket],'C108'),[comiket]);
    assert.deepEqual(announcedPlacement(text,'C108'),{});
    assert.equal(xDisplayName('作家＠'+marker+' 日曜東ア49a','C108').placement,undefined);
    const proposal={postId:other.id,evidence:'タペストリー完売',name:'タペストリー',kind:'single',stock:'sold'};
    assert.deepEqual(watchObservations([other],[item('タペストリー')],[proposal],[],'C108',1),[]);
  }
  const authorName='作家＠コミティア158';
  assert.deepEqual(menuSources([{...comiket,authorName},{...unmarked,authorName}],'C108'),[{...comiket,authorName}]);
  assert.deepEqual(menuSources([{...comiket,comitiaMedia:true}],'C108'),[]);
  assert.deepEqual(watch([post('80000110004',12,'11:30','タペストリー完売。')],[item('タペストリー')],1),[]);
});
