// A workout, from its presentation to its last second: what to do is shown by the cat, said by a beep, and counted on real time.
import {$,make,named,icon,iconButton,buzz,toast} from './dom.js';
import {state,read,write,workouts,keepWorkouts} from './store.js';
import {outline} from './training.js';
import {figure} from './figures.js';
import {cat} from './mascot.js';
import {say} from './lang.js';
import {burst,swapIn} from './motion.js';

export const EFFORT={1:'Doux',2:'Moyen',3:'Soutenu'};
export const KIT={none:'Sans matériel',trainer:'Home-trainer'};
export const minutes=seconds=>Math.max(1,Math.round(seconds/60));
const clock=seconds=>`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
// Left before its end, a workout counts from here on.
const ENOUGH=240;

let audio=null;
function beep(high=false){
  if(read('beep',true)!==true)return;
  try{
    audio??=new AudioContext();const at=audio.currentTime,tone=audio.createOscillator(),level=audio.createGain(),long=high?.32:.12;
    tone.frequency.value=high?880:587;level.gain.setValueAtTime(.0001,at);level.gain.exponentialRampToValueAtTime(.16,at+.012);level.gain.exponentialRampToValueAtTime(.0001,at+long);
    tone.connect(level).connect(audio.destination);tone.start(at);tone.stop(at+long+.02);
  }catch{}
}

export function createWorkout({onDone}){
  const own=()=>state.rider.level;
  const dialog=$('workout');let leave=null;
  const title=text=>make('h2',{id:'workout-title'},text);
  dialog.addEventListener('close',()=>{leave?.();leave=null;dialog.replaceChildren();});
  function open(workout){
    const {name,goal,note,minutes:long,level,kit,source}=workout;
    dialog.replaceChildren(...[make('div','head',title(name),iconButton('close','Fermer',()=>dialog.close())),
      make('p',null,goal),
      make('ul','traits',[['time',`${Math.round(long)} min`],['strength',EFFORT[level]],[kit==='trainer'?'bike':'home',KIT[kit]]].map(([mark,text])=>make('li',null,icon(mark),text))),
      make('button',{type:'button',class:'main-action',onclick:()=>run(workout)},icon('play'),'Commencer'),
      level>own()&&make('p','note','Un cran au-dessus de votre niveau. Faites moins de tours si besoin.'),
      ...outline(workout).map(({times,steps})=>make('div','block',times>1?make('h3',null,say('{0} tours',String(times))):'',make('ul','rows',steps.map(({name,seconds,tip,key})=>make('li',null,make('div','row',key?figure(key,{small:true}):icon('heart'),make('span','text',make('strong',null,name),make('small',null,tip)),make('b',null,clock(seconds)))))))),
      make('p','note',note+' ',make('a',{href:source,target:'_blank',rel:'noopener noreferrer'},say('D’après {0}',new URL(source).hostname.replace('www.',''))))].filter(Boolean));
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  function run(workout){
    const {steps}=workout,total=steps.reduce((sum,{seconds})=>sum+seconds,0),began=Date.now();
    let index=0,ends=0,left=steps[0].seconds*1000,playing=false,timer=0,lock=null,attempt=0,shown={},past=0,active=0,since=0,ended=false;
    const stage=make('div','stage'),name=make('h3',null),where=make('p','note'),time=make('p',{class:'timer',role:'timer'}),tip=make('p','tip'),next=make('p','note'),live=make('p',{class:'sr','aria-live':'assertive'}),bar=make('i');
    const toggle=make('button',{type:'button',class:'main-action',onclick:()=>playing?pause():play()});
    const sound=iconButton('sound','Signaux sonores',()=>{write('beep',read('beep',true)!==true);hear();beep();}),hear=()=>{const on=read('beep',true)===true;sound.setAttribute('aria-pressed',String(on));sound.replaceChildren(icon(on?'sound':'mute'));};
    const now=()=>playing?Math.max(0,ends-Date.now()):left,spent=()=>Math.round((active+(playing?Date.now()-since:0))/1000);
    const moves=steps.filter(({rest,calm})=>!rest&&!calm).length;
    function show(){
      const step=steps[index],rest=now(),second=Math.ceil(rest/1000);
      if(index!==shown.index){
        // During a pause, the cat already shows what comes next.
        const coming=steps[index+1]?.rest?steps[index+2]:steps[index+1],key=step.rest?coming?.key:step.key;
        swapIn(stage,key?figure(key):cat({busy:true}),step.rest);
        name.textContent=say(step.name);where.textContent=step.rest||step.calm?'':say('{0} sur {1}',String(steps.slice(0,index+1).filter(({rest,calm})=>!rest&&!calm).length),String(moves));
        tip.textContent=say(step.tip);next.textContent=coming?say('Ensuite : {0}',say(coming.name)):say('Dernière étape');
        live.textContent=say(step.name);dialog.classList.toggle('resting',Boolean(step.rest));
        past=steps.slice(0,index).reduce((sum,{seconds})=>sum+seconds,0);shown={index};
      }
      // Several times a second: only what changed is written.
      if(second!==shown.second){
        time.textContent=clock(shown.second=second);
        if(playing&&second>0&&second<=3)beep();
        if(playing&&step.sides&&!shown.half&&second<=step.seconds/2){shown.half=true;tip.textContent=live.textContent=say('Changez de côté.');beep(true);buzz(120);}
      }
      bar.style.transform=`scaleX(${(past+step.seconds-rest/1000)/total})`;
      if(playing!==shown.playing){shown.playing=playing;toggle.replaceChildren(icon(playing?'pause':'play'),say(playing?'Pause':'Reprendre'));dialog.classList.toggle('held',!playing);for(const picture of stage.querySelectorAll('svg'))playing?picture.unpauseAnimations():picture.pauseAnimations();}
    }
    function move(by,quiet=false){
      const over=playing?Math.min(0,ends-Date.now()):0;
      index+=by;if(index>=steps.length){finish();return;}
      index=Math.max(0,index);left=steps[index].seconds*1000;ends=Date.now()+left+(by>0?over:0);if(!quiet){buzz(200);show();}
    }
    // The clock counts on real time: a page left in the background catches up.
    function tick(){const from=index;while(playing&&ends<=Date.now())move(1,true);if(!playing)return;if(index!==from){buzz(200);beep(true);}show();}
    async function wake(){const mine=++attempt;try{const held=await navigator.wakeLock?.request('screen');if(playing&&mine===attempt)lock=held;else held?.release();}catch{}}
    const back=()=>{if(!document.hidden&&playing){tick();wake();}};
    function play(){if(playing)return;playing=true;since=Date.now();ends=since+left;clearInterval(timer);timer=setInterval(tick,200);audio?.resume?.();show();wake();}
    function halt(){if(playing)active+=Date.now()-since;playing=false;attempt++;clearInterval(timer);lock?.release().catch(()=>{});lock=null;}
    function pause(){left=now();halt();show();}
    function keep(){
      const seconds=Math.min(spent(),total);ended=true;
      if(seconds<ENOUGH)return 0;
      if(!keepWorkouts([...workouts(),{id:workout.id,date:began,seconds}])){toast('L’appareil refuse d’enregistrer ce choix.');return 0;}
      onDone();return seconds;
    }
    function finish(){
      halt();const seconds=keep();dialog.classList.remove('resting','held');
      dialog.replaceChildren(cat(),title('Bravo, c’est fait'),make('p',null,named(say(workout.name)),...seconds?[named(', '),named(say('{0} min ajoutées à votre semaine.',String(minutes(seconds))))]:[]),make('p','note','Buvez un peu et laissez redescendre le souffle.'),make('button',{type:'button',class:'main-action',onclick:()=>dialog.close()},'Terminer'));
      dialog.querySelector('button').focus({preventScroll:true});burst(dialog);beep(true);
    }
    dialog.replaceChildren(make('div','head',title(workout.name),sound,iconButton('close','Arrêter',()=>dialog.close())),make('div','progress',bar),
      stage,make('div','now',name,where),time,tip,next,live,
      make('div','controls',iconButton('back','Précédente',()=>move(-1)),toggle,iconButton('next','Suivante',()=>move(1))));
    document.addEventListener('visibilitychange',back);
    leave=()=>{
      halt();document.removeEventListener('visibilitychange',back);dialog.classList.remove('resting','held');
      // Stopped by hand: what was done is not lost, and can be taken back.
      if(ended||spent()<ENOUGH)return;
      const seconds=keep();if(seconds)toast(say('{0} min ajoutées à votre semaine.',String(minutes(seconds))),{label:'Annuler',run(){keepWorkouts(workouts().filter(({date})=>date!==began));onDone();}});
    };
    hear();dialog.scrollTop=0;play();toggle.focus({preventScroll:true});
  }
  return {open};
}
