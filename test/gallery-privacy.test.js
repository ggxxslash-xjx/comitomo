import {test} from 'node:test';
import assert from 'node:assert/strict';
import {api} from '../worker/api.js';
import {legacyEditionKey,profileEditionKey,moveLegacyEditions} from '../web/profile-storage.js';

test('uses the Site identity for the account namespace and grants legacy migration only to the verified owner',async ()=>{
  const env={COMITOMO_LEGACY_OWNER_EMAIL:'owner@example.test'};
  const path='/api/capabilities';
  async function viewer(headers={},runtime=env) {
    const res=await api(new Request('https://example.test'+path,{headers}),runtime,path);
    assert.equal(res.headers.get('Cache-Control'),'no-store');
    return (await res.json()).viewer;
  }
  assert.equal(await viewer(),null);
  assert.equal(await viewer({'oai-authenticated-user-email':'owner@example.test'}),null);
  const owner=await viewer({'oai-authenticated-user-id':'owner-scope','oai-authenticated-user-email':'OWNER@example.test'});
  const other=await viewer({'oai-authenticated-user-id':'other-scope','oai-authenticated-user-email':'visitor@example.test'});
  assert.match(owner.id,/^[a-f0-9]{64}$/);
  assert.equal(owner.importLegacy,true);
  assert.equal(other,null);
  assert.deepEqual(await viewer({}, {COMITOMO_LOCAL_DEVELOPMENT:true}),{id:'local',local:true,managesBeta:true,paid:true});
});
test('migrates the old gallery and cached team only into the verified owner namespace',()=>{
  const old=legacyEditionKey('C108');
  const owner={id:'owner',importLegacy:true}, visitor={id:'visitor'};
  const entries=new Map([[old,'circle list'],[old+':team-cache','team cache'],[old+':folded-items','["sample"]']]);
  const storage={getItem:key=>entries.get(key) ?? null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)};
  moveLegacyEditions(storage,['C108','C109'],visitor);
  assert.equal(entries.get(old),'circle list');
  assert.equal(entries.has(profileEditionKey('C108',visitor)),false);
  moveLegacyEditions(storage,['C108','C109'],owner);
  const ownerKey=profileEditionKey('C108',owner);
  assert.equal(entries.get(ownerKey),'circle list');
  assert.equal(entries.get(ownerKey+':team-cache'),'team cache');
  assert.equal(entries.get(ownerKey+':folded-items'),'["sample"]');
  assert.equal(entries.has(old+':folded-items'),false);
  assert.equal(entries.has(old),false);
  assert.equal(entries.has(old+':team-cache'),false);
  entries.set(old,'another copy');
  moveLegacyEditions(storage,['C108'],owner);
  assert.equal(entries.get(ownerKey),'circle list');
  assert.equal(entries.get(old),'another copy');
});
