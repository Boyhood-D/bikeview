import {climb} from './route.js';
import {cleanDone} from './training.js';
import {DRIVES,BATTERIES,EXTRAS,driveOf,modesOf} from './systems.js';

// Everything is first on the device: small things in localStorage, rides and photos in IndexedDB.
// With an account, cloud.js keeps a copy of them. What still has to be sent is noted in 'sync', in the same step as the change.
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
    const request=indexedDB.open('bikeview',3);
    request.onupgradeneeded=()=>{for(const name of ['rides','photos','log','trip','sync'])if(!request.result.objectStoreNames.contains(name))request.result.createObjectStore(name,{keyPath:'id'});};
    // Another window still holds an older version: said at once instead of waiting for ever.
    let late=false;request.onblocked=()=>{late=true;opening=null;fail(Error('Storage is held by another window'));};
    request.onsuccess=()=>{if(late){request.result.close();return;}request.result.onversionchange=()=>{request.result.close();opening=null;};done(request.result);};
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
// The records an account keeps, and the note that one of them changed.
export const KEPT=['rides','log','photos'];
const note=(change,kind,local,gone=false)=>{if(KEPT.includes(kind))change.objectStore('sync').put({id:kind+'_'+local,kind,local,gone,n:Math.random()});};
const told=()=>dispatchEvent(new Event('localchange'));
async function alter(tables,work){
  const base=await open();
  await new Promise((done,fail)=>{
    const change=base.transaction([...new Set([...tables,'sync'])],'readwrite');try{work(change);}catch(error){change.abort();fail(error);return;}
    change.oncomplete=()=>done();change.onerror=change.onabort=()=>fail(change.error??Error('Storage refused'));
  });
}
export const put=(table,value)=>alter([table],change=>{change.objectStore(table).put(value);note(change,table,value.id);}).then(()=>{if(KEPT.includes(table))told();});
export const remove=(table,id)=>alter([table],change=>{change.objectStore(table).delete(id);note(change,table,id,true);}).then(()=>{if(KEPT.includes(table))told();});
// From the account: written without a note, and never over a change that was not sent yet.
export const take=(table,id,value)=>value&&value.id!==id?Promise.reject(Error('Another record')):alter([table],change=>{change.objectStore('sync').get(table+'_'+id).onsuccess=({target})=>{if(target.result)return;const store=change.objectStore(table);value?store.put(value):store.delete(id);};});
// Sent: the note goes, unless the record changed again meanwhile.
export const sent=one=>alter([],change=>{const store=change.objectStore('sync');store.get(one.id).onsuccess=({target})=>{if(target.result?.n===one.n)store.delete(one.id);};});
// A new account on this device: what it does not hold yet has to be sent.
export const noteAll=known=>alter(KEPT,change=>{for(const kind of KEPT)change.objectStore(kind).getAllKeys().onsuccess=({target})=>{for(const local of target.result)if(!known.has(kind+'_'+local))note(change,kind,local);};});
// The ride under way becomes an entry of the log, in one step.
// Another ride that started meanwhile is left alone.
export const finish=entry=>alter(['log','trip'],change=>{const trips=change.objectStore('trip'),log=change.objectStore('log');log.getKey(entry.id).onsuccess=({target})=>{if(target.result===undefined)log.put(entry);};trips.get('now').onsuccess=({target})=>{if((target.result?.session??entry.id)===entry.id)trips.delete('now');};note(change,'log',entry.id);}).then(told);
// A ride too short for the log is dropped, never the one another window started.
export const dropTrip=session=>alter(['trip'],change=>{const trips=change.objectStore('trip');trips.get('now').onsuccess=({target})=>{if(target.result?.session===session)trips.delete('now');};});
// A ride already in the log never comes back as one under way, whatever another window writes.
export const holdTrip=trip=>alter(['log','trip'],change=>{change.objectStore('log').getKey(trip.session).onsuccess=({target})=>{if(target.result===undefined)change.objectStore('trip').put(trip);};});
// Several records at once: all of them are kept, or none. What is already there stays as it is.
export async function add(tables){
  const names=Object.keys(tables),base=await open();let added=0,known=0;
  return new Promise((done,fail)=>{
    const change=base.transaction([...names,'sync'],'readwrite');
    try{for(const name of names){const seen=new Set();for(const entry of tables[name]){if(seen.has(entry.id)){known++;continue;}seen.add(entry.id);const store=change.objectStore(name);store.getKey(entry.id).onsuccess=({target})=>{if(target.result!==undefined){known++;return;}added++;store.put(entry);note(change,name,entry.id);};}}}catch(error){change.abort();fail(error);return;}
    change.oncomplete=()=>{done({added,known});told();};change.onerror=change.onabort=()=>fail(change.error??Error('Storage refused'));
  });
}
export async function erase(){
  const tables=['rides','photos','log','trip','sync'];await alter(tables,change=>{for(const table of tables)change.objectStore(table).clear();});
  for(const name of Object.keys(localStorage))if(name.startsWith(KEY))localStorage.removeItem(name);
}

