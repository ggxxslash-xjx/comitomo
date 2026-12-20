import assert from 'node:assert/strict';
import test from 'node:test';
import {activeAisles,aislePoint,floorView,locateBooth,venueHalls,venueRoute,walkingLeg} from '../web/venue.js';

test('locates C109 blocks from district-only catalog entries and respects event-day exclusions',()=>{
  assert.deepEqual(locateBooth({hall:'东',booth:'ア-49ab',day:2}),{hall:'东2',point:[529.31,82.79]});
  assert.equal(locateBooth({hall:'東地区',booth:'ヒ-23b',day:2}).hall,'东3');
  assert.equal(locateBooth({hall:'南',booth:'ａ－１９ｂ',day:2}).hall,'南2');
  assert.equal(locateBooth({hall:'西',booth:'ほ-07a',day:2}).hall,'西1');
  for (const [hall,booth,day] of [['东','ア-90a',1],['东','イ-11a',3],['东7','N-08b',3],['西','き-09b',2],['西','あ-62b',1],['南1','ZZ-19a',2]]) {
    assert.equal(locateBooth({hall,booth,day}),null);
  }
});

test('walks within mapped floor bounds and reports unlocated stops separately',()=>{
  for (const hall of venueHalls) {
    const plan=floorView(hall);
    const [left,top,width,height]=plan.view;
    const point=Object.values(plan.stalls).at(-12);
    const leg=walkingLeg(hall,plan.entry,point);
    assert.ok(leg.length>1,hall);
    for (let i=1;i<leg.length;i++) {
      const [x,y]=leg[i], [px,py]=leg[i-1];
      assert.ok(x===px || y===py,hall);
      assert.ok(x>=left-1 && x<=left+width+1 && y>=top-1 && y<=top+height+1,hall);
    }
  }
  const stops=[{hall:'东',booth:'ア-49ab',day:2},{hall:'东2',booth:'ヌ-14a',day:2},{hall:'东7',booth:'C-36b',day:2},{hall:'',booth:'',day:2}];
  const route=venueRoute(stops,{hall:'东2',day:2});
  assert.deepEqual(route.visits,['东2','东7']);
  assert.equal(route.mapped[3].location,null);
  assert.ok(route.legs.every(leg=>leg.path.length>1));
});

test('draws the route from the hall entrance when the first booth has no chosen starting point',()=>{
  const southStop={hall:'南1',booth:'a-39ab',day:1};
  const location=locateBooth(southStop,'C108');
  const path=walkingLeg('南1',floorView('南1','C108').entry,location.point,'C108');
  assert.ok(path.length>1);
  const route=venueRoute([southStop],{hall:'',day:1},'C108');
  assert.deepEqual(route.visits,['南1']);
  assert.deepEqual(route.legs,[{hall:'南1',index:1,path}]);
});

test('uses the C108 layouts, dates and day-specific exclusions for example stops',()=>{
  const southStop={hall:'南1',booth:'a-39ab',day:1};
  const eastStopA={hall:'东2',booth:'ア-49ab',day:2};
  const eastStopB={hall:'东2',booth:'ア-48ab',day:2};
  assert.equal(locateBooth(southStop,'C108').hall,'南1');
  assert.equal(locateBooth(eastStopA,'C108').hall,'东2');
  assert.notDeepEqual(floorView('东2','C108').view,floorView('东2','C109').view);
  assert.equal(locateBooth({hall:'东1',booth:'イ-11a',day:2},'C108'),null);
  assert.equal(locateBooth({hall:'东',booth:'ス-31a',day:2},'C108').hall,'东1');
  assert.equal(locateBooth({hall:'东',booth:'ス-31a',day:2},'C109').hall,'东2');
  const route=venueRoute([eastStopA,eastStopB],{hall:'东2',day:2},'C108');
  assert.ok(route.legs.every(leg=>leg.path.length>1));
});

test('keeps successive east hall wall booths on the entrance-connected aisle',()=>{
  const hall='东1';
  const stops=['ア-05a','ア-06a','ア-04a','ア-15b'].map(booth=>({hall,booth,day:2}));
  for (const event of ['C109','C108']) {
    const {mapped,legs}=venueRoute(stops,{hall},event);
    assert.equal(legs.length,4);
    for (const [i,leg] of legs.entries()) {
      assert.ok(leg.path.length>1,event+' '+stops[i].booth);
      if (i) assert.deepEqual(leg.path[0],legs[i-1].path.at(-1));
      const [x,y]=mapped[i].location.point;
      const [ax,ay]=leg.path.at(-1);
      assert.ok(Math.hypot(x-ax,y-ay)<10,'ends at the booth aisle');
    }
    const back=walkingLeg(hall,mapped[3].location.point,mapped[2].location.point,event);
    assert.deepEqual(back[0],legs[3].path.at(-1));
    assert.deepEqual(back.at(-1),legs[3].path[0]);
  }
});

