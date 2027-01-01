// The optional account: an address, a password, and a copy of the records kept by Firebase (Google) in Zurich.
// Plain requests, no library. Nothing leaves before someone signs in and confirms the address.
import {state,read,write,all,get,take,sent,noteAll,erase,KEPT,ROOM,cleanBike,cleanRider,cleanMe,cleanRide,cleanLog,workouts} from './store.js';
import {cleanDone,FRESH} from './training.js';

// These three values name the project. They are public: the rules in firestore.rules protect the data, not the key.
const KEY='AIzaSyD417DbhyWg7cvn-_t8EGr9pOOtF6n3dVI',ROOT='projects/bikeview-switzerland/databases/(default)/documents';
const AUTH='https://identitytoolkit.googleapis.com/v1/accounts:',TOKEN='https://securetoken.googleapis.com/v1/token',BASE='https://firestore.googleapis.com/v1/'+ROOT;
const HOME=globalThis.location?new URL('./',location.href).href:'',PAGE=20,LIMIT=900000;
export const SHORTEST=10;

export const cloud={
  get account(){const kept=read('account',null);return typeof kept?.uid==='string'&&typeof kept.email==='string'?kept:null;},
  // off, wait (address to confirm), busy, ok, late (will try again), lost (sign in again)
  status:'off',at:read('synced',0),waiting:0,tooBig:0,mailed:true,
};
const tell=(status=cloud.status)=>{cloud.status=status;dispatchEvent(new Event('cloudchange'));};
cloud.status=!cloud.account?'off':!cloud.account.refresh?'lost':cloud.account.verified?'late':'wait';

export class Refused extends Error{constructor(code){super(code);this.code=code;}}
async function ask(url,{body,headers={},method='POST'}={}){
  const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),60000);
  try{
    const answer=await fetch(url,{method,body:body&&(typeof body==='string'?body:JSON.stringify(body)),headers:{...typeof body==='string'?{'Content-Type':'application/x-www-form-urlencoded'}:body?{'Content-Type':'application/json'}:{},...headers},credentials:'omit',cache:'no-store',signal:stop.signal});
    const data=await answer.json().catch(()=>null),fault=Array.isArray(data)?data[0]?.error:data?.error;
    if(!answer.ok||fault)throw new Refused(String(fault?.status&&url.startsWith(BASE)?fault.status:fault?.message??answer.status).split(' ')[0]);
    return data;
  }catch(error){throw error instanceof Refused?error:new Refused('OFFLINE');}
  finally{clearTimeout(timer);}
}
const auth=(name,body)=>ask(`${AUTH}${name}?key=${KEY}`,{body,headers:name==='sendOobCode'?{'X-Firebase-Locale':window.bikeviewSettings.language()}:{}});