// What is read back is checked: an old or damaged copy never breaks the page.
const between=(value,low,high,fallback)=>typeof value!=='number'&&typeof value!=='string'||value===''?fallback:Number.isFinite(value=Number(value))?Math.min(high,Math.max(low,value)):fallback;
const text=value=>typeof value==='string'?value:'';
const among=(value,list)=>list.includes(value)?value:list[0];
const GROUNDS=['paved','gravel','rough','unknown'];
export const KINDS=['e25','e45','muscle'],TYPES=['trekking','city','road','gravel','mtb','cargo'],MOTORS=['mid','rear','front'];
export function cleanBike(bike){
  const kind=among(bike?.kind,KINDS),powered=kind!=='muscle',bosch=powered&&bike?.system==='bosch';
  const drive=bosch?text(bike.drive)&&Object.hasOwn(DRIVES,bike.drive)&&DRIVES[bike.drive].kinds.includes(kind)?bike.drive:'unknown':null,system=bosch?'bosch':'other';
  const wh=between(bike?.battery?.wh,100,2000,500),model=bosch?BATTERIES.find(([name,size])=>name===bike.battery?.model&&size===wh)?.[0]??null:null;
  return {
    id:typeof bike?.id==='string'&&/^[\w-]{1,79}$/.test(bike.id)?bike.id:crypto.randomUUID(),name:text(bike?.name).trim().slice(0,40)||'Mon vélo',kind,type:among(bike?.type,TYPES),
    weight:between(bike?.weight,5,80,powered?24:13),factor:between(bike?.factor,.6,1.6,1),
    system,drive,battery:powered?{wh,model,health:between(bike?.battery?.health,.5,1,1),extra:driveOf({system,kind,drive})?.system==='smart'?EXTRAS.find(([,size])=>size===bike.battery?.extra)?.[1]??0:0}:null,
    motor:powered?bosch?'mid':among(bike?.motor,MOTORS):null,mode:Object.hasOwn(modesOf({system,kind,drive,allModes:bike?.allModes}),text(bike?.mode))?bike.mode:'tour',
    // Only written when chosen, so that a bike saved before stays the same bike.
    ...bosch&&drive!=='unknown'&&bike.allModes===true&&{allModes:true},
  };
}
const title=value=>text(value).trim().slice(0,80)||'Balade',ident=value=>typeof value==='string'&&/^[\w-]{1,79}$/.test(value);
// Only the sentences BikeView writes itself may be shown and read aloud on the road.
const TURN=/^(Au rond-point, sortie \d{1,2}|Faites demi-tour|(Légèrement|Serrez|Virage serré|Tournez) à (gauche|droite))$/,MARKS=['left','right','turn','round'];
const arrow=text=>/^Au rond/.test(text)?'round':/^Faites/.test(text)?'turn':/gauche$/.test(text)?'left':'right';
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
    if(![lon,lat,ele,dist].every(Number.isFinite)||lon<5.5||lon>11||lat<45.5||lat>48||Math.abs(ele)>10000||dist>2e6||(points.length?dist<=points.at(-1).dist:dist))return null;
    points.push({lon,lat,ele,dist});
  }
  const {surfaces,ways,turns,heights,grounds}=ride.route,end=points.at(-1).dist,part=value=>between(value,0,1,0),size=value=>between(value,0,end,0);
  return {id:ride.id,name:title(ride.name),date:between(ride.date,0,1e14,Date.now()),route:{points,distance:end,heights:heights!==false,...climb(points),
    surfaces:{paved:part(surfaces?.paved),gravel:part(surfaces?.gravel),rough:part(surfaces?.rough),unknown:part(surfaces?.unknown??1)},ways:{path:size(ways?.path),main:size(ways?.main),cycle:size(ways?.cycle),cars:size(ways?.cars),field:size(ways?.field),ferry:size(ways?.ferry)},grounds:cleanGrounds(grounds,end),
    turns:(Array.isArray(turns)?turns:[]).filter(turn=>Number.isFinite(turn?.dist)&&turn.dist>=0&&turn.dist<=end&&MARKS.includes(turn.icon)&&typeof turn.text==='string'&&TURN.test(turn.text)).map(({dist,text})=>({dist,icon:arrow(text),text})).sort((a,b)=>a.dist-b.dist)}};
}
export function cleanLog(ride){
  if(!ident(ride?.id)||![ride.date,ride.distance,ride.seconds].every(value=>Number.isFinite(value)&&value>=0)||ride.date>1e14||ride.distance>2e6||ride.seconds>1e7)return null;
  return {id:ride.id,name:title(ride.name),date:ride.date,distance:ride.distance,ascent:ride.ascent===null?null:between(ride.ascent,0,50000,0),seconds:ride.seconds,bikeId:ident(ride.bikeId)?ride.bikeId:null,used:Number.isFinite(ride.used)?between(ride.used,1,100,null):null};
}
export const cleanRider=rider=>({weight:between(rider?.weight,30,200,70),level:Math.round(between(rider?.level,1,4,1)),luggage:between(rider?.luggage,0,60,3)});

