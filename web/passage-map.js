// Exploded axonometric schematic, in diagram units, not survey coordinates.
// Routing and availability come from passages.js. Geometry never implies an edge.
import {venueId as v} from './venue-ids.js';
import {t,locale} from './locale.js';

const atlas={
  [v.east7]:[44,295,1],east8:[43,346,1],[v.east3]:[87,365,1],[v.east2]:[128,382,1],[v.east1]:[169,399,1],
  eastGate:[101,416,1],westWalk:[246,407,1],southWalk:[332,100,2],temporary:[14,319,1],
  antenna:[26,252,1],garden:[254,285,1],
  link:[86,321,1],gallery:[183,361,1],dining:[210,302,1],
  [v.west1]:[257,355,1],[v.west2]:[299,373,1],atrium:[296,333,1],crossing:[349,311,1],
  [v.south1]:[395,330,1],[v.south2]:[443,310,1],taxi:[356,407,1],bus:[427,407,1],
  bridge:[183,153,2],central:[241,178,2],concourse:[296,155,2],
  exit:[241,222,2],rinkai:[158,256,2],yuri:[310,251,2],event:[338,207,2],connector:[388,206,2],
  near:[388,164,2],middle:[427,148,2],far:[466,132,2],
  upperWest:[227,53,4],west4:[269,35,4],roof:[314,55,4],upperSouth:[389,56,4],south4:[437,36,4]
};
export const floor=id=>atlas[id]?.[2];
const colors={
  east:['#f07478','#cc4257','#a9354b'],west:['#589ee7','#3271c5','#245292'],
  south:['#3cbaa0','#148b75','#116855'],neutral:['#ebf0fa','#b3c2dc','#97a9c6'],
  plaza:['#ffda94','#e0a343','#b98132']
};
const codes={
  ja:['東','西','南'],zh:['东','西','南'],'zh-TW':['東','西','南'],en:['E','W','S'],ko:['동','서','남']
};
const captions={
  eastGate:['East gate label',-1,23],westWalk:['Outside label',8,25],southWalk:['Outside label',-50,4],temporary:['Exit',12,-45],
  antenna:['Antenna label',54,-17],garden:['Garden label',42,5],
  link:['Link space label',7,-30],gallery:['Galleria label',-8,-32],atrium:['Atrium label',-34,-27],
  bridge:['North bridge',-56,5],central:['Entrance label',-13,-32],concourse:['South concourse',0,-29],
  connector:['South link',54,5],exit:['Plaza label',19,42],event:['Event label',12,-23],
  rinkai:['Rinkai label',-53,5],yuri:['Yuri label',47,14],bus:['Bus label',0,30],taxi:['Taxi label',0,30],
  roof:['Roof label',28,29],crossing:['Crossing label',-6,-26],dining:['Dining label',-48,4],
  near:['Near label',-32,-27],middle:['Middle label',0,32],far:['Far label',-4,-25]
};
const centers={
  [v.east7]:[65,304],east8:[63,337],[v.east3]:[108,356],[v.east2]:[149,373],[v.east1]:[190,390],
  [v.west1]:[278,346],[v.west2]:[319,364],[v.south1]:[374,321],[v.south2]:[422,301],
  upperWest:[247,62],west4:[289,44],upperSouth:[368,47],south4:[416,27]
};
const port=id=>centers[id]||atlas[id];
const sheets={0:'-10 0 510 450',1:'0 216 500 234',2:'0 86 500 189',4:'164 0 336 101'};
const svgText=(x,y,value,cls='')=>'<text x="'+x+'" y="'+y+'" class="'+cls+'">'+value+'</text>';
function slab(x,y,a,b,tint,depth=8) {
  const [face,left,right]=colors[tint],k=.42;
  const points=[[x-a+b,y-(a+b)*k],[x+a+b,y+(a-b)*k],[x+a-b,y+(a+b)*k],[x-a-b,y-(a-b)*k]];
  const panel=(pts,fill)=>'<polygon points="'+pts.join(' ')+'" fill="'+fill+'"/>';
  const down=([u,w])=>[u,w+depth];
  const side=(i,j,c)=>panel([points[i],points[j],down(points[j]),down(points[i])],c);
  return side(2,3,left)+side(1,2,right)+panel(points,face);
}
function path(points,stroke,width,attrs='') {
  return '<polyline points="'+points.map(p=>p.slice(0,2)).join(' ')+'" stroke="'+stroke+'" stroke-width="'+width+'" fill="none" stroke-linecap="round" stroke-linejoin="round" '+attrs+'/>';
}
function deck(level) {
  const span=(points,width)=>path(points.map(([x,y])=>[x,y+6]),'#a6b7d1',width)+path(points,'#dde6f5',width);
  if (level===4) return span([port('upperWest'),atlas.roof,port('upperSouth')],19)+slab(314,55,24,22,'neutral');
  if (level===2) return span([atlas.bridge,atlas.central,atlas.concourse],21)+
    span([atlas.rinkai,atlas.exit,atlas.yuri],14)+span([atlas.central,atlas.exit],18)+
    span([atlas.exit,atlas.event,atlas.connector,atlas.near,atlas.far],17)+slab(241,178,25,25,'neutral')+
    slab(241,222,17,18,'plaza')+slab(338,207,15,15,'plaza');
  return span([atlas.antenna,port(v.east7)],12)+span([atlas.dining,atlas.garden],12)+
    slab(26,252,16,16,'plaza')+slab(254,285,16,16,'plaza')+
    span([[65,304],atlas.link,[199,368]],18)+span([port('east8'),atlas.link],14)+
    slab(296,333,23,29,'neutral')+span([atlas.atrium,atlas.crossing,port(v.south1),port(v.south2)],17)+
    slab(210,302,16,16,'neutral')+span([atlas.taxi,atlas.bus],18);
}
function hall(id) {
  const [x,y]=atlas[id];
  if (captions[id]) return '';
  const right=[v.south1,v.south2,'upperSouth','south4'].includes(id);
  const region=right?2:id[0]===v.east||id==='east8'?0:1;
  const tint=['east','west','south'][region];
  const area=(codes[locale]||codes.ja)[region];
  const label=area+(id.startsWith('upper')?'3':id.slice(-1));
  const a=right?24:18,b=right?18:24;
  return slab(x,y,a,b,tint,9)+svgText(x,y+5,label,'stack-hall');
}
function trace(a,b) {
  const [x,y]=port(a),[u,w]=port(b);
  if (b==='eastGate') {
    const curb={[v.east1]:[161,432],[v.east2]:[129,419],[v.east3]:[75,397]};
    return [[x,y],curb[a],[u,w]];
  }
  if (a==='eastGate') return [[x,y],[39,390],[7,365],[7,334],[u,w]];
  if (a==='westWalk') return [[x,y],[217,420],[207,400],[u,w]];
  if (a===v.west1 && b==='westWalk') return [[x,y],[242,330],[207,352],[u,w]];
  if (a==='far' && b==='southWalk') return [[x,y],[451,99],[u,w]];
  if (a==='southWalk') return [[x,y],[224,100],[u,w]];
  if (a===v.west2 && b==='crossing') return [[x,y],[365,369],[u,w]];
  if (a===v.east7 && b==='temporary') return [[x,y],[48,319],[u,w]];
  // Keep the express escalator visually separate from the 2F transfer.
  if (a==='atrium' && b==='roof') return [[x,y],[314,295],[314,93],[u,w]];
  if (a==='exit' && (b==='bus'||b==='taxi')) return [[x,y],[222,253],[222,375],[248,407],...(b==='bus'?[[357,390]]:[]),[u,w]];
  // Small branches meet the galleria on the same side as their numbered hall.
  const join={[v.east3]:[128,339],[v.east2]:[169,355],[v.east1]:[199,368]};
  const corner=(a==='gallery'||b==='gallery')&&(join[a]||join[b]);
  return [[x,y],...(corner?[corner]:[]),[u,w]];
}
const dot=(x,y,r,fill,stroke='white',weight=2)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+weight+'"/>';
function routeLine(a,b,active) {
  const pts=trace(a,b),[x,y]=pts[0],[u,w]=pts.at(-1);
  const outside=['eastGate','westWalk','southWalk','temporary','crossing'].some(id=>a===id||b===id);
  const color=outside?'#b74a08':'#263bd3',vertical=floor(a)!==floor(b);
  const southLower=(a==='near'||b==='near') && (floor(a)===1||floor(b)===1);
  const farLower=(a==='far'||b==='far') && (floor(a)===1||floor(b)===1);
  const fraction=farLower?(a==='far' ? .68 : .32):southLower?(a==='near' ? .72 : .28):.5;
  const midX=pts.length>3?pts[1][0]:x+(u-x)*fraction,midY=pts.length>3?(pts[1][1]+pts[2][1])/2:y+(w-y)*fraction;
  let arrow='';
  if (vertical) arrow=dot(midX,midY,11,color)+svgText(midX,midY+5,w<y?'↑':'↓','stack-arrow');
  else {
    const length=([a,b],[c,d])=>Math.hypot(c-a,d-b);
    let leg=1;
    for (let i=2;i<pts.length;i++) if (length(pts[i-1],pts[i])>length(pts[leg-1],pts[leg])) leg=i;
    const [p,q]=pts[leg-1],[r,s]=pts[leg];
    const angle=Math.atan2(s-q,r-p)*180/Math.PI;
    const midX=(p+r)/2,midY=(q+s)/2;
    if (Math.hypot(r-p,s-q)>28) arrow='<path d="M-3 -4L2 0L-3 4" stroke="white" fill="none" stroke-width="2.5" transform="translate('+midX+' '+midY+') rotate('+angle+')"/>';
  }
  return '<g data-guide-segment="'+a+' '+b+'">'+path(pts,'white',10)+path(pts,color,6)+
    (active?path(pts,outside?'#ffe1ad':'#a5dfff',3,'class="stack-flow" stroke-dasharray="4 14"'):'')+arrow+'</g>';
}
// C109 posted schedule (JST). These are destinations, not live opening reports.
const cosplay={
  east8:{name:'East 8 indoor & outdoor',from:'10:30',badge:[19,368]},
  antenna:{name:'Outside East 7 · Antenna',from:'13:00',badge:[26,229]},
  roof:{name:'Rooftop exhibition area',from:'12:00',badge:[314,27]},
  garden:{name:'Conference Tower garden',from:'10:30',badge:[239,311]}
};
function camera(id) {
  if (!Object.hasOwn(cosplay,id)) return '';
  const [x,y]=cosplay[id].badge;
  return '<g transform="translate('+x+' '+y+')" aria-hidden="true">'+dot(0,0,12,'#7537a0')+
    '<path fill="white" d="M-7 -4H-4L-3 -6H3L4 -4H7V5H-7Z"/>'+dot(0,0,3,'#7537a0','none')+'</g>';
}
function areaButtons(s) {
  const buttons=Object.entries(cosplay).map(([id,area])=>{
    const until=s.day===3||id==='antenna'?'16:00':'16:30';
    return '<button type="button" data-path="cosplay" data-area="'+id+'" aria-pressed="'+(s.end===id)+'">'+
      '<span>'+t(area.name)+'</span><small>'+floor(id)+'F · '+area.from+'–'+until+'</small></button>';
  }).join('');
  return '<div class="stack-cosplay"><div><strong>'+t('Cosplay areas · schedule (JST)')+'</strong>'+
    '<a target="_blank" rel="noopener noreferrer" href="https://www.comiket.co.jp/info-p/C109/images/C109CosAreaMap.png">'+t('Official area map')+' ↗</a></div>'+
    buttons+'<div>'+t('Weather and crowds may change access. Follow staff.')+'</div>'+
    (!s.start&&Object.hasOwn(cosplay,s.end)?'<strong role="status">'+t('Choose your location to see the route.')+'</strong>':'')+'</div>';
}
function landmark(id,s,route,avoid,location) {
  const [x,y]=atlas[id],[u,w]=port(id),caption=captions[id];
  const start=s.start===id,end=s.end===id,blocked=avoid.has(id),selected=s.pin===id;
  const offset=caption?.[1];
  const gate=id===v.east7 && route.includes(id) && route[route.indexOf(id)+1]==='link'?'7-C':
    id==='east8' && route.includes(id) && route.includes('eastGate')?'8-A':'';
  const gateText=gate?svgText(id===v.east7?42:56,id===v.east7?275:375,gate,'stack-label'):'';
  const captionText=caption?svgText(x+offset,y+caption[2],t(caption[0]),'stack-label'):'';
  const point=blocked?dot(u,w,10,'#b21a3b')+svgText(u,w+5,'×','stack-arrow'):
    start?dot(u,w,11,'#3759f0','white',3)+dot(u,w,4,'white','none'):
    end?dot(u,w,10,'#f17a16','white',3)+'<rect x="'+(u-3)+'" y="'+(w-3)+'" width="6" height="6" rx="1" fill="white"/>':
    route.includes(id)?dot(u,w,5,'white','#263bd3',3):caption?dot(u,w,5,'#798ca9'):'';
  const stem=caption?path([[x,y],[x+offset*.72,y+(caption[2]-4)*.72]],'#8fa0bd',1.5):'';
  return '<g role="button" tabindex="0" data-path="pin" data-landmark="'+id+'" aria-label="'+location(id)+'" aria-pressed="'+selected+'">'+
    stem+captionText+gateText+camera(id)+point+'<ellipse cx="'+x+'" cy="'+y+'" rx="22" ry="19" fill="transparent"/>'+
    '<circle class="stack-ring" cx="'+u+'" cy="'+w+'" r="14" fill="none" stroke-width="2.5"/></g>';
}
// Historical exterior path is drawn separately. It is never an edge in
// the graph, including when the indoor bridge has a closure notice.
function reference(s) {
  const stops=['East 1 station exit','East truck yard','Garden stairs / deck','Entrance Plaza'];
  return '<div class="stack-reference"><button type="button" data-path="history" aria-expanded="'+!!s.history+'">'+
    t('C108 outdoor detour · unconfirmed')+' '+(s.history?'−':'+')+'</button>'+
    (s.history?'<p>'+t('Check re-entry with staff')+'</p><ol>'+stops.map((key,i)=>'<li>'+(i+1)+' · '+t(key)+'</li>').join('')+'</ol>':'')+'</div>';
}
export function passageMap(s,route,avoid,location,selectable,hints='') {
  const level=s.level||0,levels=level?[level]:[1,2,4];
  const extra=['eastGate','westWalk','southWalk','temporary'];
  const ids=Object.keys(atlas).filter(id=>levels.includes(floor(id)) &&
    (!extra.includes(id)||route.includes(id)||id===s.start||id===s.end));
  const pairs=route.slice(1).map((b,i)=>[route[i],b]);
  const changes=pairs.filter(([a,b])=>floor(a)!==floor(b));
  const levelTabs=[0,1,2,4].map(n=>'<button type="button" data-path="level" data-level="'+n+'" aria-pressed="'+(level===n)+'">'+
    (n?n+'F':t('3D overview'))+'</button>').join('');
  const zoom='<button class="stack-zoom" data-path="zoom" type="button" aria-pressed="'+!!s.zoom+'" aria-label="'+t(s.zoom?'Fit diagram':'Enlarge diagram')+'">'+
    '<svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><circle cx="10" cy="10" r="7"/><path d="M15 15L22 22M6 10H14'+(s.zoom?'':'M10 6V14')+'"/></svg></button>';
  const jumps=new Set();
  const links=changes.filter(([a,b])=>!level||[floor(a),floor(b)].includes(level)).map(([a,b])=>{
    const f=floor(a),g=floor(b),focus=level===g?f:g;
    if (level && jumps.has(focus)) return '';
    jumps.add(focus);
    return '<button type="button" data-path="level" data-level="'+focus+'" aria-label="'+location(a)+' → '+location(b)+'">'+
      (level?focus+'F':f+'F '+(g>f?'↑':'↓')+' '+g+'F')+'</button>';
  }).join('');
  const plates=levels.map(n=>'<g data-storey="'+n+'">'+deck(n)+ids.filter(id=>floor(id)===n).map(hall).join('')+'</g>').join('');
  const transfers=[['gallery','bridge'],['bridge','dining'],['concourse','atrium'],['atrium','roof'],
    ['upperWest','concourse'],['event','roof'],['exit','bus'],['exit','taxi'],
    ['near',v.south1],['middle',v.south1],['middle',v.south2],['far',v.south2],
    ['near','upperSouth'],['middle','upperSouth'],['middle','south4'],['far','south4']];
  const rails=level?'':transfers.filter(([a,b])=>!avoid.has(a)&&!avoid.has(b)).map(([a,b])=>
    path(trace(a,b),'#a6b7d1',2,'stroke-dasharray="4 5"')).join('');
  const floorTags=levels.map(n=>{
    if (level===4) return '';
    const y={1:412,2:159,4:45}[n];
    return '<rect x="9" y="'+(y-14)+'" width="40" height="27" rx="7" fill="#233858"/>'+svgText(29,y+5,n+'F','stack-hall');
  }).join('');
  const showHistory=s.history&&!level&&!route.some(id=>extra.includes(id));
  const historic=showHistory?'<g class="stack-history" pointer-events="none">'+
    path([[169,417],[116,438],[79,422],[-5,386],[-5,244],[92,214],[199,214],[222,222]],'#bc6709',4,'stroke-dasharray="6 6"')+
    [[169,417],[79,422],[92,214],[222,222]].map(([x,y],i)=>dot(x,y,10,'#a85a09')+svgText(x,y+5,i+1,'stack-arrow')).join('')+
    svgText(41,223,'C108','stack-label')+'</g>':'';
  const lines=pairs.map(([a,b],i)=>ids.includes(a)&&ids.includes(b)?routeLine(a,b,i===0):'').join('');
  const button=(id,key)=>'<button type="button" data-path="'+id+'">'+t(key)+'</button>';
  return '<div class="stack-map"><div class="stack-tabs">'+levelTabs+zoom+'</div>'+
    '<div class="stack-scroll'+(s.zoom?' enlarged':'')+'"><svg viewBox="'+sheets[level]+'" role="group" aria-label="'+t('3D overview')+'">'+
    rails+plates+historic+floorTags+lines+ids.map(id=>landmark(id,s,route,avoid,location)).join('')+'</svg></div>'+
    '<div class="stack-key">'+(s.start&&ids.includes(s.start)?'<span>'+t('My location')+'</span>':'')+
    (s.end&&ids.includes(s.end)?'<span class="stack-finish">'+t('Destination')+'</span>':'')+links+'</div>'+
    (s.pin?'<div class="stack-choice"><strong>'+location(s.pin)+'</strong>'+
      (!selectable.includes(s.pin)?'':button('origin','Start here'))+button('target','Go here')+'</div>':
      '<div class="stack-tip">'+t('Tap a landmark to set your route')+'</div>')+
    hints+(route.length>1?'<p class="guide-note">'+t('Day one observations only')+'</p>':'')+
    areaButtons(s)+
    '<div class="stack-exits"><strong>'+t('Exit')+'</strong>'+['rinkai','yuri','taxi','bus','temporary'].map(id=>
      '<button type="button" data-path="depart" data-exit="'+id+'" aria-pressed="'+(s.end===id)+'">'+t(id==='temporary'?'Temporary East exit':captions[id][0])+'</button>').join('')+'</div>'+
    (route.some(id=>extra.includes(id))?'':reference(s))+'</div>';
}
