import {venueId} from './venue-ids.js';
import {floorPlans as c109} from './c109-data.js';
import {floorPlans as c108} from './c108-data.js';
import {defaultEdition,editionMap,editions} from './events.js';
import {hallName,norm,corporateHalls,corporateHall} from './core.js';
import {corporateFloorPlans} from './c109-corporate.js';

const upper=corporateFloorPlans();
const plans = {C109:{regions:{...c109.regions,...upper.regions},halls:{...c109.halls,...upper.halls}},C108:c108};
export const venueHalls = Object.keys(c109.halls);
export const hallsFor=(event=defaultEdition)=>Object.keys(plans[event].halls);
export const regionImage=(region,event=defaultEdition)=>plans[event].regions[region].image || './'+event.toLowerCase()+'-'+region+'.svg';
export const floorView = (hall,event=defaultEdition) => Object.hasOwn(plans[event].halls,hall) ? plans[event].halls[hall] : undefined;
export const regionBounds = (region,event=defaultEdition) => plans[event].regions[region].bounds;
const pages = {east:3,east7:4,west:5,south:5};
export const mapPage = (hall,event=defaultEdition) => event==='C109' && corporateHalls.includes(hall)?
  'https://www.comiket.co.jp/info-a/C109/C109kigyou/C109_Kigyou_Booth_Pamphlet.pdf#page='+(hall[0]==='西'?10:12):
  editionMap(event)+'#page='+(pages[floorView(hall,event)?.region] || 2);

export function locateBooth(stop,event=defaultEdition) {
  const requested = hallName(stop?.hall);
  const booth=norm(stop?.booth);
  const corporate=corporateHall(booth,event);
  if (corporate) {
    if (requested && !corporate.startsWith(requested)) return null;
    return {hall:corporate,point:floorView(corporate,event).stalls[booth]};
  }
  if (corporateHalls.includes(requested)) return null;
  const match = norm(stop?.booth).match(/^([ァ-ンぁ-んA-Za-z])\s*[-–－]?\s*(\d{1,2})\s*(?:[-–－]?\s*(?:ab|a\s*[・/]\s*b|a|b))?$/i);
  if (!match) return null;
  const [,letter,number] = match;
  const found = venueHalls.flatMap(hall => {
    if (requested && requested[0] !== hall[0]) return [];
    const day = Number(stop.day);
    const block = hall === venueId.east7 ? letter.toUpperCase() : hall[0] === venueId.south ? letter.toLowerCase() : letter;
    if (editions[event].absent[day]?.includes(hall+':'+block)) return [];
    const point = floorView(hall,event).stalls[block+number.padStart(2,'0')];
    return point ? [{hall,point}] : [];
  });
  return found.find(location=>location.hall===requested) || (found.length===1 ? found[0] : null);
}

export function floorDistance(from,to,event=defaultEdition) {
  const a = locateBooth(from,event);
  const b = locateBooth(to,event);
  if (!b) return undefined;
  const start = a?.hall || floorView(from.hall,event) && from.hall;
  if (!start) return undefined;
  if (start===b.hall) {
    const point = a?.point || floorView(start,event).entry;
    return Math.min(30,(Math.abs(point[0]-b.point[0])+Math.abs(point[1]-b.point[1]))/14);
  }
  const eastArea = hall => [venueId.east1,venueId.east2,venueId.east3].includes(hall);
  if (eastArea(start) && eastArea(b.hall)) return 34 + Math.abs(Number(start[1])-Number(b.hall[1]))*5;
  if (start[0]===b.hall[0]) return 48;
  return start[0] === venueId.east || b.hall[0] === venueId.east ? 85 : 60;
}

const decoded = new Map();
function gridFor(region,event) {
  const key=event+':'+region;
  if (decoded.has(key)) return decoded.get(key);
  const plan = plans[event].regions[region];
  const [left,top] = plan.bounds;
  const {width,height,step} = plan;
  const bytes = !plan.mask && Uint8Array.from(atob(plan.walkable),char=>char.charCodeAt(0));
  const stride = Math.ceil(width/8);
  const grid = {
    width,height,
    open(x,y) { return x>=0 && x<width && y>=0 && y<height && (plan.mask?!!plan.mask[y*width+x]:!!(bytes[y*stride+(x>>3)] & (128>>(x&7)))); },
    cell(point) { return [Math.round((point[0]-left)/step),Math.round((point[1]-top)/step)]; },
    point(index) { return [left+(index%width)*step,top+Math.floor(index/width)*step]; }
  };
  decoded.set(key,grid);
  return grid;
}

