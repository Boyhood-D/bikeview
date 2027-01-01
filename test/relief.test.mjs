import test from 'node:test';
import assert from 'node:assert/strict';
import {relief,difficulty} from '../web/advice.js';
import {ranked,climbsOf,costingFor} from '../web/router.js';

Object.defineProperty(globalThis,'navigator',{value:{onLine:true,language:'fr'},configurable:true});
const {byEffort}=await import('../web/services.js');
const way=(length,height)=>{const points=Array.from({length:length/20+1},(_,i)=>({dist:i*20,ele:height(i*20)}));let ascent=0;for(let i=1;i<points.length;i++)ascent+=Math.max(0,points[i].ele-points[i-1].ele);return {points,distance:length,ascent};};
test('flat, rolling and steep ways are told apart, and nothing is said without heights',()=>{
  assert.deepEqual(relief(way(10000,()=>500)),{kind:'flat',perKm:0,steepest:0,climb:0});
  assert.equal(relief(way(10000,x=>500+35*Math.sin(x/800))).kind,'rolling');
  const steep=relief(way(10000,x=>500+Math.max(0,Math.min(x-4000,3000))*.1));
  assert.equal(steep.kind,'hilly');assert.equal(steep.steepest,10);assert.ok(Math.abs(steep.climb-3000)<220);
  // Going down is no effort, and a bump of a few metres is no hill.
  assert.equal(relief(way(10000,x=>900-x*.05)).kind,'flat');
  assert.ok(relief(way(4000,x=>x===2000?503:500)).steepest<4);
  // Each metre of a climb counts once, and a short steep way is not called flat.
  const ramp=relief(way(5000,x=>500+Math.max(0,Math.min(x-2000,400))*.1));assert.ok(ramp.climb>=390&&ramp.climb<650,String(ramp.climb));
  assert.ok(relief(way(200,x=>500+x*.12)).steepest>=11);
  assert.equal(relief({...way(1000,()=>0),heights:false}),null);
});
test('effort grows with the climb, falls with a motor, and has three names',()=>{
  const at=(ascent,kind,km=20)=>difficulty({distance:km*1000,ascent},{kind},{level:2},km*180).label;
  assert.equal(at(80,'e25'),'easy');assert.equal(at(900,'muscle',40),'hard');
  assert.ok(['easy','medium','hard'].indexOf(at(600,'muscle',30))>=['easy','medium','hard'].indexOf(at(600,'e25',30)));
});
test('directions follow the wanted effort, and lakes are left aside',()=>{
  const list=[5,12,22,44,90].map((up,i)=>({way:i*70,wide:1,up,water:0})).concat({way:350,wide:1,up:0,water:.6},{way:20,wide:1,up:Infinity,water:1});
  assert.equal(ranked(list,'easy')[0].up,5);assert.equal(ranked(list,'medium')[0].up,22);assert.equal(ranked(list,'hard')[0].up,44);
  // A lake comes only when nothing else is left, what was not read never.
  const order=ranked(list,'easy');assert.equal(order.at(-1).water,.6);assert.ok(order.every(({up})=>up<Infinity));
  // The same side twice costs more than a slightly steeper other side.
  assert.equal(ranked([{way:0,up:5,water:0},{way:5,up:5,water:0},{way:180,up:7,water:0}],'easy')[1].way,180);
});
test('heights are shared between the shapes they belong to',()=>{
  const line=[[0,0]];for(let n=0;n<2;n++)line.push([1000,0],[1000,1000],[0,1000],[0,500],[0,0]);
  const heights=Array.from({length:81},(_,i)=>({dist:i*100,ele:i<40?500:500+(i%2)*10}));
  const [flat,bumpy]=climbsOf([{way:0},{way:90}],line,heights);
  assert.equal(flat.up,0);assert.ok(flat.water>.9);assert.ok(bumpy.up>40);assert.equal(bumpy.water,0);
  assert.equal(climbsOf([{way:0}],line,[])[0].up,Infinity);
});
test('the loops that fit the effort come first, unknown heights last',()=>{
  const all=[{id:1,ascent:300,distance:20000},{id:2,ascent:100,distance:20000},{id:3,ascent:0,distance:20000,heights:false}],ids=effort=>byEffort(all,effort).map(({id})=>id);
  assert.deepEqual(ids('easy'),[2,1,3]);assert.deepEqual(ids('hard'),[1,2,3]);assert.deepEqual(ids('medium'),[1,2,3]);
});
test('the router is told about hills',()=>{
  const hills=effort=>costingFor({kind:'e25',type:'trekking'},{quiet:'calm',ground:'any',effort}).costing_options.bicycle.use_hills;
  assert.deepEqual(['easy','medium','hard',undefined].map(hills),[0,.5,1,.5]);
});
