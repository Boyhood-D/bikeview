// Getting better: the week so far, what to do today, and workouts at home.
import {$,make,icon,segments,quick,fold,head,km,metres,num,steady,duration} from './dom.js';
import {state,all,read,write,cleanLog,workouts} from './store.js';
import {WORKOUTS,GROUPS,GOAL,SHAPE,DAYS,plan,weekOf,weeksOf,dayOf} from './training.js';
import {figure} from './figures.js';
import {createWorkout,EFFORT,minutes} from './workout.js';
import {sleeper} from './mascot.js';
import {say,locale} from './lang.js';
import {suggest} from './advice.js';
import {turnTo} from './motion.js';

const TIPS=[
  ['Sur la route','road',[['Changez de vitesse avant la montée','Passez un rapport plus facile avant que ça monte. Les jambes et le moteur forcent moins.'],['Pédalez plus vite, moins fort','Visez 70 à 90 tours par minute. C’est plus doux pour les genoux et plus économe en batterie.'],['Regardez loin dans les virages','Freinez avant le virage, regardez la sortie, et le vélo suit.'],['Gardez du souffle','Si vous pouvez parler en phrases courtes, l’allure est bonne pour progresser.']]],
  ['Votre corps','heart',[['Mangez et buvez tôt','Buvez quelques gorgées toutes les 15 à 20 minutes, sans attendre la soif. Au-delà d’une heure et demie, prenez à manger.'],['Partez doucement','Roulez facilement les dix premières minutes. Les muscles se réchauffent et la suite paraît plus légère.'],['Laissez un jour entre deux efforts','Les muscles se renforcent pendant le repos. Alternez une journée soutenue et une journée facile.']]],
  ['Votre vélo','bike',[['Gonflez vos pneus','Une fois par mois, à la pression écrite sur le flanc. Des pneus mous coûtent de l’autonomie.'],['Réglez la hauteur de selle','Talon sur la pédale au plus bas, la jambe est presque tendue. Trop basse, la selle fatigue les genoux.'],['Baissez l’assistance sur le plat','Gardez le mode fort pour les montées. Vous travaillez plus et la batterie va plus loin.']]],
];
const NAMES=['week','exercises','tips'];

