import test from 'node:test';
import assert from 'node:assert/strict';
import {createTracker,near} from '../web/track.js';

const M=1/111320,lon=metres=>7.5+metres*M/Math.cos(47*Math.PI/180),lat=metres=>47+metres*M;
function line(corners,turns=[]){
  const points=[];let dist=0;
  corners.forEach(([x,y],i)=>{
    if(!i){points.push({lon:lon(x),lat:lat(y),ele:400,dist});return;}
    const [px,py]=corners[i-1],size=Math.hypot(x-px,y-py),n=Math.ceil(size/10);
    for(let k=1;k<=n;k++)points.push({lon:lon(px+(x-px)*k/n),lat:lat(py+(y-py)*k/n),ele:400,dist:dist+size*k/n});
    dist+=size;
  });
  return {points,turns};
}
const walker=route=>{const tracker=createTracker(route);let time=0;return (x,y,accuracy=8,seconds=2)=>tracker.update({lon:lon(x),lat:lat(y),accuracy,time:time+=seconds*1000});};

test('projection agrees exactly with checking every segment',()=>{
  let seed=17;
  const random=()=>((seed=seed*16807%2147483647)/2147483647-.5)*500;
  for(let n=0;n<100;n++){
    const points=Array.from({length:30},(_,i)=>({lon:lon(random()),lat:lat(random()),dist:i*100}));
    points[4]=points[3];
    const p={lon:lon(random()),lat:lat(random())},scale=Math.cos(p.lat*Math.PI/180);
    const spots=points.slice(1).map((b,i)=>{
      const a=points[i],x=(a.lon-p.lon)*111320*scale,y=(a.lat-p.lat)*111320,dx=(b.lon-a.lon)*111320*scale,dy=(b.lat-a.lat)*111320;
      const t=Math.min(1,Math.max(0,-(x*dx+y*dy)/(dx*dx+dy*dy||1)));
      return {gap:Math.hypot(x+t*dx,y+t*dy),dist:a.dist+t*(b.dist-a.dist)};
    });
    const best=spots.reduce((a,b)=>b.gap<a.gap?b:a);
    for(const limit of [0,35,best.gap])assert.deepEqual(near(points,p,limit),{found:spots.filter(s=>s.gap<=limit),best});
  }
});
test('off the route after a silence, only plausible movement counts',()=>{
  const go=walker(line([[0,0],[500,0]]));
  go(0,0);
  assert.equal(go(0,2000,8,31).ridden,0);
  assert.equal(go(0,2005,8,31).ridden,0);
  assert.ok(Math.abs(go(0,2105,8,31).ridden-100)<1);
});

test('a position error does not jump to the way back beside it',()=>{
  const go=walker(line([[0,0],[500,0],[500,20],[0,20]]));
  for(let x=0;x<=90;x+=10)go(x,0);
  const found=go(100,12);
  assert.ok(Math.abs(found.dist-100)<15,String(found.dist));
});
test('a loop that crosses itself is followed in order',()=>{
  const go=walker(line([[0,0],[400,0],[400,200],[200,200],[200,-200]]));
  for(let x=0;x<=400;x+=10){const {dist,state}=go(x,0);assert.ok(Math.abs(dist-x)<20);assert.equal(state,'on');}
});
test('there and back on the same road, start and end together',()=>{
  const go=walker(line([[0,0],[600,0],[0,0]]));let found;
  assert.ok(go(0,0).dist<10);
  for(let x=10;x<=600;x+=10)found=go(x,0);
  assert.ok(Math.abs(found.dist-600)<15);
  for(let x=590;x>=0;x-=10)found=go(x,0);
  assert.equal(found.state,'end');
});
test('a turn stays announced until it is passed',()=>{
  const go=walker(line([[0,0],[100,0],[100,-180],[300,-180]],[{dist:100,icon:'right',text:'Tournez à droite'},{dist:280,icon:'left',text:'Tournez à gauche'}]));
  let found;for(let x=0;x<=90;x+=10)found=go(x,0);
  assert.equal(go(93,0).turn.dist,100);assert.equal(go(100,0).turn.dist,100);
  for(let y=-10;y>=-40;y-=10)found=go(100,y);
  assert.equal(found.turn.dist,280);
});
test('leaving the line, riding the wrong way and weak positions are told apart',()=>{
  const go=walker(line([[0,0],[2000,0]]));let found;
  for(let x=0;x<=500;x+=10)go(x,0);
  for(let y=40;y<=160;y+=20)found=go(500,y);
  assert.equal(found.state,'away');assert.ok(Math.abs(found.gap-160)<5);
  for(let y=140;y>=0;y-=20)found=go(500,y);
  assert.equal(found.state,'on');
  for(let x=490;x>=400;x-=10)found=go(x,0);
  assert.equal(found.state,'reverse');
  for(let x=410;x<=450;x+=10)found=go(x,0);
  assert.equal(found.state,'on');
  assert.equal(go(460,0,120).state,'weak');
});
test('a shortcut is accepted once it is confirmed',()=>{
  const go=walker(line([[0,0],[300,0],[300,600],[700,600],[700,0],[1500,0]]));let found;
  for(let x=0;x<=900;x+=10)found=go(x,0);
  assert.equal(found.state,'on');assert.ok(Math.abs(found.dist-2100)<30,String(found.dist));
});
test('a silent tunnel is caught up',()=>{
  const go=walker(line([[0,0],[3000,0]]));
  for(let x=0;x<=300;x+=10)go(x,0);
  const found=go(900,0,10,90);
  assert.equal(found.state,'on');assert.ok(Math.abs(found.dist-900)<15);
});

