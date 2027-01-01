import test from 'node:test';
import assert from 'node:assert/strict';
import {sortPlaces,turnsOf,profileFor,withoutSpurs} from '../web/services.js';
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
test('fast e-bikes never use the profiles of small paths',()=>{for(const style of ['calm','balanced','direct'])assert.match(profileFor({kind:'e45',type:'mtb'},style),/^fastbike/);});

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
