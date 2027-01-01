// The cat shows each exercise. A pose only says where the joints that matter are; knees and elbows are worked out from there.
// The movement is played by the browser from a few poses, without any script running.
import {svg} from './dom.js';
import {bicycle} from './art.js';
import {calm} from './motion.js';

const THIGH=18,ARM=11.5,FUR='#23262b',FAR='#59616c',SCARF='#e2574c',FLOOR='#b98a1c';
// s shoulder, h hip, a b feet, c d hands, k how much the back is rounded, t head: shift and turn.
const stand={s:[60,32],h:[60,54],a:[63,90],b:[57,90],c:[63,53],d:[57,53]},wide={...stand,a:[68,90],b:[52,90],c:[73,51],d:[47,51]};
const all4={s:[64,69],h:[42,71],a:[24,89],b:[22,89],c:[64,90],d:[62,90]},lie={s:[41,85],h:[63,86],a:[87,89],b:[84,89],c:[64,88.5],d:[62,88.5]};
const walk={...stand,a:[65,76],b:[59,90],c:[52,50],d:[72,48]},walk2={...stand,a:[61,90],b:[65,76],c:[72,48],d:[52,50]};
const ring=(x,y,r)=>[0,1,2,3].map(i=>[x+r*Math.cos(i*Math.PI/2),y+r*Math.sin(i*Math.PI/2)]);
const FIGURES={
  march:{poses:[walk,stand,walk2,stand],loop:true,time:2,still:0},
  squat:{poses:[{...stand,c:[78,42],d:[77,44]},{...stand,s:[62,51],h:[49,69],c:[83,50],d:[82,52]}]},
  wide:{front:true,poses:[{...wide,a:[80,90],b:[40,90],h:[60,59],s:[60,37],c:[63,48],d:[57,48]},{...wide,a:[80,90],b:[40,90],h:[60,70],s:[60,48],c:[63,59],d:[57,59]}]},
  sit:{props:['M38 90V46M38 72H58M58 72V90'],poses:[{...stand,s:[54,47],h:[50,68],a:[69,90],b:[66,90],c:[66,62],d:[64,64]},{...stand,s:[66,32],h:[65,54],a:[69,90],b:[66,90],c:[69,53],d:[63,53]}],time:3.2},
  split:{poses:[{...stand,s:[60,37],h:[60,59],a:[78,90],b:[40,85],c:[67,56],d:[56,57]},{...stand,s:[60,47],h:[60,69],a:[78,90],b:[40,85],c:[67,66],d:[56,67]}]},
  calves:{props:['M88 14V90'],poses:[{...stand,s:[66,32],h:[66,54],a:[68,90],b:[64,90],c:[87,40],d:[87,44]},{...stand,s:[66,25],h:[66,47],a:[68,83],b:[64,83],c:[87,36],d:[87,40]}]},
  lift:{front:true,props:['M34 90V50M34 52H44M44 52V90'],poses:[{...wide,c:[73,51],d:[41,50]},{...wide,a:[87,81.5],c:[73,51],d:[41,50]}]},
  kick:{props:['M86 90V50M86 66H102M102 66V90'],poses:[{...stand,s:[64,33],h:[61,54],a:[63,90],b:[59,90],c:[85,48],d:[85,51]},{...stand,s:[67,34],h:[61,54],a:[63,90],b:[36.5,80.5],c:[85,48],d:[85,51]}]},
  push:{props:['M94 14V90'],poses:[{s:[70,36],h:[61,56.500],a:[47,90],b:[44,90],c:[93,41],d:[93,44]},{s:[81,43],h:[68,61],a:[47,90],b:[44,90],c:[93,45],d:[93,48]}]},
  dip:{props:['M30 90V44M30 68H48M48 68V90'],poses:[{s:[52,46],h:[56,67],a:[84,90],b:[81,90],c:[48,67],d:[46,67]},{s:[53,55],h:[57,77],a:[84,90],b:[81,90],c:[48,67],d:[46,67]}]},
  punch:{props:['M38 90V46M38 72H58M58 72V90'],loop:true,poses:[{s:[52,46],h:[50,68],a:[69,90],b:[66,90],c:[75,46],d:[60,54]},{s:[52,46],h:[50,68],a:[69,90],b:[66,90],c:[60,52],d:[60,54]},{s:[52,46],h:[50,68],a:[69,90],b:[66,90],c:[60,52],d:[75,48]},{s:[52,46],h:[50,68],a:[69,90],b:[66,90],c:[60,52],d:[60,54]}],time:2.4},
  side:{front:true,poses:[{...wide,s:[50,33],h:[50,55],a:[56,90],b:[44,90],c:[63,52],d:[37,52]},{...wide,s:[60,35],h:[60,57],a:[78,90],b:[42,90]},{...wide,s:[70,33],h:[70,55],a:[76,90],b:[64,90],c:[83,52],d:[57,52]}],time:3.2},
  one:{props:['M90 14V90'],poses:[{...stand,c:[80,44],d:[52,52]},{...stand,a:[67,73],c:[80,44],d:[48,48]},{...stand,a:[67,73],c:[80,44],d:[48,48]}],time:4},
  line:{poses:[{...stand,a:[66,90],b:[53,90],c:[76,46],d:[44,46]},{...stand,a:[63,90],b:[62,80],c:[78,43],d:[42,43]},{...stand,a:[58,90],b:[71,90],c:[76,46],d:[44,46]}],time:3.2},
  ankle:{props:['M92 14V90'],poses:[{s:[66,34],h:[60,55.500],a:[71,90],b:[48,90],c:[88,42],d:[88,45]},{s:[73,38],h:[66,59],a:[71,90],b:[48,90],c:[91,45],d:[91,48]}]},
  arms:{front:true,loop:true,poses:ring(0,0,5).map(([x,y])=>({...wide,c:[81+x,33+y],d:[39-x,33+y]})),time:1.8},
  hips:{front:true,loop:true,poses:ring(60,0,4).map(([x,y])=>({...wide,h:[x,55+y/4],a:[72,90],b:[48,90],c:[x+10,52],d:[x-10,52]})),time:3},
  turn:{front:true,poses:[{...wide,c:[50,40],d:[42,38],t:[-4,0]},{...wide,c:[78,38],d:[70,40],t:[4,0]}],time:3.4},
  bridge:{tilt:-90,poses:[lie,{...lie,h:[60,73]}],time:3},
  heel:{tilt:-90,loop:true,poses:[lie,{...lie,a:[98,89]},lie,{...lie,b:[98,89]}],time:5},
  balance:{loop:true,poses:[all4,{...all4,c:[86.5,60]},all4,{...all4,d:[86.5,61]}],knees:true,time:5},
  back:{poses:[all4,{...all4,k:11,s:[62,72],h:[43,73],t:[1,8]}],knees:true,time:4},
  plank:{poses:[{s:[78,71],h:[57,75],a:[20,84],b:[18,84],c:[89,90],d:[87,90]},{s:[78,72],h:[57,77],a:[20,84],b:[18,84],c:[89,90],d:[87,90]}],time:4},
  knees:{poses:[{s:[78,70],h:[57,75],a:[27,84],b:[25,84],c:[89,90],d:[87,90]},{s:[78,71],h:[57,77],a:[27,84],b:[25,84],c:[89,90],d:[87,90]}],time:4},
  lean:{poses:[{s:[74,70],h:[54,84],a:[20,89],b:[18,90],c:[75,47],d:[84,90]},{s:[74,68],h:[54,76],a:[20,88],b:[18,90],c:[76,45],d:[84,90]},{s:[74,68],h:[54,76],a:[20,88],b:[18,90],c:[76,45],d:[84,90]}],time:5},
  bug:{tilt:-90,loop:true,poses:[{...lie,a:[81,68],b:[79,69],c:[44,62],d:[42,62]},{...lie,a:[98,83],b:[79,69],c:[44,62],d:[20,79]},{...lie,a:[81,68],b:[79,69],c:[44,62],d:[42,62]},{...lie,a:[81,68],b:[98,83],c:[20,79],d:[42,62]}],time:6},
  dog:{loop:true,knees:true,poses:[{s:[74,69],h:[53,71],a:[34,89],b:[32,89],c:[74,90],d:[72,90]},{s:[74,69],h:[53,71],a:[19,62],b:[32,89],c:[74,90],d:[96,60]},{s:[74,69],h:[53,71],a:[34,89],b:[32,89],c:[74,90],d:[72,90]},{s:[74,69],h:[53,71],a:[34,89],b:[19,62],c:[96,60],d:[72,90]}],time:6},
  crunch:{tilt:-70,poses:[{...lie,c:[52,70],d:[50,70]},{...lie,s:[46,74],c:[66,69],d:[64,69],k:4}],time:3.4},
  climb:{loop:true,poses:[{s:[78,68],h:[57,74],a:[22,84],b:[19,84],c:[80,90],d:[78,90]},{s:[78,68],h:[57,74],a:[59,84],b:[19,84],c:[80,90],d:[78,90]},{s:[78,68],h:[57,74],a:[22,84],b:[19,84],c:[80,90],d:[78,90]},{s:[78,68],h:[57,74],a:[22,84],b:[59,84],c:[80,90],d:[78,90]}],time:4},
  floor:{poses:[{s:[78,68],h:[57,74],a:[22,84],b:[19,84],c:[80,90],d:[78,90]},{s:[80,79],h:[58,81],a:[22,84],b:[19,84],c:[80,90],d:[78,90]}],time:3.2},
  calf:{props:['M94 14V90'],poses:[{s:[66,36],h:[57,56],a:[72,90],b:[41,90],c:[87,44],d:[87,47]},{s:[73,40],h:[60,58],a:[72,90],b:[41,90],c:[93,46],d:[93,49]}],time:5},
  thigh:{props:['M86 14V90'],poses:[{...stand,b:[45,73],c:[81,42],d:[48,51]},{...stand,b:[49,54],c:[81,42],d:[48,51]}],time:5},
  chest:{front:true,poses:[{...wide,c:[76,50],d:[44,50]},{...wide,c:[83,35],d:[37,35],t:[0,-1]}],time:5},
  bend:{front:true,loop:true,poses:[wide,{...wide,s:[68,34],c:[78,60],d:[56,54],t:[3,2,16]},wide,{...wide,s:[52,34],c:[64,54],d:[42,60],t:[-3,2,-16]}],time:6},
  neck:{front:true,loop:true,poses:[wide,{...wide,t:[5,0]},{...wide,t:[5,0]},wide,{...wide,t:[-5,0]},{...wide,t:[-5,0]}],time:8},
  tilt:{front:true,loop:true,poses:[wide,{...wide,t:[5,3,24]},{...wide,t:[5,3,24]},wide,{...wide,t:[-5,3,-24]},{...wide,t:[-5,3,-24]}],time:8},
  round:{poses:[{...stand,c:[80,42],d:[79,44]},{...stand,s:[62,35],k:8,c:[85,40],d:[84,42],t:[4,5]}],time:5},
};
export const drawn=key=>key==='spin'||Object.hasOwn(FIGURES,key);

