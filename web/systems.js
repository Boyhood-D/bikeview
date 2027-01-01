// Support is motor power divided by rider power. Variable modes use estimates.
const labels={
  off:['Off','Sans aide. La batterie ne sert qu’à l’écran et aux phares.'],
  ecoplus:['Eco+','Aide seulement au-delà d’un seuil d’effort réglable.'],
  eco:['Eco','Aide légère pour économiser la batterie.'],
  tour:['Tour','Aide régulière pour les longues sorties.'],
  tourplus:['Tour+','Aide progressive selon l’effort.'],
  auto:['Auto','Aide adaptée à la pente et au vent.'],
  emtb:['eMTB','Aide progressive pour les sentiers.'],
  emtbplus:['eMTB+','Aide sportive et progressive en terrain technique.'],
  sport:['Sport','Aide franche en ville et en côte.'],
  sprint:['Sprint','Aide renforcée quand la cadence augmente.'],
  turbo:['Turbo','Aide puissante, consommation élevée.'],
  race:['Race','Réponse directe pour la compétition.'],
  cargo:['Cargo','Aide renforcée pour les lourdes charges.'],
  limit:['Limit','Assistance automatique limitée à 25 km/h sur un vélo rapide équipé.']
}
export const modeName=mode=>labels[mode]?.[0]??mode
export const modeText=mode=>labels[mode]?.[1]??''

const fixed=(eco,tour,sport,turbo)=>({eco,tour,sport,turbo})
const standard=fixed(.6,1.4,2.4,3.4)
const smart={ecoplus:.3,...standard,tourplus:2,auto:2.4}
const trail={...smart,emtb:2.4}
const cx={...trail,emtbplus:2.9}
const speed={...smart,limit:1.2}
const cargo={...smart,cargo:4}
const cruise='Performance Line',fast=cruise+' Speed',mountain=cruise+' CX'
const active='Active Line',plus=active+' Plus',freight='Cargo Line'
const both=['e25','e45'],quick=['e45']

function unit(system,name,detail,torque,power,modes,kinds=['e25'],approx=true){
  return {system,name,detail,torque,power,modes:{...modes},kinds,approx}
}
const flow=(...args)=>unit('smart',...args)
const bes=(...args)=>unit('system2',...args)
const early=fixed(.5,1.2,1.9,2.75)
const earlySpeed={...early,eco:.55}
const earlyActive=fixed(.4,1,1.5,2.5)
const besCX={...standard,tourplus:2,emtb:2.4}
const besCargo={...standard,turbo:4}

// Keep saved keys on factory profiles. Optional performance upgrades have separate keys.
export const DRIVES={
  unknown:unit(null,'Je ne sais pas','Modèle inconnu',null,null,standard,both),
  cx:flow(mountain,'BDU384Y · génération 5',85,600,cx),
  cx100:flow(mountain,'BDU384Y · génération 5 · mise à niveau 100 Nm',100,750,{...cx,turbo:4}),
  cxr:flow(mountain+'-R','BDU386Y',100,750,{...cx,race:4}),
  cargo:flow(freight,'BDU384Y · génération 5',85,600,cargo,both),
  speed:flow(fast,'BDU388Y · 45 km/h',100,750,speed,quick),
  cargo100:flow(freight,'BDU384Y · mise à niveau 100 Nm',100,750,{...cargo,turbo:4}),
  px90:flow(cruise+' PX','BDU347Y · mise à niveau 90 Nm',90,700,{...trail,turbo:4,cargo:4}),
  sx400:flow(cruise+' SX','BDU314Y · mise à niveau 400 %',60,600,{...cx,sprint:2.8,turbo:4}),
  px:flow(cruise+' PX','BDU347Y',85,600,{...trail,cargo:4}),
  performance:flow(cruise,'BDU346Y',75,600,trail),
  activeplus:flow(plus,'BDU344Y',60,600,smart),
  sx:flow(cruise+' SX','BDU314Y · 60 Nm',60,600,{...cx,sprint:2.8}),
  sx55:flow(cruise+' SX','BDU314Y · 55 Nm',55,600,{...cx,sprint:2.8}),
  active:flow(active,'BDU332Y',40,586,smart),
  activeplus334:flow(plus,'BDU334Y',50,600,smart),
  performance336:flow(cruise,'BDU336Y',75,600,trail),
  cxrace:flow(mountain+' Race Limited Edition','BDU376Y',85,600,{...cx,race:4}),
  cx4smart:flow(mountain,'BDU374Y · génération 4',85,600,cx),
  cargo4smart:flow(freight,'BDU374Y · génération 4',85,600,cargo),
  speed378:flow(fast,'BDU378Y · 45 km/h',85,600,speed,quick),
  hub:flow('Hub Line','BDU306Y · moyeu arrière',45,400,{eco:.6,tour:1.4,auto:2.4,sprint:2.8,turbo:3.4}),

  cx4:bes(mountain,'BDU450 CX · génération 4 · 85 Nm',85,600,besCX),
  cx475:bes(mountain,'BDU450 CX · génération 4 · 75 Nm',75,600,besCX),
  cargo4:bes(freight,'BDU450 CX · génération 4',85,600,besCargo,undefined,false),
  cargo475:bes(freight,'BDU450 CX · génération 4 · 75 Nm',75,600,besCargo),
  speed4:bes(fast,'BDU490P · 45 km/h',85,600,standard,quick,false),
  speed475:bes(fast,'BDU490P · 75 Nm · 45 km/h',75,600,standard,quick),
  cargospeed:bes(freight+' Speed','BDU490P · 45 km/h',85,600,besCargo,quick),
  cargospeed75:bes(freight+' Speed','BDU490P · 75 Nm · 45 km/h',75,600,besCargo,quick),
  performance3:bes(cruise,'BDU365 · génération 3',65,600,{...fixed(.55,1.2,2,3),emtb:2.1}),
  activeplus3:bes(plus,'BDU350 · génération 3',50,415,fixed(.4,1,1.8,2.7),undefined,false),
  active3:bes(active,'BDU310 · génération 3',40,290,earlyActive,undefined,false),

  // Without a published peak, use the mechanical output at 80 rpm as a proxy.
  cx2:bes(mountain,'BDU250P CX · génération 2',75,628,{...fixed(.5,1.2,2.1,3),emtb:2.1}),
  performance2:bes(cruise,'BDU250P · génération 2 · 63 Nm',63,528,early),
  performance60:bes(cruise,'BDU250 · génération 2 · 60 Nm',60,503,early),
  speed2:bes(fast,'BDU290P · 63 Nm · 45 km/h',63,528,earlySpeed,quick),
  speed60:bes(fast,'Génération 2 · 60 Nm · 45 km/h',60,503,earlySpeed,quick),
  active2:bes(active,'BDU250C / BDU255C · génération 2 · 50 Nm',50,419,earlyActive),
  active48:bes(active,'Génération 2 · 48 Nm',48,402,earlyActive),
  classic:unit('classic','Classic Line / Classic+','Cruise · génération 1',50,419,fixed(.3,1,1.7,2.5)),
  classicspeed:unit('classic','Classic Line / Classic+ Speed','Génération 1 · 45 km/h',50,419,fixed(.3,1,1.8,2.5),quick)
}

