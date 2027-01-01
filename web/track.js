// Where the rider is along the route. Position errors, crossings and two-way roads are the hard part:
// the place may only move as far as the rider did, and a jump elsewhere must be confirmed.
// The phone mostly rides in a pocket, where the browser stops: a long silence is the usual case, not a fault.
import {haversine} from './route.js';

const UNIT=111320;
// Every segment that passes near a position, with the nearest point on it.
export function near(points,position,limit){
  // Squaring can round a tie either way. Only close calls need the original gap.
  const scale=Math.cos(position.lat*Math.PI/180),found=[],slack=1+8*Number.EPSILON,within=limit*limit*slack;
  let least=Infinity,bx,by,dist,best=null;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],ax=(a.lon-position.lon)*UNIT*scale,ay=(a.lat-position.lat)*UNIT,dx=(b.lon-a.lon)*UNIT*scale,dy=(b.lat-a.lat)*UNIT;
    const part=Math.min(1,Math.max(0,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1))),x=ax+part*dx,y=ay+part*dy,square=x*x+y*y;
    if(square<=within){
      const gap=Math.hypot(x,y);
      if(gap<=limit){
        const spot={gap,dist:a.dist+part*(b.dist-a.dist)};
        found.push(spot);if(!best||gap<best.gap)best=spot;
      }
    }
    if(best||square>least*slack||x===bx&&y===by)continue;
    if(i>1&&!(square*slack<least||Math.hypot(x,y)<Math.hypot(bx,by)))continue;
    least=square;bx=x;by=y;dist=a.dist+part*(b.dist-a.dist);
  }
  if(!best&&points.length>1)best={gap:Math.hypot(bx,by),dist};
  return {found,best};
}

