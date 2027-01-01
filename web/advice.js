import {locale} from './lang.js'
export function clothing(hours,bike,rider,{night=false}={}) {
  const wear=[], carry=[], alerts=[]
  const valid=hours.filter(h=>Number.isFinite(h?.feels)||Number.isFinite(h?.temp))
  if (!valid.length) return {wear,carry,alerts:['Aucune prévision disponible.']}
  const electric=bike.kind!=='muscle'
  const speed=electric?(bike.kind==='e45'?35:23):12+3*rider.level
  const felt=valid.map(h=>Number.isFinite(h.feels)?h.feels:h.temp)
  const cold=Math.min(...felt)-speed/10-(electric?2:0)
  const hot=Math.max(...felt,...valid.map(h=>Number.isFinite(h.temp)?h.temp:-Infinity))
  const gust=valid.some(h=>h.gust>50)
  const rain=valid.some(h=>h.rain>0 || h.rainChance>=40)
  if (valid.some(h=>h.code>=95 && h.code<=99)) alerts.push('Orage annoncé. Reportez la sortie.')
  if (valid.some(h=>(h.temp??h.feels)<=3)) alerts.push('Risque de verglas, surtout sur les ponts et à l’ombre.')
  if (hot>=30) alerts.push('Forte chaleur. Privilégiez les heures fraîches et prévoyez de l’eau.')
  if (gust) alerts.push('Rafales de plus de 50 km/h. Évitez les tronçons exposés.')
  wear.push({id:'helmet',label:'Casque ajusté',why:'Pour protéger la tête en cas de chute.'},
    {id:'base',label:hot>=22?'Maillot léger':'Maillot respirant',why:'Pour évacuer la transpiration.'})
  const layers=felt[0]-speed/10-(electric?2:0)<15?wear:carry
  if (cold<15) layers.push({id:'warm',label:cold<5?'Veste chaude':'Couche légère amovible',
    why:electric?'Avec l’assistance, l’effort réchauffe moins.':'Le vent en roulant accentue le froid.'})
  if (cold<8) layers.push({id:'gloves',label:'Gants longs et collant',why:'Pour les heures les plus froides.'})
  if (rain) (valid[0].rain>0?wear:carry).push({id:'rain',label:'Veste de pluie',why:'Des précipitations sont possibles.'})
  else if (gust || valid.some(h=>h.wind>=20) || cold<16)
    carry.push({id:'wind',label:'Coupe-vent',why:'Pour les descentes et les portions exposées.'})
  if (night) wear.push({id:'reflect',label:'Éléments réfléchissants',why:'Pour rester visible dans l’obscurité.'})
  if (hot>=25) carry.push({id:'water',label:'Réserve d’eau',why:'Pour les heures chaudes.'})
  return {wear,carry,alerts}
}

export function difficulty(route,bike,rider,seconds) {
  const km=route.distance/1000, hours=seconds/3600
  const effort=bike.kind==='muscle'?1:.72
  const load=hours*14+effort*(km*.45+route.ascent/25+km*(route.surfaces?.rough??0))
  const score=Math.min(100,Math.round(load/(.6+.3*rider.level)))
  const label=score<38?'easy':score<60?'medium':'hard'
  const reasons=[Math.round(km)+' km',Math.round(route.ascent)+' m de montée',Math.round(seconds/60)+' min en selle']
  return {score,label,reasons}
}

// What the hills of a ride feel like: how much it climbs for its length, its steepest stretch, and what is truly steep.
export function relief(route) {
  if (route.heights===false || !(route.distance>0)) return null
  const {points,distance,ascent}=route
  const span=Math.min(250,distance*.99)
  let steepest=0, climb=0, from=0, counted=0
  for (let i=1;i<points.length;i++) {
    // Over at least 250 metres: shorter bumps, bridges and gorges are mostly noise in the heights.
    while (from+1<i && points[i].dist-points[from+1].dist>=span) from++
    const length=points[i].dist-points[from].dist
    if (length<span) continue
    const slope=100*(points[i].ele-points[from].ele)/length
    steepest=Math.max(steepest,slope)
    // The whole stretch is a climb, each metre counted once.
    if (slope>=6) { climb+=points[i].dist-Math.max(counted,points[from].dist); counted=points[i].dist }
  }
  const perKm=ascent/distance*1000
  const kind=perKm<12&&climb<distance*.045?'flat':perKm<18&&climb<distance*.12?'rolling':'hilly'
  return {kind,perKm,steepest:Math.round(steepest),climb}
}

