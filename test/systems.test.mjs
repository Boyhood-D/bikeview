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

test('saved Bosch identifiers and system groups',async()=>{
  const {drivesBySystem,driveOf}=await import('../web/systems.js')
  for(const drive of ['unknown','active','activeplus','performance','sx','cx','cargo','speed']){
    const kind=drive==='speed'?'e45':'e25'
    assert.equal(bike({drive,kind}).drive,drive)
  }
  const old=bike({drive:'cargo',kind:'e45'})
  assert.equal(old.drive,'cargo')
  assert.equal(driveOf(old),DRIVES.cargospeed)
  assert.equal(new Map(drivesFor('e45')).get('cargo').system,'system2')
  for(const kind of ['e25','e45']){
    const groups=drivesBySystem(kind)
    assert.deepEqual(groups.map(g=>g.drives[0][1].system),['smart','system2','classic',null])
    assert.deepEqual(groups.flatMap(g=>g.drives).sort(),drivesFor(kind).sort())
    for(const {title,drives} of groups){
      assert.ok(title && drives.length)
      for(const [id,d] of drives){
        assert.ok(d.detail && d.kinds.includes(kind))
        if(id!=='unknown')assert.ok(d.torque>0 && d.power>0)
      }
    }
  }
})
test('generation-specific support and mode availability',async()=>{
  const {support,modeText,modeName}=await import('../web/systems.js')
  for(const [drive,mode,value] of [
    ['classic','sport',1.7],['classicspeed','sport',1.8],['active3','turbo',2.5],
    ['activeplus3','sport',1.8],['performance3','eco',.55],['cx2','tour',1.2],
    ['cx4','turbo',3.4],['cxrace','race',4],['sx','sprint',2.8],['px','cargo',4]
  ])assert.equal(support({system:'bosch',drive,mode}),value)
  for(const [id,d] of Object.entries(DRIVES)){
    for(const [mode,ratio] of Object.entries(d.modes)){
      assert.ok(modeText(mode) && modeName(mode) && ratio>0)
      if(mode==='race')assert.match(id,/^cx(race|r)(boost)?$/)
      if(mode==='limit')assert.ok(d.kinds.includes('e45') && d.system==='smart')
      if(mode==='sprint')assert.match(id,/^(sx|hub)/)
    }
  }
  assert.equal(DRIVES.cx.modes.race,undefined)
  assert.ok(DRIVES.cx.modes.emtbplus && DRIVES.active.modes.ecoplus)
  assert.equal(DRIVES.active.modes.emtb,undefined)
  assert.ok(DRIVES.classic.approx && DRIVES.cx2.approx)
})
test('battery capacities include both mounts and PowerMore separately',async()=>{
  const {BATTERIES,EXTRAS}=await import('../web/systems.js')
  const packs=new Map(BATTERIES)
  assert.equal(packs.size,BATTERIES.length)
  for(const name of ['PowerPack 300 Rack','PowerPack 545 Frame','PowerPack 725 Frame',
    'PowerPack 500','PowerTube 720','CompactTube 400','PowerTube 400']){
    assert.equal(packs.get(name),Number(name.match(/\d+/)[0]))
  }
  assert.deepEqual(EXTRAS,[['PowerMore 250',250]])
  assert.ok(!packs.has('PowerMore 250'))
})

test('every Bosch mode can be chosen, and Off asks nothing of the motor',async()=>{
  const {modesOf,support}=await import('../web/systems.js'),{ride,battery}=await import('../web/energy.js');
  const names=more=>Object.keys(modesOf(bike(more)));
  assert.deepEqual(names({drive:'unknown'}),['off','ecoplus','eco','tour','tourplus','auto','sport','emtb','emtbplus','sprint','turbo','race','cargo']);
  assert.ok(names({drive:'unknown',kind:'e45'}).includes('limit'));
  assert.ok(!names({drive:'cx'}).includes('race'));assert.equal(bike({drive:'cx',mode:'race'}).mode,'tour');
  const wide=bike({drive:'cx',mode:'race',allModes:true});assert.equal(wide.mode,'race');assert.equal(support(wide),4);assert.equal(names({drive:'cx',allModes:true}).length,13);
  assert.ok(!('allModes' in bike({drive:'cx'}))&&!('allModes' in bike({drive:'unknown',allModes:true})));
  for(const [drive,d] of Object.entries(DRIVES))for(const [mode,share] of Object.entries(d.modes))assert.equal(modesOf({system:'bosch',kind:d.kinds[0],drive})[mode],share);
  const route={points:[0,1,2].map(i=>({lon:7,lat:47+i*.0045,dist:i*500,ele:500+i*10})),distance:1000,surfaces:{paved:1}},off=bike({drive:'cx',mode:'off'}),tour=bike({drive:'cx'});
  const calm=ride(route,off,rider);assert.equal(calm.motorWh,0);assert.ok(calm.seconds>ride(route,tour,rider).seconds);
  assert.equal(battery(route,off,rider).verdict,'ok');assert.ok(battery(route,off,rider).likely<battery(route,tour,rider).likely);assert.equal(reach(off,rider),null);
});