// In the optional upgrade, 600% is available only at low speed.
for(const [base,torque,power] of [
  ['cx',120,750],['cxr',120,750],['cargo',120,750],['px',90,700],
  ['cx4smart',85,600],['cxrace',85,600],['cargo4smart',85,600]
]){
  const drive=DRIVES[base]
  const modes={...drive.modes}
  for(const mode of ['race','turbo','emtbplus','cargo','auto']){
    if(Object.hasOwn(modes,mode))modes[mode]=4
  }
  DRIVES[base+'boost']={...drive,detail:drive.detail+' · mise à niveau 2.0',
    kinds:['e25'],torque,power,boost:true,modes}
}

export const BATTERIES=[
  ...[360,400,500,540,600,625,720,750,800].map(wh=>['PowerTube '+wh,wh]),
  ['CompactTube 400',400],
  ...[300,400,500,540,545,725,800].map(wh=>['PowerPack '+wh+' Frame',wh]),
  ...[300,400,500].map(wh=>['PowerPack '+wh+' Rack',wh]),
  // Older saves did not distinguish frame and rack.
  ...[300,400,500,540,800].map(wh=>['PowerPack '+wh,wh])
]
export const EXTRAS=[['PowerMore 250',250]]
const OTHER=fixed(1,2.2,3,4)
export const drivesFor=kind=>Object.entries(DRIVES)
  .filter(([,d])=>d.kinds.includes(kind))
  .map(([id,d])=>kind==='e45' && id==='cargo'
    ?[id,{...DRIVES.cargospeed,detail:'BDU490P · ancien profil 45 km/h'}]:[id,d])
export function drivesBySystem(kind){
  const list=drivesFor(kind)
  return [['smart','Le système intelligent'],['system2','Bosch eBike System 2'],['classic','Classic Line'],[null,'Modèle inconnu']]
    .map(([system,title])=>({title,drives:list.filter(([,d])=>d.system===system)}))
    .filter(group=>group.drives.length)
}
// Old 45 km/h cargo saves predate the separate Cargo Line Speed entry.
export const driveOf=bike=>bike.system!=='bosch'?null
  :bike.kind==='e45' && bike.drive==='cargo'?DRIVES.cargospeed
  :Object.hasOwn(DRIVES,bike.drive)?DRIVES[bike.drive]:DRIVES.unknown
// Every mode Bosch names, for a motor that is not known or a bike that has more than its motor usually offers.
// From the lightest help to the strongest, as on the handlebar.
const EVERY={off:0,ecoplus:.3,eco:.6,tour:1.4,tourplus:2,auto:2.4,sport:2.4,emtb:2.4,emtbplus:2.9,sprint:2.8,limit:1.2,turbo:3.4,race:4,cargo:4}
export function modesOf(bike) {
  const drive=driveOf(bike),own=drive?.modes??OTHER,wide=drive&&(drive===DRIVES.unknown||bike.allModes===true)
  return Object.fromEntries(Object.keys(EVERY)
    .filter(mode=>mode==='off'||Object.hasOwn(own,mode)||wide&&(mode!=='limit'||bike.kind==='e45'))
    .map(mode=>[mode,own[mode]??EVERY[mode]]))
}
export const modeChoices=bike=>Object.keys(modesOf(bike)).map(mode=>[mode,modeName(mode)])
// Whether the list may be widened by hand: not when it already holds everything.
export const canWiden=bike=>{const drive=driveOf(bike);return Boolean(drive)&&drive!==DRIVES.unknown}
export function support(bike){
  const modes=modesOf(bike)
  return Object.hasOwn(modes,bike.mode)?modes[bike.mode]:modes.tour
}