// How pleasant a ride is, from its weather alone: 100 is dry, mild and still.
export function comfort(hours) {
  const mean=read=>hours.reduce((sum,hour)=>sum+read(hour),0)/hours.length
  const rain=mean(({rain,rainChance,code})=>Math.min(50,rain*25+rainChance*.3+(code>=95?40:code>=71&&code<=86?30:0)))
  const feel=mean(({feels,temp})=>{const t=feels??temp;return t<14?(14-t)*1.6:t>25?(t-25)*3:0})
  return Math.round(Math.max(0,100-rain-Math.min(45,feel)-Math.min(25,mean(({wind,gust=0})=>Math.max(0,wind-12)+Math.max(0,gust-40)*.5))))
}
// The best hour to leave on each of the next days, in daylight, with the forecast already read.
export function bestStarts(read,timeAt,seconds,now=Date.now(),secondsIn=()=>seconds) {
  const found=[]
  for(const {rise,set} of read.suns) {
    if(!(set>0)||set<now||rise>now+3.5*864e5) continue
    const tried=[]
    for(let at=Math.ceil(Math.max(now+6e5,rise)/18e5)*18e5;at+seconds*1000<set-18e5;at+=36e5) {
      let weather
      try{weather=read.at(timeAt,new Date(at))}catch{continue}
      if(weather.hours.length<read.places||weather.hours.some(({code})=>code>=95)) continue
      tried.push({start:new Date(at),score:comfort(weather.hours),hours:weather.hours})
    }
    // Another wind makes another duration: the ride must still be over before dark.
    const best=tried.sort((a,b)=>b.score-a.score||a.start-b.start).find(({start,hours})=>+start+secondsIn({hours},start)*1000<set-18e5)
    if(best) found.push(best)
  }
  return found.slice(0,3)
}

export function suggest(rides,level) {
  const recent=rides.filter(r=>Number.isFinite(r?.distance)&&r.distance>0).slice(-4)
  const mean=(key,fallback)=>{const known=recent.map(r=>r[key]).filter(Number.isFinite);return known.length?known.reduce((s,x)=>s+x,0)/known.length:fallback}
  const distance=Math.round(mean('distance',level*10000)*(recent.length?1.05:1)/100)*100
  const climb=Math.round(mean('ascent',level*100))
  return {distance,climb,text:'Visez environ '+(distance/1000).toLocaleString(locale())+' km et '+climb+' m de montée à allure confortable. Écourtez si besoin.'}
}

export function rules(bike) {
  if (bike.kind==='muscle') return [{
    text:'De nuit, utilisez des feux fixes ou amovibles, non clignotants, blanc devant et rouge derrière.',
    source:'https://www.bfu.ch/fr/conseils/faire-du-velo'
  }]
  const source='https://www.bfu.ch/media/3scho5yy/3-278_factsheet_mm_e-langsamverkehr_fr.pdf'
  const texts=['Gardez les feux allumés même de jour.']
  if (bike.kind==='e45') texts.push(
    'Casque homologué et permis de conduire obligatoires.',
    'Vérifiez les panneaux sur le trajet. Certains chemins sont interdits aux cyclomoteurs. Empruntez les voies cyclables sauf indication « Cyclomoteur facultatif » ou « Cyclomoteur interdit ».')
  else if (bike.type==='cargo') texts.push('Pour un vélo-cargo électrique lourd, le casque homologué et le permis sont obligatoires.')
  else texts.push('Empruntez les voies cyclables existantes.', 'Dès 14 ans avec permis M, dès 16 ans sans permis.')
  return texts.map(text=>({text,source}))
}
