// The black cat of BikeView. A yellow sun behind it keeps it visible on a dark page.
import {svg} from './dom.js';

const FUR='#23262b',SOFT='#383d45',SUN='#ffcf4d',EYE='#c9ec7a',INK='#14161a',SCARF='#e2574c',PINK='#eb9a98',WHISKER='#8d949e';
const line=(d,colour,width,props={})=>svg('path',{d,fill:'none',stroke:colour,'stroke-width':width,...props});
const shape=(d,fill,props={})=>svg('path',{d,fill,stroke:'none',...props});
const round=(cx,cy,rx,fill,ry=rx,props={})=>svg('ellipse',{cx,cy,rx,ry,fill,stroke:'none',...props});
const ears=(x,y)=>[shape(`M${x-29} ${y}l-2-31q0-5 5-3l23 15z`,FUR),shape(`M${x+29} ${y}l2-31q0-5-5-3l-23 15z`,FUR),shape(`M${x-25} ${y-10}l-1-14 12 8z`,PINK),shape(`M${x+25} ${y-10}l1-14-12 8z`,PINK)];
const muzzle=(x,y)=>[shape(`M${x-3.5} ${y+7}h7l-3.500 4z`,PINK),line(`M${x} ${y+11}q-3.500 5-7 1M${x} ${y+11}q3.500 5 7 1`,WHISKER,1.8),line(`M${x-19} ${y+8}l-15-2M${x-19} ${y+12}l-14 3M${x+19} ${y+8}l15-2M${x+19} ${y+12}l14 3`,WHISKER,1.4)];
const eye=(x,y)=>svg('g',{class:'eye'},round(x,y,7,EYE,7.5),round(x,y+.5,4,INK,6),round(x+1.6,y-2.4,1.7,'#fff'));

// Sitting. When busy, its tail swings and it blinks.
export function cat({busy=false,small=false}={}){
  return svg('svg',{class:`mascot${busy?' busy':''}${small?' small':''}`,viewBox:'0 0 160 150','aria-hidden':'true'},
    round(80,76,66,SUN),
    svg('g',{class:'tail'},line('M104 130c34 6 42-18 32-32-6-9-18-4-15 5',FUR,12)),
    shape('M80 62c-26 0-36 34-36 60 0 15 10 20 36 20s36-5 36-20c0-26-10-60-36-60z',FUR),
    line('M71 116v22M89 116v22',SOFT,2.4),round(66,139,13,FUR,7),round(94,139,13,FUR,7),
    shape('M54 78c16 9 36 9 52 0l3 9c-18 11-40 11-58 0z',SCARF),round(80,92,5.5,'#fff'),
    ...ears(80,50),round(80,54,33,FUR,27),eye(66,54),eye(94,54),...muzzle(80,54));
}
// Curled up asleep, where there is nothing yet.
export function sleeper(){
  return svg('svg',{class:'mascot',viewBox:'0 0 180 130','aria-hidden':'true'},round(92,70,58,SUN),
    shape('M34 118C22 82 52 56 96 56c42 0 66 30 54 62z',FUR),...ears(60,90),round(60,92,31,FUR,25),
    line('M43 91q5 5 11 0M66 91q5 5 11 0',EYE,2.6),...muzzle(60,92),line('M148 100c10 20-18 18-58 16',SOFT,13),
    svg('g',{class:'dream'},line('M112 32h10l-10 11h10',SCARF,3.4),line('M132 10h13l-13 14h13',SCARF,3.4)));
}
