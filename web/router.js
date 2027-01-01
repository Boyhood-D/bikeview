// Valhalla, the open router that openstreetmap.org uses too, on the server of FOSSGIS. Its answer is turned into the form
// BikeView already reads: points with heights, turns, and a table of the ways under each stretch.
import {inside,nearBorder} from './border.js';
import {haversine,bearing} from './route.js';

export const VALHALLA='https://valhalla1.openstreetmap.de/';
const EVERY=30;

// What the rider asked for, in the words of the service.
export function costingFor(bike,{quiet,ground,effort}){
  const hills={easy:0,hard:1}[effort]??.5,ways={direct:.6,calm:.2,away:0}[quiet]??.2;
  // A 45 km/h e-bike follows the rules of mopeds: no footpaths, no ways closed to them.
  if(bike.kind==='e45')return {costing:'motor_scooter',costing_options:{motor_scooter:{top_speed:45,use_primary:ways/2,use_hills:hills,use_ferry:0,country_crossing_penalty:43200}}};
  const rough=ground==='natural',type=rough?(bike.type==='mtb'?'Mountain':'Cross'):{road:'Road',mtb:'Mountain',gravel:'Cross'}[bike.type]??'Hybrid';
  return {costing:'bicycle',costing_options:{bicycle:{bicycle_type:type,use_roads:ways,use_hills:bike.kind==='muscle'&&hills===.5?.25:hills,use_ferry:0,avoid_bad_surfaces:ground==='paved'?.9:rough?0:.3,country_crossing_penalty:43200}}};
}
export const question=(stops,costing,closed=[],others=0)=>({...others&&{alternates:others},...closed.length&&{exclude_locations:closed},locations:stops.map(({lon,lat},i)=>({lon:+lon.toFixed(5),lat:+lat.toFixed(5),type:i&&i<stops.length-1?'via':'break',...stops[i].about&&{radius:stops[i].about},minimum_reachability:50})),
  ...costing,elevation_interval:EVERY,directions_type:'maneuvers'});

// The compact line of the service: six decimals, latitude first.
export function decode(text){
  const points=[];let at=0,lat=0,lon=0;
  const next=()=>{let value=0,shift=0,byte;do{byte=text.charCodeAt(at++)-63;if(!(byte>=0)||shift>30)throw Error('Unreadable line');value|=(byte&31)<<shift;shift+=5;}while(byte>=32);return value&1?~(value>>1):value>>1;};
  while(at<text.length){lat+=next();lon+=next();points.push([lon/1e6,lat/1e6]);if(points.length>60000)throw Error('Too long');}
  return points;
}
// Sharp turns that the service names keep their name, whatever the last metres of the road say.
const LEAST={9:22,10:45,11:121,12:160,13:-160,14:-121,15:-45,16:-22};
function hintOf({type,roundabout_exit_count:exit,bearing_before:before,bearing_after:after},index){
  if(type===26)return [index,0,Number(exit)||1,0,45];
  const least=LEAST[type];if(!least)return null;
  const turn=Number.isFinite(before)&&Number.isFinite(after)?(after-before+540)%360-180:0,sure=Math.sign(turn)===Math.sign(least)?Math.abs(turn):0;
  return [index,0,0,0,Math.sign(least)*Math.round(Math.max(Math.abs(least),sure))];
}
const SURFACE={paved_smooth:'asphalt',paved:'paved',paved_rough:'sett',compacted:'compacted',gravel:'gravel',dirt:'dirt',path:'ground',impassable:'rock'};
const USE={cycleway:'cycleway',track:'track',path:'path',mountain_bike:'path',footway:'footway',sidewalk:'footway',pedestrian:'pedestrian',steps:'steps',bridleway:'bridleway',living_street:'living_street'};
const CLASS={motorway:'trunk',trunk:'trunk',primary:'primary',secondary:'secondary',tertiary:'tertiary',unclassified:'unclassified',residential:'residential',service_other:'service'};
export const tagsOf=edge=>[/ferry/.test(edge.use)?'route=ferry':'highway='+(USE[edge.use]??CLASS[edge.road_class]??'road'),SURFACE[edge.surface]&&'surface='+SURFACE[edge.surface],{dedicated:'cycleway=lane',separated:'cycleway=track'}[edge.cycle_lane],edge.bicycle_network>0&&'route_bicycle_ncn=yes'].filter(Boolean).join(' ');
export const wayQuestion=(coords,costing)=>({shape:coords.map(([lon,lat])=>({lon,lat})),shape_match:'walk_or_snap',...costing,
  filters:{action:'include',attributes:['edge.length','edge.surface','edge.use','edge.road_class','edge.cycle_lane','edge.bicycle_network','edge.end_shape_index']}});