// The short pass stays in memory. Only the one that renews it is kept on the device.
let pass=null;
// The account this window works for. Another window may change it: this one then starts again.
let owner=cloud.account?.uid??null;
const stranger=()=>(cloud.account?.uid??null)!==owner;
const claims=token=>{try{return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')),one=>one.charCodeAt(0))));}catch{return {};}};
function keep(uid,email,idToken,refresh){
  const {email_verified:verified,exp}=claims(idToken);pass={uid,token:idToken,until:(exp??0)*1000-120000,verified:verified===true};
  if(!write('account',{uid,email,refresh,verified:verified===true}))throw new Refused('STORAGE');
  owner=uid;
}
let renewing=null;
function token(fresh=false){
  const account=cloud.account;if(!account?.refresh)throw new Refused('SIGNED_OUT');
  // Another window may have signed in again meanwhile: its newer pass is never touched.
  const current=()=>cloud.account?.uid===account.uid&&cloud.account.refresh===account.refresh;
  if(!fresh&&pass?.uid===account.uid&&pass.until>Date.now())return pass.token;
  return renewing??=(async()=>{
    try{
      const answer=await ask(`${TOKEN}?key=${KEY}`,{body:`grant_type=refresh_token&refresh_token=${encodeURIComponent(account.refresh)}`});
      if(!current())throw new Refused(cloud.account?.uid===account.uid?'BUSY':'SIGNED_OUT');
      keep(account.uid,account.email,answer.id_token,answer.refresh_token);return pass.token;
    }catch(error){
      // A new password, or an account that is gone, ends the session. The records stay on the device.
      if(/^(TOKEN_EXPIRED|USER_|INVALID_REFRESH_TOKEN|INVALID_GRANT_TYPE)/.test(error.code)&&current()){pass=null;write('account',{...cloud.account,refresh:null});tell('lost');}
      throw error;
    }finally{renewing=null;}
  })();
}

const letter=async()=>auth('sendOobCode',{requestType:'VERIFY_EMAIL',idToken:await token(),continueUrl:HOME});
// The records of a confirmed account are never handed to another one.
const held=uid=>{const before=cloud.account;return Boolean(before?.verified&&before.uid!==uid);};
// One window at a time touches the records, whether it sends, replaces or erases them.
const alone=work=>navigator.locks?navigator.locks.request('bikeview-sync',work):work();
const clear=async()=>{await settled();await alone(erase);reload();write('notice',1);};
// Tells whether the email left.
export async function signUp(email,password,{replace=false}={}){
  if(held()&&!replace)return 'other';
  const made=await auth('signUp',{email,password,returnSecureToken:true});
  if(held()){if(!replace)return 'other';await clear();}
  keep(made.localId,made.email??email,made.idToken,made.refreshToken);write('link',null);tell('wait');
  return cloud.mailed=await letter().then(()=>true,()=>false);
}
// Answers 'other' when this device still holds the records of another account: nothing is mixed.
export async function signIn(email,password,{replace=false}={}){
  const found=await auth('signInWithPassword',{email,password,returnSecureToken:true}),before=cloud.account;
  if(held(found.localId)){if(!replace)return 'other';await clear();}
  else if(before?.uid!==found.localId)write('link',null);
  keep(found.localId,found.email??email,found.idToken,found.refreshToken);
  if(!pass.verified){tell('wait');cloud.mailed=await letter().then(()=>true,()=>false);return 'wait';}
  await sync();return cloud.status;
}
export const again=()=>letter().then(()=>{cloud.mailed=true;});
// The answer is the same whether the address has an account or not.
export const forgotten=email=>auth('sendOobCode',{requestType:'PASSWORD_RESET',email,continueUrl:HOME}).catch(error=>{if(error.code!=='EMAIL_NOT_FOUND')throw error;});
export async function confirmed(){
  await token(true);if(!pass.verified)return false;
  sync();return true;
}

// Records travel as compressed bytes. A device that cannot compress sends them as they are.
const bytesOf=async stream=>new Uint8Array(await new Response(stream).arrayBuffer());
export async function pack(value){
  const plain=new Blob([JSON.stringify(value)]);
  return globalThis.CompressionStream?bytesOf(plain.stream().pipeThrough(new CompressionStream('gzip'))):new Uint8Array(await plain.arrayBuffer());
}
export async function unpack(bytes){
  let plain=bytes;
  if(bytes[0]===31&&bytes[1]===139){
    if(!globalThis.DecompressionStream)throw new Refused('OLD_BROWSER');
    const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(),parts=[];let size=0;
    for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4e7){reader.cancel();throw Error('Too large');}parts.push(value);}
    plain=new Uint8Array(await new Blob(parts).arrayBuffer());
  }
  return JSON.parse(new TextDecoder().decode(plain));
}
const toText=bytes=>{let text='';for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(text);};
const toBytes=text=>Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),one=>one.charCodeAt(0));
// A metre is enough for a height and ten centimetres for a place: a long ride stays light.
const light=ride=>({...ride,route:{...ride.route,points:ride.route.points.map(({lon,lat,ele,dist})=>[+lon.toFixed(6),+lat.toFixed(6),+ele.toFixed(1),+dist.toFixed(1)])}});
const full=ride=>({...ride,route:{...ride?.route,points:ride?.route?.points?.map?.(point=>Array.isArray(point)?{lon:point[0],lat:point[1],ele:point[2],dist:point[3]}:point)}});
// Two points so close that they would become one: the ride then travels as it is.
// A ride that could not be read back is not sent: it stays here, and the page says so.
const safe=ride=>{const slim=light(ride),turns=one=>cleanRide(one)?.route.turns.length,own=turns(ride);if(own===undefined)throw Error('Damaged ride');return turns(full(slim))===own?slim:ride;};
async function photoOf(blob){
  if(blob.size<=LIMIT*.8)return new Uint8Array(await blob.arrayBuffer());
  const picture=await createImageBitmap(blob),scale=Math.min(1,1000/Math.max(picture.width,picture.height)),canvas=Object.assign(document.createElement('canvas'),{width:Math.round(picture.width*scale),height:Math.round(picture.height*scale)});
  canvas.getContext('2d').drawImage(picture,0,0,canvas.width,canvas.height);picture.close();
  return new Uint8Array(await (await new Promise(done=>canvas.toBlob(done,'image/jpeg',.72))).arrayBuffer());
}
const cargo=async(kind,entry)=>kind==='photos'?photoOf(entry.blob):pack(kind==='rides'?safe(entry):entry);
async function opened(kind,local,bytes){
  const entry=kind==='photos'?{id:local,blob:new Blob([bytes],{type:'image/jpeg'})}:kind==='rides'?cleanRide(full(await unpack(bytes))):cleanLog(await unpack(bytes));
  if(entry?.id!==local)throw Error('Damaged record');
  return entry;
}

