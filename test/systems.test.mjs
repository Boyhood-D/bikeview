import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage={getItem:()=>null,setItem(){}};
const {DRIVES,drivesFor}=await import('../web/systems.js');const {cleanBike}=await import('../web/store.js');const {reach}=await import('../web/energy.js');
const rider={weight:70,level:2,luggage:3},bike=more=>cleanBike({kind:'e25',system:'bosch',drive:'cx',battery:{wh:625,model:'PowerTube 625'},...more});
test('more support never goes further, for every motor',()=>{
  for(const kind of ['e25','e45'])for(const [drive,{modes}] of drivesFor(kind)){
    const list=Object.entries(modes).sort((a,b)=>a[1]-b[1]).map(([mode])=>reach(bike({kind,drive,mode}),rider).likely);
    list.forEach((km,i)=>{assert.ok(km>15&&km<400,`${drive} ${km}`);assert.ok(!i||km<=list[i-1]+.01,drive);});
  }
});
test('a mode or battery that does not belong is put right',()=>{
  assert.equal(bike({drive:'active',mode:'race'}).mode,'tour');assert.equal(bike({kind:'e45',drive:'cx'}).drive,'unknown');
  assert.equal(bike({battery:{wh:500,model:'PowerTube 625'}}).battery.model,null);assert.equal(cleanBike({kind:'muscle',system:'bosch'}).drive,null);
  assert.equal(bike({drive:'__proto__'}).drive,'unknown');assert.equal(bike({mode:'constructor'}).mode,'tour');
});
test('nothing given means the usual value, not the smallest',()=>{
  const plain=cleanBike({kind:'e25',weight:null,factor:null,battery:{wh:null,health:null}}),usual=cleanBike({kind:'e25'});
  for(const name of ['weight','factor'])assert.equal(plain[name],usual[name]);assert.deepEqual(plain.battery,usual.battery);assert.equal(usual.battery.wh,500);
});
test('every motor has a Tour mode',()=>{for(const {modes} of Object.values(DRIVES))assert.ok(modes.tour);});
