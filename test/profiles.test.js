import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {removeDemoData,hasDemoData} from '../web/demo-group.js';
import {parseCircleText} from '../profiles/try/parse.js';

test('trial import keeps the existing planner on sample cleanup',()=>{
  const example={id:'demo-c109-example',name:'Example',day:2,booth:'ア-14a',hall:'东1',
    products:[{id:'demo-c109-example-0',name:'Print',price:100}]};
  const real={...example,id:'own',products:[{id:'own-print',name:'My print',price:900}],memo:'Local memo'};
  const planner={circles:[example,structuredClone(real)]};
  assert.ok(hasDemoData(planner));
  const deleted=removeDemoData(planner,'C109');
  assert.deepEqual(planner.circles,[real]);
  assert.ok(deleted.some(([kind,id])=>kind==='product'&&id==='demo-c109-example-0'));
  assert.ok(!deleted.some(([,id])=>id.startsWith('own')));
  assert.ok(!hasDemoData(planner));
});
test('trial pasted text never uses the fictional account as a lookup',()=>{
  assert.deepEqual(parseCircleText('@demo_illustrator').items,[]);
  assert.deepEqual(parseCircleText('COMITIA 東1 ア-14a\n新刊 500円').items,[]);
  assert.deepEqual(parseCircleText('C109 2日目 東1 ア-14a\n新刊 500円').items,[{name:'新刊',price:500}]);
});
test('profile markers are paired, unique and never nested',async()=>{
  const source=await readFile(new URL('../web/app.js',import.meta.url),'utf8');
  const keys=new Set();
  let open=false;
  for(const line of source.split('\n')){
    if(line.startsWith('// @standard')){
      assert.ok(!open);
      open=true;
      const [,key]=line.split('@standard ');
      if(key){assert.ok(!keys.has(key));keys.add(key);}
    }else if(line==='// @endstandard'){
      assert.ok(open);
      open=false;
    }
  }
  assert.ok(!open&&keys.has('panel')&&keys.has('start'));
});
