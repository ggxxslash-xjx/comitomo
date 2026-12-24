import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCatalog,mergeCatalogCircles,inheritCircles} from '../web/core.js';

const header='Header,ComicMarketCD-ROMCatalog,ComicMarket109,UTF-8,Web 1.109.1';
function entry(serial,color,day,area,block,num,name,pen,side,memo='') {
  const row=Array(26).fill('');
  Object.assign(row,{0:'Circle',1:serial,2:color,3:'200',4:'1',5:day,6:area,7:block,
    8:num,9:'600',10:name,12:pen,14:'https://x.com/demo_109',17:memo,21:side});
  return row.map(cell=>'"'+cell.replaceAll('"','""')+'"').join(',');
}
test('official Web Catalog recognizes every record, including an artist named DATE, across three days',()=>{
  const csv=[header,'Color,2,AABBCC,AABBCC,blue',
    entry('201','2','木','南','ｌ','16','工房, 雨','DATE','1','二つ\n"予約"'),
    entry('202','3','水','東','Ａ','1','Circle','メモ','0'),
    entry('203','2','火','西','め','10ab','工房, 雨','作者','')].join('\r\n');
  const {circles,skipped}=parseCatalog(csv,3,'C109');
  assert.deepEqual(skipped,[]);
  assert.deepEqual(circles.map(c=>[c.name,c.hall,c.booth,c.day,c.color]),[
    ['工房, 雨','南','l-16b',3,'2'],['Circle','东','A-01a',2,'3'],['工房, 雨','西','め-10ab',1,'2']]);
  assert.equal(circles[0].memo,'二つ\n"予約"');
  assert.ok(circles.every(c=>c.shared===false && c.x==='demo_109'));
  const saved=[], mapping=new Map([['2','must']]);
  assert.equal(mergeCatalogCircles(saved,circles,mapping).added,3);
  assert.equal(mergeCatalogCircles(saved,parseCatalog(csv,1,'C109').circles,mapping).added,0);
  assert.equal(saved[0].priority,'must');
  assert.throws(()=>parseCatalog(csv,1,'C108'),/109/);
});
test('metadata is separated from unplaced favorites and incomplete records identify original file lines',()=>{
  const csv=['',header,entry('3','1','木','南','ｌ','16','工房','a','1','a\r\nb'),
    'LastSelect,1,0','UnKnown,紙の海,カミ,人,メモ','Circle,12,2'].join('\r\n');
  const result=parseCatalog(csv,3,'C109');
  assert.deepEqual(result.skipped,[7]);
  assert.deepEqual([result.circles[1].name,result.circles[1].day,result.circles[1].memo],['紙の海',0,'メモ']);
  assert.equal(parseCatalog('Circle,Date,Booth\nCircle,12/30,東1 A-01b').circles[0].booth,'A-01b');
});

test('import and carry-over keep private CSV data apart from a matching group entry',()=>{
  const file=[header,entry('900','2','火','西','ゆ','88','テスト工房','HALL','1','local note')].join('\n');
  const parsed=parseCatalog(file).circles;
  const shared={...parsed[0],id:'group',shared:true,x:'',memo:'',priority:'want'};
  const original=structuredClone(shared), current=[shared], labels=new Map([['2','must']]);
  assert.equal(mergeCatalogCircles(current,parsed,labels,true).unchanged,1);
  assert.equal(mergeCatalogCircles(current,parseCatalog(file).circles,labels,true).added,0);
  assert.deepEqual(current.filter(c=>c.shared),[original]);
  assert.equal(current.length,1);
  const next={circles:[structuredClone(shared)]};
  inheritCircles(next,{circles:parsed},'C108');
  assert.deepEqual(next.circles.filter(c=>c.shared),[original]);
  assert.equal(next.circles.length,1);
});

test('reuses existing identities without combining different exhibitors at the same booth or separate days',()=>{
  const data=[header,entry('1','1','火','東','オ','11','サンプル甲','p','0'),
    entry('2','2','火','東','オ','11','サンプル乙','q','0'),
    entry('3','2','水','西','あ','22','サンプル甲','p','1')].join('\n');
  const records=parseCatalog(data).circles.map(circle=>({...circle,x:''}));
  const orders=[{name:'book',qty:4}];
  const existing=[{...records[0],booth:'オ-09b',id:'keep',products:orders}];
  assert.deepEqual(mergeCatalogCircles(existing,records,new Map()),{added:2,updated:1,unchanged:0,days:[1,2]});
  assert.equal(existing[0].products,orders);
  assert.equal(existing[0].id,'keep');
  assert.equal(mergeCatalogCircles(existing,records,new Map()).unchanged,3);
  assert.equal(existing.length,3);
});

test('restores the catalog pen name into an existing order and carries it to the next edition',()=>{
  const csv=[header,entry('101','2','水','東','ア','12','架空工房','藍ペン','0')].join('\n');
  const imported=parseCatalog(csv).circles;
  assert.equal(imported[0].artist,'藍ペン');
  const existing={...imported[0],id:'original-id',artist:'',products:[{id:'purchase',name:'新刊',qty:3}]};
  const saved=[existing];
  assert.equal(mergeCatalogCircles(saved,imported,new Map()).updated,1);
  assert.equal(saved.length,1);
  assert.equal(saved[0].artist,'藍ペン');
  assert.equal(saved[0].products[0].qty,3);
  const next={circles:[]};
  inheritCircles(next,{circles:saved},'C109');
  assert.equal(next.circles[0].artist,'藍ペン');
  assert.equal(parseCatalog('サークル名,ペンネーム,日程,摊位\n架空社,青い空,水,東2 ア-12a').circles[0].artist,'青い空');
});

test('prior or inconsistent calendar dates cannot inherit the selected day',()=>{
  const table='Circle,Date,Booth\n見本,';
  for(const day of ['土曜日','日曜','Saturday','8/16','2025/12/30','12/30(土)','']) {
    const [c]=parseCatalog(table+day+',東1 ウ-12a',2,'C109').circles;
    assert.deepEqual([c.day,c.hall,c.booth],[0,'',''],day);
  }
  for(const file of ['ComicMarket108\n'+table+'1,東1 ウ-12a','Event,Circle,Day,Booth\nC108,見本,1,東1 ウ-12a',
    header.replace('ComicMarket109','コミックマーケット１０８')]) assert.throws(()=>parseCatalog(file,1,'C109'),/108/);
  const old=entry('12','1','土','東','ウ','12','見本','青','0');
  assert.equal(parseCatalog(old,3,'C109').circles[0].day,0);
  assert.equal(parseCatalog(old,3,'C108').circles[0].day,1);
  const [c]=parseCatalog([header,entry('12','1','火','東','ウ','12','見本','青','0')].join('\n'),2,'C109').circles;
  assert.equal(c.placementEdition,'C109');
  const saved=[{...c,placementEdition:'',reviewBooth:true}];
  mergeCatalogCircles(saved,[c],new Map());
  assert.equal(saved[0].reviewBooth,undefined);
  assert.equal(saved[0].placementEdition,'C109');
});