const store=async(path,body,method)=>ask(BASE+path,{body,method,headers:{Authorization:'Bearer '+await token()}});
const stamp=[{fieldPath:'changed',setToServerValue:'REQUEST_TIME'}],home=uid=>`${ROOT}/users/${uid}`;

// The profile, the bikes and the choices are one small record. What changed here since the last time wins, the rest follows the account.
const SETTINGS=['theme','motion','text','opening','line','lang','voice','awake','overlay','base','zoom','vibrate','tint','focus'];
// The order of the fields means nothing.
const plain=value=>Array.isArray(value)?value.map(plain):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,plain(value[key])])):value;
const same=(a,b)=>JSON.stringify(plain(a))===JSON.stringify(plain(b));
// Says that the workouts of 0.12.0 are known here. An older app drops this mark, as it drops those workouts.
const MOVES=1;
const local=()=>({me:cleanMe(read('me',{})),rider:cleanRider(read('rider',{})),bikes:[].concat(read('bikes',[])).map(cleanBike),chosen:read('chosen',null),plan:read('plan',{}),days:read('days',3),done:workouts(),moves:MOVES,settings:Object.fromEntries(SETTINGS.map(name=>[name,read('settings',{})[name]??window.bikeviewSettings.get(name)]))});
// A version before 0.8.0 knows no workouts: what it leaves out is not taken back.
// A workout done on either side counts once. One taken back on a side goes from the other too.
const doneOf=(was,here=[],there=[],knows=true)=>{const kept=({id})=>!knows&&FRESH.has(id),dates=list=>new Set((list??[]).map(({date})=>date)),old=dates(was),a=dates(here),b=dates(there);return cleanDone([...here,...there.filter(({date})=>!a.has(date))].filter(one=>{const {date}=one;return !old.has(date)||a.has(date)&&b.has(date)||kept(one)&&a.has(date);}));};
// Settings that came later: a device that has just learned them has not chosen anything yet.
const BEFORE={tint:'forest',focus:'ride',effort:'medium'};
export function merge(base,mine,theirs){
  if(!theirs)return mine;
  const pick=(was,here,there)=>base&&!same(was,here)?here:there??here,fields=name=>Object.fromEntries([...new Set([...Object.keys(theirs[name]??{}),...Object.keys(mine[name]??{})])].map(key=>[key,pick(base?.[name]?.[key]??BEFORE[key],mine[name]?.[key]??BEFORE[key],theirs[name]?.[key])]));
  const bikes=[],by=list=>new Map((list??[]).map(bike=>[bike.id,bike])),was=by(base?.bikes),here=by(mine.bikes),there=by(theirs.bikes);
  for(const id of new Set([...there.keys(),...here.keys()])){
    const old=was.get(id),a=here.get(id),b=there.get(id);
    // Deleted on one side: it goes, unless the other side changed it since.
    if(!a){if(!old||!same(old,b))bikes.push(b);}
    else if(!b){if(!old||!same(old,a))bikes.push(a);}
    // A name changed here and a weight changed there are both kept.
    else if(old&&(!same(old.kind,a.kind)||!same(old.system,a.system)))bikes.push(a);
    else if(old&&(!same(old.kind,b.kind)||!same(old.system,b.system)))bikes.push(b);
    else if(old){const join=(was,here,there)=>Object.fromEntries(Object.keys({...there,...here}).map(key=>[key,same(was?.[key],here[key])?there[key]:here[key]]));const bike=join(old,a,b);if(old.battery&&a.battery&&b.battery)bike.battery=join(old.battery,a.battery,b.battery);bikes.push(bike);}
    else bikes.push(b);
  }
  const me=fields('me');
  // A picture taken away on another device goes from here too. Before 0.12.0 a missing one only meant an older app.
  if(theirs.moves>=MOVES&&theirs.me&&base?.me?.face&&!theirs.me.face&&same(base.me.face,mine.me?.face))delete me.face;
  if(!base)for(const key of ['name','bio'])me[key]=theirs.me?.[key]||mine.me?.[key]||'';
  return {me,rider:fields('rider'),bikes,chosen:pick(base?.chosen,mine.chosen,theirs.chosen),plan:fields('plan'),days:pick(base?.days,mine.days,theirs.days),done:doneOf(base?.done,mine.done,theirs.done??base?.done,theirs.moves>=MOVES),moves:MOVES,settings:fields('settings')};
}
let quiet=false;
function apply(next){quiet=true;try{place(next);}finally{quiet=false;}}
function place(next){
  state.me=cleanMe(next.me);state.rider=cleanRider(next.rider);state.bikes=(Array.isArray(next.bikes)?next.bikes:[]).slice(0,ROOM).map(cleanBike);state.chosen=typeof next.chosen==='string'?next.chosen:null;
  for(const name of SETTINGS)if(window.bikeviewSettings.get(name)!==next.settings?.[name])window.bikeviewSettings.set(name,next.settings?.[name]);
  if(![write('plan',next.plan&&typeof next.plan==='object'?next.plan:{}),write('days',next.days),write('done',cleanDone(next.done)),state.save(),state.keepMe()].every(Boolean))throw new Refused('STORAGE');
}
const mark=({uid,since,base,ready})=>{if(!write('link',{uid,since,base,ready}))throw new Refused('STORAGE');};
async function profile(uid,link){
  for(let tries=0;tries<4;tries++){
    const found=await store(`/users/${uid}`,undefined,'GET').catch(error=>{if(error.code==='NOT_FOUND')return null;throw error;});
    const theirs=found?await unpack(toBytes(found.fields.data.bytesValue)):null;
    // The ordinary bike given to someone who left the questions out does not follow into the account.
    const mine=local(),own=mine.bikes;if(link.fresh&&!link.base&&theirs?.bikes?.length&&read('skipped','')===JSON.stringify([state.bikes,state.rider]))mine.bikes=[];
    const next=merge(link.base,mine,theirs);
    if(!same(next,mine)||!same(own,next.bikes)){moved=true;apply(next);}
    // From here on, only what differs from the account is a change of this device, even if sending fails.
    if(theirs){link.base=theirs;mark(link);}
    if(theirs&&same(next,theirs)){link.base=next;return;}
    try{
      await store(':commit',{writes:[{update:{name:home(uid),fields:{data:{bytesValue:toText(await pack(next))},v:{integerValue:'1'}}},updateTransforms:stamp,currentDocument:found?{updateTime:found.updateTime}:{exists:false}}]});
      link.base=next;return;
    }catch(error){if(!/^(FAILED_PRECONDITION|ALREADY_EXISTS|ABORTED|NOT_FOUND)$/.test(error.code))throw error;}
  }
  throw new Refused('BUSY');
}
async function receive(kind,own,fields){
  let entry;
  try{entry=fields.gone.booleanValue?null:await opened(kind,own,toBytes(fields.data.bytesValue));}
  catch(error){if(error.code==='OLD_BROWSER')throw error;return;}
  // Only a damaged record can be skipped. A failed write must be retried.
  try{await take(kind,own,entry);moved=true;}
  catch(error){if(error?.message!=='Another record')throw new Refused('STORAGE');}
}
// What changed in the account since the last time, oldest first. A minute is read twice: a record may arrive late.
async function pull(uid,link,known){
  const from=link.since?new Date(Date.parse(link.since)-60000).toISOString():null;
  const page=async structuredQuery=>(await store(`/users/${uid}:runQuery`,{structuredQuery})).map(({document})=>document).filter(Boolean);
  const unseen=({name,updateTime})=>!updateTime||seen.get(name.split('/').pop())!==updateTime;
  let after=null;
  for(;;){
    const query={from:[{collectionId:'items'}],orderBy:[{field:{fieldPath:'changed'}},{field:{fieldPath:'__name__'}}],limit:PAGE,
      ...from&&{where:{fieldFilter:{field:{fieldPath:'changed'},op:'GREATER_THAN_OR_EQUAL',value:{timestampValue:from}}}},...after&&{startAt:{values:after,before:false}}};
    // Check each page before downloading photos and rides in the overlap again.
    let found=link.fresh?null:await page({...query,select:{fields:[{fieldPath:'changed'}]}});
    if(!found||found.some(unseen))found=await page(query);
    for(const doc of found){
      const {name,fields,updateTime}=doc,id=name.split('/').pop();known.add(id);
      if(unseen(doc)){
        const kind=fields.kind.stringValue;
        if(KEPT.includes(kind)){await receive(kind,id.slice(kind.length+1),fields);seen.set(id,updateTime);}
      }
      link.since=fields.changed.timestampValue;
      after=[{timestampValue:link.since},{referenceValue:name}];
    }
    if(found.length<PAGE)return;
  }
}
const seen=new Map();
async function push(uid){
  let waiting=(await all('sync')).filter(({id})=>/^(rides|log|photos)_[\w-]{1,90}$/.test(id)),big=0,bad=0;cloud.waiting=waiting.length;tell();
  while(waiting.length){
    const writes=[],lot=[];let weight=0;
    while(waiting.length&&lot.length<50&&weight<2e6){
      const item=waiting.shift(),entry=item.gone?null:await get(item.kind,item.local);let data=null;
      if(entry){try{data=await cargo(item.kind,entry);}catch{bad++;continue;}if(data.length>LIMIT){big++;continue;}}
      weight+=data?.length??0;lot.push(item);
      writes.push({update:{name:`${home(uid)}/items/${item.id}`,fields:{kind:{stringValue:item.kind},data:data?{bytesValue:toText(data)}:{nullValue:null},gone:{booleanValue:!data},v:{integerValue:'1'}}},updateTransforms:stamp});
    }
    if(!writes.length)break;
    const {writeResults}=await store(':commit',{writes});
    for(const [i,one] of lot.entries()){await sent(one);seen.set(one.id,writeResults[i].updateTime);}
    cloud.waiting=waiting.length+big+bad;tell();
  }
  cloud.tooBig=big;cloud.unread=bad;cloud.waiting=big+bad;
}