export function createProgress({onPlan}){
  const view=$('view-progress');const wanted=read('days',3);let turn=0,days=Number.isInteger(wanted)?Math.min(7,Math.max(1,wanted)):3,kind='all',part='week',picked=null;
  const workout=createWorkout({onDone:()=>{if(!view.hidden)draw();}});
  const names=()=>Array.from({length:7},(_,i)=>new Date(2024,0,i+1).toLocaleDateString(locale(),{weekday:'narrow'}));
  // How far a goal is, said in figures and shown by a bar.
  const meter=(mark,name,now,goal,unit)=>{const bar=make('i'),full=now>=goal;bar.style.transform=`scaleX(${Math.min(1,now/goal)})`;return make('div','meter'+(full?' full':''),make('p',null,icon(mark),make('strong',null,name),make('span',null,make('b',null,num(now)),' ',say('sur {0} {1}',String(goal),say(unit))),full&&icon('check')),make('div','track',bar));};

  function weekPart(log,lost){
    const done=workouts(),level=state.rider.level,week=weekOf(log,done),today=(new Date().getDay()+6)%7,focus=window.bikeviewSettings.get('focus'),rows=plan(level,days,focus),at=picked??today,letters=names();
    const active=({rides,workouts})=>rides.length+workouts.length>0;
    const strip=make('div',{class:'days',role:'group','aria-label':'Jours de la semaine'},week.days.map((day,i)=>{const {workoutId}=rows[i],was=active(day),mark=was?'check':workoutId==='ride'?'bike':workoutId==='rest'?'heart':'legs';
      return make('button',{type:'button',class:`day${was?' done':''}${i===today?' today':''}`,'aria-pressed':String(i===at),'aria-label':`${say(DAYS[i])}, ${say(was?'Fait':workoutId==='ride'?'Balade':workoutId==='rest'?'Repos':WORKOUTS.find(({id})=>id===workoutId).name)}`,onclick(){picked=i===today?null:i;draw().then(()=>view.querySelector('.day-card')?.animate?.([{opacity:0,transform:`translateX(${i>at?14:-14}px)`},{opacity:1,transform:'none'}],{duration:document.documentElement.dataset.motion==='reduced'?1:240,easing:'cubic-bezier(.23,1,.32,1)'}));}},make('span',null,letters[i]),make('i',null,icon(mark)));}));
    return [
      lost&&make('p','note','L’appareil refuse de lire votre journal. Ces conseils ne tiennent compte que de votre niveau.'),
      make('div','card',make('h3',null,'Cette semaine',week.distance>0&&make('small',null,km(week.distance))),
        meter('time','Endurance',week.minutes,GOAL.minutes,'min'),meter('strength','Renforcement',week.strong,GOAL.days,'jours'),
        fold('goal','info','D’où viennent ces objectifs ?',null,view.querySelector('[data-name=goal]')?.open,make('p','note','L’OMS conseille au moins 150 minutes d’activité modérée par semaine, et le NHS britannique deux jours de renforcement. Les balades, pauses comprises, le home-trainer et la marche comptent comme endurance. Chaque minute compte, même loin de l’objectif.'),
          make('p','note',make('a',{href:'https://www.who.int/initiatives/behealthy/physical-activity',target:'_blank',rel:'noopener noreferrer'},'OMS'),', ',make('a',{href:'https://www.nhs.uk/live-well/exercise/how-to-improve-strength-flexibility/',target:'_blank',rel:'noopener noreferrer'},'NHS')))),
      make('div','section',make('h3',null,'Mon programme'),goalCard(focus),strip,dayCard(week.days[at],rows[at],at-today,log,level),
        fold('pace','tune','Jours actifs par semaine',String(days),view.querySelector('[data-name=pace]')?.open,make('input',{type:'range',min:1,max:7,value:days,'aria-label':'Jours actifs par semaine',oninput(){this.closest('details').querySelector('summary small').textContent=this.value;},onchange(){days=Number(this.value);picked=null;write('days',days);dispatchEvent(new Event('localchange'));draw();}}),make('p','note','Le programme suit aussi votre niveau, à choisir dans le profil.'))),
      log.length>0&&trend(log),
    ];
  }
  // Cycling for its own sake, or cycling with strength and a firm belly beside it.
  function goalCard(focus){
    const shape=focus==='shape';
    return make('div','card wish goal',make('div','wanted',make('h3',null,'Objectif'),segments('Objectif',[['ride','Balade'],['shape','Vélo, force et abdos']],focus,value=>{
      window.bikeviewSettings.set('focus',value);picked=null;
      draw();
    })),make('p',{class:'note','aria-live':'polite'},shape?days>=SHAPE.days?'Trois balades pour le cardio, deux jours de force et d’abdos.':days===4?'Deux balades, deux jours de force et d’abdos.':'Il faut au moins quatre jours actifs pour placer deux jours de force et d’abdos.':'Rouler d’abord, avec un peu de renforcement.'),
      shape&&days<SHAPE.days&&make('button',{type:'button',class:'quiet',onclick(){days=SHAPE.days;picked=null;write('days',days);dispatchEvent(new Event('localchange'));draw();}},icon('tune'),'Passer à cinq jours'),
      shape&&fold('belly','info','Et les tablettes de chocolat ?',null,view.querySelector('[data-name=belly]')?.open,
        make('p','note','Ces exercices musclent le ventre. Que les muscles se voient dépend aussi du corps de chacun et de la graisse qui les recouvre, et faire des abdos ne garantit pas d’en perdre à cet endroit. Le vélo, la force, de vrais repas et du sommeil comptent ensemble.'),
        make('p','note','Bougez lentement, respirez, et arrêtez le mouvement dès que la posture se perd. Après quelques semaines, si une séance reste facile, essayez-en une plus soutenue.'),
        make('p','note',make('a',{href:'https://www.harvardhealth.org/staying-healthy/do-more-for-your-core',target:'_blank',rel:'noopener noreferrer'},'Harvard'),', ',make('a',{href:'https://www.nhs.uk/live-well/exercise/how-to-improve-strength-flexibility/',target:'_blank',rel:'noopener noreferrer'},'NHS'),', ',make('a',{href:'https://pubmed.ncbi.nlm.nih.gov/25766455/',target:'_blank',rel:'noopener noreferrer'},'Étude sur les abdos'))));
  }
  function dayCard({date,rides,workouts:done},{day,workoutId},away,log,level){
    const name=away===0?'Aujourd’hui':away===1?'Demain':away===-1?'Hier':day;
    const was=[...rides.map(({name:title,distance,seconds})=>[document.createTextNode(title),`${km(distance)}, ${duration(seconds)}`]),...done.map(({id,seconds})=>[WORKOUTS.find(one=>one.id===id).name,`${minutes(seconds)} min`,id])];
    if(was.length)return make('div','card day-card',make('h3',null,name),make('ul','rows flat',was.map(([title,text])=>make('li',null,make('div','row',icon('check'),make('span','text',make('strong',null,title),make('small',null,text)))))),
      away===0&&make('button',{type:'button',class:'quiet',onclick(){const {id}=WORKOUTS.find(({id})=>id==='after');open(id);}},icon('play'),'Étirements après la balade'));
    const plain=away<0;
    if(workoutId==='ride'){const next=suggest(log,level);return make('div','card day-card',make('h3',null,name),make('div','today-row',figure('spin',{small:true}),make('div',null,make('strong',null,'Balade'),make('p','note',say('Environ {0} et {1} de montée, à allure confortable.',km(next.distance),metres(next.climb))))),!plain&&make('button',{type:'button',class:'main-action',onclick:()=>onPlan(next.distance)},'Chercher cette balade'));}
    if(workoutId==='rest')return make('div','card day-card',make('h3',null,name),make('div','today-row',make('span','nap',sleeper()),make('div',null,make('strong',null,'Repos'),make('p','note','Le repos fait partie de l’entraînement.'))),away===0&&make('button',{type:'button',class:'quiet',onclick:()=>open('mobility')},icon('play'),'Bouger quand même un peu'));
    const one=WORKOUTS.find(({id})=>id===workoutId);
    return make('div','card day-card',make('h3',null,name),make('div','today-row',figure(one.keys?.[0]??'march',{small:true}),make('div',null,make('strong',null,one.name),make('p','note',`${Math.round(one.minutes)} min, ${say(EFFORT[one.level])}. `,make('span',null,one.goal)))),make('button',{type:'button',class:plain?'quiet':'main-action',onclick:()=>open(one.id)},'Voir la séance'));
  }
  // One bar per week, the last one is this week.
  function trend(log){
    const weeks=weeksOf(log),most=Math.max(...weeks.map(({distance})=>distance),1);
    return make('div','card',make('h3',null,'Vos huit dernières semaines'),make('ol','week',weeks.map(({date,distance},i)=>{const bar=make('i'),title=say('Semaine du {0} : {1}',date.toLocaleDateString(locale(),{day:'numeric',month:'long'}),km(distance));bar.style.height=Math.round(60*distance/most)+'px';
      return make('li',{class:i===weeks.length-1?'now':null},make('span','sr',title),distance>0&&make('b',{'aria-hidden':'true'},num(distance/1000)),bar,make('span',{'aria-hidden':'true'},date.toLocaleDateString(locale(),{day:'numeric',month:'numeric'})));})),make('p','note','Kilomètres par semaine'));
  }
  function exercisesPart(){
    const since=dayOf(Date.now(),-6),recent=new Set(workouts().filter(({date})=>date>=since).map(({id})=>id)),shown=WORKOUTS.filter(({group})=>kind==='all'||group===kind);
    return [
      quick('Type d’exercices',[['all','Tous'],...Object.entries(GROUPS)],kind,value=>{kind=value;draw().then(()=>turnTo(view,0));}),
      ...Object.entries(GROUPS).filter(([name])=>shown.some(({group})=>group===name)).map(([name,title])=>make('div','section',kind==='all'&&make('h3',null,title),
        make('ul','rows',shown.filter(({group})=>group===name).map(one=>make('li',null,make('button',{type:'button',class:'row',onclick:()=>open(one.id)},figure(one.keys?.[0]??(name==='trainer'?'spin':'march'),{small:true}),
          make('span','text',make('strong',null,one.name),make('small',null,`${Math.round(one.minutes)} min, ${say(EFFORT[one.level])}`)),recent.has(one.id)&&make('span','tag','Faite'),icon('next'))))))),
    ];
  }
  const tipsPart=()=>TIPS.map(([title,mark,list])=>make('div','section',make('h3',null,title),list.map(([name,text])=>make('details',null,make('summary',null,icon(mark),make('span',null,name)),make('div',null,make('p','note',text))))));
  const open=id=>workout.open(WORKOUTS.find(one=>one.id===id));
  async function draw(){
    const mine=++turn,section=part;let log=[],lost=false;if(section==='week')try{log=(await all('log')).map(cleanLog).filter(Boolean).sort((a,b)=>a.date-b.date);}catch{lost=true;}
    if(mine!==turn)return;
    const wantedDays=read('days',3);if(Number.isInteger(wantedDays))days=Math.min(7,Math.max(1,wantedDays));
    const PARTS={week:()=>weekPart(log,lost),exercises:exercisesPart,tips:tipsPart};
    steady(view,()=>view.replaceChildren(...[
      head('Progrès'),
      segments('Rubrique',[['week','Ma semaine'],['exercises','Exercices'],['tips','Conseils']],part,value=>{const side=NAMES.indexOf(value)>NAMES.indexOf(part)?1:-1;part=value;draw().then(()=>{$('scroller').scrollTop=0;turnTo(view,side);});}),
      ...PARTS[part](),
      make('p','note','Ces conseils sont généraux. En cas de douleur, de maladie ou de longue pause, demandez l’avis d’un médecin avant de reprendre.'),
    ].filter(Boolean)));
  }
  return {draw};
}
