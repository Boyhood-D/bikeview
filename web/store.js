import {climb} from './route.js';
import {DRIVES,BATTERIES,EXTRAS,driveOf,modesOf} from './systems.js';

// Everything stays on the device: small things in localStorage, rides and photos in IndexedDB.
const KEY='bikeview-';
export function read(name,fallback){
  try{const raw=localStorage.getItem(KEY+name);return raw&&raw.length<1e6?JSON.parse(raw)??fallback:fallback;}catch{return fallback;}
}
export function write(name,value){
  try{localStorage.setItem(KEY+name,JSON.stringify(value));return true;}catch{return false;}
}

let opening;
function open(){
  return opening??=new Promise((done,fail)=>{
    const request=indexedDB.open('bikeview',2);
    request.onupgradeneeded=()=>{for(const name of ['rides','photos','log','trip'])if(!request.result.objectStoreNames.contains(name))request.result.createObjectStore(name,{keyPath:'id'});};
    request.onsuccess=()=>{request.result.onversionchange=()=>{request.result.close();opening=null;};done(request.result);};
    request.onerror=()=>{opening=null;fail(request.error);};
  });
}
async function run(table,mode,work){
  const base=await open();
  return new Promise((done,fail)=>{
    const change=base.transaction(table,mode),request=work(change.objectStore(table));
    change.oncomplete=()=>done(request.result);
    change.onerror=change.onabort=()=>fail(change.error??Error('Storage refused'));
  });
}
export const all=table=>run(table,'readonly',store=>store.getAll());
export const get=(table,id)=>run(table,'readonly',store=>store.get(id));
export const put=(table,value)=>run(table,'readwrite',store=>store.put(value));
export const remove=(table,id)=>run(table,'readwrite',store=>store.delete(id));
// The ride under way becomes an entry of the log, in one step.
export async function finish(entry){
  const base=await open();
  return new Promise((done,fail)=>{
    const change=base.transaction(['log','trip'],'readwrite');change.objectStore('log').put(entry);change.objectStore('trip').delete('now');
    change.oncomplete=()=>done();change.onerror=change.onabort=()=>fail(change.error??Error('Storage refused'));
  });
}
// Several records at once: all of them are kept, or none. What is already there stays as it is.
export async function add(tables){
  const names=Object.keys(tables),base=await open();let added=0,known=0;
  return new Promise((done,fail)=>{
    const change=base.transaction(names,'readwrite');
    for(const name of names)for(const entry of tables[name]){const store=change.objectStore(name);store.getKey(entry.id).onsuccess=({target})=>{if(target.result!==undefined){known++;return;}added++;store.put(entry);};}
    change.oncomplete=()=>done({added,known});change.onerror=change.onabort=()=>fail(change.error??Error('Storage refused'));
  });
}
export async function erase(){
  for(const table of ['rides','photos','log','trip'])await run(table,'readwrite',store=>store.clear());
  for(const name of Object.keys(localStorage))if(name.startsWith(KEY))localStorage.removeItem(name);
}

