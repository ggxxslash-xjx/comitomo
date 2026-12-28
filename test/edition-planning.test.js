import {extraEntryTickets} from '../web/deployment.js';
import {venueRoute} from '../web/venue.js';
import {editionEnded} from '../web/events.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {activeEntryTickets,entryTicket,entryTickets,announcedPlacement,buildBoard,inheritedEdition,inheritCircles,makeRoute,mergeCatalogCircles,parseCatalog,purchaseTaskKey} from '../web/core.js';

const product=(id,stock='available')=>({id,name:'新刊',kind:'single',price:700,stock,qty:1,bought:0});
const circle=(id,extra={})=>({id,name:id,x:'',day:2,hall:'东2',booth:'ア-49a',priority:'want',shared:false,products:[],...extra});

test('carries identity and priority over once and keeps edition-specific data and edited tags',()=>{
  const prev={circles:[
    circle('active',{name:'前の名前',priority:'high',x:'example',shared:true,products:[product('old')],memo:'secret',assignee:'old',catalog:'https://old.example/'}),
    circle('same',{name:'手動設定',priority:'must'}),
    circle('matching',{name:'引き継ぎ対象',priority:'optional'})
  ]};
  const current={circles:[
    circle('new-a',{name:'手動設定',priority:'hold',priorityEdited:true}),
    circle('new-b',{name:'引き継ぎ対象',priority:'normal',products:[product('new')],booth:'ア-29a'})
  ]};
  assert.equal(inheritCircles(current,prev,'C108'),true);
  assert.equal(current.circles.length,3);
  const [manual,matching,inherited]=current.circles;
  assert.equal(manual.priority,'hold');
  assert.equal(inheritedEdition(manual),'C108');
  assert.deepEqual([matching.priority,matching.booth,matching.products[0].id],['optional','ア-29a','new']);
  assert.deepEqual(inherited,{id:inherited.id,name:'前の名前',x:'example',day:0,hall:'',booth:'',products:[],shared:false,priority:'must',inheritedFrom:'C108'});
  current.circles.pop();
  assert.equal(inheritCircles(current,prev,'C108'),false);
  assert.equal(current.circles.length,2);
});

test('marks existing matches from older versions and follows previous priorities until edited',()=>{
  const source=circle('old',{name:'Fixture Circle 01',x:'fixture_01',shared:true,priority:'must',products:[product('old-item')]});
  const existing=circle('current',{name:'Fixture Circle 01',x:'',priority:'normal',shared:true,products:[product('new-item')]});
  const legacy=circle('legacy',{name:'別のサークル',x:'second',priority:'optional'});
  const previous={circles:[source,circle('old-legacy',{name:'別のサークル',x:'second',priority:'must'})]};
  const current={circles:[existing,legacy],inheritedCircleIds:['old','old-legacy']};
  assert.equal(inheritCircles(current,previous,'C108'),true);
  assert.equal(inheritedEdition(existing),'C108');
  assert.deepEqual([existing.day,existing.booth,existing.shared,existing.products[0].id],[2,'ア-49a',true,'new-item']);
  assert.equal(legacy.priority,'optional');
  assert.equal(inheritedEdition(legacy),'C108');
  source.priority='hold';
  assert.equal(inheritCircles(current,previous,'C108'),true);
  assert.equal(existing.priority,'hold');
  existing.priority='want'; existing.priorityEdited=true;
  assert.equal(inheritCircles(current,previous,'C108'),false);
  assert.equal(existing.priority,'want');
  assert.equal(current.circles.length,2);
});

test('reads legacy color numbers and literal colors, then merges confirmed placement into inherited rows',()=>{
  const data='CC-Event,C109\n120,17,9,8,水曜日,東2,ア,49,100,さんぷる\n121,0,9,8,火曜日,東2,ア,50,100,無色';
  const parsed=parseCatalog(data,1,'C109').circles;
  assert.deepEqual(parsed.map(c=>[c.color,c.day,c.booth]),[['17',2,'ア-49a'],[undefined,1,'ア-50a']]);
  const current=[circle('existing',{name:'さんぷる',day:0,hall:'',booth:'',priority:'hold',priorityEdited:true,inheritedFrom:'C108'})];
  const mapping=new Map([['17','must']]);
  assert.deepEqual(mergeCatalogCircles(current,parsed,mapping),{added:1,updated:1,unchanged:0,days:[2,1]});
  assert.deepEqual([current[0].id,current[0].day,current[0].booth,current[0].priority],['existing',2,'ア-49a','hold']);
  mergeCatalogCircles(current,parsed,mapping,true);
  assert.equal(current[0].priority,'must');
  assert.equal(parseCatalog('サークル名,日程,配置,色\n紅,12/30,東2 ア-48a,#e00000',1,'C109').circles[0].color,'#e00000');
  assert.equal(parseCatalog('サークル名,日程,配置\n古い,8/15,南1 a-39ab',1,'C109').circles[0].day,0);
});

