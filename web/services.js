// Every outside service is called from here, with a time limit, a size limit and a way to give up.
import {inside,goesAbroad,fence,anchors} from './border.js';
import {language,say} from './lang.js';
import {near as project} from './track.js';
import {swissGrid} from './place.js';
import {parseRoute,haversine,bearing,samples} from './route.js';
import {VALHALLA,costingFor,question,wayQuestion,featureOf,withWays,shapes,around,detour,ranked,climbsOf} from './router.js';

const ROUTER='https://brouter.de/brouter',PROFILE='https://brouter.de/brouter/profile',SWISS='https://api3.geo.admin.ch/rest/services/',WEATHER='https://api.open-meteo.com/v1/forecast';
export const inSwitzerland=inside;
export class Trouble extends Error{}

async function load(url,{signal,wait=15000,limit=6e6,body,named=false}={}){
  const late=AbortSignal.timeout(wait),both=signal?AbortSignal.any([signal,late]):late;
  try{
    const response=await fetch(url,{signal:both,credentials:'omit',referrerPolicy:named?'origin':'no-referrer',...body&&{method:'POST',body}});
    const reader=response.body.getReader(),parts=[];
    for(let size=0;;){
      const {done,value}=await reader.read();
      if(done)break;
      if((size+=value.length)>limit){await reader.cancel();throw Error('Too large');}
      parts.push(value);
    }
    return {ok:response.ok,status:response.status,text:await new Blob(parts).text()};
  }catch{
    if(signal?.aborted)throw signal.reason;
    if(late.aborted)throw new Trouble('Le service met trop de temps à répondre. Réessayez dans un moment.');
    throw new Trouble(navigator.onLine?'Le service ne répond pas. Réessayez dans un moment.':'Vous êtes hors ligne. Vos balades enregistrées restent disponibles.');
  }
}
// Forecasts, stations and closures of a ride opened again: read once, kept ten minutes, in memory only.
const kept=new Map(),KEEP=6e5;
async function json(url,{keep=false,...options}={}){
  const known=keep&&kept.get(url);if(known&&Date.now()-known.time<KEEP)return known.value;
  const value=await ask(url,options);
  if(keep){kept.delete(url);kept.set(url,{value,time:Date.now()});if(kept.size>24)kept.delete(kept.keys().next().value);}
  return value;
}
async function ask(url,options){
  const {ok,text}=await load(url,options);
  if(!ok)throw new Trouble('Le service a refusé la demande. Réessayez dans un moment.');
  try{return JSON.parse(text);}catch{throw new Trouble('La réponse du service est illisible.');}
}
const link=(base,values)=>base+'?'+new URLSearchParams(values);
const identify=values=>link(SWISS+'api/MapServer/identify',{sr:4326,tolerance:0,lang:'fr',...values});

