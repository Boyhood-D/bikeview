// The ride: where from, how far, and everything worth knowing before leaving.
import {$,make,named,fill,icon,segments,toggle,head,iconButton,deeds,fold,quick,askText,toast,km,metres,duration,clock,day,num,download,fileName} from './dom.js';
import {state,read,write,put,cleanBike} from './store.js';
import {findPlaces,nameOf,planRoute,planLoops,byEffort,forecast,stationsNear,closuresNear,officialAt,inSwitzerland,Trouble} from './services.js';
import {ride,battery,timesOf,windOn} from './energy.js';
import {modesOf,modeChoices,canWiden,modeName,modeText} from './systems.js';
import {clothing,difficulty,relief,rules,comfort,bestStarts} from './advice.js';
import {place,find} from './place.js';
import {toGpx,haversine,bearing,pointAt} from './route.js';
import {cat} from './mascot.js';
import {profile} from './chart.js';
import {legend} from './legend.js';
import {GROUNDS} from './map.js';
import {wishes} from './welcome.js';
import {bicycle} from './art.js';
import {calm as calmed,swap,cascade,turnTo,enliven,roll,pop} from './motion.js';
import {say} from './lang.js';
import {goesAbroad} from './border.js';

const SPEED={muscle:[13,17,21,25],e25:[18,20,22,23],e45:[26,29,32,35]};
const SKY=[[[0,1],'sun','Soleil'],[[2,3],'cloud','Nuages'],[[45,48],'cloud','Brouillard'],[[51,67],'rain','Pluie'],[[71,77],'snow','Neige'],[[80,82],'rain','Averses'],[[85,86],'snow','Averses de neige'],[[95,99],'storm','Orage']];
const sky=code=>SKY.find(([[from,to]])=>code>=from&&code<=to)??[null,'cloud','Nuages'];

// With sky off, the battery is worked out for 15 °C without wind: the bike, the rider and the road only.
// The time, the clothes and what is learned from a ride keep the forecast.
export function analyse(route,bike,rider,weather,start,charge=1,sky=true){
  const conditions={hours:weather?.hours??[],start,charge},trip=ride(route,bike,rider,conditions);
  const power=route.heights===false?null:battery(route,bike,rider,conditions,trip),result={seconds:trip.seconds,timeAt:timesOf(trip),battery:power,difficulty:difficulty(route,bike,rider,trip.seconds)};
  result.met=power;if(!sky&&power)result.battery=battery(route,bike,rider,{start,charge});
  if(weather){
    // The same ride without wind tells what the wind costs.
    const still={start,charge,hours:weather.hours.map(hour=>({...hour,wind:0}))},calm=ride(route,bike,rider,still);
    result.wind={...windOn(route,weather.hours),seconds:trip.seconds-calm.seconds,battery:power&&sky?battery(route,bike,rider,still,calm).left.likely-power.left.likely:null};
  }
  return result;
}
const COMPASS=['du nord','du nord-est','de l’est','du sud-est','du sud','du sud-ouest','de l’ouest','du nord-ouest'];
function windNote({face,side,back,speed,from,seconds,battery}){
  if(speed<5)return make('p','note','Presque pas de vent sur le trajet.');
  const parts=[[face,'de face'],[side,'de côté'],[back,'de dos']].filter(([size])=>size>=500).map(([size,name])=>say('{0} sur {1}',say(name),km(size))).join(', ');
  const minutes=Math.round(seconds/60),charge=Math.round(battery??0),changes=[minutes&&say(`${Math.abs(minutes)} min de ${minutes>0?'plus':'moins'}`),charge&&say(`${Math.abs(charge)} % de batterie en ${charge>0?'plus':'moins'}`)].filter(Boolean);
  return make('p','note',say('Vent {0}, {1} km/h en moyenne : {2}.',say(COMPASS[Math.round(from/45)%8]),Math.round(speed),parts),' ',changes.length?say('Effet compté : {0}.',changes.join(', ')):'Effet compté, presque nul sur ce trajet.');
}
const local=date=>new Date(date.getTime()-date.getTimezoneOffset()*6e4).toISOString().slice(0,16);
function soon(){const date=new Date(Date.now()+9e5);date.setMinutes(Math.ceil(date.getMinutes()/15)*15,0,0);return date;}
const daysAway=date=>{const a=new Date(date),b=new Date();a.setHours(12,0,0,0);b.setHours(12,0,0,0);return Math.round((a-b)/864e5);};
const whenText=date=>{const away=daysAway(date);return away===0?say('Aujourd’hui {0}',clock(date)):away===1?say('Demain {0}',clock(date)):`${day(date)} ${clock(date)}`;};
const later=(days,hour)=>{const date=new Date();date.setDate(date.getDate()+days);date.setHours(hour,0,0,0);return date;};
const EFFORT={easy:['Facile','Effort facile','Le plus plat possible.'],medium:['Moyen','Effort moyen','Quelques montées, sans excès.'],hard:['Difficile','Effort difficile','Des côtes à grimper.']};
const RELIEF={flat:'Plutôt plat',rolling:'Vallonné',hilly:'Plutôt pentu'};
export const QUIET={direct:'Direct',calm:'Calme',away:'Loin des voitures'};
export const GROUND={any:'tous revêtements',paved:'goudronné',natural:'chemins'};
// Dry, a little or surely wet: one word for the whole ride.
// The picture and the words tell the same hour: the wettest one, or the middle of a dry ride.
const wettest=hours=>hours.reduce((worst,hour)=>(hour.rain+.1)*hour.rainChance>(worst.rain+.1)*worst.rainChance?hour:worst,hours[Math.floor(hours.length/2)]);
const wet=hours=>{const {rain,rainChance:chance,code}=wettest(hours),snow=sky(code)[1]==='snow';return rain>=.3&&chance>=40||chance>=65?snow?'Neige probable':'Pluie probable':rain>=.1||chance>=35?snow?'Neige possible':'Pluie possible':'Temps sec';};
const degrees=hours=>{const all=hours.map(({temp})=>Math.round(temp)),low=Math.min(...all),high=Math.max(...all);return low===high?`${low}°`:say('{0} à {1}',low,high)+'°';};

