// The ride: where from, how far, and everything worth knowing before leaving.
import {$,make,named,fill,icon,segments,head,iconButton,toast,km,metres,duration,clock,day,num,download,fileName} from './dom.js';
import {state,read,write,put} from './store.js';
import {findPlaces,nameOf,planRoute,planLoops,forecast,stationsNear,closuresNear,officialAt,inSwitzerland,Trouble} from './services.js';
import {ride,battery,timesOf,windOn} from './energy.js';
import {modesOf,modeName,modeText,DRIVES} from './systems.js';
import {clothing,difficulty,rules} from './advice.js';
import {toGpx,haversine,bearing,pointAt} from './route.js';
import {cat} from './mascot.js';
import {profile} from './chart.js';
import {legend} from './legend.js';
import {GROUNDS} from './map.js';
import {wishes} from './welcome.js';
import {bicycle} from './art.js';
import {swap,cascade} from './motion.js';
import {say} from './lang.js';
import {goesAbroad} from './border.js';

const SPEED={muscle:[13,17,21,25],e25:[18,20,22,23],e45:[26,29,32,35]};
const SKY=[[[0,1],'sun','Soleil'],[[2,3],'cloud','Nuages'],[[45,48],'cloud','Brouillard'],[[51,67],'rain','Pluie'],[[71,77],'snow','Neige'],[[80,82],'rain','Averses'],[[85,86],'snow','Averses de neige'],[[95,99],'storm','Orage']];
const sky=code=>SKY.find(([[from,to]])=>code>=from&&code<=to)??[null,'cloud','Nuages'];

