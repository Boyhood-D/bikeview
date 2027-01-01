import test from 'node:test'
import assert from 'node:assert/strict'
import {clothing,difficulty,suggest,rules} from '../web/advice.js'
const bike={kind:'e45'}, rider={level:2}
test('no weather',()=>{
  const c=clothing([],bike,rider,{})
  assert.deepEqual([c.wear,c.carry,c.alerts.length],[[],[],1])
})
test('extremes, rain and night',()=>{
  const c=clothing([{temp:1,feels:-2,rain:1,gust:55},{temp:35,code:96}],bike,rider,{night:true})
  assert.ok(c.alerts.length>=4 && c.carry.length && c.wear.length)
  assert.match(JSON.stringify(c),/pluie/i)
})
test('sourced restrictions and progression',()=>{
  assert.ok(rules(bike).some(r=>/cyclomoteur/i.test(r.text)&&r.source.startsWith('https://www.bfu.ch/')))
  const score=level=>difficulty({distance:50000,ascent:900},bike,{level},10000).score
  assert.ok(score(1)>score(4))
  assert.ok(suggest([],1).distance>0)
})

test('assistance changes layers and cold later calls for a spare',()=>{
  const hour={temp:19,feels:19}
  const warm=c=>c.some(x=>x.id==='warm')
  assert.ok(warm(clothing([hour],bike,rider).wear))
  assert.ok(!warm(clothing([hour],{kind:'muscle'},rider).wear))
  assert.ok(warm(clothing([{temp:26},{temp:7}],bike,rider).carry))
})
