import {buildBoard} from './core.js';

// All identities, merchandise, orders and receipts in this scenario are fictional.
const names = [
  '灯台ラムネ制作室','紙ひこうき観測所','雲間書房','銀河糸巻堂','深海郵便室','朝焼け標本舎',
  '波音の窓辺','星砂航路','雨粒印刷室','昼寝彗星','薄荷レンズ','夜行活版所',
  '水玉飛行船','梟の栞屋','夕凪絵具店','硝子雲工房','南風楽譜庫','青磁ポスト',
  '小舟の製本室','春雷喫茶部','真昼の北斗星','露草文具室','茜色気球局','金魚灯書架',
  '山猫方眼堂','橙の余白','月虹工芸部','風車スケッチ室','霜夜音盤舎','群青時計室',
  '海霧アトリエ','胡桃インク室','三日月温室','泡雪パレット','木漏れ日校正室','羊雲旅行社',
];
const titles = [
  '月夜のラムネ便','風待ちカード','雲の時刻表','軌道の刺繍帳','深海切手帖','朝の色見本',
  '潮風の窓','砂の星座','雨の日通信','彗星と昼寝','薄荷色の午後','夜汽車の活字',
  '水玉の空','森の読書灯','夕凪の色','硝子の天気図','南風の楽譜','青磁の手紙',
  '川辺の折本','春雷珈琲録','真昼の星図','露草便箋','茜空航行記','金魚灯夜話',
  '猫の方眼手帳','橙色の余白','月虹標本','風車の街','霜夜の音','群青の針',
  '海霧画集','胡桃色のインク','温室観察帳','泡雪色票','木漏れ日の校正紙','羊雲乗車券',
];
const buyers = ['self','mio','ren','sora'];
const placements = {
  C108: [
    "1 南1 a-39a", "1 南1 a-40b", "2 东3 フ-12a", "1 东7 C-46a", "1 西1 ね-25a", "2 西2 お-18a",
    "1 南1 p-33a", "1 南2 h-34a", "2 东1 ク-08a", "1 东2 ト-33a", "1 东3 ム-62a", "2 东7 K-38a",
    "1 西1 ま-37a", "1 西2 す-04a", "2 南1 n-29a", "1 南2 g-22a", "1 东1 ス-12a", "2 东2 ハ-25a",
    "1 东3 ヒ-27a", "1 东7 U-24a", "2 西1 ね-25a", "1 西2 お-24a", "1 南1 l-27a", "2 南2 f-10a",
    "1 东1 カ-49a", "1 东2 テ-28a", "2 东3 ム-29a", "1 东7 F-16a", "1 西1 ま-37b", "2 西2 す-10a",
    "1 南1 a-33a", "1 南2 d-44a", "2 东1 ア-35a", "1 东2 ノ-16a", "1 东3 ア-85a", "2 东7 Q-20a",
  ],
  C109: [
    "2 东2 ア-49a", "2 西1 ほ-07a", "1 东3 ヒ-60a", "3 东7 C-46a", "2 西1 ね-25a", "2 西2 お-18a",
    "1 南1 p-33a", "3 南2 h-34a", "2 东1 キ-46a", "2 东2 ト-11a", "1 东3 メ-16a", "3 东7 K-38a",
    "2 西1 ま-37a", "2 西2 そ-02a", "1 南1 n-29a", "3 南2 g-22a", "2 东1 イ-23a", "2 东2 ハ-39a",
    "1 东3 ヘ-05a", "3 东7 V-12a", "2 西1 ね-25b", "2 西2 か-24a", "1 南1 l-27a", "3 南2 f-10a",
    "2 东1 ク-47a", "2 东2 テ-14a", "1 东3 モ-21a", "3 东7 G-04a", "2 西1 ま-37b", "2 西2 ち-04a",
    "1 南1 a-33a", "3 南2 d-44a", "2 东1 ウ-32a", "2 东2 ノ-30a", "1 东3 ホ-10a", "3 东7 Q-20a",
  ],
};

export function demoGroup(event) {
  const circles = names.map((name,index) => {
    const [day,hall,booth] = placements[event][index].split(' ');
    const id = 'demo-'+event.toLowerCase()+'-'+(index+1);
    const price = index===1 ? 400 : 700+100*(index%5);
    const shared = index%5!==0;
    return {id,name,day:Number(day),hall,booth,shared,assignee:shared?buyers[(index+Math.floor(index/4))%4]:'',
      priority:['must','want','optional'][index%3], products:[
        {id:id+'-item',name:titles[index],kind:'single',price,qty:index<2?2:index%3,bought:0,stock:'available'},
        {id:id+'-print',name:titles[index]+' ポストカード',kind:'single',price:200,qty:index%4===0?1:0,bought:0,stock:'available'},
      ]};
  });
  const members = buyers.map((id,i) => ({id,name:['','ミオ','レン','ソラ'][i],
    tickets:i?Object.fromEntries(circles.map(c=>[c.day,'am'])):{},circles:[],claims:{},checks:{}}));
  const claims = {};
  for (const [index,circle] of circles.entries()) {
    if (!circle.shared) continue;
    const peer=members[1+index%3];
    const product=circle.products[0];
    const peerItem={...product,id:peer.id+'-'+product.id,qty:1+index%2};
    peer.circles.push({...circle,assignee:'',id:peer.id+'-'+circle.id,products:[peerItem]});
    if (index%8===4) claims[peer.id+':'+peerItem.id]={qty:1,paid:product.price,part:true,at:1};
    if (index%8===1 && product.qty) peer.claims['self:'+product.id]={qty:1,paid:product.price,part:true,at:1};
  }
  return {circles,claims,snapshot:{myId:'self',team:{id:'demo-'+event,name:'星砂巡回団'},members}};
}