// One at a time, also between two windows. The place reached is kept only once everything before it is safe.
let running=null,more=false,timer=0,pause=0,retry=0,dirty=false,moved=false;
async function work(){
  if(stranger()){location.reload();return;}
  const account=cloud.account;if(!account?.refresh)return;
  const {uid}=account;
  await token();if(!pass.verified){tell('wait');return;}
  tell('busy');dirty=false;
  const kept=read('link',null),link=kept?.uid===uid?{...kept,since:kept.ready?kept.since:null,fresh:!kept.ready}:{uid,since:null,base:null,fresh:true},known=new Set();
  const still=()=>{if(stranger())throw new Refused('SIGNED_OUT');};
  if(link.fresh)seen.clear();
  await pull(uid,link,known);still();
  await profile(uid,link);still();
  if(link.fresh)await noteAll(known);
  link.ready=true;mark(link);
  await push(uid);still();
  cloud.at=Date.now();write('synced',cloud.at);pause=retry=0;tell(more?'busy':'ok');
}
export function sync(){
  if(running){more=true;return running;}
  clearTimeout(timer);
  return running=(async()=>{
    let failed=false;
    try{await alone(work);}
    catch(error){failed=true;if(cloud.account&&cloud.status!=='lost'){cloud.fault=error.code;tell(cloud.account.verified?'late':'wait');pause=Math.min(900000,Math.max(30000,pause*2));retry=Date.now()+pause;clearTimeout(timer);timer=setTimeout(sync,pause);}}
    finally{running=null;if(moved){moved=false;dispatchEvent(new Event('cloudtake'));}if(more){more=false;if(!failed)soon();}}
  })();
}
const settled=async()=>{while(running)await running;};
// A few changes in a row travel together.
function soon(wait=4000){if(!cloud.account?.verified)return;clearTimeout(timer);timer=setTimeout(sync,wait===4000?Math.max(wait,retry-Date.now()):wait);}

