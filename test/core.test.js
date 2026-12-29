import {test} from 'node:test';
import assert from 'node:assert/strict';
import {packReceiptLots,receiptLots,buildBoard,ledger,settlement,makeRoute,parseCatalog,plannedPurchases,postUrl,purchaseTotals,observedStock,purchaseTaskKey} from '../web/core.js';

const item=(id,name,price,qty,stock='available',kind='single')=>({id,name,price,qty,stock,kind,bought:0,paid:null});
const stop=(id,name,hall,booth,products,shared=true,extra={})=>({id,name,hall,booth,products,shared,day:2,priority:'normal',...extra});
const member=(id,circles,claims={})=>({id,name:id,circles,claims,starts:{2:'东1'},tickets:{2:'am'},activeDays:[2]});

test('partial purchases keep the original full set and settle each lot at its actual price',()=>{
  const full={qty:1,paid:3000},book={qty:1,paid:500,partialSet:true,actualItems:'Book'};
  const receipt=packReceiptLots([full,book,book]);
  assert.deepEqual(receiptLots(receipt),[full,{...book,qty:2}]);
  const a=member('a',[],{'b:set':{...receipt,part:true,at:1}});
  const set=item('set','Set',3000,3,'sold','set');
  const b=member('b',[stop('cb','B','东2','ア-20a',[set])]);
  const books=()=>ledger(buildBoard(a,[a,b],'a',2));
  const result=books();
  assert.equal(result.totals.b.budget,0);
  assert.equal(result.totals.a.paid,4000);
  assert.equal(result.totals.b.spent,4000);
  assert.equal(result.offsets[0].amount,4000);
  assert.deepEqual(result.contributions.map(r=>r.net),[4000,-4000]);
  assert.equal(result.transfers.length,1);
  assert.deepEqual(result.transfers[0].lots,receipt.lots);
  set.qty=2;
  assert.equal(books().offsets[0].amount,3500);
  assert.deepEqual(books().transfers[0].lots,[full,book]);
  assert.equal(set.price,3000);
  a.claims['b:set']=packReceiptLots([{qty:1,paid:null},book]);
  assert.equal(books().totals.a.paidUnknown,1);
  assert.equal(books().totals.b.spent,500);
});

test('daily helpers use actual purchases for others, excluding self, pending items and cash support',()=>{
  const a=member('a',[stop('ca','A','东1','ア-10a',[item('book','Book',1000,1),item('own','Self',300,1)])],
    {'b:set':{qty:2,paid:700,at:1},'a:own':{qty:1,paid:300,at:2}});
  const b=member('b',[stop('cb','B','东2','ア-20a',[item('set','Set',900,4)])],{'a:book':{qty:1,paid:500,at:3}});
  const people=[b,member('c',[]),a,member('d',[])];
  const books=ledger(buildBoard(a,people,'a',2),[{status:'received',supporter:'b',requester:'a',amount:3000}]);
  assert.deepEqual(books.contributions.map(r=>[r.rank,r.helped,r.received,r.net]),[
    [1,1400,500,900],[2,0,0,0],[2,0,0,0],[4,500,1400,-900]
  ]);
  assert.equal(books.contributions[0].id,'a');
  assert.equal(books.contributions.at(-1).id,'b');
  assert.ok(ledger(buildBoard(a,people,'a',1)).contributions.every(r=>r.net===0 && r.rank===1));
});

test('unpriced purchases count for both members until priced and free items are known',()=>{
  const a=member('a',[stop('ca','A','东1','ア-10a',[item('book','Book',700,2),item('gift','Gift',300,1)])]);
  const b=member('b',[],{'a:book':{qty:2,paid:null,at:1},'a:gift':{qty:1,paid:0,at:2}});
  const rows=()=>ledger(buildBoard(a,[a,b],'a',2)).contributions.map(r=>[r.net,r.unknown]);
  assert.deepEqual(rows(),[[0,2],[0,2]]);
  b.claims['a:book'].paid=600;
  assert.deepEqual(rows(),[[1200,0],[-1200,0]]);
});

test('shows all selected days in order, including personal items and excluding purchase history',()=>{
  const first=stop('first','Day one','南1','a-39ab',[item('a','Shirt',3000,2),item('a0','Skipped',500,0)],false,{day:1});
  const second=stop('second','Day two','东2','ア-49ab',[item('b','Set',3500,1),{...item('b0','Past purchase',100,4),privateHistory:true}]);
  const plan=plannedPurchases([second,first],[1,2,3]);
  assert.deepEqual(plan.map(({day,qty,entries})=>[day,qty,entries.map(({circle,products})=>[circle.id,products.map(p=>p.id)])]),[
    [1,2,[['first',['a']]]],[2,1,[['second',['b']]]]
  ]);
});