test('keeps both sides of the narrow East 1 aisles connected without crossing stalls',()=>{
  const hall='东1';
  const stops=['ク-48a','キ-05b','カ-07b','ク-01a','ケ-07b','ケ-28a'].map(booth=>({hall,booth,day:1}));
  for (const event of ['C109','C108']) {
    const {mapped,legs}=venueRoute(stops,{hall},event);
    assert.equal(legs.length,stops.length);
    const {stalls}=floorView(hall,event);
    const tables=Object.values(stalls);
    // Cross immediately above カ07 in C109. In C108 the gap is two rows higher.
    const [column,lower]=stalls[event==='C109'?'カ07':'カ09'];
    const [,upper]=stalls[event==='C109'?'カ08':'カ10'];
    const edge=(7.7+0.36)/2;
    const cross=legs[2].path;
    assert.ok(cross.some(([x,y],i)=>i && y===cross[i-1][1] &&
      y>upper+edge && y<lower-edge && cross[i-1][0]<column && x>=column),event);
    assert.ok(cross.every(([,y])=>y<=cross[0][1]),'no detour to the bottom of the row');
    for (const [i,{path}] of legs.entries()) {
      const label=event+' '+stops[i].booth;
      assert.ok(path.length>1,label);
      if (i) assert.deepEqual(path[0],legs[i-1].path.at(-1),label);
      const [cx,cy]=mapped[i].location.point, [ax,ay]=path.at(-1);
      assert.ok(Math.hypot(cx-ax,cy-ay)<9,label);
      for (let j=1;j<path.length;j++) {
        const [x,y]=path[j-1], [u,v]=path[j];
        assert.ok(x===u || y===v);
        // The line must clear every table and its printed outline.
        assert.ok(!tables.some(([tx,ty])=>
          tx>=Math.min(x,u)-edge && tx<=Math.max(x,u)+edge &&
          ty>=Math.min(y,v)-edge && ty<=Math.max(y,v)+edge),label);
      }
    }
  }
});

test('every mapped stall can be approached from its own hall entrance',()=>{
  for (const event of ['C108','C109']) for (const hall of venueHalls) {
    const {entry,stalls}=floorView(hall,event);
    for (const [code,point] of Object.entries(stalls)) {
      const path=walkingLeg(hall,entry,point,event);
      assert.ok(path.length,event+' '+hall+' '+code);
    }
  }
});

test('local one-way, closure and crowd annotations reroute only active hall/day legs',()=>{
  const hall='东1',day=1,until=Date.now()+60000;
  const stops=['キ-05b','カ-07b'].map(booth=>({hall,booth,day}));
  const rule={hall,day,until,point:[855,311],mode:'closed'};
  const route=(patch={},reverse=false)=>venueRoute(reverse?[...stops].reverse():stops,{day},'C109',[{...rule,...patch}]).legs[1].path;
  const base=venueRoute(stops,{day}).legs[1].path;
  const bypass=route();
  assert.ok(bypass.length>1);
  assert.ok(bypass.some(([,y])=>y>350));
  assert.deepEqual(route({mode:'slow'}),bypass);
  assert.deepEqual(route({mode:'left'}),bypass);
  assert.deepEqual(route({mode:'right'}),base);
  assert.ok(route({mode:'right'},true).some(([,y])=>y>350));
  assert.deepEqual(route({until:Date.now()-1}),base);
  assert.deepEqual(route({day:2}),base);
  assert.deepEqual(route({hall:'西1'}),base);
  assert.deepEqual(route({point:base.at(-1)}),[]);
  assert.deepEqual(route({point:base[0]}),[]);
  assert.deepEqual(venueRoute(stops,{day}).legs[1].path,base);
  assert.deepEqual(aislePoint(hall,[855.5,311.2]),rule.point);
  assert.equal(aislePoint(hall,[-100,-100]),null);
  assert.deepEqual(activeAisles([null,{},rule,{...rule,mode:'unknown'},{...rule,point:['855',311]}],day),[rule]);
});