// One feature, as BRouter would have sent it. The ways come later, in a second answer.
export function featureOf(answer){
  const legs=answer?.trip?.legs;if(!Array.isArray(legs)||!legs.length)throw Error('No route');
  const coordinates=[],voicehints=[];let length=0;
  for(const leg of legs){
    const line=decode(String(leg.shape)),first=coordinates.length?coordinates.length-1:0,heights=Array.isArray(leg.elevation)?leg.elevation:[],along=[0];
    for(let i=1;i<line.length;i++)along.push(along[i-1]+haversine({lon:line[i-1][0],lat:line[i-1][1]},{lon:line[i][0],lat:line[i][1]}));
    const size=Number(leg.summary?.length)*1000||along.at(-1),step=Number(leg.elevation_interval)||EVERY,scale=size/(along.at(-1)||1);
    line.forEach((point,i)=>{
      if(coordinates.length&&i===0)return;
      const spot=along[i]*scale/step,low=Math.min(heights.length-1,Math.floor(spot)),a=heights[low],b=heights[Math.min(heights.length-1,low+1)];
      coordinates.push(Number.isFinite(a)&&Number.isFinite(b)?[...point,a+(b-a)*Math.min(1,spot-low)]:point);
    });
    for(const move of leg.maneuvers??[]){const hint=hintOf(move,first+Number(move.begin_shape_index));if(hint)voicehints.push(hint);}
    length+=size;
  }
  return {features:[{geometry:{coordinates},properties:{'track-length':length,voicehints}}]};
}
export function withWays(data,answer){
  const edges=answer?.edges;if(!Array.isArray(edges)||!edges.length)return data;
  const feature=data.features[0];
  return {features:[{...feature,properties:{...feature.properties,messages:[['Distance','WayTags'],...edges.map(edge=>[Math.round(Number(edge.length)*1e4)/10,tagsOf(edge)])]}}]};
}

// Where a loop may go: points on a circle, or on a narrower one where the country is narrow, all of them well in Switzerland.
export function around(start,length,way,wide){
  const flat=Math.cos(start.lat*Math.PI/180)*111195,angle=way*Math.PI/180,radius=length/(Math.PI*(3*(1+wide)-Math.sqrt((3+wide)*(1+3*wide))));
  return [.25,.42,.58,.75].map(part=>{const a=part*2*Math.PI,ahead=radius*(1-Math.cos(a)),side=radius*wide*Math.sin(a);
    return {lon:start.lon+(ahead*Math.sin(angle)+side*Math.cos(angle))/flat,lat:start.lat+(ahead*Math.cos(angle)-side*Math.sin(angle))/111195,about:Math.round(Math.min(600,Math.max(120,length/50)))};});
}
export function shapes(start,length,turn=0,all=false){
  const kept=[];
  for(const wide of [1,.6,.35]){
    for(let i=0;i<24;i++){
      const way=(turn+i*15)%360,stops=around(start,length,way,wide);
      const line=[start,...stops,start];
      // The straight lines between them say where the road will go.
      const good=line.every((stop,n)=>!n||[.25,.5,.75,1].every(k=>inside({lon:line[n-1].lon+(stop.lon-line[n-1].lon)*k,lat:line[n-1].lat+(stop.lat-line[n-1].lat)*k})))&&stops.every(stop=>!nearBorder(stop,250));
      if(good)kept.push({way,wide,stops});
    }
  }
  if(all)return kept;
  // The first three point as far apart as they can; round ones come before narrow ones.
  const gap=(a,b)=>Math.abs((a-b+540)%360-180),chosen=[];
  while(kept.length&&chosen.length<9){
    const score=one=>Math.min(120,...chosen.map(other=>gap(one.way,other.way)+(one.wide===other.wide?0:12)))+one.wide*40;
    const best=kept.reduce((a,b)=>score(b)>score(a)+.01?b:a);kept.splice(kept.indexOf(best),1);chosen.push(best);
  }
  return chosen;
}