// What is read back is checked: an old or damaged copy never breaks the page.
const between=(value,low,high,fallback)=>value===null||value===undefined||value===''?fallback:Number.isFinite(value=Number(value))?Math.min(high,Math.max(low,value)):fallback;
const among=(value,list)=>list.includes(value)?value:list[0];
const GROUNDS=['paved','gravel','rough','unknown'];
export const KINDS=['e25','e45','muscle'],TYPES=['trekking','city','road','gravel','mtb','cargo'],MOTORS=['mid','rear','front'];
export function cleanBike(bike){
  const kind=among(bike?.kind,KINDS),powered=kind!=='muscle',bosch=powered&&bike?.system==='bosch';
  const drive=bosch?Object.hasOwn(DRIVES,bike.drive)&&DRIVES[bike.drive].kinds.includes(kind)?bike.drive:'unknown':null,system=bosch?'bosch':'other';
  const wh=between(bike?.battery?.wh,100,2000,500),model=bosch?BATTERIES.find(([name,size])=>name===bike.battery?.model&&size===wh)?.[0]??null:null;
  return {
    id:typeof bike?.id==='string'&&bike.id.length<80?bike.id:crypto.randomUUID(),name:String(bike?.name??'').trim().slice(0,40)||'Mon vélo',kind,type:among(bike?.type,TYPES),
    weight:between(bike?.weight,5,80,powered?24:13),factor:between(bike?.factor,.6,1.6,1),
    system,drive,battery:powered?{wh,model,health:between(bike?.battery?.health,.5,1,1),extra:driveOf({system,kind,drive})?.system==='smart'?EXTRAS.find(([,size])=>size===bike.battery?.extra)?.[1]??0:0}:null,
    motor:powered?bosch?'mid':among(bike?.motor,MOTORS):null,mode:Object.hasOwn(modesOf({system,kind,drive}),bike?.mode)?bike.mode:'tour',
  };
}
const title=value=>String(value??'').trim().slice(0,80)||'Balade',ident=value=>typeof value==='string'&&value.length>0&&value.length<80;
// Only the sentences BikeView writes itself may be shown and read aloud on the road.
const TURN=/^(Au rond-point, sortie \d{1,2}|Faites demi-tour|(Légèrement|Serrez|Virage serré|Tournez) à (gauche|droite))$/,MARKS=['left','right','turn','round'];
// Rides kept by an older version have no place for each ground: they show it as not known.
function cleanGrounds(list,end){
  const kept=[];let at=0;
  for(const {to,kind} of (Array.isArray(list)?list:[]).slice(0,20000).filter(Boolean))if(Number.isFinite(to)&&to>at&&GROUNDS.includes(kind)){at=Math.min(end,to);kept.push({to:at,kind});}
  if(at<end-1)kept.push({to:end,kind:'unknown'});
  return kept;
}
export function cleanRide(ride){
  const from=ride?.route?.points;if(!ident(ride?.id)||!Array.isArray(from)||from.length<2||from.length>60000)return null;
  const points=[];
  for(const point of from){
    const {lon,lat,ele,dist}=point??{};
    if(![lon,lat,ele,dist].every(Number.isFinite)||lon<5.5||lon>11||lat<45.5||lat>48||Math.abs(ele)>10000||dist<0||points.length&&dist<=points.at(-1).dist)return null;
    points.push({lon,lat,ele,dist});
  }
  const {surfaces,ways,turns,heights,grounds}=ride.route,end=points.at(-1).dist,part=value=>between(value,0,1,0),size=value=>between(value,0,end,0);
  return {id:ride.id,name:title(ride.name),date:between(ride.date,0,1e14,Date.now()),route:{points,distance:end,heights:heights!==false,...climb(points),
    surfaces:{paved:part(surfaces?.paved),gravel:part(surfaces?.gravel),rough:part(surfaces?.rough),unknown:part(surfaces?.unknown??1)},ways:{path:size(ways?.path),main:size(ways?.main),cycle:size(ways?.cycle),cars:size(ways?.cars),field:size(ways?.field)},grounds:cleanGrounds(grounds,end),
    turns:(Array.isArray(turns)?turns:[]).filter(turn=>Number.isFinite(turn?.dist)&&turn.dist>=0&&turn.dist<=end&&MARKS.includes(turn.icon)&&typeof turn.text==='string'&&TURN.test(turn.text)).map(({dist,icon,text})=>({dist,icon,text})).sort((a,b)=>a.dist-b.dist)}};
}
export function cleanLog(ride){
  if(!ident(ride?.id)||![ride.date,ride.distance,ride.seconds].every(value=>Number.isFinite(value)&&value>=0)||ride.date>1e14||ride.distance>2e6||ride.seconds>1e7)return null;
  return {id:ride.id,name:title(ride.name),date:ride.date,distance:ride.distance,ascent:between(ride.ascent,0,50000,0),seconds:ride.seconds,bikeId:ident(ride.bikeId)?ride.bikeId:null,used:Number.isFinite(ride.used)?between(ride.used,1,100,null):null};
}
export const cleanRider=rider=>({weight:between(rider?.weight,30,200,70),level:Math.round(between(rider?.level,1,4,1)),luggage:between(rider?.luggage,0,60,3)});

// Who the rider is, in their own words. Empty unless they want it.
const line=(value,limit)=>typeof value==='string'?value.replace(/\s+/g,' ').trim().slice(0,limit):'';
export const cleanMe=me=>({name:line(me?.name,30),bio:line(me?.bio,160)});

export const state={
  bikes:[].concat(read('bikes',[])).slice(0,20).map(cleanBike),
  rider:cleanRider(read('rider',{})),
  me:cleanMe(read('me',{})),
  chosen:read('chosen',null),
  get bike(){return this.bikes.find(({id})=>id===this.chosen)??this.bikes[0]??null;},
  // Apart from the rest: a second window that changes a bike leaves the profile alone.
  keepMe(){return write('me',cleanMe(this.me));},
  save(){
    const saved=[write('bikes',this.bikes),write('rider',this.rider),write('chosen',this.chosen)].every(Boolean);
    dispatchEvent(new Event('profilechange'));
    return saved;
  },
};
