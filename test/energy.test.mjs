import test from 'node:test'
import assert from 'node:assert/strict'
import {ride,battery,reach,learn} from '../web/energy.js'
import {parseRoute} from '../web/route.js'
const bike={kind:'e25',type:'trekking',mode:'tour',motor:'mid',weight:25,battery:{wh:500,health:1}}
const rider={level:2,weight:75,luggage:3}
const route={distance:20000,surfaces:{paved:1},points:Array.from({length:21},(_,i)=>({
  dist:i*1000,lat:47+i*.009,lon:7,ele:400+30*(i%2)}))}
const estimate=(b={},hour={})=>battery(route,{...bike,...b},rider,{hours:[hour]})
test('reusing a ride preserves the battery bounds without riding again',()=>{
  for (const conditions of [{},{charge:.5,hours:[{time:0,temp:-12,wind:35,windFrom:0}]}]) {
    const trip=ride(route,bike,rider,conditions),expected=battery(route,bike,rider,conditions)
    const once={...route,get points(){assert.fail('ride repeated')}}
    assert.deepEqual(battery(once,bike,rider,conditions,trip),expected)
  }
})
test('rolling consumption and uncertainty',()=>{
  const b=estimate()
  assert.ok(b.likely/20>=6 && b.likely/20<=12)
  assert.ok(estimate({kind:'e45'}).likely>b.likely*1.25)
  assert.ok(b.low<=.85*b.likely && b.high>=1.2*b.likely)
  assert.equal(b.verdict,'ok')
  assert.equal(b.emptyAt,null)
  assert.ok(b.left.low<b.left.high)
})
test('reserve and exhaustion use pessimistic consumption',()=>{
  const high=estimate().high
  const size=wh=>estimate({battery:{wh,health:1}})
  assert.equal(size(high/.9).verdict,'tight')
  const b=size(high/2)
  assert.equal(b.verdict,'no')
  assert.ok(b.emptyAt>=9000&&b.emptyAt<=10001)
})
test('cold, health, wind, resistance and rider',()=>{
  assert.ok(estimate({battery:{wh:500,health:.8}},{temp:0}).usable<400)
  assert.ok(estimate({},{wind:20,windFrom:0}).likely>estimate({},{wind:20,windFrom:180}).likely)
  assert.ok(estimate({type:'mtb'}).likely>estimate().likely)
  assert.equal(estimate({kind:'muscle',battery:null}),null)
  const trip=ride(route,{...bike,kind:'muscle'},rider)
  assert.ok(trip.seconds>0 && trip.riderWh>0 && trip.motorWh===0)
})
test('range and bounded learning',()=>{
  const r=reach(bike,rider,{climbPerKm:15,temp:20})
  assert.ok(r.low<r.likely && r.likely<r.high)
  assert.equal(learn(1,100,90,bike),1)
  assert.ok(learn(1,100,25,bike)>1)
})
test('isolated spike barely changes consumption',()=>{
  const run=h=>ride(parseRoute({features:[{geometry:{coordinates:Array.from({length:101},(_,i)=>[7,47+i*.0002,i===50?h:400])}}]}),bike,rider)
  assert.ok(Math.abs(run(900).motorWh-run(400).motorWh)<1)
})
test('coasting beyond cutoff and braking in turns',()=>{
  const down={...route,points:route.points.slice(0,3).map((p,i)=>({...p,ele:600-100*i}))}
  const straight=ride(down,bike,rider)
  assert.equal(straight.motorWh,0)
  assert.ok(straight.legs[0].speed>25/3.6)
  down.points[2].lat=47
  assert.ok(ride(down,bike,rider).seconds>straight.seconds)
})

test('weather changes partway through the route',()=>{
  const start=new Date(0)
  const head={wind:30,windFrom:0,time:new Date(1200000)}
  const mixed=ride(route,bike,rider,{start,hours:[{time:start},head]})
  assert.ok(mixed.motorWh>estimate().likely && mixed.motorWh<estimate({},head).likely)
})
test('exactly 15 percent reserve is ok, zero is tight',()=>{
  const high=estimate().high
  assert.equal(estimate({battery:{wh:high/.85,health:1}}).verdict,'ok')
  assert.equal(estimate({battery:{wh:high,health:1}}).verdict,'tight')
})

