const rad = Math.PI / 180
export function haversine(a, b) {
  const h = Math.sin((b.lat-a.lat)*rad/2)**2 +
    Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lon-a.lon)*rad/2)**2
  return 12742000 * Math.asin(Math.sqrt(Math.min(1,h)))
}

export function bearing(a, b) {
  const d = (b.lon-a.lon)*rad
  return (Math.atan2(Math.sin(d)*Math.cos(b.lat*rad),
    Math.cos(a.lat*rad)*Math.sin(b.lat*rad) -
    Math.sin(a.lat*rad)*Math.cos(b.lat*rad)*Math.cos(d))/rad + 360)%360
}

export function pointAt(points, dist) {
  let l = 0, r = points.length-1
  if (!points.length || !Number.isFinite(dist)) throw Error('Position inconnue')
  if (dist <= points[l].dist) return {...points[l]}
  if (dist >= points[r].dist) return {...points[r]}
  while (r-l>1) {
    const m = (l+r)>>1
    if (points[m].dist < dist) l=m
    else r=m
  }
  const a=points[l], b=points[r], t=(dist-a.dist)/(b.dist-a.dist)
  const mix = key => a[key]+t*(b[key]-a[key])
  return {dist, lon:mix('lon'), lat:mix('lat'), ele:mix('ele')}
}

export function samples(points, count) {
  return Array.from({length:count}, (_,i)=>pointAt(points,points.at(-1).dist*i/Math.max(1,count-1)))
}

export function smooth(points) {
  const clean = points.map((p,i)=>{
    const a=points[i-1], b=points[i+1]
    if (!a || !b) {
      const neighbor=a??b
      const next=points[a?i-2:2]
      if (next && Math.abs(p.ele-neighbor.ele)>Math.max(10,.6*Math.abs(p.dist-neighbor.dist))
          && Math.abs(next.ele-neighbor.ele)<3) return {...p,ele:neighbor.ele}
      return p
    }
    const excess = Math.max(p.ele-Math.max(a.ele,b.ele),Math.min(a.ele,b.ele)-p.ele)
    if (excess <= Math.max(3,.35*Math.min(p.dist-a.dist,b.dist-p.dist))) return p
    return {...p, ele:pointAt([a,b],p.dist).ele}
  })
  // Integrate the piecewise linear profile, so dense samples get no extra weight.
  const area=[0]
  for (let i=1;i<clean.length;i++) {
    const a=clean[i-1], b=clean[i]
    area.push(area[i-1]+(b.dist-a.dist)*(a.ele+b.ele)/2)
  }
  function integral() {
    let i=0
    return x=>{
      while (i+1<clean.length && clean[i+1].dist<=x) i++
      const a=clean[i], b=clean[i+1]
      if (!b) return area[i]
      const dx=x-a.dist
      return area[i]+dx*(a.ele+dx*(b.ele-a.ele)/(b.dist-a.dist)/2)
    }
  }
  const left=integral(), right=integral()
  return clean.map(p=>{
    const span=Math.min(20,p.dist,clean.at(-1).dist-p.dist)
    if (!span) return {...p}
    return {...p,ele:(right(p.dist+span)-left(p.dist-span))/(2*span)}
  })
}

export function climb(points) {
  let ascent=0, descent=0, pivot=points[0]?.ele, peak=pivot, direction=0
  for (const {ele} of points) {
    if (!direction && Math.abs(ele-pivot)>=3) direction=Math.sign(ele-pivot)
    if (!direction) continue
    if ((ele-peak)*direction>0) peak=ele
    if ((peak-ele)*direction>=3) {
      if (direction>0) ascent+=peak-pivot
      else descent+=pivot-peak
      pivot=peak
      peak=ele
      direction=-direction
    }
  }
  if (direction>0) ascent+=peak-pivot
  if (direction<0) descent+=pivot-peak
  return {ascent,descent}
}