test('extracts dated booth suggestions only for the named edition and leaves ambiguities pending',()=>{
  assert.deepEqual(announcedPlacement('コミケ109 12/30 東2 ア49a お品書き','C109'),{day:2,hall:'东2',booth:'ア-49a'});
  assert.deepEqual(announcedPlacement('C109 2日目 南 a39a/b','C109'),{day:2,hall:'南',booth:'a-39ab'});
  assert.deepEqual(announcedPlacement('C108 8/15 南 a39ab','C109'),{});
  assert.deepEqual(announcedPlacement('C109 12/29 と 12/30 東 ア49a','C109'),{hall:'东',booth:'ア-49a'});
});

test('prioritizes must-buy routes and suggests the requester before earlier tickets without replacing an explicit claim',()=>{
  const a={id:'a',name:'午後',starts:{2:'东2'},tickets:{1:'early',2:'pm'},activeDays:[1,2],circles:[]};
  const b={id:'b',name:'early',starts:{2:'东2'},tickets:{1:'pm',2:'early'},activeDays:[1,2],circles:[]};
  const c={id:'c',name:'Absent on day two',tickets:{2:'early'},activeDays:[1],circles:[]};
  const first=circle('essential',{priority:'must',shared:true,products:[product('a1')]});
  const optional=circle('optional',{priority:'hold',shared:false,booth:'ア-01a',products:[product('a2')]});
  const pending=circle('pending',{priority:'must',inheritedFrom:'C108',booth:'',products:[product('pending')]});
  a.circles=[optional,first,pending,circle('dayone',{day:1,priority:'must',shared:true,products:[product('dayone')]})];
  let board=buildBoard(a,[a,b,c],'a',2);
  const group=board.groups.find(group=>group.name==='essential');
  assert.equal(group.products[0].buyer,'a');
  assert.equal(group.products[0].suggested,'a');
  const populated=buildBoard(a,[a,b,c],'a',1);
  assert.equal(populated.groups[0].products[0].buyer,'a');
  board=buildBoard(a,[a,b,c],'a',2,{},[{day:2,key:purchaseTaskKey(group,group.products[0]),buyer:'a'}]);
  assert.equal(board.groups.find(group=>group.name==='essential').products[0].buyer,'a');
  assert.deepEqual(makeRoute(board,'a',{},new Set(),(_,c)=>c.name==='optional'?2:22).map(c=>c.name),['essential','optional']);
});

test('unsupported tickets are undecided in group planning', () => {
  assert.deepEqual(entryTickets, [...Object.keys(extraEntryTickets), 'early', 'am', 'pm']);
  assert.equal(entryTicket('unknown-type'), '');
  assert.deepEqual(activeEntryTickets({1:'unknown-type', 2:'am', 3:'pm'}), {2:'am', 3:'pm'});
  const shared = circle('priority', {priority:'must', shared:true, products:[product('book')]});
  const owner = {id:'owner', name:'Owner', activeDays:[2], tickets:{2:'unknown-type'}, circles:[shared]};
  const buyer = {id:'buyer', name:'Buyer', activeDays:[2], tickets:{2:'early'}, circles:[]};
  const board = buildBoard(owner, [owner, buyer], owner.id, 2);
  assert.deepEqual(board.people.find(p => p.id === owner.id).tickets, {});
  assert.equal(board.groups[0].products[0].suggested, buyer.id);
});