// The climb, in metres per kilometre of straight line, that each effort looks for.
const WANTED={easy:0,medium:20,hard:42};
// Directions in the order of the wanted effort. A lake is flat too, but nobody rides on it: roads around it would be far too long.
// Each choice pushes the next ones towards another side.
export function ranked(list,effort,count=9){
  const gap=(a,b)=>Math.abs((a-b+540)%360-180),cost=({up})=>Math.abs(up-WANTED[effort])+4,left=list.filter(({water,up})=>water<.12&&up<Infinity),chosen=[];
  while(left.length&&chosen.length<count){
    const score=one=>cost(one)*(1+.5*chosen.reduce((sum,other)=>sum+Math.max(0,1-gap(one.way,other.way)/50),0));
    const best=left.reduce((a,b)=>score(b)<score(a)-.01?b:a);left.splice(left.indexOf(best),1);chosen.push(best);
  }
  // The others stay in reserve, the driest first: a very flat plain can look like a lake.
  return [...chosen,...list.filter(one=>one.up<Infinity&&one.water>=.12).sort((a,b)=>a.water-b.water)].slice(0,count);
}
// Heights along the lines start, stops, start of each shape, drawn one after the other.
export function climbsOf(list,line,heights){
  const ends=[0];for(let i=1;i<line.length;i++)ends.push(ends[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]));
  let at=0;
  return list.map((shape,n)=>{
    const from=ends[n*5],to=ends[n*5+5];let up=0,wet=0,last=null,seen=0;
    while(at<heights.length&&heights[at].dist<from-1)at++;
    for(let i=at;i<heights.length&&heights[i].dist<=to+1;i++){const {dist,ele}=heights[i];seen++;if(last){up+=Math.max(0,ele-last.ele);if(Math.abs(ele-last.ele)<.05)wet+=dist-last.dist;}last={dist,ele};}
    return {...shape,up:seen>5?up/(to-from)*1000:Infinity,water:seen>5?wet/(to-from):1};
  });
}

// A way that leaves the country is asked again: a long way out is led by a place on this side, a short one has its crossings closed.
export function detour(points,stops,closed){
  const outs=[];let first=-1;
  points.forEach((point,i)=>{
    if(!inside(point)){if(first<0)first=i;}
    else if(first>=0){outs.push([Math.max(0,first-1),i]);first=-1;}
  });
  if(!outs.length)return null;
  const middle=(a,b)=>({lon:+((a.lon+b.lon)/2).toFixed(6),lat:+((a.lat+b.lat)/2).toFixed(6)}),shut=[...closed],by=[...stops];
  for(const [from,to] of outs)shut.push(middle(points[from],points[from+1]),middle(points[to-1],points[to]));
  const [from,to]=outs.reduce((a,b)=>points[b[1]].dist-points[b[0]].dist>points[a[1]].dist-points[a[0]].dist?b:a),size=points[to].dist-points[from].dist;
  if(size>3000&&stops.length<10){
    const half=points.slice(from,to+1).find(({dist})=>dist>=points[from].dist+size/2),turn=(bearing(points[from],points[to])+90)*Math.PI/180,flat=Math.cos(half.lat*Math.PI/180)*111195;
    search:for(let far=500;far<=25000;far+=500)for(const side of [1,-1]){
      const spot={lon:half.lon+side*far*Math.sin(turn)/flat,lat:half.lat+side*far*Math.cos(turn)/111195,about:800};
      if(!inside(spot)||nearBorder(spot,1200))continue;
      // It goes between the two stops it lies between on the way.
      const reach=stop=>points.reduce((best,point)=>{const gap=haversine(stop,point);return gap<best.gap?{gap,dist:point.dist}:best;},{gap:Infinity,dist:0}).dist;
      let at=1;while(at<stops.length-1&&reach(stops[at])<half.dist)at++;
      by.splice(at,0,spot);break search;
    }
  }
  return {stops:by,closed:shut.slice(-50)};
}
