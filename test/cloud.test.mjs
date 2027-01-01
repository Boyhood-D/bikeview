import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const kept=new Map();
globalThis.localStorage={getItem:name=>kept.get(name)??null,setItem:(name,value)=>kept.set(name,value),removeItem:name=>kept.delete(name)};globalThis.dispatchEvent=()=>true;
const {merge,pack,unpack,cloud}=await import('../web/cloud.js');
const side=(values={})=>({me:{name:'',bio:''},rider:{weight:70,level:1,luggage:3},bikes:[],chosen:null,plan:{},days:3,settings:{theme:'auto'},...values}),bike=(id,name='a')=>({id,name});

test('without an account nothing is ready to leave',()=>{assert.equal(cloud.account,null);assert.equal(cloud.status,'off');});
test('incremental sync retries a failed write and skips only pages already seen',async t=>{
  const since='2026-01-01T00:00:00Z',changed={timestampValue:'2026-01-01T00:00:15Z'},queries=[],writes=[];
  const data={bytesValue:btoa(JSON.stringify({id:'wrong',date:1,distance:4,seconds:2}))};
  const docs=Array.from({length:21},(_,i)=>({name:'items/log_'+(100+i),updateTime:changed.timestampValue,
    fields:{changed,kind:{stringValue:'log'},gone:{booleanValue:i===20},data}}));
  kept.set('bikeview-account',JSON.stringify({uid:'u',email:'a@example.org',verified:true,refresh:'r'}));
  kept.set('bikeview-link',JSON.stringify({uid:'u',ready:true,since}));
  const {sync,cloud}=await import('../web/cloud.js?pull');
  t.after(()=>{kept.clear();delete globalThis.window;delete globalThis.indexedDB;});
  globalThis.window={bikeviewSettings:{get:()=>null}};
  globalThis.indexedDB={open(){const request={};queueMicrotask(()=>request.onblocked());return request;}};
  t.mock.method(globalThis,'fetch',async(url,{body})=>{
    if(url.includes('securetoken'))return Response.json({id_token:'x.'+btoa(JSON.stringify({email_verified:true,exp:Date.now()/1000+3600}))+'.x',refresh_token:'r'});
    if(!url.endsWith(':runQuery'))return Response.json(null);
    const q=JSON.parse(body).structuredQuery;queries.push(q);
    const start=q.startAt?docs.findIndex(d=>d.name===q.startAt.values[1].referenceValue)+1:0;
    return Response.json(docs.slice(start,start+q.limit).map(d=>({document:q.select?{...d,fields:{changed}}:d})));
  });
  await sync();
  assert.equal(cloud.fault,'STORAGE');
  assert.equal(JSON.parse(kept.get('bikeview-link')).since,since);
  globalThis.indexedDB.open=()=>{
    const request={result:{transaction(){
      const get={},change={objectStore:()=>({get:()=>get,getAll:()=>({result:[]}),delete:id=>writes.push(id)})};
      queueMicrotask(()=>{get.onsuccess?.({target:{}});change.oncomplete();});return change;
    }}};
    queueMicrotask(()=>request.onsuccess());return request;
  };
  queries.length=0;await sync();
  assert.equal(cloud.status,'ok');assert.deepEqual(writes,['120']);
  assert.deepEqual(queries.map(q=>!!q.select),[true,true,false]);
  assert.deepEqual(queries[2].startAt,{values:[changed,{referenceValue:docs[19].name}],before:false});
  queries.length=0;await sync();
  assert.deepEqual(queries.map(q=>q.select.fields),[[{fieldPath:'changed'}],[{fieldPath:'changed'}]]);
  assert.ok(queries.every(q=>q.limit<=100));
});
test('a record survives the trip, whatever its size',async()=>{
  const value={name:'Grüezi 🚲',points:Array.from({length:5000},(_,i)=>[7+i/1e5,47,400,i])};
  const bytes=await pack(value);assert.ok(bytes.length<JSON.stringify(value).length/2);assert.deepEqual(await unpack(bytes),value);
  assert.deepEqual(await unpack(new TextEncoder().encode('{"a":1}')),{a:1});
});
test('two phones: each change is kept',()=>{
  const base=side({bikes:[bike('1'),bike('2')]}),mine=side({bikes:[bike('1','b'),bike('2')],days:5}),theirs=side({bikes:[bike('1'),bike('2'),bike('3')],me:{name:'Léa',bio:''}});
  const both=merge(base,mine,theirs);
  assert.deepEqual(both.bikes,[bike('1','b'),bike('2'),bike('3')]);assert.equal(both.me.name,'Léa');assert.equal(both.days,5);
});
test('a deleted bike stays deleted, unless the other phone changed it since',()=>{
  const base=side({bikes:[bike('1')]});
  assert.deepEqual(merge(base,side(),base).bikes,[]);assert.deepEqual(merge(base,base,side()).bikes,[]);
  assert.deepEqual(merge(base,side(),side({bikes:[bike('1','new')]})).bikes,[bike('1','new')]);
});
test('a new phone takes what the account holds and loses nothing of its own',()=>{
  const both=merge(null,side({bikes:[bike('9')],me:{name:'',bio:'Ici'}}),side({bikes:[bike('1')],me:{name:'Léa',bio:''},rider:{weight:60,level:3,luggage:0}}));
  assert.deepEqual(both.bikes.map(({id})=>id),['1','9']);assert.deepEqual(both.me,{name:'Léa',bio:'Ici'});assert.equal(both.rider.weight,60);
  const mine=side();assert.equal(merge(null,mine,null),mine);
});
test('the rules open nothing but the records of a confirmed person',async()=>{
  const rules=await readFile(new URL('../firestore.rules',import.meta.url),'utf8');
  assert.match(rules,/email_verified == true/);assert.doesNotMatch(rules,/if true|allow read|allow write/);
  for(const [,when] of rules.matchAll(/allow [\w, ]+: if ([^;]+);/g))assert.match(when,/^owner\(uid\)/);
});
test('two devices change different things of one bike: both changes stay',()=>{
  const bike={id:'b1',name:'Vélo',kind:'e25',type:'trekking',weight:24,factor:1,system:'other',drive:null,battery:{wh:500,model:null,health:1,extra:0},motor:'mid',mode:'tour'},set=one=>({me:{},rider:{},bikes:[one],chosen:'b1',plan:{},days:3,settings:{}});
  const [next]=merge(set(bike),set({...bike,weight:28,battery:{...bike.battery,health:.8}}),set({...bike,name:'Le rouge',battery:{...bike.battery,wh:600}})).bikes;
  assert.deepEqual([next.name,next.weight,next.battery.wh,next.battery.health],['Le rouge',28,600,.8]);
});
test('a version that knows no workouts takes none back',()=>{
  const done=[{id:'legs',date:1e12,seconds:600}],old=side();delete old.done;
  assert.equal(merge(side({done}),side({done}),old).done.length,1);
});
test('workouts done on two phones are joined, and one taken back stays away',()=>{
  const one=(date,id='legs')=>({id,date,seconds:600}),base=side({done:[one(1e12),one(2e12)]});
  assert.deepEqual(merge(base,side({done:[one(1e12),one(2e12),one(3e12)]}),side({done:[one(2e12),one(4e12)]})).done.map(({date})=>date),[2e12,3e12,4e12]);
  assert.deepEqual(merge(null,side({done:[one(1e12)]}),side()).done.map(({date})=>date),[1e12]);
});