export function analyse(route,bike,rider,weather,start){
  const conditions={hours:weather?.hours??[],start},trip=ride(route,bike,rider,conditions);
  const power=route.heights===false?null:battery(route,bike,rider,conditions),result={seconds:trip.seconds,timeAt:timesOf(trip),battery:power,difficulty:difficulty(route,bike,rider,trip.seconds)};
  if(weather){
    // The same ride without wind tells what the wind costs.
    const still={start,hours:weather.hours.map(hour=>({...hour,wind:0}))};
    result.wind={...windOn(route,weather.hours),seconds:trip.seconds-ride(route,bike,rider,still).seconds,battery:power?battery(route,bike,rider,still).left.likely-power.left.likely:null};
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

const crossings=new WeakMap(),abroad=route=>{if(!crossings.has(route))crossings.set(route,goesAbroad(route.points));return crossings.get(route);};
export function createPlan({map,sheet,onFollow,onSaved,goTo,onWelcome}){
  const view=$('view-plan'),kept=read('plan',{});
  const one=(value,list)=>list.includes(value)?value:list[0];
  const plan={mode:one(kept.mode,['loop','way']),quiet:one(kept.quiet??{direct:'direct'}[kept.style],['calm','direct','away']),ground:one(kept.ground,['any','paved','natural']),measure:one(kept.measure,['distance','time']),distance:Math.min(120,Math.max(5,Number(kept.distance)||20)),minutes:Math.min(480,Math.max(20,Number(kept.minutes)||90)),start:soon(),stops:[null,null],turn:Math.floor(Math.random()*120)};
  let job=null,routes=[],chosen=0,latest=null,wanted=null,details=null,saved=null,calm=false,spot=null;
  const remember=()=>write('plan',{mode:plan.mode,quiet:plan.quiet,ground:plan.ground,measure:plan.measure,distance:plan.distance,minutes:plan.minutes});
  const stops=()=>plan.mode==='loop'?[plan.stops[0]]:plan.stops;
  // A saved ride has no search behind it: its own first and last points are marked.
  const ends=()=>{if(!saved||stops().some(Boolean)||!routes.length)return stops();const points=routes[chosen].points,a=points[0],b=points.at(-1);return haversine(a,b)<300?[a]:[a,b];};
  const pins=(extra=[])=>map.pins([...ends().flatMap((stop,i,list)=>stop?[{...stop,kind:i===0?'start':i===list.length-1?'end':'via',label:i===0?'A':i===list.length-1?'B':String(i)}]:[]),...extra]);

  // The form
  function placeField(index){
    const last=plan.mode==='way'&&index===plan.stops.length-1,via=index>0&&!last,label=index===0?'Départ':last?'Arrivée':'Étape';
    let search=null,timer=0,found=[];
    const list=make('ul',{class:'rows found',hidden:true}),input=make('input',{type:'text',inputmode:'search',autocomplete:'off',spellcheck:'false',maxlength:80,placeholder:index===0?'Départ : lieu ou adresse':last?'Arrivée : lieu ou adresse':'Étape','aria-label':label,value:plan.stops[index]?.name??''});
    const close=()=>{list.hidden=true;list.replaceChildren();};
    const choose=place=>{search?.abort();plan.stops[index]=place;draw();pins();map.fit(stops().filter(Boolean));};
    input.addEventListener('input',()=>{
      clearTimeout(timer);search?.abort();plan.stops[index]=null;found=[];close();
      const words=input.value.trim();if(words.length<2){close();return;}
      timer=setTimeout(async()=>{
        const mine=search=new AbortController();
        try{
          found=await findPlaces(words,{signal:mine.signal});if(mine.signal.aborted)return;
          list.replaceChildren(...found.length?found.map(place=>make('li',null,make('button',{type:'button',class:'row',onclick:()=>choose(place)},make('span','text',make('strong',null,place.name),make('small',null,place.kind))))):[make('li',null,make('p','row note','Aucun lieu trouvé en Suisse. Vérifiez l’orthographe ou touchez la carte.'))]);
        }catch(error){if(mine.signal.aborted)return;list.replaceChildren(make('li',null,make('p','row note',error.message)));}
        list.hidden=false;
      },280);
    });
    input.addEventListener('focus',()=>{wanted=index;input.select();});
    input.addEventListener('keydown',event=>{if(event.key==='Enter'&&found[0]&&!list.hidden){event.preventDefault();choose(found[0]);}if(event.key==='Escape')close();});
    return [make('div',{class:`place ${last?'end':via?'via':''}`},make('i'),input,index===0&&iconButton('here','Partir de ma position',locate),via&&iconButton('close','Retirer cette étape',()=>{plan.stops.splice(index,1);draw();pins();})),list];
  }
  function locate(){
    if(!navigator.geolocation){toast('Votre appareil ne donne pas sa position.');return;}
    toast('Recherche de votre position…');
    navigator.geolocation.getCurrentPosition(({coords})=>{
      const spot={lon:coords.longitude,lat:coords.latitude};
      if(!inSwitzerland(spot)){toast('Vous êtes hors de Suisse. Choisissez un départ sur la carte.');return;}
      toast('Départ placé à votre position.');setStop(0,{...spot,name:'Ma position'});map.centre(spot);
    },({code})=>toast(code===1?'La position est bloquée. Autorisez-la dans les réglages du navigateur.':'Position introuvable. Réessayez dehors.'),{enableHighAccuracy:true,timeout:12000,maximumAge:60000});
  }
  // A search under way keeps the places it was started with.
  function setStop(index,stop){if(job)return;plan.stops[index]=stop;if(!routes.length)draw();pins();}
  async function pick(spot){
    if(job||routes.length||$('view-plan').hidden||!state.bike)return false;
    if(!inSwitzerland(spot)){toast('BikeView reste en Suisse.');return true;}
    const list=stops(),index=wanted!==null&&wanted<list.length?wanted:list.findIndex(stop=>!stop)>=0?list.findIndex(stop=>!stop):list.length-1;
    wanted=null;const stop={...spot,name:'Point sur la carte'};setStop(index,stop);
    const name=await nameOf(spot);if(name&&plan.stops[index]===stop){plan.stops[index]={...stop,name};if(!routes.length&&!job)draw();}
    return true;
  }
  const firstBike=()=>[make('div','scene',bicycle(),make('h3',null,'Quel vélo avez-vous ?'),make('p','note','L’itinéraire, le temps et la batterie en dépendent.'),make('button',{type:'button',class:'main-action',onclick:onWelcome},'Ajouter mon vélo'))];
  // The wishes may have been answered in the first questions.
  function wishesAgain(){const now=read('plan',{});plan.quiet=one(now.quiet,['calm','direct','away']);plan.ground=one(now.ground,['any','paved','natural']);}
  function draw(){
    if(!state.bike){fill(view,...firstBike());return;}
    const bike=state.bike,loop=plan.mode==='loop',byTime=plan.measure==='time';
    const output=make('output',null),range=make('input',byTime?{type:'range',min:20,max:480,step:10,value:plan.minutes,'aria-label':'Durée voulue'}:{type:'range',min:5,max:120,step:1,value:plan.distance,'aria-label':'Distance voulue'});
    const tell=()=>{output.textContent=byTime?duration(plan.minutes*60):km(plan.distance*1000);range.setAttribute('aria-valuetext',output.textContent);};
    range.addEventListener('input',()=>{plan[byTime?'minutes':'distance']=Number(range.value);tell();});range.addEventListener('change',remember);tell();
    const when=make('input',{type:'datetime-local',value:local(plan.start),min:local(new Date()),onchange(){const date=new Date(this.value);if(!Number.isNaN(date.getTime()))plan.start=date;}});
    fill(view,
      head('Où roulons-nous ?'),
      segments('Type de balade',[['loop','Boucle','loop'],['way','De A à B','way']],plan.mode,value=>{plan.mode=value;remember();draw();pins();}),
      make('div','places',stops().flatMap((_,i)=>placeField(i))),
      !loop&&plan.stops.length<6&&make('button',{type:'button',class:'quiet',onclick(){plan.stops.splice(-1,0,null);draw();}},icon('plus'),'Ajouter une étape'),
      loop&&make('div','section',make('div','wanted',make('h3',null,byTime?'Durée':'Distance'),output),range,segments('Choisir par',[['distance','Par distance'],['time','Par durée']],plan.measure,value=>{plan.measure=value;remember();draw();})),
      wishes(bike,plan,(name,value)=>{plan[name]=value;remember();}),
      make('label','field',make('span',null,'Départ prévu'),when),
      make('ul','rows',make('li',null,make('button',{type:'button',class:'row',onclick:()=>goTo('bikes')},icon('bike'),make('span','text',make('strong',null,named(bike.name)),make('small',null,bike.battery?`${bike.drive&&bike.drive!=='unknown'?`Bosch ${DRIVES[bike.drive].name}, `:''}${num(bike.battery.wh)} Wh, ${say('mode {0}',modeName(bike.mode))}`:'Sans moteur')),icon('next')))),
      make('button',{type:'button',class:'main-action',onclick:compute},loop?'Trouver des boucles':'Calculer l’itinéraire'),
      make('p','note beta-line',make('span','tag','Bêta'),'BikeView est en test. Vérifiez sur place.'),
    );
  }

  // Looking for routes
  const stop=()=>{job?.abort();job=null;details?.abort();details=null;};
  async function compute(){
    const list=stops().filter(Boolean);
    if(list.length<stops().length){toast(plan.mode==='loop'?'Choisissez un départ : cherchez un lieu ou touchez la carte.':'Il manque un lieu. Cherchez-le ou touchez la carte.');view.querySelectorAll('.place input')[stops().findIndex(stop=>!stop)]?.focus();return;}
    stop();const mine=job=new AbortController(),bike=state.bike,found=[];
    const names=list.map(({name})=>name.replace(new RegExp('^'+say('Près de {0}','')),'')),done=()=>open(found.map(route=>({...route,name:plan.mode==='loop'?say('Boucle, {0}',names[0]):say('{0} à {1}',names[0],names.at(-1))})));
    // The free service can be slow: what is found already can be seen without waiting for the rest.
    const enough=make('button',{type:'button',class:'main-action',hidden:true,onclick(){stop();done();}},'Voir maintenant');
    const wait=make('div',{class:'wait',role:'status'},cat({busy:true}),make('span',null,plan.mode==='loop'?'Recherche de trois boucles…':'Calcul de l’itinéraire…'),make('button',{type:'button',onclick(){stop();if(routes.length)swap(view,()=>show(chosen));else{map.routes([],0);swap(view,draw,{side:-1});}}},'Annuler'));
    swap(view,()=>view.replaceChildren(head('Où roulons-nous ?'),wait));
    try{
      if(plan.mode==='loop'){
        const target=plan.measure==='time'?SPEED[bike.kind][state.rider.level-1]*1000*plan.minutes/60:plan.distance*1000;
        await planLoops(list[0],target,bike,plan,{signal:mine.signal,turn:plan.turn,onRoute(route){found.push(route);map.routes(found,0);wait.querySelector('span').textContent=say(`${found.length} boucle${found.length>1?'s':''} trouvée${found.length>1?'s':''}, recherche en cours…`);if(enough.hidden){enough.hidden=false;wait.querySelector('span').after(enough);}}});
      }else found.push(await planRoute(list,bike,plan,{signal:mine.signal}));
      if(mine.signal.aborted)return;
      done();
    }catch(error){
      if(mine.signal.aborted)return;
      // A search for other loops that fails leaves the first ones in place.
      if(routes.length){show(chosen);toast(error instanceof Trouble?error.message:'Le calcul a échoué. Réessayez.');if(!(error instanceof Trouble))console.error(error);return;}
      draw();map.routes([],0);view.prepend(make('p',{class:'alert',role:'alert'},icon('warn'),make('span',null,error instanceof Trouble?error.message:'Le calcul a échoué. Réessayez.')));
      if(!(error instanceof Trouble))console.error(error);
    }finally{if(job===mine)job=null;}
  }
  function open(list,{from=null}={}){routes=list;chosen=0;saved=from;swap(view,()=>show(0,{grow:true}));cascade(view.children);sheet.set('half');}
  function leave(){stop();routes=[];latest=null;saved=null;map.routes([],0);legend(null);map.mark(null);pins();swap(view,draw,{side:-1});}

  // The chosen route
  function show(index,{grow=true}={}){
    stop();spot=null;chosen=index;const route=routes[index],bike=state.bike,mine=details=new AbortController();
    // No bike yet: it is asked for first, then this route comes back.
    if(!bike){draw();return;}
    const info=latest={weather:null,weatherNote:navigator.onLine?null:'Pas de connexion : météo non disponible.',stations:navigator.onLine?null:false,closures:navigator.onLine?null:false};
    const fresh=()=>{info.result=analyse(route,bike,state.rider,info.weather,plan.start);};
    const settle=info.settle=()=>{fresh();if(info.read)for(let i=0;i<2;i++){info.weather=info.read(info.result.timeAt);fresh();}};
    fresh();render();legend(route);map.routes(routes,index,{emptyAt:info.result.battery?.emptyAt??null,grow});
    const step=(work,done,failed)=>{const now=work=>value=>{if(mine.signal.aborted||details!==mine)return;work(value);render();};return work.then(now(done),now(failed)).catch(error=>console.error(error));};
    const signal=mine.signal;
    if(navigator.onLine){
      step(forecast(route,plan.start,info.result.timeAt,{signal}).then(read=>[read,read(info.result.timeAt)]),([read])=>{
        info.read=read;
        // Wind and cold change the passage times, and these change the weather met: read twice.
        settle();if(!signal.aborted)map.routes(routes,index,{emptyAt:info.result.battery?.emptyAt??null,move:false});},error=>{info.weatherNote=error.message;});
      step(stationsNear(route,{signal}),stations=>{info.stations=stations;if(!signal.aborted)pins(stations.slice(0,25).map(station=>({...station,kind:'station'})));},()=>{info.stations=false;});
      step(closuresNear(route,{signal}),closures=>{info.closures=closures;},()=>{info.closures=false;});
    }
  }
  function batteryCard(route,bike,result){
    const info=latest,known=Boolean(info.weather),waiting=!known&&!info.weatherNote;
    if(route.heights===false)return make('div','card',make('p','verdict tight',icon('warn'),'Batterie non calculée'),make('p','note','Ce tracé n’a pas d’altitudes. Sans la montée, l’estimation serait trompeuse.'));
    const {left,verdict,emptyAt}=result.battery,bound=value=>Math.round(Math.min(100,Math.max(0,value)));
    const words={ok:['check','La batterie suffit'],tight:['warn','Juste : la batterie pourrait finir presque vide'],no:['warn','La batterie risque de ne pas suffire']}[verdict];
    if(verdict==='ok'&&!known)words.splice(0,2,...waiting?['time','Calcul avec la météo…']:['warn','La batterie devrait suffire, météo inconnue']);
    const look=verdict==='ok'&&!known?'tight':verdict;
    const better=verdict==='ok'?null:Object.entries(modesOf(bike)).filter(([,share])=>share<modesOf(bike)[bike.mode]).sort((a,b)=>b[1]-a[1]).map(([mode])=>mode).find(mode=>battery(route,{...bike,mode},state.rider,{hours:info.weather?.hours??[],start:plan.start}).verdict==='ok');
    const low=bound(left.low),high=bound(left.high),gauge=make('div',{class:`gauge ${look}`,role:'img','aria-label':`Batterie restante entre ${low} et ${high} %`},make('i'),make('i'));
    gauge.children[0].style.width=low+'%';gauge.children[1].style.width=high+'%';
    const station=emptyAt!==null&&info.stations?info.stations.filter(({dist})=>dist<=emptyAt).at(-1):null;
    return make('div','card',make('p',{class:`verdict ${look}`},icon(words[0]),words[1]),gauge,
      make('p',null,high===0?'Il ne resterait rien à l’arrivée.':`Il resterait entre ${low} et ${high} % à l’arrivée, en partant avec 100 %.`),
      emptyAt!==null&&make('p','note',say('Au pire, elle serait vide après {0}.',km(emptyAt)),station&&' '+say('Dernière gare avant : {0}, à {1} du trajet.',station.name,km(station.gap))),
      !known&&!waiting&&make('p','note','Calcul fait pour 15 °C sans vent. Le froid réduit l’autonomie.'),
      better&&make('p','note',say('En mode {0}, la batterie suffirait.',modeName(better))),
      make('p','note','C’est une estimation. Gardez de la marge, surtout par grand froid ou avec du vent.'),
      make('div','modes',make('h3',null,'Mode d’assistance'),segments('Mode d’assistance',Object.keys(modesOf(bike)).map(mode=>[mode,modeName(mode)]),bike.mode,tryMode),make('p','note',modeText(bike.mode))));
  }
  // Another mode changes the time and the battery only: what was read online stays.
  function tryMode(mode){
    const bike=state.bike,info=latest;if(!bike||mode===bike.mode)return;
    bike.mode=mode;calm=true;const kept=state.save();calm=false;if(!kept)toast('L’appareil refuse d’enregistrer ce choix.');
    const row=view.querySelector('.modes .segments').scrollLeft;
    info.settle();render();map.routes(routes,chosen,{emptyAt:info.result.battery?.emptyAt??null,move:false});
    const next=view.querySelector('.modes .segments');next.scrollLeft=row;next.querySelector('[aria-pressed=true]').focus({preventScroll:true});
  }
  function weatherCard(){
    const info=latest,{weather,weatherNote}=info,{points}=routes[chosen],end=points.at(-1).dist;
    const meets=(dist,from)=>{const along=Math.cos((from-bearing(pointAt(points,Math.max(0,dist-150)),pointAt(points,Math.min(end,dist+150))))*Math.PI/180);return along>.5?'de face':along<-.5?'de dos':'de côté';};
    if(!weather)return make('div','card',make('h3',null,'Météo et tenue'),weatherNote?make('p','note',weatherNote):make('p',{class:'note',role:'status'},'Lecture des prévisions…'));
    const advice=clothing(weather.hours,state.bike,state.rider,{night:weather.night});
    const items=list=>make('ul','wear',list.map(({label,why})=>make('li',null,icon('check'),make('span',null,label,make('small',null,why)))));
    return [...advice.alerts.map(text=>make('p','alert',icon('warn'),make('span',null,text))),
      make('div','card',make('h3',null,'Météo sur le trajet'),
        make('ul',{class:'weather',tabindex:'0','aria-label':'Météo aux heures de passage'},weather.hours.map(({time,dist,temp,code,rainChance,wind,windFrom})=>{const [,mark,name]=sky(code);const picture=icon(mark);return make('li',{title:name},make('span',null,clock(time)),picture,make('span','sr',name),make('b',null,Math.round(temp)+'°'),make('span',null,Math.round(rainChance)+' % pluie'),make('span',null,Math.round(wind)+' km/h'),make('span',null,meets(dist,windFrom)));})),
        windNote(info.result.wind),
        weather.sunset&&make('p','note',`Coucher du soleil à ${clock(weather.sunset)}.${weather.night?' Une partie de la balade sera dans le noir ou la pénombre.':''}`)),
      make('div','card',make('h3',null,'À porter'),items(advice.wear),advice.carry.length>0&&[make('h3',null,'À emporter'),items(advice.carry)])];
  }
  function warnings(route,bike){
    const info=latest,list=[],ways=route.ways??{};
    if(route.heights===false)list.push('Ce tracé n’a pas d’altitudes : la montée et le temps réel peuvent être bien plus grands.');
    if(bike.kind==='e45'&&ways.path>150)list.push(`Environ ${km(ways.path)} passent par des chemins qui peuvent être interdits aux vélos 45 km/h. Suivez les panneaux.`);
    if(abroad(route))list.push('Ce tracé passe par un pays voisin. BikeView ne calcule que des trajets en Suisse.');
    if(ways.ferry>0)list.push('Ce trajet prend un bateau. Vérifiez l’horaire et si les vélos sont admis. Le temps affiché ne compte pas la traversée.');
    if(ways.main>400)list.push(`Environ ${km(ways.main)} suivent une route principale sans bande cyclable connue.`);
    if(route.surfaces?.rough>.08&&['road','city'].includes(bike.type))list.push('Une partie du chemin est irrégulière pour des pneus fins.');
    for(const {title,type,text,when} of info.closures||[])list.push([say('{0} près du trajet, {1}.',say(type),title),text,when&&say('Durée : {0}.',when)].filter(Boolean).join(' '));
    if(info.closures===false)list.push('Les fermetures officielles n’ont pas pu être lues.');
    return list.map(text=>make('p','alert',icon('warn'),make('span',null,text)));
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
  function render(){
    const route=routes[chosen],bike=state.bike,info=latest,{result,stations}=info,scroll=$('scroller').scrollTop,held=view.contains(document.activeElement)?nameOfPart(document.activeElement):null,opened=[...view.querySelectorAll('details[open]')].map(({dataset})=>dataset.name);
    const end=new Date(plan.start.getTime()+result.seconds*1000);
    const fold=(name,title,...content)=>make('details',{'data-name':name,open:opened.includes(name)},make('summary',null,title),make('div',null,content));
    view.replaceChildren(...[
      head(saved?named(saved.name):routes.length>1?'Choisissez une boucle':named(route.name),iconButton('back','Modifier la recherche',leave),iconButton('save',saved?'Balade enregistrée':'Enregistrer la balade',save,{'aria-pressed':String(Boolean(saved))}),iconButton('share','Exporter le fichier GPX',exportGpx)),
      routes.length>1&&make('div','choices',routes.map((one,i)=>{const quick=i===chosen?result:analyse(one,bike,state.rider,null,plan.start);return make('button',{type:'button',class:'choice','aria-pressed':String(i===chosen),onclick:()=>i!==chosen&&show(i)},make('strong',null,km(one.distance)),make('small',null,`${metres(one.ascent)} de montée`),make('small',null,quick.difficulty.label));})),
      make('dl','facts',[['Distance',km(route.distance)],['Montée',route.heights===false?'Inconnue':metres(route.ascent)],['Temps',duration(result.seconds)]].map(([name,value])=>make('div',null,make('dt',null,name),make('dd',null,value)))),
      make('p','note',say('Difficulté pour vous : {0}.',say(result.difficulty.label)),' ',say(haversine(route.points[0],route.points.at(-1))<300?'Départ {0} à {1}, retour vers {2}, sans les pauses.':'Départ {0} à {1}, arrivée vers {2}, sans les pauses.',day(plan.start),clock(plan.start),clock(end))),
      make('button',{type:'button',class:'main-action',onclick:()=>onFollow({route,bike,latest:()=>info.result,result,name:saved?.name??route.name,rideId:saved?.id??null})},icon('here'),'Démarrer la balade'),
      ...warnings(route,bike),
      bike.battery&&batteryCard(route,bike,result),
      route.heights!==false&&profile(route,{emptyAt:result.battery?.emptyAt??null,spot,onSpot(point,at=null){spot=at;map.mark(point);},mode:window.bikeviewSettings.get('line')}),
      roadCard(route),
      weatherCard(),
      fold('stations','Gares proches',stations?.length?make('ul','rows',stations.slice(0,12).map(station=>make('li',null,make('button',{type:'button',class:'row',onclick:()=>map.centre(station)},icon('train'),make('span','text',make('strong',null,station.name),make('small',null,`Au km ${num(station.dist/1000,1)}, à ${km(station.gap)} du trajet`)))))):make('p','note',stations===null?'Recherche des gares…':stations===false?'Les gares n’ont pas pu être lues.':'Aucune gare à moins de 2,5 km du trajet.')),
      fold('rules','Règles pour votre vélo',make('ul','section',rules(bike).map(({text})=>make('li','note',text))),make('p','note',make('a',{href:rules(bike)[0].source,target:'_blank',rel:'noopener noreferrer'},'Source : BPA'))),
      routes.length>1&&make('button',{type:'button',class:'quiet',onclick(){plan.turn=(plan.turn+40)%120;compute();}},icon('loop'),'Chercher d’autres boucles'),
    ].flat(2).filter(Boolean));
    // What arrives from the network does not take the keyboard away from where it was.
    if(held&&!view.contains(document.activeElement)){const same=[...view.querySelectorAll('button,summary,a,[tabindex]')].find(part=>nameOfPart(part)===held);same?.focus({preventScroll:true});}
    $('scroller').scrollTop=scroll;
  }
  const nameOfPart=part=>part.tagName+(part.getAttribute('aria-label')??part.textContent.slice(0,40));
  async function save(){
    if(saved){toast('Cette balade est déjà enregistrée.');return;}
    const route=routes[chosen],entry={id:crypto.randomUUID(),name:route.name,date:Date.now(),route};
    try{await put('rides',entry);saved=entry;routes=[route];chosen=0;render();map.routes(routes,0,{emptyAt:latest.result.battery?.emptyAt??null,move:false});onSaved();toast('Balade enregistrée, lisible hors ligne.');}
    catch{toast('L’appareil refuse d’enregistrer. Libérez de la place ou exportez le GPX.');}
  }
  function exportGpx(){const route=routes[chosen];download(fileName(route.name)+'.gpx','application/gpx+xml',toGpx(route.name,route));toast('Fichier GPX créé.');}

  addEventListener('linechange',()=>{if(routes.length&&latest&&!job)render();});
  addEventListener('profilechange',()=>{if(calm)return;
    // A search under way was made for the bike as it was.
    if(job){stop();map.routes([],0);}
    if(routes.length)show(chosen);else draw();});
  draw();
  return {pick,locate,draw,again(){wishesAgain();if(job)return;if(routes.length&&latest)render();else draw();},busy:()=>routes.length>0||Boolean(job),choose:index=>{if(index!==null&&index!==chosen&&routes[index]){show(index);return true;}return false;},
    wish(distance){stop();if(routes.length)leave();plan.mode='loop';plan.measure='distance';plan.distance=Math.min(120,Math.max(5,Math.round(distance/1000)));remember();draw();},
    openSaved(entry){plan.start=soon();plan.stops=[null,null];map.pins([]);goTo('plan');open([{...entry.route,name:entry.name}],{from:entry});},
    async official(spot,span){try{const list=await officialAt(spot,span);if(list.length)toast(list.slice(0,2).map(({number,title})=>(number?`Route ${number} : `:'')+title).join(' / '));return list.length>0;}catch{return false;}},
    refresh(){const now=new Date();if(plan.start<now&&!routes.length&&!job){plan.start=soon();draw();}}};
}
