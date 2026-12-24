import {test} from 'node:test';
import assert from 'node:assert/strict';
import {announcedPlacement,boothName,corporateHalls,corporateHall,hallName} from '../web/core.js';
import {hallsFor,floorView,mapPage,locateBooth,regionImage,venueRoute} from '../web/venue.js';
import {venuePanel} from '../web/venue-view.js';
import {west,south} from '../web/c109-corporate.js';

test('corporate locations require an official number and matching edition and building',()=>{
  const placement={day:0,hall:'西4',booth:'1271'};
  for (const text of ['企業ブース番号 1271','西４ホール 企業ブース No.１２７１','西3・4ホール ブース1271','西4 1271',
    '12月29日(火)／30日(水)／31日(木) 西4ホール 企業ブース番号1271']) {
    assert.deepEqual(announcedPlacement('コミックマーケット109 '+text,'C109'),placement,text);
  }
  assert.equal(boothName('１２７１'),'1271');
  assert.equal(boothName('No. １１１'),'111');
  assert.equal(hallName('西４ホール'),'西4');
  assert.deepEqual(announcedPlacement('C109 12/31 南3ホール ブースNo.111','C109'),{day:3,hall:'南3',booth:'111'});
  for (const text of ['C108 企業ブース1271','C109 COMITIA 企業ブース1271','C109 南4 1271','C109 西1ホール 企業ブース番号1271','C109 1271円',
      'C109 西4ホール 1271円','C109 企業ブース 9999','C109 企業ブース 1271 / 企業ブース 1422']) {
    assert.equal(announcedPlacement(text,'C109').booth,undefined,text);
  }
  for (const [hall,booth,event] of [['西4','1271','C108'],['西1','1271','C109'],['南4','1271','C109'],['西4','あ-01a','C109']]) {
    assert.equal(locateBooth({hall,booth},event),null);
  }
});

test('all 127 C109 corporate stands have usable approaches on their own plans',()=>{
  assert.ok(corporateHalls.every(h=>hallsFor('C109').includes(h)&&!hallsFor('C108').includes(h)));
  const codes=Object.keys({...west.stands,...south.stands});
  assert.equal(codes.length,127);
  for (const booth of codes) {
    const hall=corporateHall(booth);
    const {region,view:[x,y,w,h]}=floorView(hall);
    assert.match(regionImage(region),/^data:image\/svg\+xml/);
    assert.match(mapPage(hall),/Kigyou_Booth_Pamphlet\.pdf/);
    const stop={booth,day:1,hall};
    const {point:[a,b]}=locateBooth(stop);
    assert.ok(a>x && a<x+w && b>y && b<y+h,booth);
    assert.equal(locateBooth({booth}).hall,hall);
    assert.ok(venueRoute([stop],{}).legs[0].path.length,booth);
  }
  const mixed=['1271','1272','2411','2221','1111'].map(booth=>({booth,hall:corporateHall(booth),day:1}));
  mixed.unshift({day:1,hall:'东1',booth:'ア-14a'});
  const overview=venuePanel(mixed,{}, {hall:'all',event:'C109'},String);
  assert.doesNotMatch(overview,/NaN|undefined,|,undefined/);
  assert.equal(overview.match(/data-action="map-hall"/g).length,12);
  assert.equal(venuePanel([],{}, {hall:'all',event:'C108'},String).match(/data-action="map-hall"/g).length,8);
  assert.ok(venueRoute(mixed,{}).legs.every(l=>l.path.length));
});