test('an older app neither erases the new workouts nor do new settings win by being new',()=>{
  const one=(id,date)=>({id,date,seconds:600}),base=side({done:[one('abs',1e12),one('legs',2e12)]}),mine=side({done:[one('abs',1e12),one('legs',2e12)]});
  assert.deepEqual(merge(base,mine,side({done:[]})).done.map(({id})=>id),['abs']);
  assert.deepEqual(merge(base,mine,side({done:[],moves:1})).done,[]);
  const had=side({settings:{theme:'auto'}}),now=side({settings:{theme:'auto',tint:'forest',focus:'ride'}}),there=side({settings:{theme:'auto',tint:'cherry',focus:'shape'}});
  assert.deepEqual(merge(had,now,there).settings,there.settings);
  assert.equal(merge(side({plan:{}}),side({plan:{}}),side({plan:{effort:'hard'}})).plan.effort,'hard');
  assert.equal(merge(had,side({settings:{theme:'auto',tint:'lake',focus:'ride'}}),had).settings.tint,'lake');
});
test('a picture taken away on one phone goes from the other, and an older app takes none away',()=>{
  const was=side({me:{name:'A',bio:'',face:'cat-nori'}}),without={me:{name:'A',bio:''}};
  assert.equal(merge(was,was,side({...without,moves:1})).me.face,undefined);
  assert.equal(merge(was,was,side(without)).me.face,'cat-nori');
  assert.equal(merge(was,side({me:{name:'A',bio:'',face:'cat-miso'}}),side({...without,moves:1})).me.face,'cat-miso');
});
