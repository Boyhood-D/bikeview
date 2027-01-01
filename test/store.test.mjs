import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage={getItem:()=>null,setItem(){}};globalThis.dispatchEvent=()=>true;
const {cleanRide,cleanLog,cleanBike,cleanMe}=await import('../web/store.js');
const {fromGpx}=await import('../web/route.js');
const points=[{lon:7,lat:47,ele:400,dist:0},{lon:7.01,lat:47,ele:500,dist:760}],ride=(route={},rest={})=>({id:'a',name:'Lac',date:1,route:{points,...route},...rest});

test('a damaged ride is refused',()=>{
  for(const bad of [null,{},ride({points:[null,null]}),ride({points:[points[1],points[0]]}),ride({points:[points[0],{...points[1],lat:12}]}),ride({},{id:5})])assert.equal(cleanRide(bad),null);
});
test('a restored ride only speaks the sentences of BikeView',()=>{
  const turns=[{dist:700,icon:'left',text:'Tournez à gauche'},{dist:10,icon:'left',text:'Appelez ce numéro'},{dist:20,icon:'hack',text:'Faites demi-tour'},null,{dist:5,icon:'round',text:'Au rond-point, sortie 2'}];
  const {route}=cleanRide(ride({turns,distance:1e9}));
  assert.deepEqual(route.turns.map(({dist})=>dist),[5,700]);assert.equal(route.distance,760);
});
test('logs and bikes keep sane values',()=>{
  assert.equal(cleanLog({id:'x',date:1,distance:-4,seconds:2}),null);
  assert.equal(cleanLog({id:'x',date:1,distance:4,seconds:2,used:400}).used,100);
  assert.equal(cleanBike({kind:'e25',battery:{wh:1e9},factor:50}).factor,1.6);
});
const pt=(tag,lat,ele)=>`<${tag} lat="${lat}" lon="7">${ele===undefined?'':`<ele>${ele}</ele>`}</${tag}>`;
test('GPX: tracks before routes, separate tracks refused, heights told',()=>{
  const track=`<trkseg>${pt('trkpt',47,400)}${pt('trkpt',47.001,410)}</trkseg>`;
  assert.equal(fromGpx(`<rte>${pt('rtept',47,1)}${pt('rtept',47.5,1)}</rte><trk>${track}</trk>`).length,2);
  assert.throws(()=>fromGpx(track+track.replaceAll('47','46.5')),/séparés/);
  assert.equal(fromGpx(track).heights,true);
  assert.equal(fromGpx(`<trkseg>${pt('trkpt',47)}${pt('trkpt',47.01)}</trkseg>`).heights,false);
});
test('grounds are kept in order, and an older ride says it does not know',()=>{
  assert.deepEqual(cleanRide(ride()).route.grounds,[{to:760,kind:'unknown'}]);
  assert.deepEqual(cleanRide(ride({grounds:[{to:300,kind:'paved'},{to:200,kind:'gravel'},{to:500,kind:'lava'},null,{to:9e9,kind:'rough'}]})).route.grounds,[{to:300,kind:'paved'},{to:760,kind:'rough'}]);
});
test('the profile is short, on one line, and empty when nothing is known',()=>{
  for(const bad of [null,undefined,5,{},{name:{},bio:[1]}])assert.deepEqual(cleanMe(bad),{name:'',bio:''});
  const me=cleanMe({name:'  Lina\n B ',bio:'x'.repeat(400),extra:1});
  assert.equal(me.name,'Lina B');assert.equal(me.bio.length,160);assert.deepEqual(Object.keys(me),['name','bio']);
  assert.equal(cleanMe({face:'cat-ginger'}).face,'cat-ginger');
  for(const face of ['','cat','dog-1','cat-<b>',{},5])assert.ok(!('face' in cleanMe({face})));
});
test('strange values never stop the app, and an arrow always agrees with its sentence',()=>{
  const odd={toString:null,valueOf:null};
  assert.equal(cleanBike({name:odd,weight:odd,drive:odd,mode:odd,system:'bosch',kind:'e25'}).name,'Mon vélo');
  assert.equal(cleanRide(ride({turns:[{dist:700,icon:'left',text:'Tournez à droite'}]})).route.turns[0].icon,'right');
  assert.equal(cleanLog({id:'x',date:1,distance:4,seconds:2,ascent:null}).ascent,null);
  assert.equal(cleanRide(ride({points:points.map(point=>({...point,dist:point.dist+500}))})),null);
});
test('GPX: a point in a comment is not ridden',()=>{
  const line=`<trkseg>${pt('trkpt',47,400)}<!--${pt('trkpt',47.3,400)}-->${pt('trkpt',47.001,410)}</trkseg>`;
  assert.equal(fromGpx(line).length,2);assert.throws(()=>fromGpx('<trkseg><!--'+line.slice(8)));
});
test('GPX: a comment sign inside a description hides nothing',()=>{
  const track=`<trkseg>${pt('trkpt',47,400)}${pt('trkpt',47.001,410)}</trkseg>`;
  assert.equal(fromGpx(`<desc><![CDATA[<!--]]></desc><trk>${track}</trk>`).length,2);
});