function makePoints(coords,length) {
  if (!Array.isArray(coords) || coords.length<2 || coords.length>60000)
    throw Error('Il faut entre 2 et 60 000 points.')
  const points=[]
  let dist=0
  for (const row of coords) {
    if (!Array.isArray(row)) throw Error('Point illisible')
    const [lon,lat,ele]=row
    if (!Number.isFinite(lon)||!Number.isFinite(lat)||lon<5.5||lon>11||lat<45.5||lat>48)
      throw Error('Point hors de la zone suisse')
    const p={lon,lat,ele:Number.isFinite(ele) && Math.abs(ele)<10000 ? ele : null}
    const delta=points.length ? haversine(points.at(-1),p) : 0
    if (points.length && !delta) {
      points.at(-1).ele ??= p.ele
      continue
    }
    dist+=delta
    points.push({...p,dist})
  }
  if (!dist) throw Error('Trajet sans distance')
  const known=points.filter(p=>p.ele!==null)
  let blind=0, seen=0, hole=false
  for (const p of points) {
    // Two measured points far apart are a straight road, not a hole.
    if (p.ele===null) { hole=true; continue }
    if (hole) blind=Math.max(blind,p.dist-seen)
    hole=false
    seen=p.dist
  }
  const heights=known.length>1 && Math.max(blind,dist-seen)<=Math.max(300,dist*.05)
  for (const p of points) p.ele ??= known.length ? pointAt(known,p.dist).ele : 0
  if (Number.isFinite(length) && length>0) {
    for (const p of points) p.dist=p.dist/dist*length
  }
  if (points.at(-1).dist>2e6) throw Error('Trop de points GPX')
  const result=smooth(points)
  // Without heights there is no honest answer about climbs or battery.
  result.heights=heights
  return result
}

// What is under the wheels. Without a surface in OpenStreetMap, a street is taken as sealed and a track is read by its grade.
function groundOf(tags) {
  const surface=tags.match(/\bsurface=([^\s]+)/)?.[1], grade=tags.match(/\btracktype=grade(\d)/)?.[1]
  if (surface) return /^(asphalt|paved|concrete(:.+)?|paving_stones|sett|chipseal)$/.test(surface) ? 'paved'
    : /^(gravel|fine_gravel|compacted|pebblestone|unpaved)$/.test(surface) ? 'gravel'
    : /^(ground|dirt|earth|mud|sand|grass|grass_paver|clay|rock|stone|cobblestone|wood|woodchips)$/.test(surface) ? 'rough' : 'unknown'
  if (grade) return grade==='1' ? 'paved' : grade>'3' ? 'rough' : 'gravel'
  return /\bhighway=(residential|living_street|unclassified|cycleway|(primary|secondary|tertiary|trunk)(_link)?)\b/.test(tags) ? 'paved' : 'unknown'
}
// The same answer twice: the share of each ground, and where each stretch ends along the way.
function surfaces(messages,distance) {
  const totals={paved:0,gravel:0,rough:0,unknown:0}, grounds=[]
  if (!Array.isArray(messages)||!Array.isArray(messages[0])) return {surfaces:{...totals,unknown:1},grounds:[{to:distance,kind:'unknown'}]}
  const d=messages[0].indexOf('Distance'), w=messages[0].indexOf('WayTags')
  let sum=0
  for (const row of messages.slice(1)) {
    const metres=Number(row?.[d])
    if (!Number.isFinite(metres)||metres<=0) continue
    const kind=groundOf(String(row[w]))
    totals[kind]+=metres
    sum+=metres
    if (grounds.at(-1)?.kind===kind) grounds.at(-1).to=sum
    else grounds.push({to:sum,kind})
  }
  // Much longer than the line: it belongs to another way.
  if (sum>distance*1.1) return {surfaces:{paved:0,gravel:0,rough:0,unknown:1},grounds:[{to:distance,kind:'unknown'}]}
  // The table and the line are measured apart: a small gap is spread, a large one is not known.
  const close=sum>=distance*.97, whole=close ? sum : distance
  if (!close) grounds.push({to:distance,kind:'unknown'})
  else for (const part of grounds) part.to*=distance/sum
  totals.unknown+=whole-Math.min(whole,sum)
  for (const key of Object.keys(totals)) totals[key]/=whole
  return {surfaces:totals,grounds:grounds.length ? grounds : [{to:distance,kind:'unknown'}]}
}