const crossings=new WeakMap(),abroad=route=>{if(!crossings.has(route))crossings.set(route,goesAbroad(route.points));return crossings.get(route);};
export function createPlan({map,sheet,onFollow,goTo,onWelcome,onUnblock}){
  const view=$('view-plan'),kept=read('plan',{});
  const one=(value,list)=>list.includes(value)?value:list[0];
  const plan={mode:one(kept.mode,['loop','way']),quiet:one(kept.quiet??{direct:'direct'}[kept.style],['calm','direct','away']),ground:one(kept.ground,['any','paved','natural']),measure:one(kept.measure,['distance','time']),distance:Math.min(120,Math.max(5,Number(kept.distance)||20)),minutes:Math.min(480,Math.max(20,Number(kept.minutes)||90)),start:soon(),charge:100,sky:kept.sky!==false,effort:one(kept.effort,['medium','easy','hard']),round:0,stops:[null,null],turn:Math.floor(Math.random()*120)};
  let stale=false,keptAs=[],job=null,routes=[],chosen=0,latest=null,wanted=null,details=null,saved=null,calm=false,spot=null,part='battery',deed=null,riding=false,dragging=false,asked=0;
  // The main action stays at hand above the tabs, whatever the length of the page.
  function paint(){const act=$('act'),shown=deed&&!view.hidden;act.hidden=!shown;act.parentElement.classList.toggle('acting',Boolean(shown));}
  function action(mark,label,run){deed=label?run:null;if(deed&&$('act').textContent!==say(label))fill($('act'),make('button',{type:'button',class:'main-action',onclick:()=>deed?.()},mark&&icon(mark),label));paint();}
  const remember=()=>write('plan',{mode:plan.mode,quiet:plan.quiet,ground:plan.ground,measure:plan.measure,distance:plan.distance,minutes:plan.minutes,sky:plan.sky,effort:plan.effort});
  const stops=()=>plan.mode==='loop'?[plan.stops[0]]:plan.stops;
  // A saved ride has no search behind it: its own first and last points are marked.
  const ends=()=>{if(!saved||stops().some(Boolean)||!routes.length)return stops();const points=routes[chosen].points,a=points[0],b=points.at(-1);return haversine(a,b)<300?[a]:[a,b];};
  const pins=(extra=[])=>map.pins([...ends().flatMap((stop,i,list)=>stop?[{...stop,kind:i===0?'start':i===list.length-1?'end':'via',label:i===0?'A':i===list.length-1?'B':String(i)}]:[]),...extra]);

  // The form
  function placeField(index){
    const last=plan.mode==='way'&&index===plan.stops.length-1,via=index>0&&!last,label=index===0?'Départ':last?'Arrivée':'Étape';
    let search=null,timer=0,found=[];
    const list=make('ul',{class:'rows found',hidden:true}),input=make('input',{type:'text',inputmode:'search',autocomplete:'off',spellcheck:'false',maxlength:80,placeholder:index===0?'Départ : lieu ou adresse':last?'Arrivée : lieu ou adresse':'Étape','aria-label':label,value:plan.stops[index]?.here?say('Ma position'):plan.stops[index]?.name??drafts[index]??''});
    const close=()=>{clearTimeout(timer);search?.abort();list.hidden=true;list.replaceChildren();};
    const choose=place=>{search?.abort();asked++;plan.stops[index]=place;const {name,kind,lon,lat}=place;write('recent',[{name,kind,lon,lat},...recent().filter(one=>one.name!==name)].slice(0,5));draw();pins();map.fit(stops().filter(Boolean));};
    const option=(mark,place,run)=>make('li',null,make('button',{type:'button',class:'row',onclick:run},icon(mark),make('span','text',make('strong',null,named(place.name)),place.kind&&make('small',null,place.kind))));
    // Nothing typed yet: the last places are a touch away.
    const remind=()=>{const kept=recent();if(input.value||!kept.length)return;list.replaceChildren(...kept.map(place=>option('time',place,()=>choose(place))));list.hidden=false;};
    input.addEventListener('input',()=>{
      clearTimeout(timer);search?.abort();if(index===0)asked++;plan.stops[index]=null;found=[];close();
      const words=input.value.trim();if(!words){remind();return;}if(words.length<2)return;
      timer=setTimeout(async()=>{
        if(!input.isConnected)return;
        const mine=search=new AbortController();
        try{
          found=await findPlaces(words,{signal:mine.signal});if(mine.signal.aborted)return;
          list.replaceChildren(...found.length?found.map(place=>option('pin',place,()=>choose(place))):[make('li',null,make('p','row note','Aucun lieu trouvé en Suisse. Vérifiez l’orthographe ou touchez la carte.'))]);
        }catch(error){if(mine.signal.aborted)return;list.replaceChildren(make('li',null,make('p','row note',error.message)));}
        list.hidden=false;
      },280);
    });
    input.addEventListener('focus',()=>{wanted=index;input.select();remind();});
    input.addEventListener('keydown',event=>{if(event.key==='Enter'&&found[0]&&!list.hidden){event.preventDefault();choose(found[0]);}if(event.key==='Escape')close();});
    return [make('div',{class:`place ${last?'end':via?'via':''}`},make('i'),input,index===0&&iconButton('here','Partir de ma position',locate),via&&iconButton('close','Retirer cette étape',()=>{plan.stops.splice(index,1);draw();pins();})),list];
  }
  const recent=()=>[].concat(read('recent',[])).filter(one=>typeof one?.name==='string'&&one.name.length<200&&Number.isFinite(one.lon)&&Number.isFinite(one.lat)&&inSwitzerland(one)).slice(0,5);
  async function locate(){
    if(!place.last)toast('Recherche de votre position…');const mine=++asked;
    try{
      const spot=await find({fresh:true});if(mine!==asked)return;
      map.centre(spot);
      if(!inSwitzerland(spot)){toast('Vous êtes hors de Suisse. Choisissez un départ sur la carte.');return;}
      if(job||routes.length)return;
      setStop(0,{lon:spot.lon,lat:spot.lat,name:'Ma position',here:true});toast('Départ placé à votre position.');
    }catch{toast(place.state==='none'?'Votre appareil ne donne pas sa position.':place.state==='granted'?'Position introuvable. Réessayez dehors.':'La position est bloquée.',place.state==='denied'?{label:'Débloquer',run:onUnblock}:undefined);}
  }
  // The position came by itself: it fills an empty start, and never replaces a choice or what is being typed.
  function arrived(){
    const spot=place.last;if(!spot){if(!routes.length&&!job&&!view.contains(document.activeElement))draw();return;}
    if(job||routes.length||!inSwitzerland(spot))return;
    const first=plan.stops[0];if(first&&!first.here)return;
    const still=view.contains(document.activeElement)&&document.activeElement.matches('input');
    if(still&&!first)return;
    plan.stops[0]={lon:spot.lon,lat:spot.lat,name:'Ma position',here:true};
    if(!still)draw();pins();if(!first&&!stops().slice(1).some(Boolean))map.centre(spot,13);
  }
  // A search under way keeps the places it was started with.
  function setStop(index,stop){if(job)return;if(index===0)asked++;plan.stops[index]=stop;if(!routes.length)draw();pins();}
  async function pick(spot){
    if(job||routes.length||$('view-plan').hidden||!state.bike)return false;
    if(!inSwitzerland(spot)){toast('BikeView reste en Suisse.');return true;}
    const list=stops(),index=wanted!==null&&wanted<list.length?wanted:list.findIndex(stop=>!stop)>=0?list.findIndex(stop=>!stop):list.length-1;
    wanted=null;const stop={...spot,name:'Point sur la carte'};setStop(index,stop);
    const name=await nameOf(spot);if(name&&plan.stops[index]===stop){plan.stops[index]={...stop,name};const input=view.querySelectorAll('.place input')[index];if(!routes.length&&!job&&input&&input!==document.activeElement)input.value=name;}
    return true;
  }
  const firstBike=()=>[make('div','scene',bicycle(),make('h3',null,'Quel vélo avez-vous ?'),make('p','note','L’itinéraire, le temps et la batterie en dépendent.'),make('button',{type:'button',class:'main-action',onclick:onWelcome},'Ajouter mon vélo'))];
  // The wishes may have been answered in the first questions.
  function wishesAgain(){const now=read('plan',{});plan.quiet=one(now.quiet,['calm','direct','away']);plan.ground=one(now.ground,['any','paved','natural']);plan.sky=now.sky!==false;}
  // What was typed and not chosen yet survives when the page is drawn again.
  let drafts=[];
  function effortLine(route,{difficulty:{label}}){
    const hills=relief(route),wish=route.wish,miss=hills&&wish?.loop&&wish.effort!==label;
    return make('div','effort',hills&&make('span','tag',EFFORT[label][1]),make('p',null,hills?[make('strong',null,RELIEF[hills.kind]),'. ',hills.steepest<2?say('Aucune côte.'):[hills.steepest>20?say('Passages à plus de 20 %.'):say('Pente la plus raide : {0} % en moyenne sur 250 m.',hills.steepest),hills.climb>=100&&' '+say('Vraies côtes : {0}.',km(hills.climb))]]:'Relief inconnu sur ce tracé.'),
      miss&&wish.effort==='easy'&&make('p','note','Ce sont les boucles les plus douces trouvées ici. Pour un effort facile, essayez plus court.'),
      miss&&wish.effort==='hard'&&make('p','note','Ce sont les boucles les plus raides trouvées ici. Pour un effort difficile, essayez plus long.'));
  }
  function effortCard(){
    const note=make('p',{class:'note','aria-live':'polite'},EFFORT[plan.effort][2]);
    return make('div','card wish',make('div','wanted',make('h3',null,'Effort'),segments('Effort',Object.entries(EFFORT).map(([key,[name]])=>[key,name]),plan.effort,value=>{plan.effort=value;plan.round=0;remember();note.textContent=say(EFFORT[value][2]);})),note);
  }
  function draw(){
    wanted=null;
    if(!state.bike){action();fill(view,...firstBike());return;}
    const typed=[...view.querySelectorAll('.place input')].map(({value})=>value);drafts=typed.length===stops().length?typed.map((text,i)=>plan.stops[i]?'':text):[];
    const bike=state.bike,loop=plan.mode==='loop',byTime=plan.measure==='time',opened=new Set([...view.querySelectorAll('details[open]')].map(({dataset})=>dataset.name));
    const size=()=>byTime?plan.minutes:plan.distance,output=make('output',null),range=make('input',byTime?{type:'range',min:20,max:480,step:10,value:plan.minutes,'aria-label':'Durée voulue'}:{type:'range',min:5,max:120,step:1,value:plan.distance,'aria-label':'Distance voulue'});
    const tell=()=>{output.textContent=byTime?duration(plan.minutes*60):km(plan.distance*1000);range.setAttribute('aria-valuetext',output.textContent);for(const button of usual.children)button.setAttribute('aria-pressed',String(Number(button.dataset.value)===size()));};
    const choose=value=>{plan[byTime?'minutes':'distance']=Number(value);range.value=value;tell();};
    const usual=quick(byTime?'Durées courantes':'Distances courantes',byTime?[[60,'1 h'],[90,'1 h 30'],[120,'2 h'],[240,'4 h']]:[[10,'10 km'],[20,'20 km'],[40,'40 km'],[60,'60 km']],size(),value=>{choose(value);remember();});
    range.addEventListener('input',()=>choose(range.value));range.addEventListener('change',remember);tell();
    const go=date=>{plan.start=date;draw();},saturday=(6-new Date().getDay()+7)%7;
    const when=make('input',{type:'datetime-local',value:local(plan.start),min:local(new Date()),'aria-label':'Départ prévu',
      // The wheel of a phone tells each turn: the words follow, and the field stays in place so the wheel stays open.
      onchange(){const date=new Date(this.value);if(Number.isNaN(date.getTime()))return;plan.start=date;shown.textContent=this.closest('details').querySelector('summary small').textContent=whenText(date);}}),shown=make('span',null,whenText(plan.start));
    const full=make('output',null,plan.charge+' %'),guess=read('skipped',null)===JSON.stringify([state.bikes,state.rider]);
    fill(view,
      head('Où roulons-nous ?'),
      segments('Type de balade',[['loop','Boucle','loop'],['way','De A à B','way']],plan.mode,value=>{plan.mode=value;remember();draw();pins();}),
      place.state==='denied'&&!plan.stops[0]&&make('button',{type:'button',class:'hint',onclick:onUnblock},icon('here'),make('span',null,make('strong',null,'Position bloquée'),make('small',null,'Voir comment l’autoriser')),icon('next')),
      make('div','places',stops().flatMap((_,i)=>placeField(i))),
      !loop&&make('div','pair',make('button',{type:'button',class:'quiet small',onclick(){asked++;plan.stops.reverse();for(const input of view.querySelectorAll('.place input'))input.value='';draw();pins();}},icon('swap'),'Inverser'),plan.stops.length<6&&make('button',{type:'button',class:'quiet small',onclick(){plan.stops.splice(-1,0,null);draw();}},icon('plus'),'Étape')),
      effortCard(),
      loop&&make('div','card length',make('div','wanted',segments('Choisir par',[['distance','Distance'],['time','Durée']],plan.measure,value=>{plan.measure=value;remember();draw();}),output),range,usual),
      make('div','folds',
        fold('when','time','Départ',whenText(plan.start),opened.has('when'),
          quick('Départs courants',[['now','Maintenant'],['next',say('Demain {0}',clock(later(1,10)))],...saturday>1?[['saturday',say('Samedi {0}',clock(later(saturday,10)))]]:[]],null,value=>go(value==='now'?new Date():later(value==='next'?1:saturday,10))),make('div','field when',shown,icon('time'),when),
          make('p','note','Les prévisions correspondent à cette heure. Après le calcul, l’app propose aussi les meilleurs moments.')),
        fold('roads','road','Routes',bike.kind==='e45'?QUIET[plan.quiet]:`${say(QUIET[plan.quiet])}, ${say(GROUND[plan.ground])}`,opened.has('roads'),wishes(bike,plan,(name,value)=>{plan[name]=value;remember();view.querySelector('[data-name=roads] summary small').textContent=bike.kind==='e45'?say(QUIET[plan.quiet]):`${say(QUIET[plan.quiet])}, ${say(GROUND[plan.ground])}`;})),
        fold('bike','bike','Vélo',guess?'À préciser':bike.battery?`${modeName(bike.mode)}, ${plan.charge} %`:named(bike.name).data,opened.has('bike'),
          state.bikes.length>1?make('ul','rows answers flat',state.bikes.map(one=>make('li',null,make('button',{type:'button',class:'row','aria-pressed':String(one===bike),onclick(){state.chosen=one.id;state.save();}},make('strong',null,named(one.name)),icon('check'))))):make('p',null,make('strong',null,named(bike.name))),
          guess&&make('p','note','Réglé sur un vélo électrique courant. Indiquez le vôtre pour un calcul juste.'),
          bike.battery&&[make('div','wanted',make('h3',null,'Batterie au départ'),full),make('input',{type:'range',min:10,max:100,step:5,value:plan.charge,'aria-label':'Batterie au départ',oninput(){plan.charge=Number(this.value);full.textContent=this.value+' %';this.closest('details').querySelector('summary small').textContent=`${modeName(bike.mode)}, ${plan.charge} %`;}}),
            make('h3',null,'Mode d’assistance'),segments('Mode d’assistance',modeChoices(bike),bike.mode,mode=>{bike.mode=mode;state.save();}),make('p','note',modeText(bike.mode)),widen(bike)],
          make('button',{type:'button',class:'quiet small',onclick:()=>goTo('bikes',bike.id)},icon('edit'),'Modifier ce vélo'))),
      make('p','note beta-line',make('span','tag','Bêta'),'BikeView est en test. Vérifiez sur place.'),
    );
    action(loop?'loop':'way',loop?'Trouver des boucles':'Calculer l’itinéraire',()=>{plan.round=0;compute();});
  }

  // Looking for routes
  const stop=()=>{job?.abort();job=null;details?.abort();details=null;};
  // The other way round counts only once it is found.
  async function compute(reverse=false){
    const list=stops().filter(Boolean);if(reverse)list.reverse();
    if(list.length<stops().length){toast(plan.mode==='loop'?'Choisissez un départ : cherchez un lieu ou touchez la carte.':'Il manque un lieu. Cherchez-le ou touchez la carte.');view.querySelectorAll('.place input')[stops().findIndex(stop=>!stop)]?.focus();return;}
    if(plan.start<new Date())plan.start=new Date();
    stop();const mine=job=new AbortController(),bike=state.bike,found=[],wish=plan.effort;
    // « Ma position » means nothing once saved: the ride takes the name of the place.
    const short=name=>name.replace(new RegExp('^'+say('Près de {0}','')),'');let names=list.map(({name,here})=>here?say('Ma position'):short(name));
    const called=Promise.all(list.map(async stop=>stop.here?short(await nameOf(stop,{signal:mine.signal}).catch(()=>null)??say('Ma position')):short(stop.name))).then(found=>{names=found;});
    const done=()=>open((plan.mode==='loop'?byEffort(found,wish):found).map(route=>({...route,wish:{effort:wish,loop:plan.mode==='loop'},name:plan.mode==='loop'?say('Boucle, {0}',names[0]):say('{0} à {1}',names[0],names.at(-1))})));
    // The free service can be slow: what is found already can be seen without waiting for the rest.
    const enough=make('button',{type:'button',class:'main-action',hidden:true,onclick(){stop();done();}},'Voir maintenant');
    const wait=make('div',{class:'wait',role:'status'},cat({busy:true}),make('span',null,plan.mode==='loop'?'Recherche de trois boucles…':'Calcul de l’itinéraire…'),make('button',{type:'button',onclick(){stop();if(routes.length)swap(view,()=>show(chosen));else{map.routes([],0);swap(view,draw,{side:-1});}}},'Annuler'));
    action();sheet.set('half');swap(view,()=>view.replaceChildren(head('Où roulons-nous ?'),wait));
    try{
      if(plan.mode==='loop'){
        const target=plan.measure==='time'?SPEED[bike.kind][state.rider.level-1]*1000*plan.minutes/60:plan.distance*1000;
        const all=await planLoops(list[0],target,bike,plan,{signal:mine.signal,turn:plan.turn,onRoute(route){found.push(route);map.routes(found,0,{move:found.length===1});wait.querySelector('span').textContent=say(`${found.length} boucle${found.length>1?'s':''} trouvée${found.length>1?'s':''}, recherche en cours…`);if(enough.hidden){enough.hidden=false;wait.querySelector('span').after(enough);}}});
        found.splice(0,found.length,...all);
      }else found.push(await planRoute(list,bike,plan,{signal:mine.signal}));
      await Promise.race([called,new Promise(late=>setTimeout(late,400))]);if(mine.signal.aborted)return;
      if(reverse){plan.stops=list;pins();}
      done();
    }catch(error){
      if(mine.signal.aborted)return;
      // A search for other loops that fails leaves the first ones in place.
      if(routes.length){show(chosen);toast(error instanceof Trouble?error.message:'Le calcul a échoué. Réessayez.');if(!(error instanceof Trouble))console.error(error);return;}
      draw();map.routes([],0);view.prepend(make('p',{class:'alert',role:'alert'},icon('warn'),make('span',null,error instanceof Trouble?error.message:'Le calcul a échoué. Réessayez.')));
      if(!(error instanceof Trouble))console.error(error);
    }finally{if(job===mine)job=null;}
  }
  function open(list,{from=null}={}){routes=list;chosen=0;keptAs=[from];part=state.bike?.battery?'battery':'trace';swap(view,()=>show(0));cascade(view.children);enliven(view);sheet.set('half');}
  function leave(){stop();routes=[];keptAs=[];latest=null;saved=null;map.routes([],0);legend(null);map.mark(null);if(!plan.stops[0]&&place.last&&inSwitzerland(place.last))plan.stops[0]={lon:place.last.lon,lat:place.last.lat,name:'Ma position',here:true};pins();swap(view,draw,{side:-1});}

  // The chosen route
  function show(index,{grow=true}={}){
    stop();dragging=false;spot=null;chosen=index;saved=keptAs[index]??null;const route=routes[index],bike=state.bike,mine=details=new AbortController();
    // No bike yet: it is asked for first, then this route comes back.
    if(!bike){draw();return;}
    const info=latest={weather:null,weatherNote:navigator.onLine?null:'Pas de connexion : météo non disponible.',stations:navigator.onLine?null:false,closures:navigator.onLine?null:false};
    const fresh=()=>{info.result=analyse(route,bike,state.rider,info.weather,plan.start,plan.charge/100,plan.sky);};
    const settle=info.settle=()=>{if(info.read){const at={start:plan.start,charge:plan.charge/100};info.weather=info.read(info.result.timeAt);info.weather=info.read(timesOf(ride(route,bike,state.rider,{...at,hours:info.weather.hours})));}fresh();
      info.best=info.read?bestStarts(info.read,info.result.timeAt,info.result.seconds,Date.now(),(weather,start)=>ride(route,bike,state.rider,{hours:weather.hours,start}).seconds):null;};
    fresh();render();legend(route);marks();map.routes(routes,index,{emptyAt:info.result.battery?.emptyAt??null,grow});
    const step=(work,done,failed)=>{const now=work=>value=>{if(mine.signal.aborted||details!==mine)return;work(value);render();};return work.then(now(done),now(failed)).catch(error=>console.error(error));};
    const signal=mine.signal;
    if(navigator.onLine){
      step(forecast(route,plan.start,info.result.timeAt,{signal}).then(read=>{read(info.result.timeAt);return read;}),read=>{
        info.read=read;
        // Wind and cold change the passage times, and these change the weather met: read twice.
        const dry=info.result.battery?.emptyAt??null;settle();if(!signal.aborted&&!riding&&dry!==(info.result.battery?.emptyAt??null))map.routes(routes,index,{emptyAt:info.result.battery?.emptyAt??null,move:false});},error=>{info.weatherNote=error.message;});
      step(stationsNear(route,{signal}),stations=>{info.stations=stations;if(!signal.aborted)marks();},()=>{info.stations=false;});
      step(closuresNear(route,{signal}),closures=>{info.closures=closures;},()=>{info.closures=false;});
    }
  }
  // The stations are shown while their list is read: elsewhere they would hide the route.
  const close=list=>{const near=list.filter(({gap})=>gap<1200);return (near.length>2?near:list).slice(0,8);};
  const marks=()=>riding||pins(part==='infos'&&latest?.stations?close(latest.stations).map(station=>({...station,kind:'station'})):[]);
  const again=()=>{latest.settle();render();map.routes(routes,chosen,{emptyAt:latest.result.battery?.emptyAt??null,move:false});};
  function batteryCard(route,bike,result){
    const info=latest,known=Boolean(info.weather)||!plan.sky,waiting=!known&&!info.weatherNote;
    if(route.heights===false)return make('div','card',make('p','verdict tight',icon('warn'),'Batterie non calculée'),make('p','note','Ce tracé n’a pas d’altitudes. Sans la montée, l’estimation serait trompeuse.'));
    const {left,verdict,emptyAt}=result.battery,bound=value=>Math.round(Math.min(100,Math.max(0,value)));
    const words={ok:['check','La batterie devrait suffire'],tight:['warn','Juste : la batterie pourrait finir presque vide'],no:['warn','La batterie risque de ne pas suffire']}[verdict];
    if(verdict==='ok'&&!known)words.splice(0,2,...waiting?['time','Calcul avec la météo…']:['warn','La batterie devrait suffire, météo inconnue']);
    const look=verdict==='ok'&&!known?'tight':verdict;
    const better=verdict==='ok'?null:Object.entries(modesOf(bike)).filter(([mode,share])=>mode!=='off'&&share<modesOf(bike)[bike.mode]).sort((a,b)=>b[1]-a[1]).map(([mode])=>mode).find(mode=>battery(route,{...bike,mode},state.rider,{hours:plan.sky?info.weather?.hours??[]:[],start:plan.start,charge:plan.charge/100}).verdict==='ok');
    const low=bound(left.low),high=bound(left.high),gauge=make('div',{class:`gauge ${look}`,role:'img','aria-label':`Batterie restante entre ${low} et ${high} %`},make('i'),make('i'));
    gauge.children[0].style.width=low+'%';gauge.children[1].style.width=high+'%';
    const station=emptyAt!==null&&info.stations?info.stations.findLast(({dist})=>dist<=emptyAt):null;
    const charge=make('output',null,`${plan.charge} %`);
    return make('div','card',make('p',{class:`verdict ${look}`},icon(words[0]),words[1]),gauge,
      make('p',null,high===0?'Il ne resterait rien à l’arrivée.':say('Il resterait entre {0} et {1} % à l’arrivée.',low,high)),
      emptyAt!==null&&make('p','note',say('Au pire, elle serait vide après {0}.',km(emptyAt)),station&&' '+say('Dernière gare avant : {0}, à {1} du trajet.',station.name,km(station.gap))),
      !known&&!waiting&&make('p','note','Calcul fait pour 15 °C sans vent. Le froid réduit l’autonomie.'),
      better&&make('p','note',say('En mode {0}, la batterie suffirait.',modeName(better))),
      make('div','modes sky',make('h3',null,'Calcul de l’autonomie'),segments('Calcul de l’autonomie',[['on','Avec la météo','cloud'],['off','Sans météo','bike']],plan.sky?'on':'off',value=>{plan.sky=value==='on';remember();again();view.querySelector('.sky .segments [aria-pressed=true]')?.focus({preventScroll:true});}),
        make('p','note',plan.sky?'Compte le vent et la température prévus à chaque moment du trajet, avec votre vélo, votre poids et la route.':'Compte votre vélo, votre poids et la route, à 15 °C et sans vent. Par temps froid ou avec du vent de face, la batterie durera moins.')),
      make('div','modes',make('div','wanted',make('h3',null,'Batterie au départ'),charge),make('input',{type:'range',min:10,max:100,step:5,value:plan.charge,'aria-label':'Batterie au départ',oninput(){dragging=true;plan.charge=Number(this.value);charge.textContent=this.value+' %';},onchange(){dragging=false;again();},onpointercancel(){dragging=false;},onblur(){dragging=false;}})),
      make('div','modes assist',make('h3',null,'Mode d’assistance'),segments('Mode d’assistance',modeChoices(bike),bike.mode,tryMode),make('p','note',modeText(bike.mode)),widen(bike)),
      make('p','note','C’est une estimation. Gardez de la marge, surtout par grand froid ou avec du vent.'));
  }
  // A bike may have a mode that its motor does not usually offer.
  const widen=bike=>canWiden(bike)?make('div','rows flat',toggle('Tous les modes Bosch',bike.allModes===true,on=>{
    const top=$('scroller').scrollTop,before=bike.mode;Object.assign(bike,cleanBike({...bike,allModes:on}));if(!on)delete bike.allModes;calm=true;const kept=state.save();calm=false;
    if(!kept)toast('L’appareil refuse d’enregistrer ce choix.');
    if(latest&&view.querySelector('.assist'))again();else draw();
    if(before!==bike.mode)toast(say('Mode {0} choisi.',modeName(bike.mode)));
    $('scroller').scrollTop=top;
  },'Un mode de votre vélo manque ? Affichez-les tous.')):bike.system==='bosch'&&bike.battery?make('p','note','Choisissez votre moteur pour ne voir que ses modes.'):null;
  // Another mode changes the time and the battery only: what was read online stays.
  function tryMode(mode){
    const bike=state.bike;if(!bike||mode===bike.mode)return;
    bike.mode=mode;calm=true;const kept=state.save();calm=false;if(!kept)toast('L’appareil refuse d’enregistrer ce choix.');
    const row=view.querySelector('.assist .segments').scrollLeft;
    again();
    const next=view.querySelector('.assist .segments');next.scrollLeft=row;next.querySelector('[aria-pressed=true]').focus({preventScroll:true});
  }
  function weatherCard(){
    const info=latest,{weather,weatherNote}=info,{points}=routes[chosen],end=points.at(-1).dist;
    const meets=(dist,from)=>{const along=Math.cos((from-bearing(pointAt(points,Math.max(0,dist-150)),pointAt(points,Math.min(end,dist+150))))*Math.PI/180);return along>.5?'de face':along<-.5?'de dos':'de côté';};
    if(!weather)return make('div','card',make('h3',null,'Météo et tenue'),weatherNote?make('p','note',weatherNote):make('p',{class:'note',role:'status'},'Lecture des prévisions…'));
    const advice=clothing(weather.hours,state.bike,state.rider,{night:weather.night});
    const items=list=>make('ul','wear',list.map(({label,why})=>make('li',null,icon('check'),make('span',null,label,make('small',null,why)))));
    const now=comfort(weather.hours),better=(info.best??[]).filter(({start})=>Math.abs(start-plan.start)>18e5),good=!weather.night&&!advice.alerts.length&&!better.some(({score})=>score>now+6);
    return [
      better.length>0&&make('div','card',make('h3',null,'Meilleurs moments pour partir'),make('p','note',good?'Votre heure de départ est déjà un bon choix. Les autres possibilités :':'Selon la pluie, le froid, le vent et la lumière du jour :'),
        make('ul','rows flat',better.map(({start,hours})=>make('li',null,make('button',{type:'button',class:'row',onclick(){plan.start=start;show(chosen,{grow:false});toast(say('Départ changé : {0}.',whenText(start)));}},icon(sky(wettest(hours).code)[1]),make('span','text',make('strong',null,whenText(start)),make('small',null,`${degrees(hours)}, ${say(wet(hours))}, ${say('vent {0} km/h',Math.round(hours.reduce((sum,{wind})=>sum+wind,0)/hours.length))}`)),icon('next')))))),
      make('div','card',make('h3',null,'Météo sur le trajet'),
        make('ul',{class:'weather',tabindex:'0','aria-label':'Météo aux heures de passage'},weather.hours.map(({time,dist,temp,code,rainChance,wind,windFrom})=>{const [,mark,name]=sky(code);const picture=icon(mark);return make('li',{title:name},make('span',null,clock(time)),picture,make('span','sr',name),make('b',null,Math.round(temp)+'°'),make('span',null,say(mark==='snow'?'{0} % neige':'{0} % pluie',Math.round(rainChance))),make('span',null,Math.round(wind)+' km/h'),make('span',null,meets(dist,windFrom)));})),
        windNote(info.result.wind),
        weather.sunset&&make('p','note',`Coucher du soleil à ${clock(weather.sunset)}.`)),
      make('div','card',make('h3',null,'À porter'),items(advice.wear),advice.carry.length>0&&[make('h3',null,'À emporter'),items(advice.carry)])];
  }
  function warnings(route,bike){
    const info=latest,grave=[],list=[],ways=route.ways??{},{weather}=info;
    if(weather){
      const end=plan.start.getTime()+info.result.seconds*1000,{sunset}=weather;
      if(weather.night)list.push(sunset&&plan.start>=sunset?say('Départ après le coucher du soleil ({0}). Allumez vos feux et restez visible.',clock(sunset)):sunset&&end>sunset-18e5?say('La nuit tombera pendant la balade (coucher du soleil à {0}). Prenez vos feux.',clock(sunset)):'Départ avant le lever du soleil. Allumez vos feux et restez visible.');
      grave.push(...clothing(weather.hours,bike,state.rider,{night:weather.night}).alerts);
    }
    if(!route.turns?.length&&route.distance>1000)list.push('Ce tracé n’a pas d’indications de direction. Pendant la balade, suivez la ligne sur la carte.');
    if(route.heights===false)list.push('Ce tracé n’a pas d’altitudes : la montée et le temps réel peuvent être bien plus grands.');
    if(bike.kind==='e45'&&ways.path>150)list.push(`Environ ${km(ways.path)} passent par des chemins qui peuvent être interdits aux vélos 45 km/h. Suivez les panneaux.`);
    if(abroad(route))list.push('Ce tracé passe par un pays voisin. BikeView ne calcule que des trajets en Suisse.');
    if(ways.ferry>0)list.push('Ce trajet prend un bateau. Vérifiez l’horaire et si les vélos sont admis. Le temps affiché ne compte pas la traversée.');
    if(ways.main>400)list.push(`Environ ${km(ways.main)} suivent une route principale sans bande cyclable connue.`);
    if(route.surfaces?.rough>.08&&['road','city'].includes(bike.type))list.push('Une partie du chemin est irrégulière pour des pneus fins.');
    const closed=[];for(const {title,type,text,when} of info.closures||[])closed.push([say('{0} près du trajet, {1}.',say(type),title),text,when&&say('Durée : {0}.',when)].filter(Boolean).join(' '));
    if(info.closures===false)list.push('Les fermetures officielles n’ont pas pu être lues.');
    // What may stop the ride comes first and is never hidden; the rest waits under one line.
    grave.unshift(...closed);list.unshift(...grave);
    const shown=list.map(text=>make('p','alert',icon('warn'),make('span',null,text))),rest=shown.splice(Math.max(grave.length,shown.length>2?1:2));
    return rest.length?[...shown,fold('warnings','warn',say('Autres informations ({0})',rest.length),null,view.querySelector('[data-name=warnings]')?.open,rest)]:shown;
  }
  // The answer to « can I go? » before any detail.
  function glance(route,bike,result){
    const {weather,weatherNote}=latest,tile=(name,mark,look,big,small)=>make('button',{type:'button',class:`tile ${look}`,onclick(){turn(name,parts());}},icon(mark),make('span',null,make('strong',null,big),make('small',null,small)));
    const left=result.battery?.left,bound=value=>Math.round(Math.min(100,Math.max(0,value)));
    return make('div','glance',
      bike.battery&&(left?tile('battery','battery',result.battery.verdict==='ok'&&!weather&&plan.sky?'':result.battery.verdict,bound(left.high)===0?'Batterie vide':say('{0} à {1} %',bound(left.low),bound(left.high)),result.battery.verdict==='ok'&&!weather&&plan.sky?weatherNote?'Devrait suffire, météo inconnue':'Calcul avec la météo…':{ok:'Devrait suffire',tight:'Batterie juste',no:'Batterie insuffisante'}[result.battery.verdict]):tile('battery','battery','tight','Batterie','Non calculée')),
      weather?tile('weather',sky(wettest(weather.hours).code)[1],'',degrees(weather.hours),wet(weather.hours)):tile('weather','cloud','','Météo',weatherNote?'Non disponible':'Lecture…'));
  }
  // What is under the wheels, and with how many cars beside.
  function roadCard(route){
    const {surfaces={},ways={}}=route,parts=Object.entries(GROUNDS).map(([kind,{label}])=>[kind,label,surfaces[kind]??0]).filter(([,,part])=>part>=.01),bar=make('div',{class:'mix','aria-hidden':'true'},parts.map(([kind])=>make('i','tone-'+kind)));
    parts.forEach(([,,part],i)=>{bar.children[i].style.flexGrow=part;});
    const share=size=>`${km(size)} (${Math.round(100*size/route.distance)} %)`,known=ways.cars>0||ways.field>0||ways.cycle>0;
    return make('div','card',make('h3',null,'Route et revêtement'),bar,make('ul','mix-list',parts.map(([kind,label,part])=>make('li','tone-'+kind,make('i'),make('span',null,label),make('b',null,km(part*route.distance)),make('small',null,Math.round(part*100)+' %')))),
      known&&make('dl','ways',[['Routes avec trafic',ways.cars],['Chemins et pistes',ways.field],['Voies et itinéraires cyclables',ways.cycle]].map(([name,size])=>make('div',null,make('dt',null,name),make('dd',null,size>0?share(size):'Aucun')))),
      route.kept&&make('p','note','Le tracé a été adapté pour rester en Suisse.'),
      route.plain&&make('p','note','Le service n’a pas pris toutes vos préférences cette fois. L’itinéraire vient d’un réglage proche.'),
      make('p','note','D’après OpenStreetMap. Les souhaits guident la recherche, sans garantie.'));
  }
  const parts=()=>[state.bike?.battery&&['battery','Batterie'],['trace','Tracé'],['weather','Météo'],['infos','Infos']].filter(Boolean);
  function turn(next,list){const at=name=>list.findIndex(([one])=>one===name),side=at(next)>=at(part)?1:-1;part=next;marks();render();turnTo(view,side);
    // What was asked for comes into view, under its tabs.
    const row=view.querySelector(':scope>.segments'),scroller=$('scroller');scroller.scrollBy({top:row.getBoundingClientRect().top-scroller.getBoundingClientRect().top-10,behavior:calmed()?'auto':'smooth'});}
  function render(){
    // A finger on the slider: the page is drawn again when it lets go.
    if(dragging)return;
    const route=routes[chosen],bike=state.bike,info=latest,{result,stations}=info,scroll=$('scroller').scrollTop,held=view.contains(document.activeElement)?nameOfPart(document.activeElement):null,list=parts();
    const end=new Date(plan.start.getTime()+result.seconds*1000);
    if(!list.some(([name])=>name===part))part='trace';
    const PARTS={
      battery:()=>[batteryCard(route,bike,result)],
      trace:()=>[route.heights!==false&&profile(route,{emptyAt:result.battery?.emptyAt??null,spot,onSpot(point,at=null){spot=at;map.mark(point);},mode:window.bikeviewSettings.get('line')}),roadCard(route)],
      weather:weatherCard,
      infos:()=>[
        make('div','section',make('h3',null,'Gares proches'),stations?.length?make('ul','rows',close(stations).map(station=>make('li',null,make('button',{type:'button',class:'row',onclick(){sheet.set('half');map.centre(station);}},icon('train'),make('span','text',make('strong',null,station.name),make('small',null,`Au km ${num(station.dist/1000,1)}, à ${km(station.gap)} du trajet`)))))):make('p','note',stations===null?'Recherche des gares…':stations===false?'Les gares n’ont pas pu être lues.':'Aucune gare à moins de 2,5 km du trajet.')),
        make('div','card',make('h3',null,'Règles pour votre vélo'),make('ul','wear',rules(bike).map(({text})=>make('li',null,icon('check'),make('span',null,text)))),make('p','note',make('a',{href:rules(bike)[0].source,target:'_blank',rel:'noopener noreferrer'},'Source : BPA')))],
    };
    view.replaceChildren(...[
      head(routes.length>1?'Choisissez une boucle':saved?named(saved.name):named(route.name),iconButton('back','Modifier la recherche',leave)),
      routes.length>1&&make('div','choices',routes.map((one,i)=>make('button',{type:'button',class:'choice','aria-pressed':String(i===chosen),onclick:()=>i!==chosen&&show(i)},make('strong',null,km(one.distance)),keptAs[i]&&icon('save')))),
      make('dl','facts',[['Distance',km(route.distance)],['Montée',route.heights===false?'Inconnue':metres(route.ascent)],['Temps',duration(result.seconds)]].map(([name,value])=>make('div',null,make('dt',null,name),roll(make('dd',null,value),name)))),
      effortLine(route,result),
      make('p','note',say(haversine(route.points[0],route.points.at(-1))<300?'Départ {0} à {1}, retour vers {2}, sans les pauses.':'Départ {0} à {1}, arrivée vers {2}, sans les pauses.',day(plan.start),clock(plan.start),clock(end))),
      glance(route,bike,result),
      ...warnings(route,bike),
      deeds(['save',saved?'Enregistrée':'Enregistrer',save,{'aria-pressed':String(Boolean(saved))}],saved&&['edit','Renommer',rename],['share','Exporter',exportGpx],!saved&&(plan.mode==='loop'?['loop','Autres boucles',()=>{plan.turn=(plan.turn+45)%120;plan.round++;compute();}]:stops().every(Boolean)&&['swap','Inverser',()=>compute(true)])),
      segments('Détails de la balade',list,part,value=>turn(value,list)),
      ...PARTS[part](),
    ].flat(2).filter(Boolean));
    action('here','Démarrer la balade',()=>{pins();riding=true;if(!onFollow({route,bike,latest:()=>({...info.result,battery:info.result.met,stations:info.stations}),result,stations:info.stations||null,name:saved?.name??route.name,rideId:saved?.id??null}))riding=false;});
    // What arrives from the network does not take the keyboard away from where it was.
    if(held&&!view.contains(document.activeElement)){const same=[...view.querySelectorAll('button,summary,a,input,[tabindex]')].find(part=>nameOfPart(part)===held);same?.focus({preventScroll:true});}
    $('scroller').scrollTop=scroll;
  }
  const nameOfPart=part=>part.tagName+(part.getAttribute('aria-label')??part.textContent.slice(0,40));
  const saving=new WeakSet();
  async function save(){
    if(saving.has(routes[chosen]))return;
    if(saved){toast('Cette balade est déjà enregistrée.');return;}
    const list=keptAs,at=chosen,route=routes[chosen],entry={id:crypto.randomUUID(),name:route.name,date:Date.now(),route};
    saving.add(route);
    try{await put('rides',entry);list[at]=entry;if(keptAs!==list||chosen!==at||!latest){toast('Balade enregistrée, lisible hors ligne.');return;}saved=entry;render();pop(view.querySelector('.deeds [aria-pressed=true] svg'));toast('Balade enregistrée, lisible hors ligne.');}
    catch{toast('L’appareil refuse d’enregistrer. Libérez de la place ou exportez le GPX.');}
    finally{saving.delete(route);}
  }
  async function rename(){
    const list=keptAs,at=chosen,from=saved,name=await askText('Renommer la balade','Nom',from.name,'Enregistrer');if(!name)return;
    const entry={...from,name};
    try{await put('rides',entry);if(keptAs!==list||list[at]!==from)return;list[at]=entry;routes[at]={...routes[at],name};if(chosen===at){saved=entry;render();}}catch{toast('L’appareil refuse d’enregistrer ce choix.');}
  }
  // The share sheet of the phone when it takes such a file, a download otherwise.
  async function exportGpx(){
    const route=routes[chosen],title=saved?.name??route.name,name=fileName(title)+'.gpx',text=toGpx(title,route),file=new File([text],name,{type:'application/gpx+xml'});
    if(navigator.canShare?.({files:[file]}))try{await navigator.share({files:[file],title});return;}catch(error){if(error.name==='AbortError')return;}
    download(name,'application/gpx+xml',text);toast('Fichier GPX créé, pour un GPS ou une autre app.');
  }

  addEventListener('linechange',()=>{if(routes.length&&latest&&!job)render();});
  addEventListener('profilechange',()=>{if(calm)return;if(riding){stale=true;return;}
    // A search under way was made for the bike as it was.
    if(job){stop();map.routes([],0);}
    if(routes.length)show(chosen);else draw();});
  addEventListener('placechange',arrived);
  draw();
  return {pick,locate,draw,paint,
    // The ride is over: the map shows again what the page shows.
    back(){if(!riding)return;riding=false;if(routes.length&&latest&&stale){stale=false;show(chosen,{grow:false});}else if(routes.length&&latest){stale=false;map.routes(routes,chosen,{emptyAt:latest.result.battery?.emptyAt??null});legend(routes[chosen]);marks();}else pins();},again(){wishesAgain();if(job)return;if(routes.length&&latest)again();else draw();},busy:()=>routes.length>0||Boolean(job),choose:index=>{if(index!==null&&index!==chosen&&routes[index]){show(index);return true;}return false;},
    wish(distance){stop();if(routes.length)leave();plan.mode='loop';plan.measure='distance';plan.distance=Math.min(120,Math.max(5,Math.round(distance/1000)));remember();draw();},
    openSaved(entry){plan.start=soon();plan.stops=[null,null];map.pins([]);goTo('plan');open([{...entry.route,name:entry.name}],{from:entry});},
    async official(spot,span){try{const list=await officialAt(spot,span);if(list.length)toast(list.slice(0,2).map(({number,title})=>(number?`Route ${number} : `:'')+title).join(' / '));return list.length>0;}catch{return false;}},
    refresh(){const now=new Date();if(now-plan.start>9e5&&!routes.length&&!job){plan.start=soon();draw();}}};
}
