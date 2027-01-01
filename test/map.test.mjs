import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('the library of the map is never loaded before the first page',async()=>{
  const read=name=>readFile(new URL('../web/'+name,import.meta.url),'utf8');
  assert.doesNotMatch(await read('index.html'),/maplibre-gl\.mjs|canvas\.js/);
  for(const name of ['app.js','map.js','chart.js','plan.js','legend.js','follow.js'])assert.doesNotMatch(await read(name),/^import .*(maplibre|canvas\.js)/m,name);
  // Everything the pages may ask before the map is there exists in the real one.
  const asked=(await read('map.js')).match(/ORDERS=\[([^\]]+)\]/)[1].match(/\w+/g),real=await read('canvas.js');
  for(const name of asked)assert.match(real,new RegExp(`\\n    ${name}(\\(|,)`),name);
});
