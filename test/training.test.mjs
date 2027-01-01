import test from 'node:test'
import assert from 'node:assert/strict'
import {WORKOUTS,GROUPS,exercises,plan,outline,cleanDone,weekOf,weeksOf,mondayOf} from '../web/training.js'
import {drawn,frames,joint} from '../web/figures.js'
test('timed, sourced sessions with safety guidance',()=>{
  assert.ok(WORKOUTS.length>=18)
  assert.equal(new Set(WORKOUTS.map(w=>w.id)).size,WORKOUTS.length)
  for(const w of WORKOUTS){
    assert.ok(w.minutes>=5 && w.minutes<=45 && w.source.startsWith('https://') && w.group in GROUPS,w.id)
    assert.ok(Math.abs(w.steps.reduce((s,x)=>s+x.seconds,0)-60*w.minutes)<1e-6)
    assert.match(w.note,/douleur/)
    assert.ok(w.steps.every(s=>s.seconds>0 && s.name && s.tip && s.effort))
    // The calm end never hides a pause before it, and each exercise has its drawing.
    assert.ok(!w.steps.at(-2).rest,w.id)
    for(const {key} of w.steps)if(key)assert.ok(drawn(key),key)
  }
})
test('week respects availability and level',()=>{
  for(const level of [1,4])for(let n=1;n<=7;n++){
    const week=plan(level,n)
    assert.equal(week.length,7)
    assert.equal(week.filter(d=>d.workoutId!=='rest').length,n)
    assert.ok(week.every(d=>['ride','rest'].includes(d.workoutId)||WORKOUTS.some(w=>w.id===d.workoutId&&w.level<=Math.max(1,level))))
  }
})
test('the shape goal keeps cycling first and its strength days apart',()=>{
  for(const level of [1,2,3,4])for(let n=1;n<=7;n++){
    const week=plan(level,n,'shape'),group=week.map(({workoutId})=>WORKOUTS.find(({id})=>id===workoutId)?.group??workoutId)
    assert.equal(week.filter(d=>d.workoutId!=='rest').length,n)
    assert.ok(week.every(d=>['ride','rest'].includes(d.workoutId)||WORKOUTS.some(w=>w.id===d.workoutId&&w.level<=level)))
    const hard=group.map(name=>['body','core','legs'].includes(name)),rides=group.filter(name=>name==='ride').length
    assert.ok(hard.every((on,i)=>!on||!hard[(i+1)%7]));assert.ok(rides>=hard.filter(Boolean).length)
    if(n>=4)assert.equal(hard.filter(Boolean).length,2)
    if(n>=5)assert.equal(rides,3)
  }
})
test('a session is told once, with its rounds',()=>{
  for(const w of WORKOUTS)assert.equal(outline(w).reduce((sum,{times,steps})=>sum+times*steps.filter(({rest})=>!rest).length,0),w.steps.filter(({rest})=>!rest).length,w.id)
})
test('the week adds endurance and strength apart',()=>{
  const now=new Date(2027,0,6,12).getTime(),on=(day,hour=10)=>new Date(2027,0,day,hour).getTime()
  const done=[{id:'legs',date:on(4),seconds:600},{id:'core',date:on(4,18),seconds:480},{id:'tempo',date:on(5),seconds:1800},{id:'neck',date:on(6),seconds:300},{id:'legs',date:on(3),seconds:600}]
  const week=weekOf([{date:on(6),distance:20000,seconds:3600},{date:on(3),distance:9000,seconds:900}],done,now)
  assert.equal(week.minutes,90);assert.equal(week.strong,1);assert.equal(week.distance,20000);assert.equal(week.days[0].workouts.length,2)
  assert.deepEqual(weeksOf([{date:on(3),distance:9000},{date:on(6),distance:1000}],now,2).map(({distance})=>distance),[9000,1000])
  // The clocks change on a Sunday: the next week still starts on Monday at midnight.
  assert.equal(new Date(mondayOf(new Date(2027,2,31))).getDate(),29)
})
test('damaged or doubled workouts are left out',()=>{
  const good={id:'legs',date:1e12,seconds:600}
  assert.deepEqual(cleanDone([good,{...good},{id:'nope',date:1,seconds:9},{id:'legs',date:'x',seconds:9},null,{id:'core',date:2e12,seconds:-1}]),[good])
  assert.deepEqual(cleanDone('x'),[])
})
test('the drawings close their round and keep the length of the limbs',()=>{
  for(const key of Object.keys(exercises)){const list=frames(key);assert.deepEqual(list[0],list.at(-1),key);assert.doesNotMatch(JSON.stringify(list),/NaN|undefined|null/,key)}
  const [x,y]=joint([0,0],[0,30],18,1);assert.ok(Math.abs(Math.hypot(x,y)-18)<1e-9&&x>0)
})
