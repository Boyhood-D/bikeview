import test from 'node:test'
import assert from 'node:assert/strict'
import {parseRoute, samples, pointAt, bearing, haversine, toGpx, fromGpx} from '../web/route.js'

function route(coordinates, properties = {}) {
  return parseRoute({features: [{geometry: {coordinates}, properties}]})
}
test('bounds and point limits', () => {
  for (const coords of [[], [[7,47]], [[7,47],[12,47]], [[7,45],[7,47]], Array(60001).fill([7,47])])
    assert.throws(() => route(coords))
})
test('distance, heading, surface shares and missing elevations', () => {
  const r = route([[7,47,400],[7,47.01],[7,47.02,500]], {
    'track-length':'2300', messages:[['WayTags','Distance'],['surface=asphalt','1150'],['surface=gravel',575]]})
  assert.equal(r.distance,2300)
  assert.deepEqual(r.surfaces,{paved:.5, gravel:.25, rough:0, unknown:.25})
  assert.equal(samples(r.points,5).length,5)
  assert.ok(Math.abs(pointAt(r.points,1150).ele-450)<.01)
  assert.equal(bearing(...r.points),0)
  assert.ok(Math.abs(haversine(...r.points)-1112)<1)
  assert.equal(route([[7,47],[8,47]]).ascent,0)
})
test('noisy lake with spike and real gradual climb', () => {
  const profile = f => route(Array.from({length:2001},(_,i)=>[7,47+i*.00005,f(i)]))
  const lake = profile(i=>400+(i===500?800:i%3))
  assert.ok(lake.ascent<5 && lake.descent<5)
  assert.ok(profile(i=>400+i*.05).ascent>97)
})
test('GPX escapes text and reads namespaces, broken points and reordered attributes', () => {
  const xml = toGpx('A & <B>',route([[7,47,400],[8,47,500]]))
  assert.match(xml,/A &amp; &lt;B&gt;/)
  assert.equal(fromGpx(xml)[1].ele,500)
  assert.equal(fromGpx("<g:trkpt lon='7' lat='47'/><trkpt/><trkpt lat='47' lon='8'/>").length,2)
  assert.throws(()=>fromGpx('é'.repeat(5300000)+xml))
})

test('a bad first or last reading does not create a cliff',()=>{
  for (const pos of [0,49]) {
    const r=route(Array.from({length:50},(_,i)=>[7,47+i*.0001,i===pos?1400:400]))
    assert.ok(r.ascent+r.descent<1)
  }
})
test('distance smoothing suppresses periodic noise on closely spaced points',()=>{
  const r=route(Array.from({length:501},(_,i)=>[7,47+i*.000045,400+i%2]))
  assert.ok(Math.abs(r.points[250].ele-r.points[251].ele)<.1)
})
test('a long straight with known ends keeps its heights, a hole does not, and GPX never invents them',()=>{
  assert.equal(route([[7,47,400],[7,47.01,420],[7,47.02,440]]).heights,true)
  const blind=route([[7,47,400],[7,47.01],[7,47.02,440]])
  assert.equal(blind.heights,false)
  const back=fromGpx(toGpx('x',blind))
  assert.equal(back.heights,false)
})
test('each ground knows where it ends, and streets without a surface are taken as sealed',()=>{
  const r=route([[7,47,400],[7,47.02,400]],{'track-length':'1000',messages:[['WayTags','Distance'],['highway=residential','300'],['surface=asphalt','200'],['highway=track tracktype=grade3','400'],['highway=path','100']]})
  assert.deepEqual(r.grounds,[{to:500,kind:'paved'},{to:900,kind:'gravel'},{to:1000,kind:'unknown'}])
  assert.deepEqual(r.surfaces,{paved:.5,gravel:.4,rough:0,unknown:.1})
})
