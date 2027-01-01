// Writes web/border-data.js from the official border of swisstopo. Run: node scripts/border.mjs
import {writeFileSync} from 'node:fs';
import {simplify} from '../web/border.js';
const SOURCE='https://api3.geo.admin.ch/rest/services/api/MapServer/ch.swisstopo.swissboundaries3d-land-flaeche.fill/CH?geometryFormat=geojson&sr=4326';
const {feature}=await (await fetch(SOURCE)).json(),rings=feature.geometry.coordinates.flat();
function pack(ring){
  let text='',x=0,y=0;
  const put=value=>{value=value<0?~(value<<1):value<<1;while(value>=32){text+=String.fromCharCode((32|value&31)+63);value>>=5;}text+=String.fromCharCode(value+63);};
  for(const [lon,lat] of ring){const a=Math.round(lon*1e5),b=Math.round(lat*1e5);put(a-x);put(b-y);x=a;y=b;}
  return text;
}
const kept=rings.map(ring=>{
  // A ring has no ends: it is cut in two at its farthest point.
  const far=ring.reduce((best,[lon,lat],i)=>{const gap=(lon-ring[0][0])**2+(lat-ring[0][1])**2;return gap>best[1]?[i,gap]:best;},[0,0])[0];
  return [...simplify(ring.slice(0,far+1),8),...simplify(ring.slice(far),8).slice(1)];
});
writeFileSync(new URL('../web/border-data.js',import.meta.url),`// Border of Switzerland, simplified to 8 metres. © swisstopo, swissBOUNDARIES3D. Made by scripts/border.mjs\nexport default ${JSON.stringify(kept.map(pack))};\n`);
console.log(rings.map(({length},i)=>`${length} -> ${kept[i].length}`).join(', '));
