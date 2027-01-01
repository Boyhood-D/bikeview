import test from 'node:test';
import assert from 'node:assert/strict';
import {inside,goesAbroad,fence,anchors} from '../web/border.js';
const at=(lon,lat)=>({lon,lat});
test('Swiss towns are inside, neighbours and foreign enclaves are not',()=>{
  for(const spot of [at(6.143,46.204),at(7.588,47.559),at(8.633,47.696),at(9.02,45.835),at(8.515,47.166),at(7.073,47.418)])assert.equal(inside(spot),true,JSON.stringify(spot));
  for(const spot of [at(6.235,46.194),at(8.69,47.697),at(8.971,45.969),at(9.52,47.14),at(7.66,47.61),at(0,0)])assert.equal(inside(spot),false,JSON.stringify(spot));
});
test('a short cut through France between two Swiss places is seen, even with few points',()=>{
  assert.equal(goesAbroad([at(6.143,46.204),at(6.17,46.21)]),false);
  assert.equal(goesAbroad([at(7.05,47.35),at(6.17,46.27)]),true);
});
test('the line around a place stays small, whatever the distance',()=>{
  for(const points of [[at(6.1,46.2)],[at(6.1,46.2),at(9.8,46.5)]]){const size=fence(points).reduce((sum,{length})=>sum+length,0);assert.ok(size>1&&size<=260,String(size));}
  assert.equal(fence([at(7.45,46.95)]).length,0);
});
test('a loop is led back by places well inside',()=>{
  const spots=anchors([at(6.143,46.204),at(6.15,46.205),at(6.235,46.194),at(6.16,46.21)]);assert.ok(spots.length&&spots.every(inside));
});

test('a short way over the border between two Swiss points is seen',()=>{
  assert.equal(goesAbroad([{lon:6.281304,lat:46.252862},{lon:6.275294,lat:46.250462}]),true);
});
