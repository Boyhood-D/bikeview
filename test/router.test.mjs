import test from 'node:test';
import assert from 'node:assert/strict';
import {decode,costingFor,featureOf,withWays,tagsOf,shapes,detour,VALHALLA} from '../web/router.js';
import {inside} from '../web/border.js';
import {parseRoute,haversine} from '../web/route.js';
import {turnsOf,planLoops,Trouble} from '../web/services.js';

Object.defineProperty(globalThis,'navigator',{value:{onLine:true,language:'fr'},configurable:true});
const encode=points=>{let text='',lat=0,lon=0;const put=value=>{let left=value<0?~(value<<1):value<<1;while(left>=32){text+=String.fromCharCode((32|left&31)+63);left>>=5;}text+=String.fromCharCode(left+63);};
  for(const [x,y] of points){const a=Math.round(y*1e6),b=Math.round(x*1e6);put(a-lat);put(b-lon);lat=a;lon=b;}return text;};
const taste={quiet:'calm',ground:'any'},bike={kind:'e25',type:'trekking'};

test('the compact line is read back, and a broken one is refused',()=>{
  const line=[[7.45,46.95],[7.451,46.9512],[7.4493,46.952]];
  assert.deepEqual(decode(encode(line)),line);
  for(const bad of ['_','\u0001\u0002','~~~~~~~~~~~~'])assert.throws(()=>decode(bad));
});
test('a 45 km/h bike is led as a moped, the others as bikes that avoid ferries',()=>{
  assert.equal(costingFor({kind:'e45',type:'trekking'},taste).costing,'motor_scooter');
  for(const quiet of ['direct','calm','away'])for(const ground of ['any','paved','natural']){const {costing,costing_options}=costingFor(bike,{quiet,ground});assert.equal(costing,'bicycle');assert.equal(costing_options.bicycle.use_ferry,0);}
  const roads=quiet=>costingFor(bike,{quiet,ground:'any'}).costing_options.bicycle.use_roads;
  assert.ok(roads('direct')>roads('calm')&&roads('calm')>roads('away'));
});
test('legs become one way with heights, turns and grounds',()=>{
  const a=[[7.45,46.95],[7.46,46.95]],b=[[7.46,46.95],[7.46,46.96]],leg=(line,more)=>({shape:encode(line),elevation:[500,500],elevation_interval:5000,summary:{length:haversine({lon:line[0][0],lat:line[0][1]},{lon:line[1][0],lat:line[1][1]})/1000},...more});
  const data=featureOf({trip:{legs:[leg(a,{maneuvers:[{type:1,begin_shape_index:0}]}),leg(b,{maneuvers:[{type:15,begin_shape_index:0,bearing_before:90,bearing_after:0}]})]}});
  assert.equal(data.features[0].geometry.coordinates.length,3);
  const size=data.features[0].properties['track-length'],full=parseRoute(withWays(data,{edges:[{length:size/2000,surface:'paved_smooth',use:'road',road_class:'residential'},{length:size/2000,surface:'gravel',use:'track',road_class:'service_other'}]}));
  assert.ok(full.heights&&Math.abs(full.surfaces.paved-.5)<.01&&Math.abs(full.surfaces.gravel-.5)<.01);
  const [turn]=turnsOf(data,[{dist:0},{dist:760},{dist:1870}]);assert.equal(turn.icon,'left');assert.equal(turn.dist,760);
  assert.match(tagsOf({use:'cycleway',cycle_lane:'separated'}),/highway=cycleway.*cycleway=track/);
});
test('the far points of a loop stay in Switzerland, even in Geneva, Basel and Chiasso',()=>{
  for(const [lon,lat] of [[6.143,46.204],[7.59,47.555],[9.03,45.835],[7.749,46.02]]){const list=shapes({lon,lat},15000,40);assert.ok(list.length>1);assert.ok(list.every(({stops})=>stops.every(inside)));}
});
test('when the fast service is away the old one is asked, and a service that fails says so',async t=>{
  const real=globalThis.fetch,seen=[];t.after(()=>{globalThis.fetch=real;});
  globalThis.fetch=async url=>{seen.push(String(url));return new Response('down',{status:502});};
  await assert.rejects(planLoops({lon:7.45,lat:46.95},2e4,bike,taste),Trouble);
  assert.equal(seen.filter(url=>url.startsWith(VALHALLA)).length,1);
  assert.ok(seen.some(url=>url.includes('brouter.de')));
  // Giving up is immediate.
  const job=new AbortController();globalThis.fetch=(url,{signal})=>new Promise((_,no)=>signal.addEventListener('abort',()=>no(signal.reason),{once:true}));
  const search=planLoops({lon:7.45,lat:46.95},2e4,bike,taste,{signal:job.signal});setTimeout(()=>job.abort(),20);await assert.rejects(search);assert.ok(job.signal.aborted);
});
test('a way through France is led back by a place in Switzerland, between the same stops',()=>{
  const stops=[{lon:7.59,lat:47.555},{lon:7.075,lat:47.415}],{points}=parseRoute({features:[{geometry:{coordinates:Array.from({length:200},(_,i)=>[7.59-.515*i/199,47.555-.14*i/199,300])}}]});
  const led=detour(points,stops,[]);
  assert.equal(led.stops.length,3);assert.ok(led.stops.every(inside));assert.deepEqual([led.stops[0],led.stops[2]],stops);assert.ok(led.closed.length>1&&led.closed.length<=50);
  assert.equal(detour([{lon:7.44,lat:46.95,dist:0},{lon:7.45,lat:46.95,dist:760}],stops,[]),null);
});
