// The workouts, the week and what was done. Only data and sums: the pages are in progress.js and workout.js.
const who='https://www.who.int/initiatives/behealthy/physical-activity'
const nhs='https://www.nhs.uk/live-well/exercise/strength-exercises/'
const steady='https://www.nhs.uk/live-well/exercise/balance-exercises/'
const supple='https://www.nhs.uk/live-well/exercise/flexibility-exercises/'
const bhf='https://www.bhf.org.uk/informationsupport/heart-matters-magazine/activity/strength-exercises'
export const GOAL={minutes:150,days:2}
const harvard='https://www.harvardhealth.org/staying-healthy/do-more-for-your-core'
const muscles='https://www.nhs.uk/live-well/exercise/how-to-improve-strength-flexibility/'
const stop='Arrêtez en cas de douleur ou de malaise.'
const step=(name,seconds,tip,effort='Facile',more)=>({name,seconds,effort,tip,...more})
const repeat=(n,steps)=>Array.from({length:n},()=>steps.map(s=>({...s}))).flat()
function workout(id,group,name,level,kit,goal,steps,source,more) {
  const minutes=steps.reduce((total,s)=>total+s.seconds,0)/60
  return {id,group,name,minutes,level,kit,goal,note:stop,steps,source,...more}
}

// sides: half of the time for each side. figure: its drawing in figures.js, when it is not the key itself.
export const exercises={
  squat:['Demi-flexions','Reculez les hanches comme pour vous asseoir et gardez les talons au sol.'],
  wide:['Flexions jambes écartées','Pieds larges, pointes un peu ouvertes. Descendez en gardant le dos droit.'],
  sit:['Assis, debout','Levez-vous d’une chaise avec les jambes, puis rasseyez-vous lentement.'],
  split:['Fentes sur place','Un pied loin derrière. Descendez le genou arrière vers le sol, puis remontez.',true],
  calves:['Montées sur pointes','Montez lentement, près d’un mur pour garder l’équilibre.'],
  lift:['Jambe sur le côté','En appui sur une chaise, levez une jambe tendue sans pencher le bassin.',true],
  kick:['Jambe vers l’arrière','En appui sur une chaise, reculez une jambe tendue sans cambrer le dos.',true],
  push:['Pompes au mur','Placez les mains à hauteur des épaules et gardez le corps aligné.'],
  dip:['Appuis sur une chaise','Mains au bord d’une chaise calée, pliez un peu les coudes, puis repoussez.'],
  punch:['Coups de poing assis','Assis sans vous adosser, lancez un poing devant vous, puis l’autre.'],
  side:['Pas latéraux','Faites deux petits pas de chaque côté, genoux souples.'],
  one:['Debout sur une jambe','Près d’un mur, levez un pied et fixez un point devant vous.',true],
  line:['Marche talon-pointe','Posez le talon juste devant les orteils de l’autre pied, comme sur un fil.'],
  ankle:['Mobilité des chevilles','Avancez doucement un genou puis l’autre sans lever le talon.'],
  arms:['Cercles des épaules','Tracez de petits cercles dans les deux sens.'],
  hips:['Cercles du bassin','Gardez les pieds au sol et limitez l’amplitude.'],
  turn:['Rotations du buste','Tournez doucement les épaules de chaque côté, bassin stable.'],
  bridge:['Pont au sol','Sur le dos, genoux pliés, soulevez un peu le bassin sans cambrer.'],
  heel:['Talons glissés','Sur le dos, genoux fléchis, glissez un talon puis l’autre en respirant.'],
  balance:['Équilibre à quatre pattes','Tendez un bras puis l’autre sans tourner le bassin.'],
  back:['Dos mobile','À quatre pattes, arrondissez doucement le dos puis revenez au neutre.'],
  plank:['Planche','Sur les avant-bras, corps droit de la tête aux talons. Posez les genoux si le bassin descend.'],
  knees:['Planche sur les genoux','Avant-bras et genoux au sol, dos droit. Serrez le ventre et respirez.'],
  lean:['Planche latérale','Sur un avant-bras, soulevez le bassin. Posez les genoux pour que ce soit plus facile.',true],
  bug:['Bras et jambe opposés','Sur le dos, tendez une jambe et le bras opposé, puis changez. Gardez le bas du dos au sol.'],
  dog:['Extension à quatre pattes','Tendez un bras et la jambe opposée, sans bouger le bassin. Changez de côté.'],
  crunch:['Relevés du buste','Sur le dos, décollez les épaules en soufflant, sans tirer sur la nuque.'],
  climb:['Planche, genou vers la poitrine','Mains au sol, bras tendus, corps droit. Ramenez un genou, puis l’autre, sans vous presser.'],
  floor:['Pompes au sol','Corps droit, descendez la poitrine vers le sol. Gardez les genoux au sol si besoin.'],
  calf:['Étirement du mollet','Mains au mur, jambe arrière tendue, talon au sol. Avancez sans à-coups.',true],
  thigh:['Étirement de la cuisse','En appui au mur, attrapez une cheville et gardez les genoux proches.',true],
  chest:['Ouverture de la poitrine','Ouvrez les bras en arrière, épaules basses, et respirez.'],
  bend:['Inclinaisons du buste','Glissez une main le long de la jambe, puis changez de côté.'],
  neck:['Rotations de la tête','Regardez doucement d’un côté, attendez cinq secondes, puis de l’autre.'],
  tilt:['Inclinaisons de la tête','Approchez l’oreille de l’épaule, sans lever l’épaule.'],
  round:['Étirement du haut du dos','Poussez les mains loin devant et arrondissez le dos.']
}