// Places
const plain=label=>String(label).replace(/<[^>]*>/g,' ').replace(/&#39;/g,'’').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
export async function findPlaces(words,{signal}={}){
  const {results=[]}=await json(link(SWISS+'api/SearchServer',{searchText:words.slice(0,80),type:'locations',sr:4326,limit:12,lang:'fr',origins:'gg25,zipcode,gazetteer,address'}),{signal,wait:8000,limit:5e5});
  return sortPlaces(results);
}
// A town comes before its commune, whose middle is often a field or a forest. Motorway exits are of no use here.
export function sortPlaces(results){
  const seen=new Set(),kinds={gg25:'Milieu de la commune',zipcode:'Code postal',address:'Adresse',gazetteer:'Ville ou village'};
  const list=results.flatMap(({attrs})=>{
    const raw=String(attrs?.label??''),type=plain(raw.match(/<i>(.*?)<\/i>/)?.[1]??''),name=plain(raw.replace(/<i>.*?<\/i>/g,'')).split(' - ')[0],lon=Number(attrs?.lon),lat=Number(attrs?.lat);
    if(!name||!inSwitzerland({lon,lat})||/^(Sortie|Échangeur|Jonction|Bâtiment)/.test(type))return [];
    const town=attrs.origin==='gazetteer'&&(!type||type==='Lieu');
    return [{name,kind:town?kinds.gazetteer:type||(kinds[attrs.origin]??'Lieu'),lon,lat,rank:town?0:attrs.origin==='gg25'?1:2}];
  });
  const commune=list.find(({rank})=>rank===1),base=commune?.name.replace(/ \([A-Z]{2}\)$/,''),towns=commune?list.filter(({rank,name})=>rank===0&&(name===commune.name||name.startsWith(base+' '))).sort((a,b)=>(b.name===commune.name)-(a.name===commune.name)):[];
  // The town that bears the name of the commune leads; other small places keep the order of the service.
  return [...towns,...list.filter(place=>!towns.includes(place))].filter(({name})=>!seen.has(name)&&seen.add(name)).slice(0,6).map(({rank,...place})=>place);
}
export async function nameOf({lon,lat},{signal}={}){
  try{
    const {results=[]}=await json(identify({geometry:`${lon.toFixed(3)},${lat.toFixed(3)}`,geometryType:'esriGeometryPoint',layers:'all:ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill',returnGeometry:false}),{signal,wait:6000,limit:5e5});
    const name=(results.find(({attributes})=>attributes?.is_current_jahr)??results[0])?.attributes?.gemname;
    return name?say('Près de {0}',plain(name)):null;
  }catch(error){if(signal?.aborted)throw error;return null;}
}

// Routes
// Two wishes: how far from cars, and which ground. BikeView has its own profile for them; the ones of the service stand in
// for fast e-bikes, which must keep off small paths, for mountain bikes on trails, and when ours is refused.
const QUIET={direct:0,calm:1,away:2},GROUND={any:0,paved:1,natural:2};
export function profileFor(bike,{quiet,ground,effort}){
  if(bike.kind==='e45')return {spare:quiet==='direct'?'fastbike-lowtraffic':'fastbike-verylowtraffic'};
  if(bike.type==='mtb'&&ground==='natural')return {spare:'mtb'};
  if(bike.type==='road'&&quiet==='direct'&&ground!=='natural')return {spare:'fastbike-lowtraffic'};
  return {own:{'profile:quiet':QUIET[quiet]??1,'profile:ground':GROUND[ground]??0,...effort==='easy'&&{'profile:uphillcost':80},...effort==='hard'&&{'profile:downhillcost':0}},spare:ground==='natural'?'gravel':quiet==='direct'?'trekking':'safety'};
}
// The profile is sent once per visit. The service gives it a name and forgets it after a while.
let ours=null,refused=-Infinity;
const ourProfile=()=>ours??=(async()=>{
  // A service too busy to take it is not asked again at every step.
  if(Date.now()-refused<3e5)throw Error('Profile refused a moment ago');
  const text=(await load(new URL('bike.txt',import.meta.url),{wait:6000,limit:1e5})).text,{ok,text:answer}=await load(PROFILE,{body:text,wait:6000,limit:1e5}),{profileid,error}=JSON.parse(answer);
  if(!ok||error||!/^custom_\d+$/.test(profileid))throw Error('Profile refused: '+error);
  return profileid;
})().catch(error=>{ours=null;if(!/a moment ago/.test(error.message))refused=Date.now();throw error;});
const place=({lon,lat})=>lon.toFixed(5)+','+lat.toFixed(5);

export function turnsOf(data,along){
  const hints=data?.features?.[0]?.properties?.voicehints;
  return (Array.isArray(hints)?hints:[]).flatMap(hint=>{
    const [index,,exit,,angle]=Array.isArray(hint)?hint.map(Number):[],dist=along[index]?.dist;
    if(dist===undefined||!Number.isFinite(angle))return [];
    const size=Math.abs(angle),word=angle<0?'à gauche':'à droite';
    if(exit)return [{dist,icon:'round',text:`Au rond-point, sortie ${Math.abs(exit)}`}];
    if(size<20)return [];
    return [size>155?{dist,icon:'turn',text:'Faites demi-tour'}:{dist,icon:angle<0?'left':'right',text:size<45?`Légèrement ${word}`:size>120?`Virage serré ${word}`:`Tournez ${word}`}];
  });
}
// How much of the way is a path, a main road or a cycle way, in metres.
export function waysOf(data){
  const table=data?.features?.[0]?.properties?.messages,total={path:0,main:0,cycle:0,ferry:0,cars:0,field:0};
  if(!Array.isArray(table?.[0]))return total;
  const tags=table[0].indexOf('WayTags'),length=table[0].indexOf('Distance');
  for(const row of table.slice(1)){
    const way=String(row?.[tags]??''),size=Number(row?.[length])||0;
    if(/highway=(path|footway|pedestrian|steps|track|bridleway)/.test(way)&&!/(mofa|moped)=(yes|designated)/.test(way)||/(mofa|moped)=no/.test(way))total.path+=size;
    if(/route=ferry/.test(way))total.ferry+=size;
    if(/highway=(primary|trunk)(\s|$)/.test(way)&&!/cycleway(:\w+)?=(?!no\b)/.test(way))total.main+=size;
    if(/highway=(trunk|primary|secondary|tertiary)(_link)?(\s|$)/.test(way)&&!/cycleway(:\w+)?=track/.test(way))total.cars+=size;
    if(/highway=(track|path|bridleway)/.test(way))total.field+=size;
    if(/highway=cycleway|cycleway(:\w+)?=(lane|track)|route_bicycle_\w+=yes/.test(way))total.cycle+=size;
  }
  return total;
}
// A loop is drawn through far points that often lie down a side street: going there and back is cut.
export function withoutSpurs(data){
  const feature=data?.features?.[0],coords=feature?.geometry?.coordinates,props=feature?.properties??{};
  if(!Array.isArray(coords)||coords.length<4||coords.length>60000)return data;
  const raw=coords.map(([lon,lat])=>({lon,lat})),key=({lon,lat})=>lon+','+lat,along=[0],places=new Map();
  raw.forEach((point,i)=>{if(i)along.push(along[i-1]+haversine(raw[i-1],point));const list=places.get(key(point));if(list)list.push(i);else places.set(key(point),[i]);});
  const total=along.at(-1),cuts=[];
  // Only what comes back by the same road, or the same boat: a real lobe of an eight stays.
  // The work is counted: an answer made to be slow is left as it came.
  let work=2e7;
  const useless=(i,j)=>{if((work-=j-i)<0)return false;const size=along[j]-along[i];return size<=total*.4&&new Set(raw.slice(i,j+1).map(key)).size<=Math.max((j-i+1)*.6,(j-i+1)/2+.5);};
  for(let i=0;i<raw.length;i++){
    const back=places.get(key(raw[i])).findLast(j=>j>i&&j-i<raw.length-1&&useless(i,j));
    if(work<0)return data;
    if(back!==undefined){if(along[back]-along[i]>1)cuts.push([i,back]);i=back;}
  }
  if(!cuts.length)return data;
  const gone=new Uint8Array(raw.length);for(const [from,to] of cuts)gone.fill(1,from+1,to+1);
  const cutAt=i=>gone[i]===1,kept=raw.map((_,i)=>i).filter(i=>!cutAt(i)),place=new Map(kept.map((old,i)=>[old,i]));
  const lost=cuts.reduce((sum,[from,to])=>sum+along[to]-along[from],0),joined=new Set(cuts.map(([from])=>from));
  const hints=(Array.isArray(props.voicehints)?props.voicehints:[]).filter(hint=>Array.isArray(hint)&&place.has(hint[0])&&!joined.has(hint[0])).map(([index,...rest])=>[place.get(index),...rest]);
  for(const [from,to] of cuts){
    if(!from||to===raw.length-1)continue;
    const angle=(bearing(raw[to],raw[to+1])-bearing(raw[from-1],raw[from])+540)%360-180;
    if(Math.abs(angle)>=40)hints.push([place.get(from),0,0,0,Math.round(angle)]);
  }
  // Each row of the table ends at one of the points, in order.
  let messages=props.messages,cursor=0,looks=2e6;
  if(Array.isArray(messages?.[0])){
    const [x,y]=['Longitude','Latitude'].map(name=>messages[0].indexOf(name)),micro=value=>Math.round(value*1e6);
    messages=messages.filter((row,n)=>{
      if(!n||!Array.isArray(row))return true;
      let i=cursor;while(i<raw.length&&looks-->0&&(micro(raw[i].lon)!==Number(row[x])||micro(raw[i].lat)!==Number(row[y])))i++;
      if(i===raw.length||looks<=0)return true;
      cursor=i;return !cutAt(i);
    });
  }
  const length=Number(props['track-length']);
  return {features:[{geometry:{coordinates:kept.map(i=>coords[i])},properties:{...props,messages,voicehints:hints.sort((a,b)=>a[0]-b[0]),'track-length':length>0?length*(1-lost/total):undefined}}]};
}
const pause=(time,signal)=>new Promise((done,fail)=>{if(signal?.aborted){fail(signal.reason);return;}const timer=setTimeout(done,time);signal?.addEventListener('abort',()=>{clearTimeout(timer);fail(signal.reason);},{once:true});});
async function routed(values,signal,{own,spare},{tidy=value=>value}={}){
  const ask=chosen=>load(link(ROUTER,{format:'geojson',alternativeidx:0,timode:2,...values,...chosen}),{signal,wait:20000,limit:2e7}),read=({ok,text})=>ok&&text.trimStart().startsWith('{');
  let answer=null,plain=false;
  for(let tries=0;own&&tries<2&&!answer;tries++){
    let id;try{id=await ourProfile();}catch{if(signal?.aborted)throw signal.reason;break;}
    answer=await ask({profile:id,...own});
    // A name the service has forgotten is asked for again.
    if(!read(answer)&&(!answer.text.trim()||/profile/i.test(answer.text))){ours=null;answer=null;}
  }
  if(!answer){plain=Boolean(own);answer=await ask({profile:spare});}
  // A busy service says so at once: one polite second try is enough.
  if(!read(answer)&&/retry later|watchdog|killed/i.test(answer.text)){await pause(2000,signal);answer=await ask(own&&!plain?{profile:await ourProfile(),...own}:{profile:spare});}
  const {ok,status,text}=answer;
  if(!ok||!text.trimStart().startsWith('{')){
    if(/not mapped|position/i.test(text))throw new Trouble('Un des points est trop loin d’une route ou d’un chemin. Déplacez-le un peu.');
    if(status===429||status===503||/retry later|watchdog|killed/i.test(text))throw new Trouble('Le service d’itinéraires est très demandé. Attendez une minute et réessayez.');
    throw new Trouble('Aucun itinéraire trouvé entre ces points.');
  }
  let data,route;
  try{data=tidy(JSON.parse(text));route=parseRoute(data);}catch{throw new Trouble('Cet itinéraire sort de Suisse ou n’est pas utilisable.');}
  // Turn positions follow the raw points of the answer.
  let at=0;const raw=data.features[0].geometry.coordinates.map(([lon,lat])=>({lon,lat}));
  const along=raw.map((point,i)=>({dist:at+=i?haversine(raw[i-1],point):0}));
  for(const point of along)point.dist*=route.distance/(at||1);
  return {...route,turns:turnsOf(data,along),ways:waysOf(data),plain};
}
// A route stays in Switzerland. When the best way leaves it, the border around is sent as a line that cannot be crossed.
const lineOf=points=>fence(points).map(line=>line.map(([lon,lat])=>lon.toFixed(5)+','+lat.toFixed(5)).join(',')).join('|');
async function athome(stops,first,signal,chosen,options){
  let seen=[...stops,...first.points];
  for(let tries=0;tries<2;tries++){
    const route=await routed({lonlats:stops.map(place).join('|'),polylines:lineOf(seen)},signal,chosen,options);
    if(!goesAbroad(route.points))return {...route,kept:true};
    seen=[...seen,...route.points];
  }
  throw new Trouble('Aucun itinéraire trouvé qui reste en Suisse. Déplacez un point ou ajoutez une étape.');
}
// The fast router comes first, at most once a second as its rules ask. BRouter, slower, takes over when it is away
// or when the way has to be led around the border.
let free=0;
async function asked(path,body,signal){
  signal?.throwIfAborted();
  const now=Date.now(),wait=Math.max(0,free-now);free=now+wait+1050;
  if(wait)await pause(wait,signal);
  const {ok,status,text}=await load(VALHALLA+path,{signal,body:JSON.stringify(body),wait:9000,limit:2e7,named:true});
  if(!ok)throw Object.assign(Error('Router '+status),{none:status===400});
  return JSON.parse(text);
}
const wayOf=(answer,tidy)=>{const data=tidy(featureOf(answer)),route=parseRoute(data);return {data,route,distance:route.distance,ferry:Boolean(answer.trip.summary?.has_ferry),abroad:goesAbroad(route.points)};};
const quick=async(stops,costing,signal,tidy=value=>value,closed=[])=>wayOf(await asked('route',question(stops,costing,closed),signal),tidy);
// Between two places there are often several ways: the gentlest or the steepest is taken, without going much further.
async function choice(stops,costing,signal,effort){
  if(stops.length>2||!['easy','hard'].includes(effort))return quick(stops,costing,signal);
  const answer=await asked('route',question(stops,costing,[],2),signal),first=wayOf(answer,value=>value),ways=[first];
  for(const other of (Array.isArray(answer.alternates)?answer.alternates:[]).slice(0,2))try{const way=wayOf(other,value=>value);if(!way.abroad&&!way.ferry&&way.route.heights&&way.distance<first.distance*1.3)ways.push(way);}catch{/* the first one is enough */}
  const good=ways.filter(way=>!way.abroad&&!way.ferry&&way.route.heights);
  return good.length?good.reduce((a,b)=>(effort==='easy'?b.route.ascent<a.route.ascent:b.route.ascent>a.route.ascent)?b:a):first;
}
// How much each direction climbs, from the heights of swisstopo: one short question for all of them.
// The service refuses the usual form type as soon as it names a charset.
const form=values=>new Blob([String(new URLSearchParams(values))],{type:'application/x-www-form-urlencoded'});
const metresOf=({lon,lat})=>{const {east,north}=swissGrid({lon,lat});return [east,north];};
async function directions(start,length,turn,{effort='medium',round=0},signal){
  const plain=shapes(start,length,turn);
  try{
    const list=shapes(start,length,turn,true);if(!list.length)return plain;
    const line=[...list.flatMap(({stops})=>[start,...stops]),start].map(metresOf);
    const {ok,text}=await load(SWISS+'profile.json',{signal,wait:5000,limit:2e6,body:form({geom:JSON.stringify({type:'LineString',coordinates:line}),sr:'2056',nb_points:'1800',distinct_points:'true'})});
    const rows=ok&&JSON.parse(text);if(!Array.isArray(rows))return plain;
    const heights=rows.map(row=>({dist:Number(row?.dist),ele:Number(row?.alts?.COMB??NaN)})).filter(({dist,ele})=>Number.isFinite(dist)&&Number.isFinite(ele));
    const order=ranked(climbsOf(list,line,heights),effort,24),from=order.length>5?round*3%(order.length-2):0;
    return order.length?[...order.slice(from,from+9),...order.slice(0,from)].slice(0,9):plain;
  }catch(error){if(signal?.aborted)throw error;return plain;}
}
// What is under the wheels is a second question, asked only for a way that is kept.
async function dressed({data,route},costing,signal){
  const coords=data.features[0].geometry.coordinates;let at=0;
  const along=coords.map(([lon,lat],i)=>({dist:at+=i?haversine({lon:coords[i-1][0],lat:coords[i-1][1]},{lon,lat}):0}));
  for(const point of along)point.dist*=route.distance/(at||1);
  let full=data;
  try{full=withWays(data,await asked('trace_attributes',wayQuestion(coords,costing),signal));}catch(error){if(signal?.aborted)throw error;}
  return {...parseRoute(full),turns:turnsOf(data,along),ways:waysOf(full)};
}
// Nobody waits for ever: past this time the slow service is given up, and said to be so.
async function within(time,signal,work){
  const late=AbortSignal.timeout(time);
  try{return await work(signal?AbortSignal.any([signal,late]):late);}
  catch(error){if(!signal?.aborted&&late.aborted)throw new Trouble('Le service met trop de temps à répondre. Réessayez dans un moment.');throw error;}
}
export async function planRoute(stops,bike,taste,{signal}={}){
  if(!stops.every(inside))throw new Trouble('Un des points est hors de Suisse. Déplacez-le de ce côté de la frontière.');
  let first=null;
  try{const costing=costingFor(bike,taste);first=await choice(stops,costing,signal,taste.effort);
    let way=first,led={stops,closed:[]};
    for(let tries=0;tries<6&&way.abroad&&(led=detour(way.route.points,led.stops,led.closed));tries++)way=await quick(led.stops,costing,signal,stops.length>2?undefined:withoutSpurs,led.closed);
    if(!way.abroad&&!way.ferry)return {...await dressed(way,costing,signal),...way!==first&&{kept:true}};
  }catch(error){if(signal?.aborted)throw error;if(!navigator.onLine)throw error;}
  return within(35000,signal,async signal=>{
    const chosen=profileFor(bike,taste),route=first?.abroad?first.route:await routed({lonlats:stops.map(place).join('|')},signal,chosen);
    if(!goesAbroad(route.points))return route;
    try{return await athome(stops,route,signal,chosen);}
    catch(error){if(signal?.aborted||/demandé|Suisse/.test(error.message))throw error;throw new Trouble('Aucun itinéraire trouvé qui reste en Suisse. Déplacez un point ou ajoutez une étape.');}
  });
}

const steep=(route,unknown=0)=>route.heights===false?unknown:route.ascent/Math.max(1,route.distance);
// The one that fits the effort best comes first. A way whose heights are unknown comes last.
export const byEffort=(routes,effort)=>effort==='easy'?[...routes].sort((a,b)=>steep(a,1)-steep(b,1)):effort==='hard'?[...routes].sort((a,b)=>steep(b,-1)-steep(a,-1)):routes;
export async function planLoops(start,target,bike,taste,{signal,turn=0,onRoute}={}){
  if(!inside(start))throw new Trouble('Le départ est hors de Suisse. Déplacez-le de ce côté de la frontière.');
  const found=[],spare=[],costing=costingFor(bike,taste),off=route=>Math.abs(route.distance/target-1),began=Date.now();
  // Far from the wish beside what was found already: kept aside, in case nothing better comes.
  const unfit=route=>found.length>0&&(taste.effort==='easy'?steep(route,Infinity)>1.5*Math.min(...found.map(steep)):taste.effort==='hard'&&steep(route)<.6*Math.max(...found.map(steep)));
  const add=route=>{if(found.some(other=>alike(other,route)))return;found.push(route);onRoute?.(route);};
  // Roads are longer than the circle they follow: what one direction teaches serves the next one.
  let stretch=1.35,asks=0,away=false;
  const order=await directions(start,target/stretch,turn,taste,signal);
  for(const {way,wide} of order){
    if(found.length>2||asks>7||found.length&&Date.now()-began>12000||Date.now()-began>20000)break;
    let size=target/stretch,best=null;
    for(let tries=0;tries<3&&asks<9;tries++){
      let route;asks++;
      try{route=await quick([start,...around(start,size,way,wide),start],costing,signal,withoutSpurs);}
      catch(error){if(signal?.aborted)throw error;if(!navigator.onLine)throw error;if(!error.none){away=true;}break;}
      if(route.abroad||route.ferry)break;
      if(!best||off(route)<off(best))best=route;
      if(off(best)<=.22)break;
      size*=Math.min(1.8,Math.max(.5,target/route.distance));
    }
    if(away)break;
    if(best&&off(best)<=.22){stretch=Math.min(2,Math.max(1.1,(stretch+target/size)/2));if(unfit(best.route))spare.unshift(best);else if(!found.some(other=>alike(other,best.route)))add(await dressed(best,costing,signal));}
    else if(best&&off(best)<.5)spare.push(best);
  }
  // Around mountains and lakes the right length may not exist: the closest ones are better than nothing.
  if(found.length<2)for(const route of spare.sort((a,b)=>off(a)-off(b)).slice(0,2-found.length))add(await dressed(route,costing,signal));
  if(!found.length)await within(45000,signal,signal=>slowLoops(start,target,bike,taste,{signal,turn,onRoute:add,ways:[...new Set(order.map(({way})=>way))]})).catch(error=>{if(signal?.aborted||!found.length)throw error;});
  return byEffort(found,taste.effort);
}
// The same with BRouter: three directions, one after the other, to stay gentle with a free service.
async function slowLoops(start,target,bike,taste,{signal,turn,onRoute,ways=[]}){
  const found=[],scale=5.6,chosen=profileFor(bike,taste);let trouble=null;const began=Date.now();
  // Near the border some directions have no room: three others may be tried.
  const parts=ways.length>2?ways.slice(0,6).map(way=>way-turn):[0,120,240,60,180,300];
  for(const [n,part] of parts.entries()){
    if(n>2&&found.length||found.length&&Date.now()-began>25000)break;
    const loop=async size=>{
      const round=await routed({lonlats:place(start),engineMode:4,direction:(Math.round(part+turn)%360+360)%360,roundTripDistance:Math.round(Math.min(30000,Math.max(300,size)))},signal,chosen,{tidy:withoutSpurs});
      if(!goesAbroad(round.points))return round;
      const by=anchors(round.points);if(by.length<2)throw new Trouble('Pas assez de place ici pour une boucle qui reste en Suisse. Choisissez une distance plus courte ou un autre départ.');
      return athome([start,...by,start],round,signal,chosen,{tidy:withoutSpurs});
    };
    try{
      let route=await loop(target/scale);
      // Hills, lakes and wishes change the length: it is corrected twice at most.
      for(let tries=0,size=target/scale,last=route;tries<(route.kept?1:2)&&Math.abs(route.distance/target-1)>.22;tries++){
        size*=Math.min(2,Math.max(.5,target/last.distance));
        last=await loop(size).catch(error=>{if(signal?.aborted)throw error;return null;});
        if(!last)break;
        if(Math.abs(last.distance-target)<Math.abs(route.distance-target))route=last;
      }
      if(route.ways.ferry>0||route.distance<target*.4||route.distance>target*2||found.some(other=>alike(other,route)))continue;
      found.push(route);onRoute?.(route);
    }catch(error){if(signal?.aborted)throw error;trouble=error;}
  }
  if(!found.length)throw trouble??new Trouble('Aucune boucle de cette longueur ici. Changez la distance ou le départ.');
  return found;
}
function alike(a,b){
  const two=samples(b.points,60);
  return samples(a.points,12).filter(point=>two.some(other=>haversine(point,other)<350)).length>=11;
}

// Weather, read where the rider will be at the hour they will be there.
// MeteoSwiss models first (1 to 2 km wide cells); beyond their five days, the best model Open-Meteo has.
const MODELS=['meteoswiss_icon_seamless','best_match'];
// Above three degrees, what is announced as snow reaches the road as rain.
export const falling=(code,temp)=>temp<=3?code:code>=71&&code<=77?61:code===85||code===86?80:code;
export function readHour(hourly,time){
  const times=hourly?.time,at=times?.findLastIndex(value=>value*1000<=time)??-1;
  if(at<0||time-times[at]*1000>36e5)return null;
  const next=Math.min(at+1,times.length-1),part=next>at?(time/1000-times[at])/(times[next]-times[at]):0;
  const from=(model,name,i)=>hourly[name+'_'+model]?.[i]??(model==='best_match'?hourly[name]?.[i]:null);
  const value=(name,i)=>{for(const model of MODELS){const found=from(model,name,i);if(Number.isFinite(found))return found;}return null;};
  const between=name=>{const a=value(name,at),b=value(name,next);return a===null?b:b===null?a:a+(b-a)*part;};
  const temp=between('temperature_2m');if(temp===null)return null;
  // Rain is the sum of the hour that ends at the given time.
  // Wind turns as well as it grows: speed and direction are read together, from the same model.
  const arrow=i=>{for(const model of MODELS){const speed=from(model,'wind_speed_10m',i),angle=from(model,'wind_direction_10m',i);if(Number.isFinite(speed)&&Number.isFinite(angle))return [speed*Math.sin(angle*Math.PI/180),speed*Math.cos(angle*Math.PI/180)];}return null;};
  const a=arrow(at)??arrow(next),rainAt=part>0?next:at,rain=value('precipitation',rainAt);
  // What the service leaves out is not good weather: without rain or wind there is no forecast.
  if(!a||rain===null)return null;
  const b=arrow(next)??a,x=a[0]+(b[0]-a[0])*part,y=a[1]+(b[1]-a[1])*part;
  return {temp,feels:between('apparent_temperature')??temp,rain,rainChance:value('precipitation_probability',rainAt)??0,wind:Math.hypot(x,y),windFrom:(Math.atan2(x,y)*180/Math.PI+360)%360,gust:between('wind_gusts_10m')??0,code:falling(value('weather_code',part>.5?next:at)??0,temp)};
}
// The answer covers whole days, so passage times can be refined afterwards without asking again.
export async function forecast(route,start,timeAt,{signal}={}){
  const now=Date.now(),length=route.points.at(-1).dist;
  if(start.getTime()<now-36e5)throw new Trouble('L’heure de départ est passée : pas de prévision.');
  if(start.getTime()+timeAt(length)*1000>now+6.5*864e5)throw new Trouble('Les prévisions s’arrêtent à une semaine. Revenez plus près du départ.');
  const places=samples(route.points,Math.min(13,Math.max(5,Math.ceil(route.distance/3000)+1)));
  const answer=await json(link(WEATHER,{latitude:places.map(({lat})=>lat.toFixed(3)),longitude:places.map(({lon})=>lon.toFixed(3)),elevation:places.map(({ele})=>route.heights===false?'nan':Math.round(ele)),models:MODELS,
    hourly:'temperature_2m,apparent_temperature,precipitation,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m',daily:'sunrise,sunset',timezone:'Europe/Zurich',timeformat:'unixtime',forecast_days:8}),{signal,wait:12000,limit:4e6,keep:true});
  const list=[].concat(answer);
  const daily=list[0]?.daily,days=name=>daily?.[name]??daily?.[name+'_best_match']??daily?.[name+'_meteoswiss_icon_seamless'],date=value=>value.toLocaleDateString('en-CA',{timeZone:'Europe/Zurich'});
  const suns=(days('sunrise')??[]).map((rise,i)=>({rise:rise*1000,set:days('sunset')?.[i]*1000}));
  // Another departure can be tried with the same answer.
  const read=(timeAt,start)=>{
    const {rise:sunrise,set:sunset}=suns.find(({rise})=>date(new Date(rise))===date(start))??{};
    const end=start.getTime()+timeAt(length)*1000,hours=places.flatMap((point,i)=>{
      const time=new Date(start.getTime()+timeAt(point.dist)*1000),read=readHour(list[i]?.hourly,Math.max(time.getTime(),(list[i]?.hourly?.time?.[0]??0)*1000));
      return read?[{time,dist:point.dist,ele:point.ele,...read}]:[];
    });
    if(!hours.length)throw new Trouble('Aucune prévision pour cette heure.');
    return {hours,night:!(sunset>0)||end>sunset-18e5||start.getTime()<sunrise,sunset:sunset>0?new Date(sunset):null};
  };
  return Object.assign(timeAt=>read(timeAt,start),{at:read,suns,places:places.length});
}

// Around the route
const linesOf=value=>!Array.isArray(value?.[0])?[[value]]:Array.isArray(value[0][0])?value.flatMap(linesOf):[value];
const flat=value=>Array.isArray(value?.[0])?value.flatMap(flat):[value];
const traces=new WeakMap();
function near(route,lon,lat){
  if(!traces.has(route))traces.set(route,samples(route.points,Math.min(900,Math.max(40,Math.round(route.distance/60)))));
  return project(traces.get(route),{lon,lat},0).best;
}
function envelope(points,metres){
  let [west,south,east,north]=[180,90,-180,-90];
  for(const {lon,lat} of points){west=Math.min(west,lon);east=Math.max(east,lon);south=Math.min(south,lat);north=Math.max(north,lat);}
  // A degree of longitude is shortest at the northern edge.
  const y=metres/111000,x=y/Math.cos((north+y)*Math.PI/180);
  return [west-x,south-y,east+x,north+y].map(value=>value.toFixed(6));
}
export async function stationsNear(route,{signal}={}){
  const count=Math.min(7,Math.max(2,Math.ceil(route.distance/7000))),found=new Map();
  const cuts=samples(route.points,count+1);
  let next=0;
  const answers=await Promise.allSettled(cuts.slice(1).map((end,i)=>{
    // Include every bend between the two cuts, even on a long ride.
    const stretch=[cuts[i]];
    while(next<route.points.length&&route.points[next].dist<end.dist)stretch.push(route.points[next++]);
    stretch.push(end);
    return json(identify({geometry:envelope(stretch,2500),geometryType:'esriGeometryEnvelope',layers:'all:ch.bav.haltestellen-oev',returnGeometry:true,geometryFormat:'geojson',limit:200}),{signal,limit:2e6,keep:true});
  }));
  if(answers.every(({status})=>status==='rejected'))throw answers[0].reason;
  for(const {value} of answers)for(const {geometry,properties} of value?.results??[]){
    if(!/train|zug/i.test(properties?.verkehrsmittel_fr??''))continue;
    const [lon,lat]=flat(geometry?.coordinates)[0]??[],name=plain(properties.name);
    if(!Number.isFinite(lon)||found.has(name))continue;
    const spot=near(route,lon,lat);
    if(spot.gap<2500)found.set(name,{name,lon,lat,...spot});
  }
  return [...found.values()].sort((a,b)=>a.dist-b.dist);
}
export async function closuresNear(route,{signal}={}){
  const {results=[]}=await json(identify({geometry:envelope(route.points,90),geometryType:'esriGeometryEnvelope',layers:'all:ch.astra.veloland-sperrungen_umleitungen,ch.astra.mountainbikeland-sperrungen_umleitungen',returnGeometry:true,geometryFormat:'geojson',limit:100}),{signal,limit:5e6,keep:true});
  const seen=new Set();let room=200000;
  return results.flatMap(({id,geometry,properties:p})=>{
    const lines=(geometry?.geometries??[geometry]).flatMap(part=>linesOf(part?.coordinates)).map(line=>line.filter(point=>Number.isFinite(point?.[0])));
    // A straight closure can cross the ride between two of its points: each line is read every 100 metres at least.
    const dense=lines.flatMap(line=>line.flatMap(([lon,lat],i)=>{
      const [x,y]=line[i+1]??[lon,lat],parts=Math.min(300,Math.max(1,Math.ceil(haversine({lon,lat},{lon:x,lat:y})/100)));
      if((room-=parts)<0)throw new Trouble('La réponse du service est illisible.');
      return Array.from({length:parts},(_,n)=>[lon+(x-lon)*n/parts,lat+(y-lat)*n/parts]);
    })),step=Math.ceil(dense.length/2000);
    if(seen.has(id)||!dense.some(([lon,lat],i)=>i%step===0&&near(route,lon,lat).gap<80))return [];
    seen.add(id);
    const own=name=>p?.[name+'_'+language()]||p?.[name+'_fr'];
    // Read when shown: the language may change in the meantime.
    return [{get title(){return plain(own('title')??'Itinéraire cyclable');},get type(){return plain(own('sperrungen_type')??'Fermeture');},get text(){return plain(own('abstract')??'');},get when(){return plain(own('duration')??'');}}];
  });
}
// The official routes under a point of the map.
export async function officialAt({lon,lat},span,{signal}={}){
  const {results=[]}=await json(identify({geometry:[lon-span,lat-span*.7,lon+span,lat+span*.7].map(value=>value.toFixed(5)),geometryType:'esriGeometryEnvelope',layers:'all:ch.astra.veloland',returnGeometry:false,limit:10}),{signal,wait:8000,limit:5e5});
  return results.map(({attributes:a})=>({number:Number(a?.chmobil_route_number)||null,title:plain(a?.chmobil_title??'')})).filter(({title})=>title);
}
