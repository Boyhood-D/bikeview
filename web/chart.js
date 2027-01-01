// The altitude of the ride, coloured like the line on the map.
import {make,svg,km,metres} from './dom.js';
import {say} from './lang.js';
import {pointAt,samples} from './route.js';
import {slopeClass,GROUNDS} from './map.js';
import {tonesOf,swatches} from './legend.js';

// The outline of a ride seen from above, as small as an icon: it is how one loop is told from another.
export function outline({points}){
  const every=Math.max(1,Math.floor(points.length/90)),line=points.filter((_,i)=>i%every===0||i===points.length-1),flat=Math.cos(line[0].lat*Math.PI/180);
  const xs=line.map(({lon})=>lon*flat),ys=line.map(({lat})=>-lat),left=Math.min(...xs),top=Math.min(...ys),wide=Math.max(...xs)-left,high=Math.max(...ys)-top,scale=52/Math.max(wide,high,1e-6);
  const at=i=>[6+(52-wide*scale)/2+(xs[i]-left)*scale,6+(52-high*scale)/2+(ys[i]-top)*scale].map(value=>value.toFixed(1)),start=at(0);
  return svg('svg',{class:'outline',viewBox:'0 0 64 64','aria-hidden':'true'},svg('path',{d:'M'+line.map((_,i)=>at(i).join(' ')).join('L')}),svg('circle',{cx:start[0],cy:start[1],r:4.5}));
}

const W=360,H=132,TOP=14,LOW=110;
export function profile(route,{emptyAt=null,onSpot,mode='slope',spot=null}){
  const end=route.points.at(-1).dist,parts=samples(route.points,Math.min(140,Math.max(20,Math.round(end/60)))),eles=parts.map(({ele})=>ele);
  const low=Math.min(...eles),high=Math.max(...eles),middle=(low+high)/2,span=Math.max(100,high-low)*1.08,base=middle-span/2;
  const x=dist=>W*dist/end,y=ele=>LOW-(LOW-TOP)*(ele-base)/span;
  const picture=svg('svg',{viewBox:`0 0 ${W} ${H}`,'aria-hidden':'true'}),groundAt=dist=>(route.grounds?.find(({to})=>to>=dist)??route.grounds?.at(-1))?.kind??'unknown';
  let run=null;
  const close=()=>{if(run)picture.append(svg('path',{class:`area tone-${run.tone}`,d:`M${run.points.map(({dist,ele})=>x(dist).toFixed(1)+' '+y(ele).toFixed(1)).join('L')}L${x(run.points.at(-1).dist).toFixed(1)} ${LOW}L${x(run.points[0].dist).toFixed(1)} ${LOW}Z`}));};
  for(let i=1;i<parts.length;i++){
    const a=parts[i-1],b=parts[i],tone=mode==='ground'?groundAt((a.dist+b.dist)/2):'s'+slopeClass(100*(b.ele-a.ele)/Math.max(1,b.dist-a.dist));
    if(run?.tone===tone)run.points.push(b);else{close();run={tone,points:[a,b]};}
  }
  close();
  const label=(text,left,top,anchor='start')=>svg('text',{x:left,y:top,'text-anchor':anchor},text);
  picture.append(svg('line',{class:'grid',x1:0,x2:W,y1:LOW,y2:LOW}),label('0 km',0,126),label(km(end),W,126,'end'));
  const peak=parts[eles.indexOf(high)],side=x(peak.dist);
  picture.append(label(metres(high),Math.min(W,Math.max(0,side)),Math.max(10,y(high)-5),side<40?'start':side>W-40?'end':'middle'));
  if(emptyAt!==null)picture.append(svg('line',{class:'out',x1:x(emptyAt),x2:x(emptyAt),y1:TOP,y2:LOW}));
  const cursor=svg('line',{class:'cursor',y1:TOP,y2:LOW,visibility:'hidden'});picture.append(cursor);
  const reading=make('p',{class:'reading note'},'Touchez le profil pour lire un point.');
  let at=0;
  function show(dist){
    at=Math.min(end,Math.max(0,dist));
    const point=pointAt(route.points,at),a=pointAt(route.points,Math.max(0,at-60)),b=pointAt(route.points,Math.min(end,at+60)),slope=Math.round(100*(b.ele-a.ele)/Math.max(1,b.dist-a.dist));
    for(const name of ['x1','x2'])cursor.setAttribute(name,x(at));cursor.setAttribute('visibility','visible');
    const text=say('À {0}, altitude {1}, pente {2} %. {3}',km(at),metres(point.ele),slope,say(GROUNDS[groundAt(at)].label));
    reading.textContent=text;chart.setAttribute('aria-valuenow',Math.round(at/100)/10);chart.setAttribute('aria-valuetext',text);onSpot(point,at);
  }
  const hide=()=>{cursor.setAttribute('visibility','hidden');reading.textContent=say('Touchez le profil pour lire un point.');onSpot(null);};
  const read=event=>{const box=picture.getBoundingClientRect();show(end*(event.clientX-box.left)/box.width);};
  const chart=make('div',{class:'chart',tabindex:0,role:'slider','aria-label':'Profil d’altitude','aria-valuemin':0,'aria-valuemax':Math.round(end/100)/10,'aria-valuenow':0,
    onpointerdown:read,onpointermove:read,onpointerleave(event){if(event.pointerType!=='touch')hide();},onpointercancel:hide,onblur:hide,
    onkeydown(event){const step={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[event.key];if(step){event.preventDefault();show(at+step*end/50);}else if(event.key==='Home'||event.key==='End'){event.preventDefault();show(event.key==='End'?end:0);}}},picture);
  if(spot!==null)show(spot);
  return make('div','card',make('h3',null,mode==='ground'?'Altitude et revêtement':'Altitude et pente'),chart,reading,make('div','legend',swatches(tonesOf(route,mode)),emptyAt!==null&&make('span',null,'Trait pointillé : batterie vide au pire')));
}
