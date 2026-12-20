// Exploded axonometric schematic, in diagram units, not survey coordinates.
// Routing and availability come from passages.js. Geometry never implies an edge.
import {venueId as v} from './venue-ids.js';
import {t,locale} from './locale.js';

const atlas={
  [v.east7]:[46,207,1], [v.east3]:[47,253,1], [v.east2]:[86,269,1], [v.east1]:[125,285,1],
  link:[87,224,1],gallery:[154,251,1],
  [v.west1]:[223,266,1], [v.west2]:[263,283,1],atrium:[264,247,1],
  [v.south1]:[324,260,1], [v.south2]:[364,243,1],
  bridge:[154,113,2],central:[211,137,2],concourse:[264,115,2],connector:[348,141,2],exit:[211,175,2],
  upperWest:[237,36,4],upperSouth:[348,36,4]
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
  link:['Link space label',-5,-28],gallery:['Galleria label',-43,-33],atrium:['Atrium label',-51,-8],
  bridge:['North bridge',-58,4],central:['Entrance label',0,-31],concourse:['South concourse',37,-21],
  connector:['South link',25,35],exit:['Exit',0,34]
};
const centers={
  [v.east7]:[67,215],[v.east3]:[68,244],[v.east2]:[107,260],[v.east1]:[146,276],
  [v.west1]:[244,257],[v.west2]:[283,274],[v.south1]:[303,251],[v.south2]:[343,234],
  upperWest:[254,54],upperSouth:[348,54]
};
const port=id=>centers[id]||atlas[id];
const sheets={0:'0 0 416 324',1:'0 182 416 148',2:'0 70 416 146',4:'160 3 253 85'};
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
  if (level===4) return '';
  if (level===2) return span([atlas.bridge,atlas.central,atlas.concourse,[274,111],atlas.connector],21)+
    span([atlas.central,atlas.exit],17)+slab(211,137,25,25,'neutral')+slab(211,175,17,18,'plaza');
  return span([[54,211],[168,258]],19)+span([[67,244],[91,226]],13)+span([[107,260],[130,243]],13)+
    span([[146,276],[166,257]],13)+slab(263,249,25,30,'neutral')+span([[297,254],[347,233]],17);
}
function hall(id) {
  const [x,y,f]=atlas[id];
  if (captions[id]) return '';
  const right=id===v.south1||id===v.south2||id==='upperSouth';
  const region=right?2:id[0]===v.east?0:1;
  const tint=['east','west','south'][region];
  const area=(codes[locale]||codes.ja)[region];
  if (f===4) return [3,4].map((n,i)=>{
    const cx=x+(i?22:-22),cy=y+(i?-9:9);
    return slab(cx,cy,24,21,tint,9)+svgText(cx,cy+5,area+n,'stack-hall');
  }).join('');
  const label=area+id.slice(1);
  const a=right?24:18,b=right?18:24;
  return slab(x,y,a,b,tint,9)+svgText(x,y+5,label,'stack-hall');
}
function trace(a,b) {
  const [x,y]=port(a),[u,w]=port(b);
  // Small branches meet the galleria on the same side as their numbered hall.
  const join={[v.east3]:[91,226],[v.east2]:[130,243],[v.east1]:[166,257]};
  const corner=join[a]||join[b];
  return [[x,y],...(corner?[corner]:[]),[u,w]];
}
const dot=(x,y,r,fill,stroke='white',weight=2)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+weight+'"/>';
function routeLine(a,b,active) {
  const pts=trace(a,b),[x,y]=pts[0],[u,w]=pts.at(-1);
  const color='#263bd3',vertical=floor(a)!==floor(b);
  const southTransfer=(a==='connector'||b==='connector')&&(floor(a)===1||floor(b)===1);
  const fraction=southTransfer?(a==='connector' ? .59 : .41):.5;
  const midX=x+(u-x)*fraction,midY=y+(w-y)*fraction;
  let arrow='';
  if (vertical) arrow=dot(midX,midY,11,color)+svgText(midX,midY+5,w<y?'↑':'↓','stack-arrow');
  else if (pts.length===2 && Math.hypot(u-x,w-y)>36) {
    const angle=Math.atan2(w-y,u-x)*180/Math.PI;
    arrow='<path d="M-3 -4L2 0L-3 4" stroke="white" fill="none" stroke-width="2.5" transform="translate('+midX+' '+midY+') rotate('+angle+')"/>';
  }
  return '<g data-guide-segment="'+a+' '+b+'">'+path(pts,'white',10)+path(pts,color,6)+
    (active?path(pts,'#a5dfff',3,'class="stack-flow" stroke-dasharray="4 14"'):'')+arrow+'</g>';
}
function landmark(id,s,route,avoid,location) {
  const [x,y]=atlas[id],[u,w]=port(id),caption=captions[id];
  const start=s.start===id,end=s.end===id,blocked=avoid.has(id),selected=s.pin===id;
  const offset=id==='connector' && route.includes(v.south2)?-44:caption?.[1];
  const captionText=caption?svgText(x+offset,y+caption[2],t(caption[0]),'stack-label'):'';
  const point=blocked?dot(u,w,10,'#b21a3b')+svgText(u,w+5,'×','stack-arrow'):
    start?dot(u,w,11,'#3759f0','white',3)+dot(u,w,4,'white','none'):
    end?dot(u,w,10,'#f17a16','white',3)+'<rect x="'+(u-3)+'" y="'+(w-3)+'" width="6" height="6" rx="1" fill="white"/>':
    route.includes(id)?dot(u,w,5,'white','#263bd3',3):caption?dot(u,w,5,'#798ca9'):'';
  const stem=caption?path([[x,y],[x+offset*.72,y+(caption[2]-4)*.72]],'#8fa0bd',1.5):'';
  return '<g role="button" tabindex="0" data-path="pin" data-landmark="'+id+'" aria-label="'+location(id)+'" aria-pressed="'+selected+'">'+
    stem+captionText+point+(id.startsWith('upper')?'<ellipse cx="'+x+'" cy="'+y+'" rx="46" ry="26" fill="transparent"/>':'')+'<ellipse cx="'+x+'" cy="'+y+'" rx="22" ry="19" fill="transparent"/>'+
    '<circle class="stack-ring" cx="'+u+'" cy="'+w+'" r="14" fill="none" stroke-width="2.5"/></g>';
}
export function passageMap(s,route,avoid,location) {
  const level=s.level||0,levels=level?[level]:[1,2,4];
  const ids=Object.keys(atlas).filter(id=>levels.includes(floor(id)));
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
  const rails=level?'':[['gallery','bridge'],['concourse','atrium'],['concourse','upperWest'],['connector','upperSouth']].filter(([a,b])=>!avoid.has(a)&&!avoid.has(b)).map(([a,b])=>
    path([port(a),port(b)],'#a6b7d1',2,'stroke-dasharray="4 5"')).join('');
  const floorTags=levels.map(n=>{
    if (level===4) return '';
    const y={1:305,2:122,4:37}[n];
    return '<rect x="9" y="'+(y-14)+'" width="40" height="27" rx="7" fill="#233858"/>'+svgText(29,y+5,n+'F','stack-hall');
  }).join('');
  const lines=pairs.map(([a,b],i)=>ids.includes(a)&&ids.includes(b)?routeLine(a,b,i===0):'').join('');
  const button=(id,key)=>'<button type="button" data-path="'+id+'">'+t(key)+'</button>';
  return '<div class="stack-map"><div class="stack-tabs">'+levelTabs+zoom+'</div>'+
    '<div class="stack-scroll'+(s.zoom?' enlarged':'')+'"><svg viewBox="'+sheets[level]+'" role="group" aria-label="'+t('3D overview')+'">'+
    rails+plates+floorTags+lines+ids.map(id=>landmark(id,s,route,avoid,location)).join('')+'</svg></div>'+
    '<div class="stack-key">'+(s.start&&ids.includes(s.start)?'<span>'+t('My location')+'</span>':'')+
    (s.end&&ids.includes(s.end)?'<span class="stack-finish">'+t('Destination')+'</span>':'')+links+'</div>'+
    (s.pin?'<div class="stack-choice"><strong>'+location(s.pin)+'</strong>'+
      (s.pin==='exit'?'':button('origin','Start here'))+button('target','Go here')+'</div>':
      '<div class="stack-tip">'+t('Tap a landmark to set your route')+'</div>')+'</div>';
}