// The joint between two ends, on the side it bends to.
export function joint([x,y],[to,down],length,side){
  const dx=to-x,dy=down-y,far=Math.hypot(dx,dy)||1,high=Math.sqrt(Math.max(0,length*length-far*far/4))*side;
  return [x+dx/2+dy/far*high,y+dy/2-dx/far*high];
}
const at=list=>list.map(value=>Math.round(value*10)/10).join(' ');
function parts(pose,{front,knees}){
  const wide=front?5:0,hip=front?3.5:0,shift=([x,y],by)=>[x+by,y],{s,h,a,b,c,d,k=0,t=[0,0]}=pose;
  const limb=(from,to,length,side)=>`M${at(from)}L${at(joint(from,to,length,side))}L${at(to)}`;
  // A foot flat on the floor stays there when the heel comes up.
  const foot=([x,y],out)=>knees?`L${at([x-5,y])}`:`L${at([x+(front?out*5:7),y>80&&y<90?Math.min(90,y+7):y])}`;
  const along=Math.hypot(h[0]-s[0],h[1]-s[1])||1,middle=[(s[0]+h[0])/2-(h[1]-s[1])/along*k*2,(s[1]+h[1])/2+(h[0]-s[0])/along*-k*2*-1];
  const away=[(s[0]-h[0])/along,(s[1]-h[1])/along];
  return {
    near:limb(shift(h,hip),a,THIGH,1)+foot(a,1),far:limb(shift(h,-hip),b,THIGH,front?-1:1)+foot(b,-1),
    hand:limb(shift(s,wide),c,ARM,front?1:-1),other:limb(shift(s,-wide),d,ARM,-1),
    body:`M${at(s)}Q${at(middle)} ${at(h)}`,scarf:at([s[0]+away[0]*2,s[1]+away[1]*2]),
    head:at([s[0]+(knees?11:away[0]*13)+t[0],s[1]+(knees?-5:away[1]*13)+t[1]]),turn:String(t[2]??0),
  };
}
const mix=(one,two,share)=>Object.fromEntries([...new Set([...Object.keys(one),...Object.keys(two)])].map(key=>{const a=one[key]??(key==='k'?0:[0,0,0]),b=two[key]??(key==='k'?0:[0,0,0]);return [key,Array.isArray(a)?Array.from({length:Math.max(a.length,b.length)},(_,i)=>(a[i]??0)+((b[i]??0)-(a[i]??0))*share):a+(b-a)*share];}));
// Every frame of one round, closed so that it starts again without a jump.
export function frames(key,steps=4){
  const one=FIGURES[key],stops=one.loop?[...one.poses,one.poses[0]]:[...one.poses,...one.poses.slice(0,-1).reverse()],list=[];
  for(let i=0;i<stops.length-1;i++)for(let step=0;step<steps;step++){const share=step/steps;list.push(parts(mix(stops[i],stops[i+1],(1-Math.cos(Math.PI*share))/2),one));}
  return [...list,parts(mix(stops[0],stops[0],0),one)];
}

