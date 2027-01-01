import test from 'node:test';
import assert from 'node:assert/strict';
import {swissGrid} from '../web/place.js';
import {comfort,bestStarts} from '../web/advice.js';
import {battery} from '../web/energy.js';
import {cleanBefore,restOf} from '../web/follow.js';

test('Swiss grid: Bern is 2600000 / 1200000, and the other reference points agree within two metres',()=>{
  const near=(spot,east,north)=>{const at=swissGrid(spot);assert.ok(Math.abs(at.east-east)<=2&&Math.abs(at.north-north)<=2,JSON.stringify(at));};
  near({lat:46.9510827,lon:7.4386324},2600000,1200000);
  // The example of the official swisstopo formulas.
  near({lat:46.0441289,lon:8.7305000},2700000,1100000);
});

const dry={temp:18,feels:18,rain:0,rainChance:0,wind:5,gust:10,code:1};
test('comfort: rain, frost, heat, wind and storms each cost something',()=>{
  const best=comfort([dry]);assert.equal(best,100);
  for(const worse of [{rain:2,rainChance:90},{temp:-5,feels:-10},{temp:34,feels:36},{wind:40,gust:70},{code:95}])assert.ok(comfort([{...dry,...worse}])<best-10,JSON.stringify(worse));
});

test('best departures: in daylight, never in the past, ride over before dark, and only with a whole forecast',()=>{
  const day=864e5,now=8*36e5,suns=[0,1,2,3,4,5,6,7].map(i=>({rise:i*day+7*36e5,set:i*day+17*36e5})),seconds=2*3600;
  const read={suns,places:2,at:(timeAt,start)=>({hours:[dry,{...dry,rain:(start.getTime()%day)/36e5<13?3:0}]})};
  const found=bestStarts(read,()=>0,seconds,now);
  assert.equal(found.length,3);
  for(const {start} of found){const hour=(start.getTime()%day)/36e5;assert.ok(start>now&&hour>=13&&hour+2<=16.5,String(hour));}
  assert.deepEqual(bestStarts({...read,at:()=>({hours:[dry]})},()=>0,seconds,now),[]);
  assert.deepEqual(bestStarts({...read,at(){throw Error('none');}},()=>0,seconds,now),[]);
  assert.deepEqual(bestStarts(read,()=>0,12*3600,now),[]);
});

const points=Array.from({length:61},(_,i)=>({lon:8,lat:47+i*.0045,dist:i*500,ele:500+i*8})),route={points,distance:30000,surfaces:{paved:1}};
const bike={kind:'e25',type:'trekking',weight:24,factor:1,system:'other',drive:null,motor:'mid',mode:'tour',battery:{wh:500,health:1,extra:0}},rider={weight:75,level:2,luggage:3};
test('leaving with half a battery leaves half a battery less, and runs out sooner',()=>{
  const full=battery(route,bike,rider,{hours:[]}),half=battery(route,bike,rider,{hours:[],charge:.5});
  assert.ok(Math.abs(full.left.likely-half.left.likely-50)<.01);
  const low=battery(route,bike,rider,{hours:[],charge:.1});assert.equal(low.verdict,'no');assert.ok(low.emptyAt<15000);
});

test('another way: the places kept are ahead of the rider, and the end is always the end',()=>{
  const all=restOf(route,0),late=restOf(route,29000);
  assert.equal(all.length,7);assert.equal(late.length,1);assert.equal(late[0].lat,points.at(-1).lat);
  assert.ok(restOf(route,15000).every(({lat})=>lat>pointsAt(15000)));
});
const pointsAt=dist=>points.find(point=>point.dist>=dist).lat;

test('what was ridden before a new line is checked when it is read back',()=>{
  const good={ridden:1200,ascent:30,home:{lon:8,lat:47}};
  assert.deepEqual(cleanBefore(good),good);
  for(const bad of [null,undefined,{},{...good,ridden:-1},{...good,ridden:'9'},{...good,home:null},{...good,ascent:NaN}])assert.equal(cleanBefore(bad),null);
});

test('bike only: wind and cold change the time, never the battery shown; what is learned keeps them',async()=>{
  globalThis.document??={addEventListener(){},documentElement:{dataset:{}}};
  const {analyse}=await import('../web/plan.js');
  const start=new Date(0),weather={hours:[0,1,2,3].map(i=>({time:new Date(i*36e5),temp:-5,wind:30,windFrom:0,rain:0,rainChance:0,dist:i*10000}))};
  const all=analyse(route,bike,rider,weather,start,1,true),alone=analyse(route,bike,rider,weather,start,1,false),none=analyse(route,bike,rider,null,start,1,true);
  assert.ok(alone.battery.left.likely>all.battery.left.likely+5);
  assert.deepEqual(alone.battery,none.battery);assert.deepEqual(alone.met,all.battery);assert.equal(alone.seconds,all.seconds);assert.equal(alone.wind.battery,null);
});
