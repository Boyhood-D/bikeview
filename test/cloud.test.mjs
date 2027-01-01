import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const kept=new Map();
globalThis.localStorage={getItem:name=>kept.get(name)??null,setItem:(name,value)=>kept.set(name,value),removeItem:name=>kept.delete(name)};globalThis.dispatchEvent=()=>true;
const {merge,pack,unpack,cloud}=await import('../web/cloud.js');
const side=(values={})=>({me:{name:'',bio:''},rider:{weight:70,level:1,luggage:3},bikes:[],chosen:null,plan:{},days:3,settings:{theme:'auto'},...values}),bike=(id,name='a')=>({id,name});

test('without an account nothing is ready to leave',()=>{assert.equal(cloud.account,null);assert.equal(cloud.status,'off');});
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
