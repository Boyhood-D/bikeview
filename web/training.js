const who='https://www.who.int/initiatives/behealthy/physical-activity'
const nhs='https://www.nhs.uk/live-well/exercise/how-to-improve-strength-flexibility/'
const stop='Arrêtez en cas de douleur ou de malaise.'
const step=(name,seconds,tip,effort='Facile')=>({name,seconds,effort,tip})
const repeat=(n,steps)=>Array.from({length:n},()=>steps.map(s=>({...s}))).flat()
function workout(id,name,level,kit,goal,steps,source) {
  const minutes=steps.reduce((total,s)=>total+s.seconds,0)/60
  return {id,name,minutes,level,kit,goal:goal+' '+stop,steps,source}
}

const exercises={
  squat:['Demi-flexions','Reculez les hanches et gardez les talons au sol.'],
  calves:['Montées sur pointes','Montez lentement, près d’un mur pour garder l’équilibre.'],
  push:['Pompes au mur','Placez les mains à hauteur des épaules et gardez le corps aligné.'],
  side:['Pas latéraux','Faites deux petits pas de chaque côté, genoux souples.'],
  ankle:['Mobilité des chevilles','Avancez doucement un genou puis l’autre sans lever le talon.'],
  arms:['Cercles des épaules','Tracez de petits cercles dans les deux sens.'],
  hips:['Cercles du bassin','Gardez les pieds au sol et limitez l’amplitude.'],
  turn:['Rotations du buste','Tournez doucement les épaules de chaque côté, bassin stable.'],
  bridge:['Pont au sol','Sur le dos, genoux pliés, soulevez un peu le bassin sans cambrer.'],
  heel:['Talons glissés','Sur le dos, genoux fléchis, glissez un talon puis l’autre en respirant.'],
  balance:['Équilibre à quatre pattes','Tendez un bras puis l’autre sans tourner le bassin.'],
  back:['Dos mobile','À quatre pattes, arrondissez doucement le dos puis revenez au neutre.']
}

function circuit(id,name,level,goal,rounds,keys) {
  const block=keys.flatMap(key=>{
    const [title,tip]=exercises[key]
    return [step(title,35,tip),step('Pause',25,'Soufflez et préparez le mouvement suivant.')]
  })
  return workout(id,name,level,'none',goal,[
    step('Marche sur place',120,stop+' Commencez lentement.'),
    ...repeat(rounds,block),
    step('Retour au calme',120,'Installez-vous confortablement et respirez tranquillement.')
  ],nhs)
}

function trainer(id,name,level,rounds,active,easy) {
  return workout(id,name,level,'trainer','Alterner les allures sans sprinter.',[
    step('Échauffement',300,stop+' Pédalez avec peu de résistance.'),
    ...repeat(rounds,[
      step('Allure soutenue',active,'Restez assis et gardez assez de souffle pour parler.','Modéré'),
      step('Pédalage souple',easy,'Diminuez la résistance et retrouvez une respiration calme.')
    ]),
    step('Retour au calme',300,'Ralentissez progressivement.')
  ],who)
}

export const WORKOUTS=[
  circuit('legs','Force des jambes',1,'Renforcer les jambes sans charge.',2,['squat','calves','side']),
  circuit('strength','Renforcement complet',2,'Travailler les jambes et les bras.',3,['push','side','squat','calves']),
  circuit('mobility','Mobilité avant le départ',1,'Mobiliser les articulations en douceur.',1,['ankle','arms','hips','turn']),
  circuit('flex','Épaules et bassin',1,'Explorer une amplitude confortable.',2,['arms','turn','hips']),
  circuit('core','Gainage au sol',1,'Stabiliser le bassin en respirant.',2,['heel','bridge']),
  circuit('stability','Gainage en mouvement',2,'Contrôler le tronc pendant les mouvements.',3,['balance','back','heel','bridge']),
  trainer('intro','Premiers intervalles',1,4,30,90),
  trainer('tempo','Intervalles réguliers',2,5,120,120),
  trainer('long','Intervalles longs',3,5,240,180),
  workout('recovery','Récupération active',1,'none','Bouger à son rythme ou préférer le repos.',[
    step('Marche lente',300,stop+' Marchez à petits pas.'),
    step('Détente des épaules',60,'Relâchez les bras et roulez doucement les épaules.'),
    step('Marche tranquille',180,'Gardez une allure très facile.'),
    step('Repos',60,'Asseyez-vous et respirez librement.')
  ],who)
]

export function plan(level,daysPerWeek=3) {
  const days=['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche']
  const choices=['ride',level>=2?'strength':'legs',level>=2?'stability':'core','mobility','flex','recovery','mobility']
  const count=Math.min(7,Math.max(0,Math.round(daysPerWeek)))
  return days.map((day,i)=>{
    const slot=[1,4,2,5,3,0,6][i]
    const workoutId=slot<count?choices[slot]:'rest'
    const text=workoutId==='rest'?'Repos':workoutId==='ride'?'Balade à allure confortable. '+stop:
      WORKOUTS.find(w=>w.id===workoutId).name
    return {day,workoutId,text}
  })
}