const reload=()=>{owner=null;state.bikes=[];state.chosen=null;state.rider=cleanRider({});state.me=cleanMe({});cloud.at=0;cloud.waiting=cloud.tooBig=cloud.unread=0;pass=null;seen.clear();};
// Leaves the account: the records go from this device and stay in the account. Answers false when something was not sent yet.
export async function signOut(force=false){
  await settled();
  // An address that was never confirmed has no copy: its account goes and the records stay here.
  if(cloud.account&&!cloud.account.verified){
    // Asked again first: it may have been confirmed a moment ago, and is then left alone.
    await (async()=>{const idToken=await token(true);if(!pass.verified)await auth('delete',{idToken});})().catch(()=>{});
    owner=null;write('account',null);write('link',null);pass=null;tell('off');return true;}
  if(!force&&cloud.account?.verified){for(let i=0;i<3&&(!i||cloud.status==='busy');i++)await sync();if(cloud.status!=='ok'||(await all('sync')).length)return false;}
  clearTimeout(timer);await settled();
  const gone=await alone(async()=>{
    // A ride that started meanwhile, maybe in another window, is only here.
    if(!force&&await get('trip','now').catch(()=>null))return false;
    // Something another window wrote meanwhile is not lost in silence.
    if(!force&&((await all('sync')).length||!same(local(),read('link',null)?.base)))return false;
    await erase();return true;
  });
  if(gone){reload();tell('off');}
  return gone;
}
// Everything goes: the copy first, then the account, then what another device may have sent meanwhile, then this device.
export async function close(password){
  const account=cloud.account,found=await auth('signInWithPassword',{email:account.email,password,returnSecureToken:true});
  if(found.localId!==account.uid)throw new Refused('INVALID_LOGIN_CREDENTIALS');
  clearTimeout(timer);await settled();
  const {uid}=account,headers={Authorization:'Bearer '+found.idToken},verified=claims(found.idToken).email_verified===true;
  const sweep=async()=>{
    for(;;){
      const answer=await ask(`${BASE}/users/${uid}:runQuery`,{headers,body:{structuredQuery:{from:[{collectionId:'items'}],select:{fields:[{fieldPath:'__name__'}]},limit:100}}}),names=answer.map(({document})=>document?.name).filter(Boolean);
      await ask(BASE+':commit',{headers,body:{writes:[...names,...names.length<100?[home(uid)]:[]].map(name=>({delete:name}))}});
      if(names.length<100)return;
    }
  };
  await alone(async()=>{
    if(verified)await sweep();
    await auth('delete',{idToken:found.idToken});
    // Nobody can sign in any more to try again: it insists a little.
    for(let tries=0;verified&&tries<3;tries++)try{await sweep();break;}catch{await new Promise(done=>setTimeout(done,1500));}
    await erase();
  });
  reload();tell('off');
}

// Starts with the page: when it opens, comes back, or finds the network again.
export function begin(){
  for(const name of ['localchange','profilechange'])addEventListener(name,()=>{if(quiet)return;dirty=true;if(running)more=true;else soon();if(cloud.status==='ok')tell('busy');});
  // Another window wrote something, or changed the account.
  addEventListener('storage',({key})=>{
    if(stranger()){location.reload();return;}
    if(['bikeview-bikes','bikeview-rider','bikeview-me','bikeview-chosen'].includes(key)){state.refresh();dispatchEvent(new Event('cloudtake'));}
  });
  addEventListener('online',()=>soon(500));
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){if(dirty&&cloud.account?.verified&&!running)sync();return;}
    if(cloud.status==='wait')confirmed().catch(()=>{});else if(Date.now()-cloud.at>300000)soon(500);
  });
  if(cloud.status==='wait')confirmed().catch(()=>{});else soon(1500);
}
