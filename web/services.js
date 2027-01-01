// Every outside service is called from here, with a time limit, a size limit and a way to give up.
import {parseRoute,haversine,bearing,samples} from './route.js';

const ROUTER='https://brouter.de/brouter',SWISS='https://api3.geo.admin.ch/rest/services/',WEATHER='https://api.open-meteo.com/v1/forecast';
export const inSwitzerland=({lon,lat})=>lon>5.9&&lon<10.55&&lat>45.8&&lat<47.85;
export class Trouble extends Error{}

async function load(url,{signal,wait=15000,limit=6e6}={}){
  const late=AbortSignal.timeout(wait),both=signal?AbortSignal.any([signal,late]):late;
  try{
    const response=await fetch(url,{signal:both,credentials:'omit',referrerPolicy:'no-referrer'});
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
async function json(url,options){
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
    const {results=[]}=await json(identify({geometry:`${lon},${lat}`,geometryType:'esriGeometryPoint',layers:'all:ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill',returnGeometry:false}),{signal,wait:6000,limit:5e5});
    const name=(results.find(({attributes})=>attributes?.is_current_jahr)??results[0])?.attributes?.gemname;
    return name?'Près de '+plain(name):null;
  }catch(error){if(signal?.aborted)throw error;return null;}
}

// Routes
const PROFILES={
  city:{calm:'safety',balanced:'trekking',direct:'fastbike-lowtraffic'},trekking:{calm:'safety',balanced:'trekking',direct:'fastbike-lowtraffic'},cargo:{calm:'safety',balanced:'trekking',direct:'fastbike-lowtraffic'},
  road:{calm:'fastbike-verylowtraffic',balanced:'fastbike-lowtraffic',direct:'fastbike'},gravel:{calm:'gravel',balanced:'gravel',direct:'trekking'},mtb:{calm:'mtb',balanced:'mtb',direct:'trekking'},
};
// Fast e-bikes stay on roads and lanes, never on the profiles made of small paths.
export const profileFor=(bike,style)=>(bike.kind==='e45'?PROFILES.road:PROFILES[bike.type])[style];
const place=({lon,lat})=>lon.toFixed(5)+','+lat.toFixed(5);

export function turnsOf(data,along){
  const hints=data?.features?.[0]?.properties?.voicehints;
  return (Array.isArray(hints)?hints:[]).flatMap(hint=>{
    const [index,,exit,,angle]=Array.isArray(hint)?hint.map(Number):[],dist=along[index]?.dist;
    if(dist===undefined||!Number.isFinite(angle))return [];
    const size=Math.abs(angle),word=angle<0?'à gauche':'à droite';
    if(exit)return [{dist,icon:'round',text:`Au rond-point, sortie ${Math.abs(exit)}`}];
    if(size<20)return [];
    return [size>155?{dist,icon:'turn',text:'Faites demi-tour'}:{dist,icon:angle<0?'left':'right',text:size<45?`Légèrement ${word}`:size>120?`Serrez ${word}`:`Tournez ${word}`}];
  });
}
// How much of the way is a path, a main road or a cycle way, in metres.
export function waysOf(data){
  const table=data?.features?.[0]?.properties?.messages,total={path:0,main:0,cycle:0,ferry:0};
  if(!Array.isArray(table?.[0]))return total;
  const tags=table[0].indexOf('WayTags'),length=table[0].indexOf('Distance');
  for(const row of table.slice(1)){
    const way=String(row?.[tags]??''),size=Number(row?.[length])||0;
    if(/highway=(path|footway|pedestrian|steps|track|bridleway)/.test(way)&&!/(mofa|moped)=(yes|designated)/.test(way)||/(mofa|moped)=no/.test(way))total.path+=size;
    if(/route=ferry/.test(way))total.ferry+=size;
    if(/highway=(primary|trunk)(\s|$)/.test(way)&&!/cycleway/.test(way))total.main+=size;
    if(/highway=cycleway|cycleway(:\w+)?=(lane|track)|route_bicycle_\w+=yes/.test(way))total.cycle+=size;
  }
  return total;
}
// A loop is drawn through far points that often lie down a side street: going there and back is cut.
export function withoutSpurs(data){
  const feature=data?.features?.[0],coords=feature?.geometry?.coordinates,props=feature?.properties??{};
  if(!Array.isArray(coords)||coords.length<4)return data;
  const raw=coords.map(([lon,lat])=>({lon,lat})),key=({lon,lat})=>lon+','+lat,along=[0],places=new Map();
  raw.forEach((point,i)=>{if(i)along.push(along[i-1]+haversine(raw[i-1],point));const list=places.get(key(point));if(list)list.push(i);else places.set(key(point),[i]);});
  const total=along.at(-1),cuts=[];
  // Only what comes back by the same road, or the same boat: a real lobe of an eight stays.
  const useless=(i,j)=>{const size=along[j]-along[i];return size<=total*.4&&new Set(raw.slice(i,j+1).map(key)).size<=Math.max((j-i+1)*.6,(j-i+1)/2+.5);};
  for(let i=0;i<raw.length;i++){
    const back=places.get(key(raw[i])).findLast(j=>j>i&&j-i<raw.length-1&&useless(i,j));
    if(back!==undefined){if(along[back]-along[i]>1)cuts.push([i,back]);i=back;}
  }
  if(!cuts.length)return data;
  const cutAt=i=>cuts.find(([from,to])=>i>from&&i<=to),kept=raw.map((_,i)=>i).filter(i=>!cutAt(i)),place=new Map(kept.map((old,i)=>[old,i]));
  const lost=cuts.reduce((sum,[from,to])=>sum+along[to]-along[from],0),joined=new Set(cuts.map(([from])=>from));
  const hints=(Array.isArray(props.voicehints)?props.voicehints:[]).filter(hint=>Array.isArray(hint)&&place.has(hint[0])&&!joined.has(hint[0])).map(([index,...rest])=>[place.get(index),...rest]);
  for(const [from,to] of cuts){
    if(!from||to===raw.length-1)continue;
    const angle=(bearing(raw[to],raw[to+1])-bearing(raw[from-1],raw[from])+540)%360-180;
    if(Math.abs(angle)>=40)hints.push([place.get(from),0,0,0,Math.round(angle)]);
  }
  // Each row of the table ends at one of the points, in order.
  let messages=props.messages,cursor=0;
  if(Array.isArray(messages?.[0])){
    const [x,y]=['Longitude','Latitude'].map(name=>messages[0].indexOf(name)),micro=value=>Math.round(value*1e6);
    messages=messages.filter((row,n)=>{
      if(!n||!Array.isArray(row))return true;
      let i=cursor;while(i<raw.length&&(micro(raw[i].lon)!==Number(row[x])||micro(raw[i].lat)!==Number(row[y])))i++;
      if(i===raw.length)return true;
      cursor=i;return !cutAt(i);
    });
  }
  const length=Number(props['track-length']);
  return {features:[{geometry:{coordinates:kept.map(i=>coords[i])},properties:{...props,messages,voicehints:hints.sort((a,b)=>a[0]-b[0]),'track-length':length>0?length*(1-lost/total):undefined}}]};
}
async function routed(values,signal,{tidy=value=>value}={}){
  const {ok,status,text}=await load(link(ROUTER,{format:'geojson',alternativeidx:0,timode:2,...values}),{signal,wait:40000,limit:2e7});
  if(!ok||!text.trimStart().startsWith('{')){
    if(/not mapped|position/i.test(text))throw new Trouble('Un des points est trop loin d’une route ou d’un chemin. Déplacez-le un peu.');
    if(status===429||status===503)throw new Trouble('Le service d’itinéraires est très demandé. Attendez une minute et réessayez.');
    throw new Trouble('Aucun itinéraire trouvé entre ces points.');
  }
  let data,route;
  try{data=tidy(JSON.parse(text));route=parseRoute(data);}catch{throw new Trouble('Cet itinéraire sort de Suisse ou n’est pas utilisable.');}
  // Turn positions follow the raw points of the answer.
  let at=0;const raw=data.features[0].geometry.coordinates.map(([lon,lat])=>({lon,lat}));
  const along=raw.map((point,i)=>({dist:at+=i?haversine(raw[i-1],point):0}));
  for(const point of along)point.dist*=route.distance/(at||1);
  return {...route,turns:turnsOf(data,along),ways:waysOf(data)};
}
export const planRoute=(stops,bike,style,{signal}={})=>routed({lonlats:stops.map(place).join('|'),profile:profileFor(bike,style)},signal);

// Three directions, one after the other, to stay gentle with a free service.
export async function planLoops(start,target,bike,style,{signal,turn=0,onRoute}={}){
  const found=[],scale=5.6;let trouble=null;
  for(const part of [0,120,240]){
    const loop=size=>routed({lonlats:place(start),profile:profileFor(bike,style),engineMode:4,direction:Math.round(part+turn)%360,roundTripDistance:Math.round(Math.min(30000,Math.max(300,size)))},signal,{tidy:withoutSpurs});
    try{
      let route=await loop(target/scale);
      const ratio=route.distance/target;
      // Hills and lakes change the length: one correction is enough.
      if(ratio<.78||ratio>1.25){
        const second=await loop(target/scale/ratio).catch(error=>{if(signal?.aborted)throw error;return null;});
        if(second&&Math.abs(second.distance-target)<Math.abs(route.distance-target))route=second;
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
export function readHour(hourly,time){
  const times=hourly?.time,at=times?.findLastIndex(value=>value*1000<=time)??-1;
  if(at<0||time-times[at]*1000>36e5)return null;
  const next=Math.min(at+1,times.length-1),part=next>at?(time/1000-times[at])/(times[next]-times[at]):0;
  const from=(model,name,i)=>hourly[name+'_'+model]?.[i]??(model==='best_match'?hourly[name]?.[i]:null);
  const value=(name,i)=>{for(const model of MODELS){const found=from(model,name,i);if(Number.isFinite(found))return found;}return null;};
  const between=name=>{const a=value(name,at),b=value(name,next);return a===null?b:b===null?a:a+(b-a)*part;};
  const temp=between('temperature_2m');if(temp===null)return null;
  // Wind turns as well as it grows: speed and direction are read together, from the same model.
  const arrow=i=>{for(const model of MODELS){const speed=from(model,'wind_speed_10m',i),angle=from(model,'wind_direction_10m',i);if(Number.isFinite(speed)&&Number.isFinite(angle))return [speed*Math.sin(angle*Math.PI/180),speed*Math.cos(angle*Math.PI/180)];}return null;};
  const a=arrow(at)??arrow(next)??[0,0],b=arrow(next)??a,x=a[0]+(b[0]-a[0])*part,y=a[1]+(b[1]-a[1])*part;
  // Rain is the sum of the hour that ends at the given time.
  const rainAt=part>0?next:at;
  return {temp,feels:between('apparent_temperature')??temp,rain:value('precipitation',rainAt)??0,rainChance:value('precipitation_probability',rainAt)??0,wind:Math.hypot(x,y),windFrom:(Math.atan2(x,y)*180/Math.PI+360)%360,gust:between('wind_gusts_10m')??0,code:value('weather_code',part>.5?next:at)??0};
}
// The answer covers whole days, so passage times can be refined afterwards without asking again.
export async function forecast(route,start,timeAt,{signal}={}){
  const now=Date.now(),length=route.points.at(-1).dist;
  if(start.getTime()<now-36e5)throw new Trouble('L’heure de départ est passée : pas de prévision.');
  if(start.getTime()+timeAt(length)*1000>now+6.5*864e5)throw new Trouble('Les prévisions s’arrêtent à une semaine. Revenez plus près du départ.');
  const places=samples(route.points,Math.min(13,Math.max(5,Math.ceil(route.distance/3000)+1)));
  const answer=await json(link(WEATHER,{latitude:places.map(({lat})=>lat.toFixed(3)),longitude:places.map(({lon})=>lon.toFixed(3)),elevation:places.map(({ele})=>route.heights===false?'nan':Math.round(ele)),models:MODELS,
    hourly:'temperature_2m,apparent_temperature,precipitation,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m',daily:'sunrise,sunset',timezone:'Europe/Zurich',timeformat:'unixtime',forecast_days:8}),{signal,wait:12000,limit:4e6});
  const list=[].concat(answer);
  const daily=list[0]?.daily,days=name=>daily?.[name]??daily?.[name+'_best_match']??daily?.[name+'_meteoswiss_icon_seamless'],date=value=>value.toLocaleDateString('en-CA',{timeZone:'Europe/Zurich'}),same=value=>date(new Date(value*1000))===date(start),at=days('sunrise')?.findIndex(same)??-1;
  const sunrise=days('sunrise')?.[at]*1000,sunset=days('sunset')?.[at]*1000;
  return timeAt=>{
    const end=start.getTime()+timeAt(length)*1000,hours=places.flatMap((point,i)=>{
      const time=new Date(start.getTime()+timeAt(point.dist)*1000),read=readHour(list[i]?.hourly,Math.max(time.getTime(),(list[i]?.hourly?.time?.[0]??0)*1000));
      return read?[{time,dist:point.dist,ele:point.ele,...read}]:[];
    });
    if(!hours.length)throw new Trouble('Aucune prévision pour cette heure.');
    return {hours,night:end>sunset-18e5||start.getTime()<sunrise,sunset:sunset>0?new Date(sunset):null};
  };
}

// Around the route
const flat=value=>Array.isArray(value?.[0])?value.flatMap(flat):[value];
const traces=new WeakMap();
function near(route,lon,lat){
  if(!traces.has(route))traces.set(route,samples(route.points,Math.min(900,Math.max(40,Math.round(route.distance/60)))));
  let gap=Infinity,dist=0;
  for(const point of traces.get(route)){const far=haversine(point,{lon,lat});if(far<gap){gap=far;dist=point.dist;}}
  return {gap,dist};
}
export async function stationsNear(route,{signal}={}){
  const count=Math.min(7,Math.max(2,Math.ceil(route.distance/7000))),found=new Map();
  const answers=await Promise.allSettled(samples(route.points,count).map(({lon,lat})=>json(identify({geometry:[lon-.045,lat-.03,lon+.045,lat+.03].map(value=>value.toFixed(4)),geometryType:'esriGeometryEnvelope',layers:'all:ch.bav.haltestellen-oev',returnGeometry:true,geometryFormat:'geojson',limit:200}),{signal,limit:2e6})));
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
  let [west,south,east,north]=[180,90,-180,-90];
  for(const {lon,lat} of route.points){west=Math.min(west,lon);east=Math.max(east,lon);south=Math.min(south,lat);north=Math.max(north,lat);}
  const {results=[]}=await json(identify({geometry:[west,south,east,north].map(value=>value.toFixed(4)),geometryType:'esriGeometryEnvelope',layers:'all:ch.astra.veloland-sperrungen_umleitungen,ch.astra.mountainbikeland-sperrungen_umleitungen',returnGeometry:true,geometryFormat:'geojson',limit:100}),{signal,limit:5e6});
  const seen=new Set();
  return results.flatMap(({id,geometry,properties:p})=>{
    const spots=flat(geometry?.coordinates??geometry?.geometries?.flatMap(part=>part.coordinates)??[]).filter(point=>Number.isFinite(point?.[0])),step=Math.ceil(spots.length/60);
    if(seen.has(id)||!spots.some(([lon,lat],i)=>i%step===0&&near(route,lon,lat).gap<80))return [];
    seen.add(id);
    return [{title:plain(p?.title_fr??'Itinéraire cyclable'),type:plain(p?.sperrungen_type_fr??'Fermeture'),text:plain(p?.abstract_fr??''),when:plain(p?.duration_fr??'')}];
  });
}
// The official routes under a point of the map.
export async function officialAt({lon,lat},span,{signal}={}){
  const {results=[]}=await json(identify({geometry:[lon-span,lat-span*.7,lon+span,lat+span*.7].map(value=>value.toFixed(5)),geometryType:'esriGeometryEnvelope',layers:'all:ch.astra.veloland',returnGeometry:false,limit:10}),{signal,wait:8000,limit:5e5});
  return results.map(({attributes:a})=>({number:Number(a?.chmobil_route_number)||null,title:plain(a?.chmobil_title??'')})).filter(({title})=>title);
}
