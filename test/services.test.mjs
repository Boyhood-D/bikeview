import test from 'node:test';
import assert from 'node:assert/strict';
import {sortPlaces,turnsOf,profileFor,withoutSpurs,waysOf,stationsNear,closuresNear,Trouble} from '../web/services.js';
const at=(label,origin,lat=46.9,lon=7.1)=>({attrs:{label,origin,lat,lon}});
test('the town comes before the middle of its commune, without motorway exits',()=>{
  const list=sortPlaces([at('<b>Murten (FR)</b>','gg25'),at('<i>Sortie</i> <b>Murten</b> (FR) - Murten','gazetteer'),at('<i>Lieu</i> <b>Murten Morat</b> (FR) - Murten','gazetteer'),at('<b>Murten</b>','gazetteer',40)]);
  assert.deepEqual(list.map(({name})=>name),['Murten Morat (FR)','Murten (FR)']);
});
test('markup in an answer stays text',()=>assert.equal(sortPlaces([at('<b>A<img src=x></b> (VD)','gazetteer')])[0].name,'A (VD)'));
test('turns are read, damaged ones skipped',()=>{
  const data={features:[{properties:{voicehints:[[1,2,0,50,-90],[2,0,3,50,10],[9,1,0,1,90],null,[1,1,0,5,170]]}}]},along=[{dist:0},{dist:100},{dist:200}];
  assert.deepEqual(turnsOf(data,along).map(({icon,dist})=>icon+dist),['left100','round200','turn100']);
});
test('fast e-bikes never use the profiles of small paths',()=>{for(const quiet of ['away','calm','direct'])for(const ground of ['any','paved','natural']){const {own,spare}=profileFor({kind:'e45',type:'mtb'},{quiet,ground});assert.equal(own,undefined);assert.match(spare,/^fastbike/);}});

test('a neighbour that shares a first word does not take the place of the town',()=>{
  const list=sortPlaces([at('<b>La Chaux-de-Fonds (NE)</b>','gg25'),at('<b>La Sagne</b> (NE) - La Sagne','gazetteer'),at('<b>La Chaux-de-Fonds</b> (NE) - La Chaux-de-Fonds','gazetteer',47.1)]);
  assert.deepEqual(list.map(({name,lat})=>name+lat),['La Chaux-de-Fonds (NE)47.1','La Sagne (NE)46.9']);
});

test('a there and back to a far point is cut from a loop, with its turns and its road types',()=>{
  const p=[[7,47],[7.01,47],[7.02,47],[7.02,47.004],[7.02,47],[7.03,47],[7.03,46.98],[7,46.98],[7,47]];
  const row=([lon,lat],way)=>[String(Math.round(lon*1e6)),String(Math.round(lat*1e6)),'100',way];
  const data={features:[{geometry:{coordinates:p},properties:{'track-length':'9000',voicehints:[[2,2,0,0,-90],[3,13,0,0,180],[4,2,0,0,-90],[5,5,0,0,90]],messages:[['Longitude','Latitude','Distance','WayTags'],...p.slice(1).map((point,i)=>row(point,'w'+i))]}}]};
  const {geometry,properties}=withoutSpurs(data).features[0];
  assert.deepEqual(geometry.coordinates,p.filter((_,i)=>i!==3&&i!==4));
  assert.deepEqual(properties.voicehints.map(([i])=>i),[3]);
  assert.deepEqual(properties.messages.slice(1).map(item=>item[3]),['w0','w1','w4','w5','w6','w7']);
  assert.ok(properties['track-length']<9000&&properties['track-length']>7500);
  const plain={features:[{geometry:{coordinates:p.filter((_,i)=>i<2||i>4)},properties:{}}]};
  assert.equal(withoutSpurs(plain),plain);
});

test('the small lobe of an eight stays',()=>{
  const p=[[7,47],[7.01,47],[7.014,47],[7.014,47.003],[7.01,47.003],[7.01,47],[7.01,46.98],[7,46.98],[7,47]];
  const data={features:[{geometry:{coordinates:p},properties:{}}]};assert.equal(withoutSpurs(data),data);
});

test('each wish changes what is asked, with a stand-in from the service',()=>{
  const bike={kind:'e25',type:'trekking'},asked=(quiet,ground)=>Object.values(profileFor(bike,{quiet,ground}).own).join();
  assert.deepEqual([asked('direct','any'),asked('calm','paved'),asked('away','natural')],['0,0','1,1','2,2']);
  assert.equal(profileFor(bike,{quiet:'away',ground:'natural'}).spare,'gravel');
  assert.equal(profileFor({kind:'muscle',type:'mtb'},{quiet:'calm',ground:'natural'}).spare,'mtb');
});
test('roads with cars and field tracks are counted apart',()=>{
  const data={features:[{properties:{messages:[['Distance','WayTags'],['100','highway=tertiary surface=asphalt'],['50','highway=secondary cycleway:right=track'],['30','highway=track tracktype=grade1'],['20','highway=residential']]}}]};
  const {cars,field}=waysOf(data);assert.deepEqual([cars,field],[100,30]);
});

const box=url=>new URL(url).searchParams.get('geometry').split(',').map(Number);
test('seven station requests cover long segments and the bends between cuts',async t=>{
  const points=[{lon:7,lat:47,dist:0},{lon:7,lat:47.09,dist:10000},{lon:8,lat:47.09,dist:86000}];
  const stops=[['Last',8.032,47.09],['Bend',6.968,47.09],['Middle',7.43,47.112],['Far',7.43,47.113]];
  let calls=0;
  t.mock.method(globalThis,'fetch',async url=>{
    const [w,s,e,n]=box(url);calls++;
    const results=stops.filter(([,x,y])=>x>=w&&x<=e&&y>=s&&y<=n).map(([name,x,y])=>({geometry:{coordinates:[x,y]},properties:{name,verkehrsmittel_fr:'Train'}}));
    return Response.json({results});
  });
  const stations=await stationsNear({points,distance:86000});
  assert.equal(calls,7);
  assert.deepEqual(stations.map(s=>s.name),['Bend','Middle','Last']);
});
test('station requests tolerate a partial failure but report a total failure',async t=>{
  let calls=0;
  t.mock.method(globalThis,'fetch',async()=>++calls===2?Response.json({results:[]}):new Response('',{status:503}));
  const route=lat=>({distance:1000,points:[{lon:7,lat,dist:0},{lon:7,lat:lat+.009,dist:1000}]});
  assert.deepEqual(await stationsNear(route(46.8)),[]);
  await assert.rejects(stationsNear(route(46.9)),Trouble);
});
test('a closure just outside the route box is still found',async t=>{
  const points=[{lon:7,lat:47,dist:0},{lon:7,lat:47.01,dist:1112}];
  t.mock.method(globalThis,'fetch',async url=>{
    const [w,s,e,n]=box(url);
    const results=w<=6.99882&&e>=7.00118&&s<=46.99919&&n>=47.01081?[{id:1,geometry:{coordinates:[7.0009,47.005]}}]:[];
    return Response.json({results});
  });
  assert.equal((await closuresNear({points,distance:1112})).length,1);
});