const close=(value,target)=>assert.ok(Math.abs(value-target)<.01,`${value} ≠ ${target}`)
const climb={distance:1000,points:[{dist:0,lat:47,lon:7,ele:400},{dist:1000,lat:47.009,lon:7,ele:700}]}
function watts(drive,level,kind='e25',system='bosch',mode='turbo'){
  const trip=ride(climb,{...bike,kind,drive,system,mode},{...rider,level})
  return trip.motorWh*3600*.79/trip.seconds
}
test('climbing assistance respects rider input, crank torque and peak power',()=>{
  close(watts('cx',2),340)
  close(watts('active',2),40*70*Math.PI/30)
  close(watts('sx',4),60*90*Math.PI/30)
  close(watts('active3',4),290)
  close(watts('cargo',4,'e25','bosch','cargo'),600)
  close(watts('cxboost',2),600)
  close(watts('cxboost',4),750)
  close(watts('speed',2,'e45'),340)
  close(watts('unknown',4),250)
  close(watts('cx',4,'e25','other'),250)
  close(watts('speed',4,'e45','other'),500)
})
test('Limit cuts assistance at 25 km/h on a Speed',()=>{
  const flat={...climb,points:climb.points.map(p=>({...p,ele:400}))}
  const kmh=mode=>ride(flat,{...bike,kind:'e45',system:'bosch',drive:'speed',mode},rider).legs[0].speed*3.6
  assert.ok(kmh('limit')<=25 && kmh('tour')>25)
})
test('extra Wh share health and temperature losses and count for calibration',()=>{
  const extended={...bike,battery:{wh:500,extra:250,health:.8}}
  const single={...bike,battery:{wh:750,health:.8}}
  close(estimate(extended,{temp:5}).usable,540)
  assert.deepEqual(reach(extended,rider),reach(single,rider))
  close(reach(extended,rider).likely/reach(bike,rider).likely,1.2)
  close(learn(1,100,20,extended),1.05)
})
test('PX Eco on flat pavement is close to the published 720 Wh range',()=>{
  const px={...bike,system:'bosch',drive:'px',mode:'eco',battery:{wh:720,health:1}}
  const km=reach(px,{weight:75,level:2},{climbPerKm:0}).likely
  assert.ok(Math.abs(km-185)<185*.1)
})

const hillAndFlat={distance:2000,surfaces:{paved:.5,gravel:.5},
  points:[400,480,480].map((ele,i)=>({...route.points[i],ele}))}
test('the same gravel slows the climb more than the flat',()=>{
  const run=(first,last)=>ride({...hillAndFlat,grounds:[{to:1000,kind:first},{to:2000,kind:last}]},bike,rider)
  const hill=run('gravel','paved'), flat=run('paved','gravel')
  assert.ok(hill.seconds>flat.seconds)
  assert.ok(hill.legs[0].motorWh>flat.legs[0].motorWh)
  assert.ok(hill.legs[1].motorWh<flat.legs[1].motorWh)
  // On the flat the motor supplies more of the extra work near the assistance cutoff.
  assert.ok(flat.motorWh>hill.motorWh)
})
test('uniform stretches preserve ride and battery totals',()=>{
  for (const kind of ['paved','gravel','rough','unknown']) {
    const old={...route,surfaces:{[kind]:1}}
    const mapped={...old,grounds:[{to:375,kind},{to:route.distance,kind}]}
    assert.deepEqual(ride(mapped,bike,rider),ride(old,bike,rider))
    assert.deepEqual(battery(mapped,bike,rider),battery(old,bike,rider))
  }
})
test('legacy averages and multiple surface boundaries per segment',()=>{
  const old=ride(hillAndFlat,bike,rider)
  close(old.seconds,460.364)
  close(old.motorWh,29.332)
  const run=grounds=>ride({...hillAndFlat,grounds},bike,rider)
  assert.deepEqual(run([{to:2000,kind:'unknown'}]),old)
  // Each kilometre has 500 m of gravel, with a paved stretch spanning the summit.
  const grounds=[{to:125,kind:'paved'},{to:625,kind:'gravel'},{to:1500,kind:'paved'},{to:2000,kind:'gravel'}]
  assert.deepEqual(run(grounds),old)
})
