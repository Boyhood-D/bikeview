import {bearing} from './route.js'
import {DRIVES,driveOf,modesOf,support as supportOf} from './systems.js'

const bikes = {
  city:[.009,.7], trekking:[.008,.62], road:[.005,.4],
  gravel:[.007,.5], mtb:[.012,.66], cargo:[.011,.85]
}
// Display, lights and electronics, in watts.
const AUXILIARY=8
// Junctions, lights and slow corners that the route does not tell, per kilometre.
const STOPS=1
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
const tempOf=h=>Number.isFinite(h?.temp)?clamp(h.temp,-50,55):15

const penalties={paved:0,gravel:.7,rough:1.8,unknown:.4}

// Both lists run in distance order. Keep the current stretch across segment boundaries.
function rollingFor(base,{grounds,surfaces={}}) {
  if (!grounds?.length || (grounds.length===1 && grounds[0].kind==='unknown' &&
      (surfaces.paved || surfaces.gravel || surfaces.rough))) {
    // Older saved rides can have a single unknown stretch added on reload.
    const {gravel=0,rough=0,unknown=0}=surfaces
    const average=base*(1+penalties.gravel*gravel+penalties.rough*rough+penalties.unknown*unknown)
    return ()=>average
  }
  let i=0
  return (from,to)=>{
    let extra=0, at=from
    while (at<to) {
      while (i<grounds.length && grounds[i].to<=at) i++
      const end=Math.min(to,grounds[i]?.to??to)
      extra+=(end-at)*penalties[grounds[i]?.kind??'unknown']
      at=end
    }
    return base*(1+extra/(to-from))
  }
}

// The forecast is given 10 metres up; near the ground, where a rider sits, the wind is weaker.
const GROUND=.6

// Weather at a place of the ride: between two readings, the wind turns little by little.
function weatherAt(hours,dist) {
  let i=0
  while (i+1<hours.length && hours[i+1].dist<=dist) i++
  const a=hours[i], b=hours[i+1]
  if (!b || dist<=a.dist) return a
  const part=(dist-a.dist)/(b.dist-a.dist), mix=(x,y)=>x+(y-x)*part
  const east=h=>h.wind*Math.sin(h.windFrom*Math.PI/180), north=h=>h.wind*Math.cos(h.windFrom*Math.PI/180)
  const x=mix(east(a),east(b)), y=mix(north(a),north(b))
  return {temp:mix(a.temp,b.temp),wind:Math.hypot(x,y),windFrom:Math.atan2(x,y)*180/Math.PI}
}

// How the wind meets the ride, in metres of road, and where it comes from on average.
export function windOn(route,hours) {
  const share={face:0,side:0,back:0}
  let x=0, y=0, sum=0, total=0
  for (let i=1;i<route.points.length;i++) {
    const a=route.points[i-1], b=route.points[i], length=b.dist-a.dist
    if (length<=0) continue
    const {wind,windFrom}=weatherAt(hours,(a.dist+b.dist)/2), angle=windFrom*Math.PI/180
    const along=Math.cos(angle-bearing(a,b)*Math.PI/180)
    if (wind>0) share[along>.5?'face':along<-.5?'back':'side']+=length
    x+=wind*Math.sin(angle)*length
    y+=wind*Math.cos(angle)*length
    sum+=wind*length
    total+=length
  }
  return {...share,speed:sum/total,from:(Math.atan2(x,y)*180/Math.PI+360)%360}
}

// Seconds needed to reach any place of the route.
export function timesOf({legs}) {
  const marks=[[0,0]]
  for (const {dist,speed} of legs) {
    const [from,time]=marks.at(-1)
    marks.push([dist,time+(dist-from)/speed])
  }
  return dist=>{
    let low=0, high=marks.length-1
    while (high-low>1) {
      const half=(low+high)>>1
      if (marks[half][0]<=dist) low=half
      else high=half
    }
    const [a,s]=marks[low], [b,t]=marks[high]
    return b>a?s+(t-s)*clamp((dist-a)/(b-a),0,1):s
  }
}

function segment(force,drag,wind,limit,power,support,cutoff,boost,hub) {
  const demand=v=>v*(force+drag*(v+wind)*Math.abs(v+wind))/.95
  const available=v=>{
    // A rear hub turns at wheel speed, independently of pedal cadence.
    const wheelLimit=hub?hub.torque*v/.35:Infinity
    const assist=Math.min(v<=15/3.6?boost:support,wheelLimit)
    return power+assist*clamp((cutoff-v)*3.6,0,1)
  }
  let lo=0, hi=limit
  for (let n=0;n<24;n++) {
    const v=(lo+hi)/2
    if (demand(v)>available(v)) hi=v
    else lo=v
  }
  const speed=Math.max(.1,lo)
  const watts=clamp(demand(speed),0,available(speed))
  const rider=watts*(power/available(speed))
  return {speed,rider,motor:watts-rider}
}