function cat(one,list,at){
  const moving=list.length>1,now=list[at]??list[0],time={dur:(one.time??2.6)+'s',repeatCount:'indefinite'};
  const move=(name,props)=>moving&&list.some(frame=>frame[name]!==now[name])?[svg(props.type?'animateTransform':'animate',{...props,values:list.map(frame=>frame[name]).join(';'),...time})]:[];
  const line=(name,colour,width)=>svg('path',{d:now[name],stroke:colour,'stroke-width':width},...move(name,{attributeName:'d'}));
  const face=one.front?[svg('circle',{cx:-3,cy:-.5,r:1.5,fill:'#c9ec7a',stroke:'none'}),svg('circle',{cx:3,cy:-.5,r:1.5,fill:'#c9ec7a',stroke:'none'})]:[svg('circle',{cx:4.5,cy:-.5,r:1.5,fill:'#c9ec7a',stroke:'none'})];
  return svg('g',{'stroke-width':6.5},
    line('far',FAR,6.5),line('other',FAR,5.5),line('body',FUR,13),line('near',FUR,6.5),
    svg('g',{transform:`translate(${now.head})`},...move('head',{attributeName:'transform',type:'translate'}),
      svg('g',{transform:`rotate(${now.turn})`},...move('turn',{attributeName:'transform',type:'rotate'}),
        svg('g',{transform:`rotate(${one.tilt??0})`},svg('path',{d:'M-8.500-2-7.500-12.500-1.500-7.500h3L7.500-12.500 8.500-2z',fill:FUR,stroke:FUR,'stroke-width':1.500}),svg('ellipse',{cx:0,cy:0,rx:9.500,ry:8.500,fill:FUR,stroke:'none'}),...face))),
    svg('g',{transform:`translate(${now.scarf})`},...move('scarf',{attributeName:'transform',type:'translate'}),svg('circle',{r:4.500,fill:SCARF,stroke:'none'})),
    line('hand',FUR,5.5));
}
// small: one still pose, for a list. When nothing should move, the two ends of the movement are shown together.
export function figure(key,{small=false}={}){
  const holder=document.createElement('span');holder.className='figure-box'+(small?' small':'');holder.setAttribute('aria-hidden','true');
  if(!Object.hasOwn(FIGURES,key)){holder.append(bicycle());if(!small)holder.classList.add('spin');return holder;}
  const one=FIGURES[key],still=small||calm(),list=frames(key),end=one.still??(one.loop?4:4*(one.poses.length-1));
  const picture=svg('svg',{viewBox:'14 -2 92 98'},svg('path',{d:'M18 93.500H102',stroke:FLOOR,'stroke-width':2}),...(one.props??[]).map(d=>svg('path',{d,stroke:FLOOR,'stroke-width':4})));
  if(still&&!small){const ghost=cat(one,[list[0]],0);ghost.setAttribute('opacity','.22');picture.append(ghost);}
  picture.append(still?cat(one,[list[end]],0):cat(one,list,0));
  holder.append(picture);return holder;
}