export function parseRoute(geojson) {
  const feature=geojson?.features?.[0], props=feature?.properties ?? {}
  const points=makePoints(feature?.geometry?.coordinates,Number(props['track-length']))
  const distance=points.at(-1).dist
  return {points,distance,heights:points.heights,...climb(points),...surfaces(props.messages,distance)}
}

export function toGpx(name,{points,heights}) {
  const entities={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}
  const safe=String(name).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"']/g,c=>entities[c])
  return '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="BikeView" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>'+
    safe+'</name><trkseg>\n'+points.map(p=>'<trkpt lat="'+p.lat+'" lon="'+p.lon+'">'+(heights===false?'':'<ele>'+p.ele+'</ele>')+'</trkpt>').join('\n')+
    '\n</trkseg></trk></gpx>'
}

export function fromGpx(text) {
  if (typeof text!=='string'||text.length>10000000||new TextEncoder().encode(text).length>10000000)
    throw Error('Fichier GPX illisible ou supérieur à 10 Mo')
  // What is commented out is not part of the track.
  const plain=[]
  for (let at=0;at<text.length;) {
    const next=text.indexOf('<!',at)
    if (next<0) { plain.push(text.slice(at)); break }
    plain.push(text.slice(at,next))
    const close=text.startsWith('<!--',next)?'-->':text.startsWith('<![CDATA[',next)?']]>':'>', end=text.indexOf(close,next)
    if (end<0) break
    at=end+close.length
  }
  text=plain.join('')
  // Tracks come before planned routes: a file often holds both, for the same ride.
  const parts=[], tags=/<(?:[\w.-]+:)?(trkseg|trkpt|rtept|rte|ele)\b([^<>]*)>/gi
  let current, part=null, count=0
  for (const match of text.matchAll(tags)) {
    const tag=match[1].toLowerCase()
    if (tag==='trkseg'||tag==='rte') {
      if (parts.length>=60000) throw Error('Trop de points GPX')
      parts.push(part={track:tag==='trkseg',coords:[]})
      current=null
      continue
    }
    if (tag==='ele') {
      if (current) {
        const value=text.slice(match.index+match[0].length,match.index+match[0].length+64).split('<')[0].trim()
        if (value) current[2]=Number(value)
      }
      continue
    }
    current=null
    const attr=match[2]
    const lon=attr.match(/\blon\s*=\s*["']([^"']+)["']/i)?.[1]?.trim()
    const lat=attr.match(/\blat\s*=\s*["']([^"']+)["']/i)?.[1]?.trim()
    if (!lon||!lat||!Number.isFinite(+lon)||!Number.isFinite(+lat)) continue
    current=[+lon,+lat]
    if (!part) parts.push(part={track:tag==='trkpt',coords:[]})
    part.coords.push(current)
    if (++count>60000) throw Error('Trop de points GPX')
    if (attr.trimEnd().endsWith('/')) current=null
  }
  const full=parts.filter(({coords})=>coords.length), tracks=full.filter(({track})=>track), kept=tracks.length ? tracks : full
  for (let i=1;i<kept.length;i++) {
    const [a,b]=[kept[i-1].coords.at(-1),kept[i].coords[0]]
    if (haversine({lon:a[0],lat:a[1]},{lon:b[0],lat:b[1]})>500) throw Error('Tracés séparés')
  }
  return makePoints(kept.flatMap(({coords})=>coords))
}