const hallGrids = new Map();
function hallGrid(hall,event) {
  const key=event+':'+hall;
  if (hallGrids.has(key)) return hallGrids.get(key);
  const plan = floorView(hall,event);
  const grid = gridFor(plan.region,event);
  const [left,top,width,height] = plan.view;
  const [x0,y0] = grid.cell([left,top]);
  const [x1,y1] = grid.cell([left+width,top+height]);
  const open = (x,y) => x>=x0 && x<=x1 && y>=y0 && y<=y1 && grid.open(x,y);
  const data = {...grid,open,cache:new Map()};
  data.entry = nearest(data,plan.entry);
  if (data.entry!==-1) data.fromEntry = walkTree(data,data.entry);
  hallGrids.set(key,data);
  return data;
}
const directions = [[0,1],[1,0],[0,-1],[-1,0]];
function walkTree(grid, origin) {
  const {width,height} = grid;
  const parent = new Int32Array(width*height).fill(-1);
  const queue = new Int32Array(width*height);
  parent[origin] = origin;
  queue[0] = origin;
  let head=0, tail=1;
  while (head<tail) {
    const from=queue[head++];
    const x=from%width, y=Math.floor(from/width);
    for (const [dx,dy] of directions) {
      const nx=x+dx, ny=y+dy, index=ny*width+nx;
      if (grid.open(nx,ny) && parent[index]===-1) {
        parent[index]=from;
        queue[tail++]=index;
      }
    }
  }
  return parent;
}

function nearest(grid, point, reachable) {
  const [x,y] = grid.cell(point);
  const walks = (col,row) => grid.open(col,row) && (!reachable || reachable[row*grid.width+col]!==-1);
  let best = -1, bestDistance = Infinity;
  // Snap to the closest walkway around the table, including end tables.
  for (let dy=-9;dy<=9;dy++) for (let dx=-9;dx<=9;dx++) {
    const distance=dx*dx+dy*dy;
    if (distance<bestDistance && walks(x+dx,y+dy)) {
      bestDistance=distance;
      best=(y+dy)*grid.width+x+dx;
    }
  }
  return best;
}

// Local annotations use the floor plan's coordinate system, never device GPS.
export const aisleSymbols = {closed:'×',slow:'!',up:'↑',down:'↓',left:'←',right:'→'};
export const aisleLifetime = 20*60000;
export const aisleRadius = 6;
export function aislePoint(hall,point,event=defaultEdition) {
  if (!hallsFor(event).includes(hall) || !Array.isArray(point) || point.length!==2 || !point.every(Number.isFinite)) return null;
  const grid=hallGrid(hall,event);
  const at=nearest(grid,point,grid.fromEntry);
  if (at<0) return null;
  const [x,y]=grid.point(at);
  return Math.hypot(x-point[0],y-point[1])<=aisleRadius ? [x,y] : null;
}

export function activeAisles(raw,day,event=defaultEdition,now=Date.now()) {
  if (!Array.isArray(raw)) return [];
  return raw.filter(rule=>rule && Number.isInteger(rule.day) && (day==null || rule.day===day) &&
    Number.isFinite(rule.until) && rule.until>now && rule.until<=now+aisleLifetime &&
    Object.hasOwn(aisleSymbols,rule.mode) && typeof rule.mode==='string' &&
    aislePoint(rule.hall,rule.point,event)?.every((v,i)=>v===rule.point[i]));
}