test('combines quantities for the same public account and excludes device-only items from group totals',()=>{
  const publicItems=[item('ai','新刊セット',1200,2)];
  const privateItem={...item('private','新刊セット',1100,4),shared:false};
  const a=member('a',[stop('ac','サークル名','','',[...publicItems,privateItem],true,{x:'artist'})],{'a:ai':{qty:1,paid:1200,at:1}});
  const b=member('b',[stop('bc','作家名','东2','ア-14a',[item('bi','新刊セット',1200,3)],true,{x:'artist'})]);
  const {groups}=buildBoard(a,[a,b],'a',2);
  const [shared]=groups.filter(group=>group.shared);
  assert.equal(groups.filter(group=>group.shared).length,1);
  assert.equal(shared.booth,'ア-14a');
  assert.deepEqual(shared.products[0].lines.map(({owner,qty})=>[owner,qty]),[['a',2],['b',3]]);
  assert.deepEqual(purchaseTotals(shared.products[0].lines),{wanted:5,bought:1,remaining:4});
  assert.deepEqual(purchaseTotals(groups.find(group=>!group.shared).products[0].lines),{wanted:4,bought:0,remaining:4});
});

test('reads the catalog favorites layout, multipart CSV and pasted booth numbers',()=>{
  const cells = ['120','2','0','0','水曜日','東2','ア','14','100','Fixture, Booth A'];
  cells[17]='local memo';
  cells[22]='1';
  const quoted=cells.map(value=>'"'+(value || '')+'"').join(',');
  const imported=parseCatalog('version\r\n'+quoted).circles[0];
  assert.deepEqual([imported.name,imported.booth,imported.day,imported.hall,imported.memo,imported.shared],['Fixture, Booth A','ア-14b',2,'东2','local memo',false]);
  assert.deepEqual(parseCatalog('サークル名\t曜日\t配置\n架空工房B\t12/29\t東1 ウ08b').circles.map(c=>[c.name,c.day,c.hall,c.booth]),[['架空工房B',1,'东1','ウ-08b']]);
  assert.equal(parseCatalog('3日目 南2 k-11a 架空工房C').circles[0].name,'架空工房C');
  assert.equal(postUrl('https://twitter.com/sample/status/123456789?src=foo'),'https://x.com/i/web/status/123456789');
  assert.equal(postUrl('https://x.com.example.test/sample/status/123456789'),'');
});
test('private stops have no effect on shared assignment or other members’ boards',()=>{
  const a=member('a',[stop('a0','Shared circle','东1','A-11a',[item('p','本',600,1)])]);
  const b=member('b',[stop('b0','Shared circle','东1','A-11a',[item('q','本',600,2)]),stop('b1','Second circle','东2','C-21b',[item('r','画集',800,1)])]);
  const privateStop=stop('secret','Private circle','东1','A-01a',[item('s','Private item',900,4)],false);
  const fromA=buildBoard({...a,circles:[privateStop,...a.circles]},[a,b],'a',2);
  const fromB=buildBoard(b,[{...a,circles:[privateStop,...a.circles]},b],'b',2);
  const shared = board => board.groups.filter(c=>c.shared).map(c=>[c.key,c.buyer,c.products[0].lines.length]);
  assert.deepEqual(shared(fromA),shared(fromB));
  assert.equal(fromB.groups.some(c=>c.name==='Private circle'),false);
  assert.equal(fromA.groups.find(c=>!c.shared).buyer,'a');
});
test('cuts sold bundles independently, nets two-way expenses, and retains handoff lines',()=>{
  const a=member('a',[stop('a0','Circle A','东1','A-12a',[item('p','本',600,2),item('s','Bundle',1600,1,'sold','set')],true,{assignee:'b'})],{'b:q':{qty:1,paid:500,at:3}});
  const b=member('b',[stop('b0','Circle B','西1','B-13a',[item('q','画集',500,1)],true,{assignee:'a'})],{'a:p':{qty:1,paid:700,at:4}});
  const board=buildBoard(a,[a,b],'a',2);
  const books=ledger(board);
  assert.deepEqual(books.offsets,[{from:'a',to:'b',amount:200,unknown:0}]);
  assert.deepEqual(books.transfers.map(t=>[t.from,t.to,t.qty]),[['b','a',1],['a','b',1]]);
  assert.equal(books.totals.a.budget,1200);
  assert.deepEqual(makeRoute(board,'b',{hall:'东1'},new Set()).map(c=>c.name),['Circle A']);
  b.claims['a:p'].qty=2;
  assert.deepEqual(makeRoute(buildBoard(a,[a,b],'a',2),'b',{hall:'东1'},new Set()),[]);
});

