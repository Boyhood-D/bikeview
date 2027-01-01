// On the road: where the rider is, the next turn, and what is left.
import {$,make,icon,ask,buzz,deeds,toast,km,metres,duration} from './dom.js';
import {place,find,remember} from './place.js';
import {emergency} from './help.js';
import {analyse} from './plan.js';
import {planRoute} from './services.js';
import {legend} from './legend.js';
import {cat} from './mascot.js';
import {state,read,put,get,remove,finish,holdTrip,cleanBike,cleanRide} from './store.js';
import {climb,haversine,pointAt} from './route.js';
import {createTracker,cleanKept} from './track.js';
import {learn} from './energy.js';
import {settle,burst} from './motion.js';
import {say,locale,language} from './lang.js';

const SILENCE=20000;
// Only plain data can be stored.
export function snapshot({session,route,bike,name,began,tracker,latest,before=null}){const {seconds,battery}=latest();return {id:'now',session,route,bike,name,began,result:{seconds,battery},tracker:tracker.keep(),before};}
// What was ridden on a first line is not lost when another one replaces it.
export const cleanBefore=before=>before&&[before.ridden,before.ascent,before.home?.lon,before.home?.lat].every(Number.isFinite)&&before.ridden>=0&&before.ascent>=0?{ridden:Math.min(before.ridden,2e6),ascent:Math.min(before.ascent,5e4),home:{lon:before.home.lon,lat:before.home.lat}}:null;
// The places that keep a new line on the road of the old one: a few, well ahead of the rider.
export function restOf(route,dist){
  const end=route.points.at(-1).dist,rest=end-dist,count=Math.min(6,Math.floor(rest/3000));
  return [...Array.from({length:count},(_,i)=>pointAt(route.points,dist+rest*(i+1)/(count+1))),route.points.at(-1)].map(({lon,lat})=>({lon,lat}));
}
export function createFollow({map,sheet,onEnd}){
  const box=$('follow'),app=document.querySelector('.app');let trip=null;
  async function awake(){if(!trip||document.hidden||window.bikeviewSettings.get('awake')!=='on')return;const mine=trip;try{const lock=await navigator.wakeLock?.request('screen');if(trip===mine)mine.lock=lock;else lock?.release();}catch{}}
  // Into the pocket: keep everything. Out of it: ask for a fresh position at once.
  document.addEventListener('visibilitychange',()=>{
    if(!trip)return;
    if(document.hidden){hold();return;}
    awake();trip.woke=true;trip.heard=Date.now();listen();if(trip.last&&trip.state!=='end')draw('here','Un instant','Je retrouve votre place…');
  });
  addEventListener('pagehide',()=>hold());
  async function hold(){
    const mine=trip;if(!mine)return true;mine.saved=Date.now();
    try{await holdTrip(snapshot(mine));mine.unsaved=false;return true;}
    catch(error){
      console.error(error);
      // Said once, so that the rider knows before the phone closes the page.
      if(trip===mine&&!document.hidden&&!mine.unsaved){mine.unsaved=true;toast('L’appareil refuse de garder la balade en cours.',{label:'Réessayer',run(){mine.unsaved=false;hold();}});}
      return false;
    }
  }
  function listen(){
    if(trip.watch!==undefined)navigator.geolocation.clearWatch(trip.watch);
    trip.watch=navigator.geolocation.watchPosition(moved,({code})=>{if(!trip)return;if(code===1)draw('warn','Position bloquée','Autorisez-la dans les réglages du navigateur.',{away:true});else if(!trip.last)draw('warn','Position introuvable','Cherchez un endroit dégagé. La recherche continue.',{away:true});},{enableHighAccuracy:true,maximumAge:2000,timeout:20000});
  }
  function speak(text){
    if(window.bikeviewSettings.get('voice')!=='on'||!window.speechSynthesis)return;
    speechSynthesis.cancel();const words=new SpeechSynthesisUtterance(text);words.lang=language()==='fr'?'fr-FR':locale();speechSynthesis.speak(words);
  }
  // The card is built once: only its words change, so a focused button stays focused.
  function build(){
    const part=(name,value)=>make('div',null,make('dt',null,name),value);
    const ui={mark:make('div','sign'),big:make('strong'),text:make('span'),left:make('dd'),climb:make('dd'),time:make('dd'),then:make('ol','ahead'),note:make('p','note'),live:make('p',{class:'sr','aria-live':'assertive'}),
      tools:deeds(['way','Tout voir',()=>{if(trip.centred){trip.centred=false;map.fit(trip.route.points);}else near();look();}],['loop','Recalculer',()=>again(false)],['home','Rentrer',()=>again(true)],['sos','Urgence',emergency])};
    ui.view=ui.tools.children[0];
    ui.note.textContent=say(window.bikeviewSettings.get('awake')==='on'?'Gardez les yeux sur la route. Les panneaux passent avant l’app.':'Écran éteint, le guidage se met en pause. Votre position est retrouvée dès que vous regardez.');
    box.replaceChildren(make('div','turn',ui.mark,make('div',null,ui.big,ui.text)),make('dl','facts',part('Reste',ui.left),part('Montée',ui.climb),part('Encore',ui.time)),ui.then,ui.note,ui.live,ui.tools,make('button',{type:'button',class:'main-action',onclick:stop},'Terminer la balade'));
    return ui;
  }
  const near=()=>{trip.centred=true;if(trip.last)map.centre(trip.last,15.5);};
  const look=()=>{const {ui,centred}=trip;if(ui.centred===centred)return;ui.centred=centred;ui.view.replaceChildren(icon(centred?'way':'here'),make('span',null,centred?'Tout voir':'Me suivre'));};
  // The card stands under the map on a phone held upright, beside it otherwise.
  const fit=()=>{if(trip)map.pad(sheet.stop()==='side'?{left:box.offsetLeft+box.offsetWidth+16,right:84,top:60,bottom:40}:{left:40,right:84,top:60,bottom:box.offsetHeight+40});};
  if(globalThis.ResizeObserver)new ResizeObserver(fit).observe(box);addEventListener('resize',fit);
  // A new line from where the rider is: to the end by the same places, or straight back to the start.
  async function again(back){
    const now=trip;if(!now||now.busy)return;
    if(!now.last){toast('Attendez que votre position soit trouvée.');return;}
    if(!navigator.onLine){toast('Pas de connexion. Suivez le tracé ou les panneaux.');return;}
    const {route,tracker}=now,home=now.before?.home??route.points[0];
    if(!await ask(back?'Rentrer au départ ?':'Recalculer le trajet ?',back?'L’app cherche un chemin direct depuis votre position jusqu’au point de départ.':'L’app cherche un nouveau chemin depuis votre position jusqu’à l’arrivée.',back?'Rentrer':'Recalculer')||trip!==now)return;
    now.busy=true;now.trail=null;const ways=[...now.ui.tools.children].slice(1,3);for(const button of ways)button.disabled=true;toast('Recherche d’un chemin…');
    try{
      // Just out of the pocket, the last known place may be kilometres behind.
      const spot=Date.now()-place.last?.time<15000?place.last:await find({fresh:true});if(trip!==now)return;
      const taste={quiet:'calm',ground:'any',...read('plan',{})},here={lon:spot.lon,lat:spot.lat};
      // What is ridden while the service answers belongs to the new line.
      const passed=passedOf(now),sofar=tracker.ridden;now.trail=[];
      const fresh=await planRoute([here,...back?[{lon:home.lon,lat:home.lat}]:restOf(route,tracker.dist??0)],now.bike,taste,{signal:AbortSignal.timeout(40000)});
      if(trip!==now)return;
      const result=analyse(fresh,now.bike,state.rider,null,new Date());
      now.before={ridden:(now.before?.ridden??0)+sofar,ascent:(now.before?.ascent??0)+(passed.length>1?climb(passed).ascent:0),home:{lon:home.lon,lat:home.lat}};
      now.route=fresh;now.latest=()=>result;now.said=new Set();now.state=null;now.resumed=true;
      now.tracker=createTracker(fresh,{speed:Math.max(2,Math.min(12,fresh.distance/result.seconds))});
      // The new line starts where the rider is, also when the phone goes back in the pocket at once.
      now.tracker.update(spot);for(const fix of now.trail)if(fix.time>spot.time)now.tracker.update(fix);
      map.routes([fresh],0,{move:false});map.pins([{...fresh.points[0],kind:'start',label:'A',name:'Nouveau départ'},{...fresh.points.at(-1),kind:'end',label:'B',name:'Arrivée'}]);legend(fresh);
      facts();draw('straight','Nouveau trajet',say('{0} jusqu’à l’arrivée.',km(fresh.distance)));near();look();fit();hold();
    }catch(error){if(trip===now)toast(error.code>0&&error.code<4?'Position introuvable. Réessayez dehors.':error.name==='TimeoutError'||error.name==='AbortError'?'Le service ne répond pas. Réessayez.':error.message);}
    finally{now.busy=false;now.trail=null;for(const button of ways)button.disabled=false;}
  }
  // A stretch of the line, cut where the rider is and not at the next drawn point.
  const part=(points,from,to)=>to>from?[pointAt(points,from),...points.filter(({dist})=>dist>from&&dist<to),pointAt(points,to)]:[];
  const passedOf=({route,tracker})=>part(route.points,tracker.from,tracker.dist??0);
  // The phone may close a page left in a pocket: the ride comes back where it was.
  async function resume(){
    let kept=null;try{kept=await get('trip','now');}catch{toast('L’appareil refuse de lire la balade en cours.',{label:'Réessayer',run:()=>location.reload()});return false;}
    const ride=kept&&cleanRide({...kept,id:'now'});
    const age=Date.now()-kept?.began;
    if(!ride||!(kept.result?.seconds>0&&kept.result.seconds<1e7)||!(age>-6e4&&age<864e5)){try{localStorage.removeItem('bikeview-riding');}catch{}if(kept)remove('trip','now').catch(()=>{});return false;}
    const [a,b]=[ride.route.points[0],ride.route.points.at(-1)];
    map.routes([ride.route],0);map.pins(haversine(a,b)<300?[{...a,kind:'start',label:'A',name:'Départ'}]:[{...a,kind:'start',label:'A',name:'Départ'},{...b,kind:'end',label:'B',name:'Arrivée'}]);start({session:/^[\w-]{1,79}$/.test(kept.session)?kept.session:undefined,route:ride.route,bike:cleanBike(kept.bike),latest:()=>kept.result,name:ride.name,began:kept.began,kept:cleanKept(kept.tracker,ride.route.points.at(-1).dist),before:cleanBefore(kept.before)});if(trip)trip.resumed=true;
    return Boolean(trip);
  }
  function start({session=crypto.randomUUID(),route,bike,latest,name,began=Date.now(),kept=null,before=null}){
    if(!navigator.geolocation){toast('Votre appareil ne donne pas sa position.');return false;}
    trip={session,route,bike,latest,name,began,before,tracker:createTracker(route,{speed:Math.max(2,Math.min(12,route.distance/latest().seconds)),kept}),centred:true,said:new Set(),last:null,heard:Date.now(),lock:null,mark:null,state:null};
    try{localStorage.setItem('bikeview-riding','1');}catch{}
    app.classList.add('following');box.hidden=false;settle(box,[{transform:'translateY(60px)',opacity:0},{transform:'none',opacity:1}],420);trip.ui=build();
    draw('here','Un instant','Recherche de votre position…');facts();
    look();listen();hold();
    trip.clock=setInterval(()=>{if(trip&&Date.now()-trip.heard>SILENCE&&trip.last)draw('warn','Position en attente','Pas de signal GPS récent. Fiez-vous à la carte et aux panneaux.',{away:true});},2000);
    awake();fit();return true;
  }
  const soon=text=>(text=say(text)).charAt(0).toLowerCase()+text.slice(1);
  function moved({coords,timestamp}){
    if(!trip)return;
    const fix={lon:coords.longitude,lat:coords.latitude,accuracy:coords.accuracy,time:timestamp};trip.trail?.push(fix);
    const found=trip.tracker.update(fix),{state:now,turn,far}=found;
    // A vague position never brings an old instruction back to life.
    if(now==='weak'){if(!trip.last)draw('here','Un instant','Signal GPS faible. Cherchez un endroit dégagé.');else if(Date.now()-trip.heard>8000)draw('warn','Position incertaine','Fiez-vous à la carte et aux panneaux.',{away:true});return;}
    if(Date.now()-trip.saved>30000)hold();
    remember({lon:coords.longitude,lat:coords.latitude,accuracy:coords.accuracy,time:timestamp});
    trip.heard=Date.now();trip.last={lon:coords.longitude,lat:coords.latitude,heading:coords.speed>1?coords.heading:null};
    map.me(trip.last);if(trip.centred||trip.woke){const woke=trip.woke;trip.woke=false;woke?near():map.centre(trip.last,15.5);look();}
    const changed=now!==trip.state;trip.state=now;
    if(now==='wait')return;
    if(now==='start'){draw('flag',say('Départ à {0}',found.gap<1000?metres(found.gap):km(found.gap)),'Rejoignez le tracé pour commencer.');return;}
    if(now==='away'){if(changed)warn('Vous n’êtes plus sur l’itinéraire.');draw('warn',say('À {0} du tracé',metres(found.gap)),'Rejoignez la ligne sur la carte.',{away:true});return;}
    facts();
    if(now==='reverse'){if(changed)warn('Vous roulez dans le mauvais sens.');draw('turn','Mauvais sens','Faites demi-tour dès que c’est sûr.',{away:true});return;}
    if(now==='end'){if(changed){tell('Vous êtes à l’arrivée.');}draw('cat','Vous y êtes !','Terminez la balade pour l’ajouter à votre journal.');return;}
    if(!turn){draw('straight',km(found.end-found.dist),'Suivez le tracé jusqu’à l’arrivée');return;}
    if(far>2000){draw('straight',km(far),'Suivez la route');return;}
    const round=Math.round(far/10)*10;
    if(far<130&&!trip.said.has(turn.dist)){trip.said.add(turn.dist);buzz(150);tell(`${say(round<20?'Maintenant':`Dans ${round} mètres`)}, ${soon(turn.text)}${found.then?`, ${say('puis {0}',soon(found.then.text))}`:''}`);}
    draw(turn.icon,round<20?'Maintenant':far<1000?metres(round):km(far),say(turn.text)+(found.then?`, ${say('puis {0}',soon(found.then.text))}`:''));
  }
  function tell(text){text=say(text);trip.ui.live.textContent=text;speak(text);}
  function warn(text){buzz([200,100,200]);tell(text);}
  function draw(mark,big,text,{away=false}={}){
    const {ui}=trip;
    // Without a sure place, the turns to come would be a guess.
    if(away||['here','flag','cat'].includes(mark))ui.then.hidden=true;
    const set=(element,value)=>{if(element.textContent!==value)element.textContent=value;};
    box.classList.toggle('away',away);set(ui.big,say(big).replace(' !','\u00a0!'));set(ui.text,say(text));
    // A trouble is read aloud once, when it starts.
    if(mark==='warn'&&mark!==trip.mark)ui.live.textContent=`${say(big)}. ${say(text)}`;
    if(mark!==trip.mark){trip.mark=mark;ui.mark.replaceChildren(mark==='cat'?cat({small:true}):icon(mark));}
  }
  function facts(){
    const {route,ui}=trip,at=trip.tracker.dist??0,end=route.points.at(-1).dist,rest=part(route.points,at,end),{seconds,timeAt}=trip.latest();
    ui.left.textContent=km(end-at);ui.climb.textContent=route.heights===false?say('Inconnue'):metres(rest.length>1?climb(rest).ascent:0);ui.time.textContent=duration(timeAt?Math.max(0,seconds-timeAt(at)):seconds*(end-at)/end);
    // Two more turns to remember before the phone goes back in the pocket.
    const coming=trip.tracker.next(3).slice(1);ui.then.hidden=!coming.length;
    ui.then.replaceChildren(...coming.map(({dist,icon:mark,text})=>make('li',null,icon(mark),make('b',null,dist-at<1000?metres(Math.round((dist-at)/10)*10):km(dist-at)),make('span',null,text))));
  }
  async function stop(){
    if(!trip)return;
    const ridden=trip.tracker.ridden+(trip.before?.ridden??0);
    if(!await ask('Terminer la balade ?',ridden>300?say('Vous avez roulé {0}. La sortie sera ajoutée à votre journal.',km(ridden)):'Trop courte pour le journal : elle ne sera pas enregistrée.','Terminer')||!trip)return;
    const done=trip,{tracker,before}=done,whole=tracker.ridden+(before?.ridden??0);trip=null;try{localStorage.removeItem('bikeview-riding');}catch{}if(whole<=300)remove('trip','now').catch(()=>{});navigator.geolocation.clearWatch(done.watch);clearInterval(done.clock);done.lock?.release().catch(()=>{});window.speechSynthesis?.cancel();
    app.classList.remove('following');box.hidden=true;map.me(place.last);if(done.resumed){map.routes([],0);map.pins([]);}sheet.set('half');
    if(whole>300){
      const passed=passedOf(done);
      const entry={id:done.session,name:done.name,date:done.began,distance:whole,ascent:done.route.heights===false?null:(before?.ascent??0)+(passed.length>1?climb(passed).ascent:0),seconds:Math.round((Date.now()-done.began)/1000),bikeId:done.bike.id,used:null};
      await keep(entry,()=>{
        // Only a whole ride says something about the battery: half of one may have missed the climb.
        if(done.bike.battery&&!before&&tracker.complete&&tracker.ridden<done.route.distance*1.15&&done.route.heights!==false&&done.latest().battery?.likely>0)askBattery(done,entry);else toast('Sortie ajoutée à votre journal.');
      });
    }
    onEnd();
  }
  async function keep(entry,then){
    // Written in the log and removed from the rides under way together: closed in between, nothing is lost or doubled.
    try{await finish(entry);}catch{toast('La sortie n’a pas pu être enregistrée.',{label:'Réessayer',run:()=>keep(entry,then)});return;}
    then();
  }
  // What the battery really used makes the next estimates closer.
  function askBattery(done,entry){
    const dialog=$('notice'),output=make('output',null,'30 %'),range=make('input',{type:'range',min:1,max:100,value:30,'aria-label':'Batterie utilisée',oninput(){output.textContent=this.value+' %';}});
    dialog.oncancel=null;
    dialog.replaceChildren(cat(),make('h2',{id:'notice-title'},'Bravo ! Combien de batterie utilisée ?'),make('p',null,'Comparez l’affichage du vélo au départ et à l’arrivée. Les prochaines estimations seront plus justes.'),make('div','wanted',make('span',null,'Utilisée'),output),range,
      make('div','pair',make('button',{type:'button',class:'quiet',onclick:()=>dialog.close()},'Passer'),make('button',{type:'button',class:'main-action',async onclick(){
        dialog.close();entry.used=Number(range.value);
        const bike=state.bikes.find(({id})=>id===done.bike.id);let kept=true,changed=false;
        if(bike?.battery){const next=learn(done.bike.factor,done.latest().battery.likely,entry.used,bike);changed=next!==bike.factor;bike.factor=next;kept=!changed||state.save();}
        const keepUsed=()=>put('log',entry).then(()=>toast(!kept?'L’appareil refuse d’enregistrer l’ajustement.':changed?'Merci, l’estimation est ajustée.':'Batterie notée. L’estimation ne change pas.'),()=>toast('La sortie n’a pas pu être enregistrée.',{label:'Réessayer',run:keepUsed}));
        await keepUsed();
      }},'Enregistrer')));
    dialog.showModal();burst(dialog);
  }
  return {start,stop,resume,hold,centre(){if(trip){near();look();}},free(){if(trip&&trip.centred){trip.centred=false;look();}},get route(){return trip?.route??null;},get on(){return Boolean(trip);}};
}