// Bits 0–3 forbid steps in the corresponding direction; bit 4 adds a crowd penalty.
// An arrow applies to motion along its axis, including entry and exit from the disk.
function markedTree(grid,start,end,rules) {
  const {width,height}=grid;
  const flags=new Uint8Array(width*height);
  const mask={up:1,left:2,down:4,right:8,closed:15,slow:16};
  for (const {point,mode} of rules) {
    const [cx,cy]=grid.cell(point);
    const radius=aisleRadius/2; // both editions have a two-unit grid
    for (let y=cy-radius;y<=cy+radius;y++) for (let x=cx-radius;x<=cx+radius;x++) {
      if (grid.open(x,y) && (x-cx)**2+(y-cy)**2<=radius**2) flags[y*width+x]|=mask[mode];
    }
  }
  if ((flags[start]&15)===15 || (flags[end]&15)===15) return null;
  // Label-correcting shortest path: requeue a cell only when its cost improves.
  const cost=new Int32Array(flags.length).fill(0x7fffffff);
  const parent=new Int32Array(flags.length).fill(-1);
  const pending=new Uint8Array(flags.length);
  const queue=new Int32Array(flags.length+1);
  queue[0]=start;
  cost[start]=0;
  let head=0,tail=1;
  while (head!==tail) {
    const at=queue[head];
    head=(head+1)%queue.length;
    pending[at]=0;
    if (cost[at]>=cost[end]) continue;
    const x=at%width, y=Math.floor(at/width);
    for (let i=0;i<directions.length;i++) {
      const [dx,dy]=directions[i];
      const next=at+dy*width+dx;
      if (!grid.open(x+dx,y+dy) || ((flags[at]|flags[next]) & (1<<i))) continue;
      const distance=cost[at]+(flags[next]&16?13:1);
      if (distance>=cost[next]) continue;
      cost[next]=distance;
      parent[next]=at;
      if (!pending[next]) {
        queue[tail]=next;
        tail=(tail+1)%queue.length;
        pending[next]=1;
      }
    }
  }
  return cost[end]===0x7fffffff ? null : parent;
}

export function walkingLeg(hall, from, to,event=defaultEdition,rules=[]) {
  const grid = hallGrid(hall,event);
  const marks=rules.filter(rule=>rule.hall===hall);
  const key = from.join(',')+'>'+to.join(',')+'|'+marks.map(r=>r.mode+r.point.join(',')).join('|');
  if (grid.cache.has(key)) return grid.cache.get(key);
  let result = [];
  // Arrive and depart on the same public aisle, even if an isolated cell
  // behind a wall booth is slightly closer to its table centre.
  const publicStart = nearest(grid,from,grid.fromEntry);
  const start = publicStart!==-1 ? publicStart : nearest(grid,from);
  if (start!==-1) {
    // Snap before applying closures. Never shift a blocked endpoint across a wall.
    const base=marks.length || start===grid.entry ? grid.fromEntry : walkTree(grid,start);
    const end=nearest(grid,to,base);
    const tree=marks.length && end!==-1 ? markedTree(grid,start,end,marks) : base;
    if (tree && end!==-1) {
      const walk=[end];
      let at=end;
      while (at!==start) { at=tree[at]; walk.push(at); }
      walk.reverse();
      result=walk.filter((at,i)=>!i || i===walk.length-1 || at-walk[i-1]!==walk[i+1]-at).map(grid.point);
    }
  }
  if (grid.cache.size>250) grid.cache.clear();
  grid.cache.set(key,result);
  return result;
}

export function venueRoute(stops, start,event=defaultEdition,annotations=[]) {
  const rules=activeAisles(annotations,start?.day ?? stops[0]?.day,event);
  const mapped = stops.map((stop,i)=>({stop,index:i+1,location:locateBooth(stop,event)}));
  const initial = locateBooth(start,event);
  let previous = initial || (floorView(start?.hall,event) ? {hall:start.hall,point:floorView(start.hall,event).entry} : null);
  const visits = previous ? [previous.hall] : [];
  const legs = [];
  for (const point of mapped) {
    if (!point.location) {
      previous=null;
      continue;
    }
    const {hall} = point.location;
    if (visits.at(-1)!==hall) visits.push(hall);
    const from = previous?.hall===hall ? previous.point : floorView(hall,event).entry;
    legs.push({hall,index:point.index,path:walkingLeg(hall,from,point.location.point,event,rules)});
    previous=point.location;
  }
  return {mapped,visits,legs,initial,rules};
}