test('group routes require a same-day ticket and attendance without dropping requests or explicit claims',()=>{
  const shared=circle('shared',{shared:true,assignee:'owner',products:[product('book')]});
  const own=circle('own',{booth:'ア-05a',products:[product('private')]});
  const owner={id:'owner',circles:[shared,own],activeDays:[1,2],tickets:{1:'early'}};
  const helper={id:'helper',circles:[],activeDays:[2],tickets:{2:'pm'}};
  const absent={id:'absent',circles:[],activeDays:[1],tickets:{2:'early'}};
  const plan=(tasks=[])=>buildBoard(owner,[owner,helper,absent],owner.id,2,{},tasks);
  const route=(board,id)=>makeRoute(board,id,{},new Set()).map(c=>c.name);
  const initial=plan();
  const group=initial.groups.find(c=>c.shared);
  const order=group.products[0];
  assert.equal(order.suggested,'helper');
  assert.equal(order.lines[0].owner,'owner');
  assert.equal(order.lines[0].qty,1);
  assert.deepEqual(route(initial,'owner'),['own']);
  assert.deepEqual(route(initial,'helper'),[]);
  assert.deepEqual(route(initial,'absent'),[]);
  delete helper.tickets;
  const waiting=plan();
  assert.equal(waiting.groups.find(c=>c.shared).products[0].buyer,'');
  assert.deepEqual(route(waiting,'owner'),['own']);
  const accepted=plan([{day:2,key:purchaseTaskKey(group,order),buyer:'helper'}]);
  assert.deepEqual(route(accepted,'helper'),['shared']);
  helper.claims={'owner:book':{qty:1,paid:700,at:1}};
  assert.equal(plan().groups.find(c=>c.shared).products[0].lines[0].bought,1);
  delete helper.claims;
  owner.tickets[2]='am';
  assert.equal(plan().groups.find(c=>c.shared).products[0].buyer,'owner');
});

test('a suggestion never takes another member’s copies off the map',()=>{
  const people=[1,3,1,1].map((qty,i)=>({
    id:'member'+i,activeDays:[1],tickets:{1:i===1?'early':'am'},
    circles:[circle('station'+i,{name:'Sample booth',day:1,shared:true,hall:'东1',booth:'ア-04a',
      priority:'must',products:[{...product('book'+i),qty}]})]
  }));
  const board=(i,task)=>buildBoard(people[i],people,people[i].id,1,{},task?[task]:[]);
  const group=board(2).groups[0], order=group.products[0];
  assert.equal(order.suggested,'member1');
  const routeCounts=task=>people.map(({id},i)=>{
    const stops=makeRoute(board(i,task),id,{},new Set());
    if (!stops.length) return 0;
    assert.equal(stops.length,1);
    assert.equal(venueRoute(stops,{},'C109').mapped[0].location.hall,'东1');
    const p=stops[0].products[0];
    return (p.shoppingLines || p.lines).filter(l=>l.buyer===id).reduce((n,l)=>n+l.qty-l.bought,0);
  });
  assert.deepEqual(routeCounts(),[1,3,1,1]);
  const task={key:purchaseTaskKey(group,order),day:1,revision:1,plans:[
    {buyer:'member1',lineId:'member2:book2',qty:1,base:0},
    {buyer:'member0',lineId:'member1:book1',qty:1,base:0}
  ]};
  assert.deepEqual(routeCounts(task),[2,3,0,1]);
  assert.equal(board(1,task).groups[0].products[0].openQty,4);
  assert.deepEqual(routeCounts({...task,plans:[]}),[1,3,1,1]);
  people[2].tickets={};
  assert.deepEqual(routeCounts(),[1,3,0,1]);
  assert.deepEqual(routeCounts(task),[2,3,0,1]);
});

test('each edition closes at Tokyo midnight after its final day',()=>{
  for(const [event,day] of [['C108','2026-08-16'],['C109','2026-12-31']]){
    const end=Date.parse(day+'T15:00:00Z');
    assert.equal(editionEnded(event,end-1),false);
    assert.equal(editionEnded(event,end),true);
  }
});

test('a repeated booth awaiting review stays out of navigation but keeps the order',()=>{
  const c=circle('old',{reviewBooth:true,products:[product('p')]});
  const route=()=>makeRoute(buildBoard({circles:[c]},[],'me',2),'me',{},new Set(),()=>1);
  assert.equal(route().length,0);
  assert.equal(c.products[0].qty,1);
  delete c.reviewBooth;
  assert.equal(route().length,1);
});