export function ride(route,bike,rider,{hours=[],start}={}) {
  const {points}=route
  const [base,area]=bikes[bike.type] ?? bikes.trekking
  const rolling=rollingFor(base,route)
  const mass=bike.weight+rider.weight+(rider.luggage??0)
  const power=[70,100,135,170][rider.level-1]??100
  const fast=bike.kind==='e45'
  const ratio=supportOf(bike)
  const drive=driveOf(bike)
  const hub=drive===DRIVES.hub?drive:null
  const cadence=[60,70,80,90][rider.level-1]??70
  const ceiling=drive?.power?Math.min(drive.power,hub?Infinity:drive.torque*cadence*Math.PI/30):0
  const support=bike.kind==='muscle'?0:ceiling?Math.min(ceiling,power*ratio)
    :Math.min(fast?500:250,power*ratio*(fast?1.55:1))
  const boost=support && drive?.boost && ratio===4
    ?Math.min(ceiling,power*6):support
  const cutoff=fast && !(bike.mode==='limit' && Object.hasOwn(modesOf(bike),'limit'))?45/3.6:25/3.6
  const efficiency=({mid:.79,rear:.76,front:.73})[hub?'rear':bike.motor]??.79
  const factor=clamp(bike.factor??1,.6,1.6)
  const initial=+(new Date(start??hours[0]?.time??0))
  const placed=hours.length>0&&hours.every(h=>Number.isFinite(h.dist)&&Number.isFinite(h.wind)&&Number.isFinite(h.windFrom))
  let seconds=0,riderWh=0,motorWh=0,index=0,previous
  const legs=[]
  for (let i=1;i<points.length;i++) {
    const a=points[i-1], b=points[i], length=b.dist-a.dist
    if (length<=0) continue
    const time=initial+seconds*1000
    while (index+1<hours.length && +new Date(hours[index+1].time)<=time) index++
    const h=placed?weatherAt(hours,(a.dist+b.dist)/2):hours[index]
    const heading=bearing(a,b)
    const turn=previous===undefined?0:Math.abs((heading-previous+540)%360-180)
    previous=heading
    const wind=Number.isFinite(h?.wind)&&Number.isFinite(h.windFrom)
      ? clamp(h.wind,0,200)/3.6*GROUND*Math.cos((h.windFrom-heading)*Math.PI/180):0
    const density=1.225*Math.exp(-(a.ele+b.ele)/17000)*288.15/(273.15+tempOf(h))
    const force=mass*9.80665*(rolling(a.dist,b.dist)+(b.ele-a.ele)/length)
    const limit=(turn>=100?12:turn>=55?20:turn>=30?30:fast?50:40)/3.6
    const result=segment(force,density*area/2,wind,limit,power,support,cutoff,boost,hub)
    const duration=length/result.speed
    const wh=result.motor*duration/3600/efficiency*factor
    seconds+=duration
    riderWh+=result.rider*duration/3600
    motorWh+=wh
    // Display and lights all along, and getting back to speed after each stop.
    const pace=Math.min(result.speed,cutoff)
    const restart=mass*pace*pace/2/.95/3600*STOPS*length/1000*support/(power+support)/efficiency
    const extraWh=bike.kind!=='muscle'?(AUXILIARY*duration/3600+restart)*factor:0
    legs.push({dist:b.dist,speed:result.speed,motorWh:wh,extraWh})
  }
  if (![seconds,riderWh,motorWh].every(Number.isFinite)) throw Error('Données de trajet incomplètes')
  return {seconds,riderWh,motorWh,legs}
}

const capacity=bike=>(bike.battery.wh+(bike.battery.extra??0))*bike.battery.health

export function battery(route,bike,rider,conditions={},trip) {
  if (bike.kind==='muscle') return null
  const {motorWh,legs,seconds}=trip??ride(route,bike,rider,conditions)
  const likely=legs.reduce((sum,leg)=>sum+leg.extraWh,motorWh)
  const hours=conditions.hours??[]
  const end=+new Date(conditions.start??hours[0]?.time??0)+seconds*1000
  const cold=hours.reduce((t,h)=>+new Date(h.time)>end?t:Math.min(t,tempOf(h)),15)
  // Leaving with a battery that is not full: the percentages stay those of the display.
  const charge=clamp(conditions.charge??1,.05,1),full=capacity(bike)*clamp(1-(15-cold)*.01,.65,1),usable=full*charge
  if (!(usable>0 && Number.isFinite(usable))) throw Error('Capacité de batterie inconnue')
  const low=likely*.85, high=likely*1.2
  const remaining=wh=>100*(charge-wh/full)
  const left={low:remaining(high),likely:remaining(likely),high:remaining(low)}
  const verdict=high>usable?'no':high>.85*usable?'tight':'ok'
  let emptyAt=null, used=0, prev=0
  if (high>=usable) {
    for (const leg of legs) {
      const wh=(leg.motorWh+leg.extraWh)*1.2
      if (wh && used+wh>=usable) {
        emptyAt=prev+(leg.dist-prev)*(usable-used)/wh
        break
      }
      used+=wh
      prev=leg.dist
    }
    emptyAt ??= route.distance
  }
  return {usable,low,likely,high,left,verdict,emptyAt}
}

export function reach(bike,rider,{climbPerKm=10,temp=15}={}) {
  // Without help there is no range to speak of: the legs decide.
  if (bike.kind==='muscle' || bike.mode==='off') return null
  const points=[0,1,2].map(i=>({lon:7,lat:47+i*.0045,dist:i*500,ele:500+(i%2)*climbPerKm}))
  const b=battery({points,distance:1000,surfaces:{paved:1}},bike,rider,{hours:[{temp}]})
  return {low:b.usable/b.high,likely:b.usable/b.likely,high:b.usable/b.low}
}

export function learn(factor=1,predictedWh,usedPercent,bike) {
  if (!bike.battery || !(predictedWh>0 && usedPercent>0 && usedPercent<=100)) return factor
  const target=factor*capacity(bike)*usedPercent/100/predictedWh
  return target>=.6 && target<=1.6 ? .75*factor+.25*target : factor
}
