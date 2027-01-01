import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.window??=globalThis;globalThis.localStorage??={getItem:()=>null,setItem(){}};window.bikeviewSettings??={get:()=>'fr'};
globalThis.document??={getElementById:()=>null,documentElement:{dataset:{}},createElementNS:(_,tag)=>({tag,attributes:{},children:[],setAttribute(name,value){this.attributes[name]=value;},append(...parts){this.children.push(...parts);}})};
const {FACES,drawFace}=await import('../web/faces.js'),{cleanMe}=await import('../web/store.js'),{merge}=await import('../web/cloud.js');
const numbers=part=>[...Object.values(part.attributes??{}),...(part.children??[]).flatMap(numbers)].map(String);

test('a dozen cats and a dozen bicycles, each kept by its own name and drawn without a hole',()=>{
  assert.equal(new Set(FACES.map(({id})=>id)).size,24);
  for(const kind of ['cat','bike'])assert.equal(FACES.filter(one=>one.kind===kind).length,12);
  for(const {id} of FACES){assert.equal(cleanMe({face:id}).face,id);assert.ok(!numbers(drawFace(id)).some(value=>/undefined|NaN/.test(value)),id);}
  assert.equal(drawFace('dog-blue'),null);assert.equal(drawFace(undefined),null);
});
test('a picture chosen on one phone is not taken back by another that never chose',()=>{
  const side=me=>({me:cleanMe(me),rider:{},bikes:[],done:[]}),old=side({name:'Lina'});
  assert.equal(merge(old,side({name:'Lina'}),side({name:'Lina',face:'cat-blue'})).me.face,'cat-blue');
  assert.equal(merge(old,side({name:'Lina',face:'bike-road'}),side({name:'Lina'})).me.face,'bike-road');
  // Going back to a photo is a choice like another, and travels too.
  const cat=side({face:'cat-blue'}),photo=side({face:'photo'});
  assert.equal(merge(cat,cat,photo).me.face,'photo');assert.equal(merge(cat,photo,cat).me.face,'photo');
});
