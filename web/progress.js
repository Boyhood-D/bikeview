// Getting better: what was ridden, what to try next, and workouts at home.
import {$,make,icon,segments,head,iconButton,km,metres,num,buzz,steady} from './dom.js';
import {state,all,read,write,cleanLog} from './store.js';
import {WORKOUTS,plan} from './training.js';
import {cat} from './mascot.js';
import {say} from './lang.js';
import {suggest} from './advice.js';
import {turnTo,burst} from './motion.js';

const KIT={none:'Sans matériel',trainer:'Home-trainer',bands:'Élastiques'};
const TIPS=[['Changez de vitesse avant la montée','Passez un rapport plus facile avant que ça monte. Les jambes et le moteur forcent moins.'],['Pédalez plus vite, moins fort','Visez 70 à 90 tours par minute. C’est plus doux pour les genoux et plus économe en batterie.'],['Mangez et buvez tôt','Buvez quelques gorgées toutes les 15 à 20 minutes, sans attendre la soif. Au-delà d’une heure et demie, prenez à manger.'],['Gardez du souffle','Si vous pouvez parler en phrases courtes, l’allure est bonne pour progresser.'],['Gonflez vos pneus','Une fois par mois, à la pression écrite sur le flanc. Des pneus mous coûtent de l’autonomie.'],['Regardez loin dans les virages','Freinez avant le virage, regardez la sortie, et le vélo suit.']];