function circuit(id,group,name,level,goal,rounds,keys,source=nhs,{on=35,off=25,warm=120,cool=120}={}) {
  const block=keys.flatMap(key=>{
    const [title,tip,sides]=exercises[key]
    return [step(title,on,tip,level>2?'Modéré':'Facile',{key,...sides&&{sides}}),step('Pause',off,'Soufflez et préparez le mouvement suivant.','Facile',{rest:true})]
  })
  return workout(id,group,name,level,'none',goal,[
    step('Marche sur place',warm,'Commencez lentement, puis levez un peu plus les genoux.','Facile',{key:'march'}),
    ...repeat(rounds,block).slice(0,-1),
    step('Retour au calme',cool+off,'Installez-vous confortablement et respirez tranquillement.','Facile',{calm:true})
  ],source,{rounds,keys,on,off})
}

// Calm pedalling before and after, and stretches that come back several times.
function trainer(id,name,level,goal,rounds,parts,{warm=300,cool=300}={}) {
  return workout(id,'trainer',name,level,'trainer',goal,[
    step('Échauffement',warm,'Pédalez avec peu de résistance.','Facile',{key:'spin'}),
    ...repeat(rounds,parts.map(([title,seconds,tip,effort])=>step(title,seconds,tip,effort,{key:'spin'}))),
    step('Retour au calme',cool,'Ralentissez progressivement.','Facile',{key:'spin'})
  ],who,{rounds})
}
const firm=seconds=>['Allure soutenue',seconds,'Restez assis et gardez assez de souffle pour parler.','Modéré']
const soft=seconds=>['Pédalage souple',seconds,'Diminuez la résistance et retrouvez une respiration calme.','Facile']

