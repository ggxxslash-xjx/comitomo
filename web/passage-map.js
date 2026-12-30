// Exploded axonometric schematic, in diagram units, not survey coordinates.
// Routing and availability come from passages.js. Geometry never implies an edge.
import {venueId as v} from './venue-ids.js';
import {t,locale} from './locale.js';

const atlas={
  [v.east7]:[44,295,1],east8:[43,346,1],[v.east3]:[87,365,1],[v.east2]:[128,382,1],[v.east1]:[169,399,1],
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
  const color='#263bd3',vertical=floor(a)!==floor(b);
  const southLower=(a==='near'||b==='near') && (floor(a)===1||floor(b)===1);
  const fraction=southLower?(a==='near' ? .72 : .28):.5;
  const midX=pts.length>3?pts[1][0]:x+(u-x)*fraction,midY=pts.length>3?(pts[1][1]+pts[2][1])/2:y+(w-y)*fraction;
  let arrow='';
  if (vertical) arrow=dot(midX,midY,11,color)+svgText(midX,midY+5,w<y?'↑':'↓','stack-arrow');
  else if (pts.length===2 && Math.hypot(u-x,w-y)>36) {
    const angle=Math.atan2(w-y,u-x)*180/Math.PI;
    arrow='<path d="M-3 -4L2 0L-3 4" stroke="white" fill="none" stroke-width="2.5" transform="translate('+midX+' '+midY+') rotate('+angle+')"/>';
  }
  return '<g data-guide-segment="'+a+' '+b+'">'+path(pts,'white',10)+path(pts,color,6)+
    (active?path(pts,'#a5dfff',3,'class="stack-flow" stroke-dasharray="4 14"'):'')+arrow+'</g>';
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
  const captionText=caption?svgText(x+offset,y+caption[2],t(caption[0]),'stack-label'):'';
  const point=blocked?dot(u,w,10,'#b21a3b')+svgText(u,w+5,'×','stack-arrow'):
    start?dot(u,w,11,'#3759f0','white',3)+dot(u,w,4,'white','none'):
    end?dot(u,w,10,'#f17a16','white',3)+'<rect x="'+(u-3)+'" y="'+(w-3)+'" width="6" height="6" rx="1" fill="white"/>':
    route.includes(id)?dot(u,w,5,'white','#263bd3',3):caption?dot(u,w,5,'#798ca9'):'';
  const stem=caption?path([[x,y],[x+offset*.72,y+(caption[2]-4)*.72]],'#8fa0bd',1.5):'';
  return '<g role="button" tabindex="0" data-path="pin" data-landmark="'+id+'" aria-label="'+location(id)+'" aria-pressed="'+selected+'">'+
    stem+captionText+camera(id)+point+'<ellipse cx="'+x+'" cy="'+y+'" rx="22" ry="19" fill="transparent"/>'+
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
export function passageMap(s,route,avoid,location,selectable) {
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
  const showHistory=s.history&&!level;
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
    areaButtons(s)+
    '<div class="stack-exits"><strong>'+t('Exit')+'</strong>'+['rinkai','yuri','taxi','bus'].map(id=>
      '<button type="button" data-path="depart" data-exit="'+id+'" aria-pressed="'+(s.end===id)+'">'+t(captions[id][0])+'</button>').join('')+'</div>'+
    reference(s)+'</div>';
}

// The numbered paths are observations from Dec 29, independent of the venue
// graph. In particular the temporary exit cannot be used for transfers.
const flows=[
  [1,'#174997','East 7 to East 1–3','East 7-C via the Galleria',['link','gallery'],[94,321],['68,320 100,320 100,282 273,282 273,257','138,282 138,257','205,282 205,257']],
  [2,'#be302c','East 1–3 to East 7/8','Outside via East 3-D and East 8-A',['east8'],[169,198],['138,233 138,215 89,215 89,243 50,243 50,255','273,234 273,198 89,198 89,220','205,234 205,198','44,270 44,301']],
  [3,'#08734c','East to West / South','Keep right on the second-floor bridge',['gallery','bridge','central','concourse','atrium'],[153,155],['293,266 315,289 338,267 338,179 201,179 128,143 128,114']],
  [4,'#b45206','West to East','West 1 outside to East 1',[v.west1,v.east1],[29,119],['66,78 29,78 29,130 54,130 54,163 104,163 159,185 299,185 299,233']],
  [5,'#7329a9','West to South','West 2 outside or central aisle',['crossing'],[206,50],['180,77 206,77 206,25 251,25 251,77'],['153,74 153,41 231,41 231,90 251,90']],
  [6,'#ab136a','Temporary East exit','East 7 exit toward the park',['exit',v.east7],[16,321],['15,300 15,351']],
  [7,'#006f78','Indoor to East 7/8','Indoor Galleria alternative',['gallery','link'],[201,299],['261,257 261,299 116,299 116,337 56,337 56,318','193,257 193,299','126,257 126,299','116,299 83,299 83,270 64,270']],
  [8,'#632797','South escalators','South 2 up and South 1 down',['near','far'],[297,74],['309,54 309,20','309,93 309,128']],
  [9,'#632797','West escalator','West escalator sighting',['atrium','roof'],[85,113],['105,126 105,96']],
  [10,'#202a42','South to East','South 2 via the outdoor bridge',['far','bridge','gallery'],[349,159],['318,33 349,33 349,273 315,305 281,273']]
].map(([n,color,name,description,sections,badge,paths,optional=[]])=>({n,color,name,description,sections,badge,paths,optional}));
export function flowMatch(start,end) {
  const group=id=>{
    if ([v.east1,v.east2,v.east3,'gallery'].includes(id)) return 'east';
    if (['east8',v.east7,'antenna','link'].includes(id)) return 'annex';
    if ([v.west1,v.west2,'atrium'].includes(id)) return 'west';
    if ([v.south1,v.south2,'near','middle','far'].includes(id)) return 'south';
    if (['upperWest','west4','roof','upperSouth','south4'].includes(id)) return 'upper';
  };
  const a=group(start),b=group(end);
  if (!a || !b || a===b) return 0;
  if (a==='annex' && b==='east') return start===v.east7 || start==='antenna'?1:0;
  if (a==='east' && b==='annex') return 2;
  if (a==='east'||a==='annex') return 3;
  if (b==='east'||b==='annex') return a==='west'?4:a==='south'?10:0;
  if (a==='west') return b==='south'?5:9;
  if ((a==='south' && b==='upper') || (a==='upper' && b==='south')) return 8;
  return 0;
}
const affected=(flow,avoid)=>flow.sections.some(id=>avoid.has(id));
const flowBadge=({n,color})=>'<span class="flow-number" style="background:'+color+'">'+n+'</span>';
function flowDrawing(active,avoid) {
  const [e,w,s]=codes[locale]||codes.ja;
  const halls=[
    [60,55,61,52,'#d5e7fd'],[130,55,60,52,'#d5e7fd'],
    [240,12,82,51,'#c2eee3'],[240,81,82,51,'#c2eee3'],
    [15,224,64,56,'#fde1df'],[15,303,55,27,'#fde1df'],
    ...[107,174,241].map(x=>[x,222,62,51,'#fde1df'])
  ].map(([x,y,width,height,c])=>'<rect x="'+x+'" y="'+y+'" width="'+width+'" height="'+height+'" rx="5" fill="'+c+'" stroke="#adbed1"/>').join('');
  const layers=flows.map(f=>{
    const {n,color,name,badge:[x,y],paths,optional}=f;
    const blocked=affected(f,avoid),lit=!active||active===n;
    const line=(points,dashed)=> {
      const pts=points.split(' ').map(pair=>pair.split(',').map(Number));
      const [u,v]=pts.at(-1),[a,b]=pts.at(-2),angle=Math.atan2(v-b,u-a)*180/Math.PI;
      const arrow='<path d="M0 0L-11 -6V6Z" fill="'+color+'" transform="translate('+u+' '+v+') rotate('+angle+')"/>';
      return path(pts,'white',7)+path(pts,color,4,dashed?'stroke-dasharray="5 6"':'')+arrow;
    };
    const lines=blocked?'':paths.map(p=>line(p,false)).join('')+optional.map(p=>line(p,true)).join('');
    const pin='<g data-path="flow" data-flow="'+n+'" role="button" tabindex="0" aria-pressed="'+(n===active)+'" aria-label="'+n+' · '+t(name)+'">'+
      dot(x,y,13,blocked?'#7b233b':color)+svgText(x,y+5,blocked?'×':n,'stack-arrow')+dot(x,y,18,'transparent','none')+'</g>';
    return {lines:'<g data-flow-line="'+n+'" opacity="'+(lit?1:.12)+'">'+lines+'</g>',pin};
  });
  return '<svg class="flow-svg" viewBox="0 0 365 355" role="group" aria-label="'+t('Hall flows')+'">'+halls+
    layers.map(l=>l.lines).join('')+
    [[94,81,w+1],[163,96,w+2],[275,43,s+2],[275,115,s+1],[42,265,e+8],[47,313,e+7],
      [148,247,e+3],[215,247,e+2],[273,247,e+1],[76,304,'C'],[112,234,'D'],[60,237,'A'],
      [162,128,t('Atrium label')],[201,330,t('Galleria label')],[310,12,'4F'],[310,146,'2F'],[245,166,'2F']].map(([x,y,label])=>svgText(x,y,label,'stack-label')).join('')+
    layers.map(l=>l.pin).join('')+'</svg>';
}
export function flowPanel(s,avoid) {
  const match=flowMatch(s.start,s.end);
  const active=s.flow??match;
  const current=flows.find(f=>f.n===(s.flat?active:match));
  const mode=(flat,key)=>'<button type="button" data-path="'+(flat?'flat':'stack')+'" aria-pressed="'+(!!s.flat===flat)+'">'+t(key)+'</button>';
  const tabs='<div class="flow-tabs">'+mode(false,'Floor map')+mode(true,'Hall flows')+'</div>';
  const detail=current?flowBadge(current)+'<span><strong>'+t(current.name)+'</strong><br>'+
    (affected(current,avoid)?t('Flow affected by restriction'):t(current.description))+'</span>':'';
  if (!s.flat) return tabs+(current?'<button type="button" data-path="flow-match" class="flow-summary"><small>'+t('Day one observations only')+'</small>'+detail+'</button>':'');
  return tabs+'<div class="stack-map flow-map"><p class="guide-note">'+t('Day one observations only')+'</p>'+
    flowDrawing(active,avoid)+
    (detail?'<div class="flow-summary" role="status">'+detail+'</div>':'<p>'+t('Choose a number to highlight a route')+'</p>')+
    '<div class="flow-options">'+flows.map(f=>'<button type="button" data-path="flow" data-flow="'+f.n+'" aria-pressed="'+(active===f.n)+'">'+
      flowBadge(f)+'<span>'+t(f.name)+(affected(f,avoid)?' ×':'')+'</span></button>').join('')+'</div></div>';
}
