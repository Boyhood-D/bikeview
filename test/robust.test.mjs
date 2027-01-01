import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {goesAbroad} from '../web/border.js';
import {withoutSpurs} from '../web/services.js';
import {cleanKept,createTracker} from '../web/track.js';
const quickly=(work,most=1500)=>{const began=performance.now(),answer=work();assert.ok(performance.now()-began<most,Math.round(performance.now()-began)+' ms');return answer;};

test('a track zigzagging across the country does not freeze the page',()=>{
  quickly(()=>goesAbroad(Array.from({length:4000},(_,i)=>({lon:i%2?7.5:8.9,lat:46.9+i*1e-5}))));
});
test('a route made of the same places again and again does not freeze the page',()=>{
  const coordinates=Array.from({length:6000},(_,i)=>[8+(i%3)*.001+(i%7)*.0001,47,500]);
  quickly(()=>withoutSpurs({features:[{geometry:{coordinates},properties:{}}]}));
});
test('a damaged place under way is left out, a good one is kept',()=>{
  const route={points:[{lon:8,lat:47,ele:0,dist:0},{lon:8,lat:47.01,ele:0,dist:1112}]},tracker=createTracker(route);
  tracker.update({lon:8,lat:47.002,accuracy:5,time:1000});
  const good=tracker.keep();assert.deepEqual(cleanKept(structuredClone(good)),good);assert.deepEqual(cleanKept(createTracker(route).keep()),createTracker(route).keep());
  for(const bad of [null,undefined,{},{...good,ridden:'2'},{...good,last:{}},{...good,last:{time:1,position:null}},{...good,dist:NaN}])assert.equal(cleanKept(bad),null);
});
test('every module is announced in the page, so that a slow network loads them together',async()=>{
  const html=await readFile(new URL('../web/index.html',import.meta.url),'utf8');
  for(const name of await readdir(new URL('../web/',import.meta.url)))if(name.endsWith('.js')&&!['app.js','canvas.js','sw.js','theme.js','words.js'].includes(name))assert.ok(html.includes(`rel="modulepreload" href="${name}"`),name);
});