// Who the rider is, in their own words. Empty unless they want it.
const line=(value,limit)=>typeof value==='string'?value.replace(/\s+/g,' ').trim().slice(0,limit):'';
// A drawing by its name, or 'photo'. Absent when nothing was ever chosen: such a phone takes nothing from another.
export const cleanMe=me=>({name:line(me?.name,30),bio:line(me?.bio,160),.../^(photo|(cat|bike)-[a-z]{2,12})$/.test(typeof me?.face==='string'?me.face:'')&&{face:me.face}});

// The workouts that were done. Read again each time: another window may have added one.
export const workouts=()=>cleanDone(read('done',[]));
export function keepWorkouts(list){const kept=write('done',cleanDone(list));told();return kept;}

// Twenty bikes can be added by hand. Two phones that meet in one account may hold more: none is thrown away.
export const ROOM=200;
export const state={
  bikes:[].concat(read('bikes',[])).slice(0,ROOM).map(cleanBike),
  rider:cleanRider(read('rider',{})),
  me:cleanMe(read('me',{})),
  chosen:read('chosen',null),
  get bike(){return this.bikes.find(({id})=>id===this.chosen)??this.bikes[0]??null;},
  // What another window wrote.
  refresh(){this.bikes=[].concat(read('bikes',[])).slice(0,ROOM).map(cleanBike);this.rider=cleanRider(read('rider',{}));this.me=cleanMe(read('me',{}));this.chosen=read('chosen',null);},
  // Apart from the rest: a second window that changes a bike leaves the profile alone.
  keepMe(){const kept=write('me',cleanMe(this.me));told();return kept;},
  save(){
    const saved=[write('bikes',this.bikes),write('rider',this.rider),write('chosen',this.chosen)].every(Boolean);
    dispatchEvent(new Event('profilechange'));
    return saved;
  },
};