const NAMES=['week','exercises','tips'];
export function createProgress({onPlan}){
  const view=$('view-progress'),dialog=$('workout');const wanted=read('days',3);let turn=0,days=Number.isInteger(wanted)?Math.min(7,Math.max(1,wanted)):3,kit='all',part='week';
  async function draw(){
    const mine=++turn,section=part;let log=[],lost=false;if(section==='week')try{log=(await all('log')).map(cleanLog).filter(Boolean).sort((a,b)=>a.date-b.date);}catch{lost=true;}
    if(mine!==turn)return;
    const level=state.rider.level,now=new Date(),monday=new Date(now.getFullYear(),now.getMonth(),now.getDate()-(now.getDay()+6)%7);
    const week=Array.from({length:7},(_,i)=>{const from=new Date(monday);from.setDate(from.getDate()+i);const to=new Date(from);to.setDate(to.getDate()+1);return log.filter(({date})=>date>=from&&date<to).reduce((sum,{distance})=>sum+distance,0);});
    const total=week.reduce((a,b)=>a+b,0),most=Math.max(...week,1),next=suggest(log,level),names=['lu','ma','me','je','ve','sa','di'];
    const shown=WORKOUTS.filter(one=>kit==='all'||one.kit===kit);
    const rows=plan(level,days);
    const PARTS={week:()=>[
      lost&&make('p','note','L’appareil refuse de lire votre journal. Ces conseils ne tiennent compte que de votre niveau.'),
      log.length>0&&make('div','card',make('h3',null,'Cette semaine'),make('p','reach',km(total)),make('ol',{class:'week','aria-label':'Distance par jour'},week.map((distance,i)=>{const bar=make('i');bar.style.height=Math.round(66*distance/most)+'px';return make('li',null,distance>0&&make('span',null,num(distance/1000)),bar,make('span',null,names[i]));}))),
      make('div','card',make('h3',null,log.length?'Votre prochaine sortie':'Votre première sortie'),make('p','reach',`${km(next.distance)}, ${metres(next.climb)}`),make('p','note',next.text),make('button',{type:'button',class:'main-action',onclick:()=>onPlan(next.distance)},'Chercher cette balade')),
      make('div','section',make('div','wanted',make('h3',null,'Jours actifs par semaine'),make('output',null,`${days} jour${days>1?'s':''}`)),make('input',{type:'range',min:1,max:7,value:days,'aria-label':'Jours actifs par semaine',onchange(){days=Number(this.value);write('days',days);draw();}}),
        make('ul','rows',rows.map(({day,workoutId,text})=>{const workout=WORKOUTS.find(({id})=>id===workoutId),words=make('span','text',make('strong',null,workout?.name??(workoutId==='ride'?'Balade':'Repos')),make('small',null,workout?`${day}, ${Math.round(workout.minutes)} min`:workoutId==='ride'?`${day}. ${text}`:day));
          return make('li',null,workout?make('button',{type:'button',class:'row',onclick:()=>open(workout)},icon('legs'),words,icon('next')):make('div','row',icon(workoutId==='ride'?'bike':'heart'),words));}))),
    ],exercises:()=>[
      make('div','section',make('h3',null,'Entraînements à la maison'),segments('Matériel',[['all','Tous'],['none',KIT.none],['trainer',KIT.trainer]],kit,value=>{kit=value;draw();}),
        make('ul','rows',shown.map(workout=>make('li',null,make('button',{type:'button',class:'row',onclick:()=>open(workout)},make('span','text',make('strong',null,workout.name),make('small',null,`${Math.round(workout.minutes)} min, ${KIT[workout.kit]}${workout.level>level?', un cran au-dessus de votre niveau':''}`)),icon('next')))))),
    ],tips:()=>[
      make('div','section',make('h3',null,'Mieux rouler'),TIPS.map(([name,text])=>make('details',null,make('summary',null,name),make('div',null,make('p','note',text))))),
    ]};
    steady(view,()=>view.replaceChildren(...[
      head('Progresser'),
      segments('Rubrique',[['week','Ma semaine'],['exercises','Exercices'],['tips','Conseils']],part,value=>{const side=NAMES.indexOf(value)>NAMES.indexOf(part)?1:-1;part=value;draw().then(()=>turnTo(view,side));}),
      ...PARTS[part](),
      make('p','note','Ces conseils sont généraux. En cas de douleur, de maladie ou de longue pause, demandez l’avis d’un médecin avant de reprendre.'),
    ].filter(Boolean)));
  }
  function open(workout){
    dialog.replaceChildren(make('div','head',make('h2',{id:'workout-title'},workout.name),iconButton('close','Fermer',()=>dialog.close())),
      make('p',null,workout.goal),make('p','note',`${Math.round(workout.minutes)} minutes, ${KIT[workout.kit]}`),
      make('button',{type:'button',class:'main-action',onclick:()=>run(workout)},icon('play'),'Commencer'),
      make('ul','rows',workout.steps.map(({name,seconds,tip})=>make('li',null,make('div','row',make('span','text',make('strong',null,name),make('small',null,tip)),make('b',null,clock(seconds)))))),
      make('p','note',make('a',{href:workout.source,target:'_blank',rel:'noopener noreferrer'},say('Source : {0}',new URL(workout.source).hostname.replace('www.','')))));
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  const clock=seconds=>`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
  function run(workout){
    let index=0,ends=0,left=workout.steps[0].seconds*1000,playing=false,timer=0,lock=null,attempt=0,shown={},past=0;
    const title=make('h2',{id:'workout-title'},workout.name),time=make('p',{class:'timer',role:'timer'}),name=make('p',{'aria-live':'polite'}),tip=make('p','note'),next=make('p','note'),bar=make('i'),toggle=make('button',{type:'button',class:'main-action',onclick:()=>playing?pause():play()});
    const total=workout.steps.reduce((sum,{seconds})=>sum+seconds,0);
    const now=()=>playing?Math.max(0,ends-Date.now()):left;
    function show(){
      const step=workout.steps[index],rest=now();
      // Five times a second: only what changed is written.
      const second=Math.ceil(rest/1000);if(second!==shown.second)time.textContent=clock(shown.second=second);
      if(index!==shown.index){
        shown.index=index;if(name.textContent!==say(step.name))name.textContent=say(step.name);tip.textContent=say(step.tip);
        next.textContent=workout.steps[index+1]?say('Ensuite : {0}',say(workout.steps[index+1].name)):say('Dernière étape');
        past=workout.steps.slice(0,index).reduce((sum,{seconds})=>sum+seconds,0);
      }
      bar.style.transform=`scaleX(${(past+step.seconds-rest/1000)/total})`;
      if(playing!==shown.playing){shown.playing=playing;toggle.replaceChildren(icon(playing?'pause':'play'),say(playing?'Pause':'Reprendre'));}
    }
    function move(by,quiet=false){
      const over=playing?Math.min(0,ends-Date.now()):0;
      index+=by;if(index>=workout.steps.length){finish();return;}
      index=Math.max(0,index);left=workout.steps[index].seconds*1000;ends=Date.now()+left+(by>0?over:0);if(!quiet){buzz(200);show();}
    }
    // The clock counts on real time: a page left in the background catches up.
    function tick(){const from=index;while(playing&&ends<=Date.now())move(1,true);if(playing){if(index!==from)buzz(200);show();}}
    async function play(){const mine=++attempt;playing=true;ends=Date.now()+left;clearInterval(timer);timer=setInterval(tick,200);show();try{const held=await navigator.wakeLock?.request('screen');if(playing&&mine===attempt)lock=held;else held?.release();}catch{}}
    function pause(){left=now();playing=false;clearInterval(timer);lock?.release().catch(()=>{});show();}
    function finish(){playing=false;clearInterval(timer);lock?.release().catch(()=>{});dialog.replaceChildren(cat(),make('h2',{id:'workout-title'},'Bravo, c’est fait'),make('p',null,`${workout.name}, ${Math.round(workout.minutes)} minutes. Buvez un peu et laissez redescendre le souffle.`),make('button',{type:'button',class:'main-action',onclick:()=>dialog.close()},'Terminer'));dialog.querySelector('button').focus({preventScroll:true});burst(dialog);}
    dialog.replaceChildren(make('div','head',title,iconButton('close','Arrêter',()=>dialog.close())),time,name,tip,make('div','progress',bar),next,toggle,make('div','pair',make('button',{type:'button',class:'quiet',onclick:()=>move(-1)},'Précédente'),make('button',{type:'button',class:'quiet',onclick:()=>move(1)},'Suivante')));
    dialog.addEventListener('close',()=>{playing=false;clearInterval(timer);lock?.release().catch(()=>{});},{once:true});
    play();toggle.focus({preventScroll:true});
  }
  return {draw};
}