// A place kept on the device is checked like everything else that is read back.
export function cleanKept(kept,end=Infinity){
  const numbers='top low ridden covered from mark'.split(' '),last=kept?.last,sure=value=>typeof value==='number'&&Number.isFinite(value);
  if(!kept||!numbers.every(name=>sure(kept[name]))||!(kept.dist===null||sure(kept.dist))||last&&!(sure(last.time)&&sure(last.position?.lon)&&sure(last.position?.lat)))return null;
  if('top low from mark dist'.split(' ').some(name=>kept[name]<0||kept[name]>end+1)||kept.ridden<0||kept.ridden>2e6||kept.covered<0||last&&!(last.time<=Date.now()+6e4))return null;
  return {last:last?{time:last.time,position:{lon:last.position.lon,lat:last.position.lat}}:null,dist:kept.dist,...Object.fromEntries(numbers.map(name=>[name,kept[name]]))};
}
const NAP=30;
export function createTracker(route,{speed=5,kept=null}={}){
  const {points}=route,end=points.at(-1).dist,turns=route.turns??[];
  let last=null,dist=null,top=0,low=0,away=0,jump=null,reverse=false,leapt=false,ridden=0,covered=0,from=0,mark=0;
  if(kept)({last,dist,top,low,ridden,covered,from,mark}=kept);
  // Only ground never ridden before counts: trembling at a red light covers nothing.
  const reach=at=>{if(at>mark){covered+=at-Math.max(mark,dist-60);mark=at;}};
  function result(state,gap=0){
    const turn=dist===null?null:turns.findIndex(turn=>turn.dist>dist-12),next=turn===null||turn<0?null:turns[turn],after=next?turns[turn+1]:null;
    return {state,gap,dist,ridden,covered,from,end,turn:next,far:next?Math.max(0,next.dist-dist):null,then:after&&after.dist-next.dist<70?after:null};
  }
  function update({lon,lat,accuracy,time}){
    if(!(accuracy<=60))return result('weak');
    const position={lon,lat},moved=last?haversine(last.position,position):0,seconds=last?Math.max(0,(time-last.time)/1000):0;
    // Jitter while standing still adds nothing; no rider covers 25 metres in a second.
    const real=moved>Math.max(12,accuracy);
    const nap=seconds>NAP,possible=moved<seconds*25+Math.max(5,accuracy),plausible=real&&possible&&!leapt;
    // The way back from a jump is not ridden either.
    if(real)leapt=!possible&&!nap;
    if(!nap&&plausible)ridden+=moved;
    if(!last||real||nap)last={position,time};
    const limit=Math.max(35,Math.min(60,20+accuracy*1.5)),{found,best}=near(points,position,limit);
    if(dist===null){
      if(!found.length)return result('start',haversine(position,points[0]));
      // A loop starts where it ends: the earliest stretch wins when two are as close.
      const closest=Math.min(...found.map(({gap})=>gap)),first=found.find(({gap})=>gap<=closest+15);
      dist=top=low=from=mark=first.dist;return result('on',first.gap);
    }
    // After a silence the line says more than the straight distance: switchbacks and loops hide the way ridden.
    if(nap){
      const aim=dist+(moved<40?0:seconds*speed),there=found.filter(({dist:at})=>at>=dist-60&&at<=dist+seconds*14+60).sort((a,b)=>a.gap+Math.abs(a.dist-aim)*.01-b.gap-Math.abs(b.dist-aim)*.01)[0];
      if(there){const step=there.dist-dist;ridden+=step>15?step:real?moved:0;if(there.dist>mark){covered+=there.dist-Math.max(mark,dist);mark=there.dist;}away=0;jump=null;dist=there.dist;
        // Waiting does not turn a bike around.
        if(reverse&&dist<=low+25){low=Math.min(low,dist);return result('reverse',there.gap);}
        top=low=dist;reverse=false;return result(end-dist<30&&covered>end*.5?'end':'on',there.gap);}
      if(plausible)ridden+=moved;
      away=2;
    }
    const slack=25+accuracy,ahead=Math.min(moved*1.7,Math.max(60,seconds*25)*1.7)+slack;
    const expected=dist+(reverse?-1:1)*(real?moved:0),cost=({gap,dist:at})=>gap+Math.abs(at-expected)*.25;
    const close=found.filter(({dist:at})=>at>=dist-ahead&&at<=dist+ahead).sort((a,b)=>cost(a)-cost(b))[0];
    if(!close){
      // Elsewhere on the line: believed after four positions that advance together.
      const other=found.sort((a,b)=>a.gap-b.gap)[0];
      if(other&&jump&&Math.abs(other.dist-jump.dist)<=ahead){
        if(other.dist>jump.dist+3){jump.count++;jump.dist=other.dist;}
        if(jump.count>=4&&jump.dist-jump.first>=25){mark=Math.max(mark,other.dist);dist=top=low=other.dist;jump=null;away=0;reverse=false;return result('on',other.gap);}
      }else jump=other?{dist:other.dist,first:other.dist,count:1}:null;
      away++;return result(away>2?'away':'wait',best.gap);
    }
    jump=null;away=0;
    reach(close.dist);dist=close.dist;
    if(reverse){low=Math.min(low,dist);if(dist>low+25){reverse=false;top=dist;}}
    else{top=Math.max(top,dist);if(dist<top-50){
      // The far end of a road ridden both ways is often cut short: this is the way back, not the wrong way.
      const back=found.filter(({dist:at})=>at>top&&at-top<=top-dist+80).sort((a,b)=>a.gap-b.gap)[0];
      if(back){dist=top=back.dist;reach(dist);}else{reverse=true;low=dist;}
    }}
    if(reverse)return result('reverse',close.gap);
    return result(end-dist<30&&covered>end*.5?'end':'on',close.gap);
  }
  return {update,keep:()=>({last,dist,top,low,ridden,covered,from,mark}),next(count){return dist===null?[]:turns.filter(turn=>turn.dist>dist-12).slice(0,count);},get complete(){return dist!==null&&end-dist<60&&covered>=end*.85;},get ridden(){return ridden;},get from(){return from;},get dist(){return dist;}};
}
