import test from 'node:test'
import assert from 'node:assert/strict'
import {ride,battery,reach,learn} from '../web/energy.js'
import {parseRoute} from '../web/route.js'
const bike={kind:'e25',type:'trekking',mode:'tour',motor:'mid',weight:25,battery:{wh:500,health:1}}
const rider={level:2,weight:75,luggage:3}
const route={distance:20000,surfaces:{paved:1},points:Array.from({length:21},(_,i)=>({
  dist:i*1000,lat:47+i*.009,lon:7,ele:400+30*(i%2)}))}
const estimate=(b={},hour={})=>battery(route,{...bike,...b},rider,{hours:[hour]})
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