export const GROUPS={legs:'Jambes',body:'Force',core:'Abdos et gainage',mobility:'Souplesse',trainer:'Home-trainer'}
export const WORKOUTS=[
  circuit('legs','legs','Force des jambes',1,'Renforcer les jambes sans charge.',2,['squat','calves','side']),
  circuit('chair','legs','Jambes avec une chaise',1,'Retrouver de la force en douceur, avec un appui.',2,['sit','lift','kick','calves']),
  circuit('steady','legs','Équilibre',1,'Mieux tenir le vélo à l’arrêt et à basse vitesse.',2,['one','line','side'],steady),
  circuit('climb','legs','Jambes pour les montées',2,'Travailler les cuisses et les fessiers, comme en côte.',3,['split','bridge','calves'],bhf),
  circuit('strength','legs','Renforcement complet',2,'Travailler les jambes et les bras.',3,['push','side','squat','calves']),
  circuit('power','legs','Jambes solides',3,'Enchaîner plus longtemps, avec moins de repos.',4,['wide','split','calves','bridge'],bhf,{on:40,off:20}),
  circuit('gentle','body','Force en douceur',1,'Travailler tout le corps, du mur au tapis.',2,['push','squat','knees','bridge'],muscles),
  circuit('body','body','Force sans matériel',2,'Jambes, bras, dos et ventre dans la même séance.',3,['floor','split','dog','plank'],muscles),
  circuit('full','body','Force complète',3,'Travailler tous les grands muscles, avec moins de repos.',4,['floor','wide','dog','split','plank'],muscles,{on:40,off:20}),
  circuit('trim','core','Abdos en douceur',1,'Le ventre d’abord, sans oublier les jambes et les bras.',2,['knees','squat','bug','push','crunch'],harvard),
  circuit('plank','core','Abdos et planche',2,'Le ventre et les côtés, avec les jambes et les bras.',3,['plank','split','bug','floor','lean','crunch'],harvard),
  circuit('abs','core','Abdos solides',3,'Enchaîner sept mouvements, surtout pour le ventre.',3,['plank','wide','climb','floor','lean','bug','crunch'],harvard,{on:40,off:20}),
  circuit('core','core','Gainage au sol',1,'Stabiliser le bassin en respirant.',2,['heel','bridge']),
  circuit('upper','core','Haut du corps',2,'Soulager les mains, les épaules et le dos sur le vélo.',3,['push','dip','punch'],bhf),
  circuit('stability','core','Gainage en mouvement',2,'Contrôler le tronc pendant les mouvements.',3,['balance','back','heel','bridge']),
  circuit('mobility','mobility','Mobilité avant le départ',1,'Mobiliser les articulations en douceur.',1,['ankle','arms','hips','turn']),
  circuit('after','mobility','Étirements après la balade',1,'Détendre les jambes et le dos après la selle.',1,['calf','thigh','chest','bend','round'],supple,{on:50,off:10,warm:60,cool:50}),
  circuit('neck','mobility','Nuque et dos',1,'Relâcher ce qui se crispe au guidon.',1,['neck','tilt','bend','round'],supple,{on:45,off:10,warm:60,cool:30}),
  circuit('flex','mobility','Épaules et bassin',1,'Explorer une amplitude confortable.',2,['arms','turn','hips']),
  workout('recovery','mobility','Récupération active',1,'none','Bouger à son rythme ou préférer le repos.',[
    step('Marche lente',300,'Marchez à petits pas.','Facile',{key:'march'}),
    step('Détente des épaules',60,'Relâchez les bras et roulez doucement les épaules.','Facile',{key:'arms'}),
    step('Marche tranquille',180,'Gardez une allure très facile.','Facile',{key:'march'}),
    step('Repos',60,'Asseyez-vous et respirez librement.','Facile',{calm:true})
  ],who),
  trainer('intro','Premiers intervalles',1,'Alterner les allures sans sprinter.',4,[firm(30),soft(90)]),
  trainer('easy','Endurance tranquille',1,'Pédaler longtemps à une allure où l’on peut parler.',1,[['Allure de balade',900,'Gardez un rythme régulier, sans forcer.','Facile']],{warm:180,cool:120}),
  trainer('cadence','Jambes vives',2,'Apprendre à pédaler plus vite sans rebondir sur la selle.',6,[['Cadence rapide',60,'Peu de résistance, jambes rapides, bassin stable.','Modéré'],soft(90)]),
  trainer('tempo','Intervalles réguliers',2,'Alterner les allures sans sprinter.',5,[firm(120),soft(120)]),
  trainer('hill','Comme une montée',2,'S’habituer à un effort long et régulier, assis.',3,[['Montée',240,'Ajoutez de la résistance et restez assis, à un rythme que vous pouvez tenir.','Modéré'],soft(120)]),
  trainer('long','Intervalles longs',3,'Alterner les allures sans sprinter.',5,[firm(240),soft(180)])
]