test('parses C108 dates and protects an edition-specific Web Catalog import',()=>{
  const csv='CC-Event,C108\nサークル名,曜日,配置\nFixture Circle 01,8/15,南1 a39ab\nFixture Circle 17,日曜日,東2 ア48ab';
  assert.deepEqual(parseCatalog(csv,2,'C108').circles.map(c=>[c.name,c.day]),[['Fixture Circle 01',1],['Fixture Circle 17',2]]);
  assert.throws(()=>parseCatalog(csv,2,'C109'),/C108/);
});

test('nets each pair across event days and only subtracts acknowledged payments',()=>{
  const days=[
    {day:1,books:{offsets:[{from:'a',to:'b',amount:3100,unknown:0},{from:'b',to:'c',amount:500,unknown:0}]}},
    {day:2,books:{offsets:[{from:'b',to:'a',amount:700,unknown:0}]}}
  ];
  const payment={from:'a',to:'b',amount:2400,status:'pending'};
  const onlyPair=payments=>{
    const results=settlement(days,payments,'a');
    assert.equal(results.length,1);
    return results[0];
  };
  assert.equal(onlyPair([]).status,'due');
  assert.equal(onlyPair([payment]).status,'pending');
  assert.equal(onlyPair([payment]).amount,2400);
  payment.status='confirmed';
  assert.equal(onlyPair([payment]).status,'settled');
  assert.equal(onlyPair([payment]).amount,0);
  days[1].books.offsets[0].amount=800;
  assert.deepEqual([onlyPair([payment]).from,onlyPair([payment]).to,onlyPair([payment]).amount],['b','a',100]);
  days[1].books.offsets[0].unknown=1;
  assert.equal(onlyPair([payment]).status,'unknown');
});

test('keeps a missing actual price separate from the list-price budget',()=>{
  const a=member('a',[stop('circle','同人誌','东2','ア-49ab',[item('book','新刊',900,1)],true,{assignee:'b'})]);
  const b=member('b',[],{'a:book':{qty:1,paid:null,at:1}});
  const books=ledger(buildBoard(a,[a,b],'a',2));
  assert.equal(books.totals.a.budget,900);
  assert.equal(books.totals.a.spentUnknown,1);
  assert.deepEqual(books.offsets,[{from:'a',to:'b',amount:0,unknown:1}]);
});

test('a private item in a shared circle stays out of assignment, claims, and group settlement',()=>{
  const publicItem=item('shared-item','新刊',1200,1);
  const personalItem={...item('private-item','限定カード',900,1),shared:false,bought:1,paid:900};
  const circle=stop('mixed','同じサークル','东2','ア-49ab',[publicItem,personalItem],true,{assignee:'b'});
  const a=member('a',[circle]);
  const b=member('b',[],{'a:shared-item':{qty:1,paid:1200,at:1},'a:private-item':{qty:1,paid:900,at:1}});
  const own=buildBoard(a,[a,b],'a',2);
  assert.deepEqual(own.groups.map(g=>[g.shared,g.buyer,g.products.map(p=>p.name)]),[[true,'b',['新刊']],[false,'a',['限定カード']]]);
  assert.deepEqual(ledger(own).offsets,[{from:'a',to:'b',amount:1200,unknown:0}]);
  assert.equal(ledger(own).totals.a.spent,2100);
  assert.deepEqual(buildBoard(b,[a,b],'b',2).groups.flatMap(g=>g.products.map(p=>p.name)),['新刊']);
});

test('advances nearby low-stock and limited stops while removing only fully sold stops',()=>{
  const stockItem=(id,stock)=>item(id,id,600,1,stock);
  const circle=(id,hall,products)=>stop(id,id,hall,'ア-49ab',products,false);
  const a=member('a',[
    circle('regular','东2',[stockItem('single','available')]),
    circle('alert','东2',[stockItem('popular','low'),stockItem('gone','sold')]),
    circle('limited','东2',[stockItem('book','limited')]),
    circle('distant','西2',[stockItem('distant-book','limited')]),
    circle('sold','东2',[stockItem('sold-set','sold')])
  ]);
  const distance=(_from,to)=>({regular:1,alert:20,limited:10,distant:80,sold:0}[to.name]);
  const board=buildBoard(a,[],'a',2);
  assert.deepEqual(makeRoute(board,'a',{},new Set(),distance).map(c=>c.name),['alert','limited','regular','distant']);
  assert.equal(makeRoute(board,'a',{},new Set(['local:alert']),distance).some(c=>c.name==='alert'),false);
});

