// The border of Switzerland: what lies inside, how far a route goes abroad, and the line it must not cross.
import packed from './border-data.js';

const DEGREE=111320,BAND=.01;
const flatOf=lat=>Math.cos(lat*Math.PI/180);
function unpack(text){
  const ring=[];let at=0,x=0,y=0;
  const next=()=>{let value=0,shift=0,part;do{part=text.charCodeAt(at++)-63;value|=(part&31)<<shift;shift+=5;}while(part>=32);return value&1?~(value>>1):value>>1;};
  while(at<text.length){x+=next();y+=next();ring.push([x/1e5,y/1e5]);}
  return ring;
}
// Distance in metres from a point to a segment.
function gapTo(lon,lat,[x1,y1],[x2,y2]){
  const flat=flatOf(lat)*DEGREE,ax=(x1-lon)*flat,ay=(y1-lat)*DEGREE,dx=(x2-x1)*flat,dy=(y2-y1)*DEGREE,size=dx*dx+dy*dy;
  const part=size?Math.min(1,Math.max(0,-(ax*dx+ay*dy)/size)):0;
  return Math.hypot(ax+part*dx,ay+part*dy);
}
export function simplify(line,metres){
  if(line.length<3)return [...line];
  const keep=new Set([0,line.length-1]),stack=[[0,line.length-1]];
  while(stack.length){
    const [from,to]=stack.pop();let worst=metres,at=0;
    for(let i=from+1;i<to;i++){const gap=gapTo(...line[i],line[from],line[to]);if(gap>worst){worst=gap;at=i;}}
    if(at){keep.add(at);stack.push([from,at],[at,to]);}
  }
  return line.filter((_,i)=>keep.has(i));
}
// Read at the first question only: the page opens without waiting for it.
let drawn=null;
const border=()=>drawn??=draw();
function draw(){
  const rings=packed.map(unpack),bands=new Map();
  for(const ring of rings)for(let i=1;i<ring.length;i++){
    const edge=[ring[i-1],ring[i]],[low,high]=[edge[0][1],edge[1][1]].sort((a,b)=>a-b);
    for(let band=Math.floor(low/BAND);band<=Math.floor(high/BAND);band++){const list=bands.get(band);if(list)list.push(edge);else bands.set(band,[edge]);}
  }
  return {rings,bands};
}
export function inside({lon,lat}){
  let odd=false;
  for(const [[x1,y1],[x2,y2]] of border().bands.get(Math.floor(lat/BAND))??[])if(y1>lat!==y2>lat&&lon<(x2-x1)*(lat-y1)/(y2-y1)+x1)odd=!odd;
  return odd;
}
// Closer to the border than this many metres? As many rows as the distance needs.
export function nearBorder({lon,lat},metres){
  const {bands}=border(),row=Math.floor(lat/BAND),far=Math.ceil(metres/(BAND*DEGREE));
  for(let band=row-far;band<=row+far;band++)for(const [a,b] of bands.get(band)??[])if(gapTo(lon,lat,a,b)<metres)return true;
  return false;
}
// Steps of 5 metres: no excursion worth the name fits between two of them.
// A road can run on the border itself, and maps differ by some metres: that is not abroad.
const MARGIN=40;
const isAbroad=point=>!inside(point)&&!nearBorder(point,MARGIN);
export function goesAbroad(points){
  const sizeOf=(a,b)=>Math.hypot((b.lon-a.lon)*flatOf(b.lat),b.lat-a.lat)*DEGREE;
  // Wider steps only on tracks no one rides in a day, so that a strange file never freezes the page.
  const step=Math.max(5,points.reduce((sum,point,i)=>i?sum+sizeOf(points[i-1],point):0,0)/80000);
  return points.some((point,i)=>{
    if(isAbroad(point))return true;
    const last=points[i-1];if(!last)return false;
    const parts=Math.ceil(sizeOf(last,point)/step);
    for(let n=1;n<parts;n++)if(isAbroad({lon:last.lon+(point.lon-last.lon)*n/parts,lat:last.lat+(point.lat-last.lat)*n/parts}))return true;
    return false;
  });
}
// The pieces of border around these points, as light as the service needs them.
export function fence(points,{around=4000,most=260}={}){
  let [west,south,east,north]=[180,90,-180,-90];
  for(const {lon,lat} of points){west=Math.min(west,lon);east=Math.max(east,lon);south=Math.min(south,lat);north=Math.max(north,lat);}
  const up=around/DEGREE,side=up/flatOf(south);west-=side;east+=side;south-=up;north+=up;
  const lines=[];
  for(const ring of border().rings){
    let line=null;
    for(let i=1;i<ring.length;i++){
      const [a,b]=[ring[i-1],ring[i]],out=Math.max(a[0],b[0])<west||Math.min(a[0],b[0])>east||Math.max(a[1],b[1])<south||Math.min(a[1],b[1])>north;
      if(out){line=null;continue;}
      if(!line)lines.push(line=[a]);
      line.push(b);
    }
  }
  let light=lines;
  for(const metres of [0,10,15,25,40,70,120,200,350,600,1000]){light=lines.map(line=>simplify(line,metres));if(light.reduce((sum,{length})=>sum+length,0)<=most)break;}
  return light;
}
// Places of a loop that left the country, kept where they are well inside, to lead it back.
export function anchors(points,count=6){
  const good=points.filter(point=>inside(point)&&!nearBorder(point,200)),picked=[];
  for(let i=1;i<=count;i++){const point=good[Math.round(i*(good.length-1)/(count+1))];if(point&&!picked.includes(point))picked.push(point);}
  return picked;
}
