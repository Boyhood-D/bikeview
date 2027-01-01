import test from 'node:test';
import assert from 'node:assert/strict';
import {readHour,falling,waysOf} from '../web/services.js';
import {ride,windOn,timesOf} from '../web/energy.js';
const time=[0,3600,7200],two=(name,a,b)=>({[name+'_meteoswiss_icon_seamless']:a,[name+'_best_match']:b});
const hourly={time,...two('temperature_2m',[10,20,null],[0,0,8]),...two('wind_speed_10m',[10,10,null],[50,50,50]),...two('wind_direction_10m',[350,10,null],[90,90,90]),...two('precipitation',[0,2,null],[9,9,9])};
test('between two hours: temperature, wind across north, rain of the running hour',()=>{
  const half=readHour(hourly,1800e3);
  assert.equal(half.temp,15);assert.ok(half.windFrom<1||half.windFrom>359);assert.ok(half.wind>9.5&&half.wind<=10);assert.equal(half.rain,2);
});
test('the second model fills what MeteoSwiss does not cover, and outside there is nothing',()=>{
  assert.equal(readHour(hourly,7200e3).temp,8);assert.equal(readHour(hourly,7200e3).wind,50);
  assert.equal(readHour(hourly,-1),null);assert.equal(readHour(hourly,99999e3),null);assert.equal(readHour(undefined,0),null);
});
const bike={kind:'e25',type:'trekking',mode:'tour',motor:'mid',weight:25,battery:{wh:500,health:1}},rider={level:2,weight:75,luggage:3};
const points=[...Array(11)].map((_,i)=>({lon:7,lat:47+Math.min(i,10-i)*.009,ele:400,dist:i*1000})),route={points,distance:10000,surfaces:{paved:1}};
const hours=(from,wind=30)=>[0,5000,10000].map(dist=>({dist,time:new Date(dist),temp:15,wind,windFrom:from}));
test('out and back in a north wind: face then back, and the way out is slower',()=>{
  const wind=windOn(route,hours(0));
  assert.equal(wind.face,5000);assert.equal(wind.back,5000);assert.equal(Math.round(wind.speed),30);
  const {legs,seconds}=ride(route,bike,rider,{hours:hours(0)}),at=timesOf({legs});
  assert.ok(at(5000)>seconds/2);assert.ok(Math.abs(at(10000)-seconds)<.01);assert.equal(at(0),0);
});
test('the wind that turns during the ride is followed by place',()=>{
  const turning=[{...hours(0)[0]},{...hours(0)[1]},{...hours(180)[2]}];
  assert.ok(ride(route,bike,rider,{hours:turning}).seconds>ride(route,bike,rider,{hours:hours(0)}).seconds);
});
test('a boat is not a road',()=>assert.equal(waysOf({features:[{properties:{messages:[['WayTags','Distance'],['route=ferry','700'],['highway=residential','5']]}}]}).ferry,700));

test('speed and direction always come from the same model',()=>{
  const mixed={time:[0,3600],...two('temperature_2m',[5,5],[5,5]),...two('wind_speed_10m',[35,35],[5,5]),...two('wind_direction_10m',[null,null],[180,180]),...two('precipitation',[0,0],[0,0])};
  const read=readHour(mixed,0);assert.equal(Math.round(read.wind),5);assert.equal(Math.round(read.windFrom),180);
});
test('a ride under way can be stored, whatever the analysis holds',async()=>{
  globalThis.localStorage={getItem:()=>null,setItem(){}};globalThis.document={getElementById:()=>null,querySelector:()=>null};
  const {snapshot}=await import('../web/follow.js'),{createTracker}=await import('../web/track.js'),{analyse}=await import('../web/plan.js');
  const whole={...route,ascent:0,descent:0},result=analyse(whole,bike,rider,{hours:hours(0)},new Date(0));
  const kept=structuredClone(snapshot({route:whole,bike,name:'x',began:1,tracker:createTracker(whole),latest:()=>result}));
  assert.equal(kept.result.seconds,result.seconds);assert.ok(kept.result.battery.likely>0);
});

test('snow announced above three degrees is shown as rain',()=>{
  assert.deepEqual([falling(73,6),falling(85,4),falling(73,1),falling(86,3),falling(95,8)],[61,80,73,86,95]);
});
test('a forecast without rain or wind is no forecast',()=>{
  const bare={time:[0,3600],...two('temperature_2m',[5,5],[5,5])};
  assert.equal(readHour(bare,0),null);
  assert.equal(readHour({...bare,...two('precipitation',[0,0],[0,0])},0),null);
});
test('the sun comes up and goes down when Open-Meteo says',async()=>{
  const {daylight}=await import('../web/place.js'),bern={lon:7.4474,lat:46.948};
  // Bern in universal time, read from Open-Meteo.
  for(const [day,at] of [['2026-06-21T12:00:00Z','2026-06-21T19:28:00Z'],['2026-12-21T12:00:00Z','2026-12-21T15:43:00Z'],['2026-03-20T12:00:00Z','2026-03-20T17:42:00Z']])
    assert.ok(Math.abs(daylight(bern,new Date(day)).set-new Date(at))<4*6e4,day+' '+daylight(bern,new Date(day)).set.toISOString());
  for(const [day,at] of [['2026-06-21T12:00:00Z','2026-06-21T03:35:00Z'],['2026-12-21T12:00:00Z','2026-12-21T07:12:00Z']])assert.ok(Math.abs(daylight(bern,new Date(day)).rise-new Date(at))<4*6e4,day);
});