test('keeps the earlier sales cap with low stock and reopens a sellout only on actual restock',()=>{
  const p=item('book','新刊',800,1);
  const secret={...item('private','秘蔵本',800,1),shared:false};
  const c=stop('circle','集い','东2','ア-49ab',[p,secret]);
  const event=(stock,at,extra={})=>({name:p.name,kind:p.kind,stock,at,...extra});
  const risk=[event('limited',1,{limit:2}),event('low',2)];
  let [book,local]=observedStock(c,[...risk,{...event('sold',5),name:secret.name}]).products;
  assert.equal(book.limit,2);
  assert.equal(book.stock,'low');
  assert.equal(local,secret);
  const sold=[...risk,event('sold',3),event('available',4,{restock:false})];
  assert.equal(observedStock(c,sold).products[0].stock,'sold');
  assert.equal(observedStock(c,[...sold,event('available',5,{restock:true})]).products[0].stock,'available');
});

test('transfers the remaining quantity per product and preserves each buyer’s costs and handoff',()=>{
  const a=member('a',[stop('circle','サークル','东2','ア-49ab',[item('set','新刊セット',1500,3),item('book','本',500,1)],true,{assignee:'b'})]);
  const b=member('b',[],{'a:set':{qty:1,paid:1200,at:1}});
  const c=member('c',[]);
  const [group]=buildBoard(a,[a,b,c],'a',2).groups;
  const key=purchaseTaskKey(group,group.products[0]);
  const pending={key,day:2,buyer:'b',requester:'c',target:'b'};
  assert.equal(buildBoard(a,[a,b,c],'a',2,{},[pending]).groups[0].products[0].buyer,'b');
  const transferred={...pending,buyer:'c',requester:'',target:''};
  const updated=()=>buildBoard(a,[a,b,c],'a',2,{},[transferred]);
  const [set,book]=updated().groups[0].products;
  assert.equal(set.buyer,'c');
  assert.equal(book.buyer,'b');
  assert.deepEqual(purchaseTotals(set.lines),{wanted:3,bought:1,remaining:2});
  c.claims['a:set']={qty:2,paid:1500,at:2,part:true};
  const books=ledger(updated());
  assert.equal(books.totals.b.paid,1200);
  assert.equal(books.totals.c.paid,3000);
  assert.deepEqual(books.transfers.map(t=>[t.id,t.from,t.qty]),[['a:set','b',1],['a:set:c','c',2]]);
  c.claims['a:set'].qty=3;
  const overbooked=updated();
  assert.deepEqual(overbooked.groups[0].products[0].lines[0].receipts.map(r=>[r.buyer,r.qty,r.rawQty]),[['b',1,1],['c',2,3]]);
  assert.deepEqual(ledger(overbooked).contributions.map(r=>[r.id,r.net]),[['c',3000],['b',1200],['a',-4200]]);
  assert.equal(ledger(overbooked).totals.c.paid,3000);
});

test('suggests active outstanding buyers per product, allowing an earlier nearby confirmed task', ()=>{
  const owner=member('o',[stop('o1','Garden','东1','コ-01a',[item('p','Book',500,1),item('b','Badge',200,1)],true,{priority:'must'})]);
  const helper=member('h',[stop('h1','Garden','东1','コ-01a',[item('q','Book',500,1)],true,{priority:'must'})]);
  owner.tickets={2:'pm'};helper.tickets={2:'early'};
  const plan=(me=owner,tasks=[])=>buildBoard(me,[owner,helper],me.id,2,{},tasks);
  const product=(name,board=plan())=>board.groups.find(g=>g.name==='Garden').products.find(p=>p.name===name);
  assert.equal(product('Book').buyer,'h');
  helper.claims['h:q']={qty:1,at:123,paid:500};
  assert.equal(product('Book').buyer,'o');
  const next=stop('n','Garden Annex','东1','コ-03a',[item('d','Disc',300,1)],true,{assignee:'h'});
  helper.circles.push(next);
  assert.equal(product('Book').buyer,'h');
  assert.equal(product('Book',plan(helper)).buyer,'h');
  const circle=plan().groups.find(g=>g.name==='Garden');
  const key=purchaseTaskKey(circle,product('Book'));
  assert.equal(product('Book',plan(owner,[{key,day:2,buyer:'o'}])).buyer,'o');
  for(const attrs of [{booth:'コ-10a'},{hall:'西1'},{reviewBooth:true},{shared:false},{assignee:''}]) {
    helper.circles[1]={...next,...attrs};
    assert.equal(product('Book',plan(helper)).buyer,'o');
  }
  helper.circles[1]=next;
  next.products[0].stock='sold';
  assert.equal(product('Book').buyer,'o');
  owner.activeDays=[1];
  assert.equal(product('Book').buyer,'h');
});