// What a workout shows before it starts: the exercises once, and how often they come back.
export function outline({steps,rounds=1,keys}) {
  if(!keys&&rounds===1)return [{times:1,steps}]
  const first=steps[0],last=steps.at(-1),inside=steps.slice(1,-1)
  const seen=keys?inside.filter(({key},i)=>key&&inside.findIndex(one=>one.key===key)===i):inside.slice(0,inside.length/rounds)
  return [{times:1,steps:[first]},{times:rounds,steps:seen},{times:1,steps:[last]}]
}

export const DAYS=['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche']
// shape: cycling stays the main sport, with two days of strength that are never side by side.
export const SHAPE={days:5}
export function plan(level,daysPerWeek=3,focus='ride') {
  const [strong,belly]=level>=3?['full','abs']:level>=2?['body','plank']:['gentle','trim']
  const choices=focus==='shape'?['ride',strong,'ride',belly,'ride','after','recovery']:level>=2?['ride','strength','stability','after','climb','recovery','mobility']:['ride','legs','core','after','steady','recovery','mobility']
  const count=Math.min(7,Math.max(0,Math.round(daysPerWeek)))
  return DAYS.map((day,i)=>{
    const slot=[1,4,2,5,3,0,6][i]
    return {day,workoutId:slot<count?choices[slot]:'rest'}
  })
}

// Workouts an app before 0.12.0 does not know, and would leave out of what it sends.
export const FRESH=new Set(['gentle','body','full','trim','plank','abs'])
// A workout that was done. Kept small: which one, when, how long.
export const DONE=500
export function cleanDone(list) {
  const seen=new Set()
  return (Array.isArray(list)?list:[]).filter(one=>WORKOUTS.some(({id})=>id===one?.id)&&Number.isFinite(one.date)&&one.date>0&&one.date<1e14&&one.seconds>0&&one.seconds<2e4&&!seen.has(one.date)&&seen.add(one.date))
    .map(({id,date,seconds})=>({id,date,seconds:Math.round(seconds)})).sort((a,b)=>a.date-b.date).slice(-DONE)
}

// A day that starts at midnight here, also when the clocks change.
export const dayOf=(date,add=0)=>{const day=new Date(date);return new Date(day.getFullYear(),day.getMonth(),day.getDate()+add)}
export const mondayOf=date=>dayOf(date,-((new Date(date).getDay()+6)%7))
// Rides, home trainer and walking count as endurance, legs, body and core as strength, stretches as neither.
export function weekOf(log,done,now=Date.now()) {
  const monday=mondayOf(now)
  const days=Array.from({length:7},(_,i)=>{
    const from=dayOf(monday,i),to=dayOf(monday,i+1),here=({date})=>date>=from&&date<to
    return {date:from,rides:log.filter(here),workouts:done.filter(here)}
  })
  const group=({id})=>WORKOUTS.find(one=>one.id===id)?.group
  const seconds=days.reduce((sum,{rides,workouts})=>sum+rides.reduce((a,{seconds})=>a+seconds,0)+workouts.filter(one=>group(one)==='trainer'||one.id==='recovery').reduce((a,{seconds})=>a+seconds,0),0)
  return {days,minutes:Math.round(seconds/60),strong:days.filter(({workouts})=>workouts.some(one=>['legs','body','core'].includes(group(one)))).length,distance:days.reduce((sum,{rides})=>sum+rides.reduce((a,{distance})=>a+distance,0),0)}
}
export function weeksOf(log,now=Date.now(),count=8) {
  const monday=mondayOf(now)
  return Array.from({length:count},(_,i)=>{const from=dayOf(monday,7*(i+1-count)),to=dayOf(monday,7*(i+2-count));return {date:from,distance:log.filter(({date})=>date>=from&&date<to).reduce((sum,{distance})=>sum+distance,0)}})
}