test('out of the pocket: a loop ridden in silence is found again further on',()=>{
  const go=walker(line([[0,0],[2000,0],[2000,2000],[0,2000],[0,0]]));
  for(let x=0;x<=300;x+=10)go(x,0);
  const found=go(0,1000,15,1200);
  assert.equal(found.state,'on');assert.ok(Math.abs(found.dist-7000)<30,String(found.dist));assert.ok(Math.abs(found.ridden-7000)<100);
});
test('out of the pocket on a road ridden both ways: the likely direction wins',()=>{
  for(const [seconds,place] of [[540,3000],[1740,9000]]){
    const go=walker(line([[0,0],[6000,0],[0,0]]));
    for(let x=0;x<=300;x+=10)go(x,0);
    assert.ok(Math.abs(go(3000,0,10,seconds).dist-place)<30,String(seconds));
  }
});
test('a break in a café is not a ride, and a closed page starts again where it was',()=>{
  const route=line([[0,0],[3000,0]]),go=walker(route);
  for(let x=0;x<=1000;x+=10)go(x,0);
  const found=go(1003,4,12,2400);assert.ok(Math.abs(found.dist-1003)<20);assert.ok(found.ridden<1030);
  const first=createTracker(route);first.update({lon:lon(500),lat:lat(0),accuracy:8,time:0});
  const second=createTracker(route,{kept:structuredClone(first.keep())});
  assert.ok(Math.abs(second.update({lon:lon(1500),lat:lat(0),accuracy:8,time:200000}).dist-1500)<20);
});

test('trembling at a red light rides nothing and completes nothing',()=>{
  const route=line([[0,0],[1000,0]]),tracker=createTracker(route);let time=0;const go=x=>tracker.update({lon:lon(x),lat:lat(0),accuracy:8,time:time+=2000});
  for(let i=0;i<300;i++)go(400+(i%2?4:-4));
  for(let x=410;x<=1000;x+=10)go(x);
  assert.ok(tracker.ridden<640,String(tracker.ridden));assert.equal(tracker.complete,false);
});
test('a turnaround cut short is not the wrong way',()=>{
  const go=walker(line([[0,0],[600,0],[0,0]]));let found;
  for(let x=0;x<=590;x+=10)found=go(x,0);
  for(let x=580;x>=300;x-=10)found=go(x,0);
  assert.equal(found.state,'on');assert.ok(Math.abs(found.dist-900)<30,String(found.dist));
});
test('trembling elsewhere on the line does not confirm a jump',()=>{
  const go=walker(line([[0,0],[2000,0]]));let found;
  for(let x=0;x<=400;x+=10)go(x,0);
  for(let i=0;i<12;i++)found=go(700+(i%2)*5,0);
  assert.ok(found.dist<450);
});

test('waiting after riding the wrong way does not turn the bike around',()=>{
  const go=walker(line([[0,0],[2000,0]]));
  for(let x=0;x<=500;x+=10)go(x,0);
  for(let x=490;x>=430;x-=10)go(x,0);
  assert.equal(go(430,0,8,41).state,'reverse');
  assert.equal(go(700,0,8,120).state,'on');
});
test('a kept place outside the line is refused',async()=>{
  const {cleanKept}=await import('../web/track.js'),good={last:null,dist:50,top:50,low:50,ridden:60,covered:50,from:0,mark:50};
  assert.ok(cleanKept(good,1000));
  for(const bad of [{dist:9e4},{top:-5},{ridden:-1},{last:{time:Date.now()+1e7,position:{lon:7,lat:47}}}])assert.equal(cleanKept({...good,...bad},1000),null);
});
test('a jump of the GPS and its way back add no distance',()=>{
  const go=walker(line([[0,0],[2000,0]]));
  go(0,0);go(200,0,8,1);assert.equal(go(0,0,8,8).ridden,0);
  assert.ok(Math.abs(go(50,0,8,8).ridden-50)<1);
});
