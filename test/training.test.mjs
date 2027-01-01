import test from 'node:test'
import assert from 'node:assert/strict'
import {WORKOUTS,plan} from '../web/training.js'
test('timed, sourced sessions with safety guidance',()=>{
  assert.ok(WORKOUTS.length>=10)
  assert.equal(new Set(WORKOUTS.map(w=>w.id)).size,WORKOUTS.length)
  for(const w of WORKOUTS){
    assert.ok(w.minutes>=8 && w.minutes<=45 && w.source.startsWith('https://'))
    assert.equal(w.steps.reduce((s,x)=>s+x.seconds,0),60*w.minutes)
    assert.match(JSON.stringify(w),/douleur/)
    assert.ok(w.steps.every(s=>s.seconds>0 && s.name && s.tip && s.effort))
  }
})
test('week respects availability and level',()=>{
  for(let n=1;n<=7;n++){
    const week=plan(1,n)
    assert.equal(week.length,7)
    assert.equal(week.filter(d=>d.workoutId!=='rest').length,n)
    assert.ok(week.every(d=>['ride','rest'].includes(d.workoutId)||WORKOUTS.some(w=>w.id===d.workoutId&&w.level===1)))
  }
})