const circlePattern=/^demo-c10[89]-(?:[1-9]|[12]\d|3[0-6])$/;
export const isDemoCircle=circle=>circle.id==='demo-c109-example'||circlePattern.test(circle.id);
export const hasDemoData=local=>local.demoGroup || local.circles.some(c=>c.id==='demo-c109-example'||isDemoCircle(c) && (!c.products.length || c.products.some(p=>p.id===c.id+'-item' || p.id===c.id+'-print')));

// The travel postcards are painted by season on their sheet. Match each item
// with its scene, e.g. the lighthouse, the night train and the harbor cat.
const postcardScenes=[
  3,6,35,1,2,36, 7,4,8,5,17,31, 21,14,30,11,20,18,
  19,23,27,16,24,13, 10,26,28,25,34,33, 12,29,15,32,22,9,
];

export function demoArtwork(id) {
  const match=/^(?:(?:mio|ren|sora)-)?demo-c10[89]-([1-9]\d?)(?:-(item|print))?$/.exec(id || '');
  const index=Number(match?.[1])-1;
  if (!(index>=0 && index<titles.length)) return null;
  const kind=match[2] || 'circle';
  const file={circle:'demo-covers.webp',item:'demo-prints.webp',print:'demo-postcards.webp'}[kind];
  const tile=kind==='print'?postcardScenes[index]-1:index;
  return {column:tile%6,row:Math.floor(tile/6),kind,file};
}

export function removeDemoData(local,event) {
  const sample=demoGroup(event);
  const circles=[...sample.circles,...sample.snapshot.members.flatMap(member=>member.circles)];
  const circleIds=new Set(circles.map(c=>c.id));
  const productIds=new Set(circles.flatMap(c=>c.products.map(p=>p.id)));
  const fixture=local.circles.find(c=>c.id==='demo-c109-example');
  if (fixture) {
    circles.push(fixture);
    circleIds.add(fixture.id);
    for(const p of fixture.products)if(/^demo-c109-example-[0-3]$/.test(p.id))productIds.add(p.id);
  }
  const removedKeys=new Set();
  const removedItems=new Set();
  const assets=[];
  for (const day of new Set(circles.map(c=>c.day))) {
    const board=buildBoard(local,sample.snapshot.members,'self',day);
    for (const group of board.groups) {
      if (group.variants.every(v=>circleIds.has(v.circle.id) && v.circle.products.every(p=>productIds.has(p.id)))) removedKeys.add(group.key);
      for (const p of group.products.filter(p=>productIds.has(p.id))) removedItems.add(group.key+':'+p.key);
    }
  }
  local.circles=local.circles.filter(c=>{
    if (!circleIds.has(c.id)) return true;
    c.products=c.products.filter(p=>!productIds.has(p.id));
    if (c.products.length) { circleIds.delete(c.id); return true; }
    assets.push(['circle',c.id],['menu',c.id]);
    return false;
  });
  for (const id of productIds) assets.push(['product',id]);
  const sampleLine=key=>productIds.has(key?.split(':')[1]);
  for (const records of [local.claims,local.checks]) {
    for (const key of Object.keys(records || {})) if (sampleLine(key)) delete records[key];
  }
  for (const field of ['completed','notices']) local[field]=(local[field] || []).filter(n=>!circleIds.has(n.circleId));
  local.shortfalls=(local.shortfalls || []).filter(n=>!sampleLine(n.lineId));
  for (const [day,keys] of Object.entries(local.visited || {})) local.visited[day]=keys.filter(key=>!removedKeys.has(key));
  for (const [day,spot] of Object.entries(local.currentSpot || {})) {
    const same=c=>c.day===Number(day) && c.hall===spot?.hall && c.booth===spot?.booth;
    if (circles.some(same) && !local.circles.some(same)) delete local.currentSpot[day];
  }
  for (const records of Object.values(local.outings || {})) {
    for (const key of Object.keys(records)) if (circleIds.has(key) || removedItems.has(key)) delete records[key];
  }
  delete local.demoGroup;
  delete local.demoMeetings;
  return assets;
}
