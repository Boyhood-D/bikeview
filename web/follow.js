// On the road: where the rider is, the next turn, and what is left.
import {$,make,icon,ask,toast,km,metres,duration} from './dom.js';
import {cat} from './mascot.js';
import {state,put,get,remove,cleanBike,cleanRide} from './store.js';
import {climb,haversine} from './route.js';
import {createTracker} from './track.js';
import {learn} from './energy.js';
import {settle} from './motion.js';
import {say,locale,language} from './lang.js';

const SILENCE=20000;
// Only plain data can be stored.
export function snapshot({route,bike,name,began,tracker,latest}){const {seconds,battery}=latest();return {id:'now',route,bike,name,began,result:{seconds,battery},tracker:tracker.keep()};}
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
    if(!trip)return;trip.saved=Date.now();
    try{await put('trip',snapshot(trip));}catch(error){console.error(error);}
  }
  function listen(){
    if(trip.watch!==undefined)navigator.geolocation.clearWatch(trip.watch);
    trip.watch=navigator.geolocation.watchPosition(moved,({code})=>{if(trip&&code===1)draw('warn','Position bloquée','Autorisez-la dans les réglages du navigateur.');},{enableHighAccuracy:true,maximumAge:2000,timeout:20000});
  }
  function speak(text){
    if(window.bikeviewSettings.get('voice')!=='on'||!window.speechSynthesis)return;
    speechSynthesis.cancel();const words=new SpeechSynthesisUtterance(text);words.lang=language()==='fr'?'fr-FR':locale();speechSynthesis.speak(words);
  }
  // The card is built once: only its words change, so a focused button stays focused.
  function build(){
    const part=(name,value)=>make('div',null,make('dt',null,name),value);
    const ui={mark:make('div','sign'),big:make('strong'),text:make('span'),left:make('dd'),climb:make('dd'),time:make('dd'),then:make('ol','ahead'),note:make('p','note'),live:make('p',{class:'sr','aria-live':'assertive'}),
      view:make('button',{type:'button',class:'quiet',onclick(){if(trip.centred){trip.centred=false;map.fit(trip.route.points);}else near();look();}})};
    ui.note.textContent=say(window.bikeviewSettings.get('awake')==='on'?'Gardez les yeux sur la route. Les panneaux passent avant l’app.':'Téléphone en poche : votre place est retrouvée à chaque coup d’œil. Arrêtez-vous pour regarder.');
    box.replaceChildren(make('div','turn',ui.mark,make('div',null,ui.big,ui.text)),make('dl','facts',part('Reste',ui.left),part('Montée',ui.climb),part('Encore',ui.time)),ui.then,ui.note,ui.live,
      make('div','pair',ui.view,make('button',{type:'button',class:'main-action',onclick:stop},'Terminer')));
    return ui;
  }
  const near=()=>{trip.centred=true;if(trip.last)map.centre(trip.last,15.5);};
  const look=()=>trip.ui.view.replaceChildren(icon(trip.centred?'way':'here'),say(trip.centred?'Tout voir':'Ma position'));
  // The phone may close a page left in a pocket: the ride comes back where it was.
  async function resume(){
    let kept=null;try{kept=await get('trip','now');}catch{}
    const ride=kept&&cleanRide({...kept,id:'now'});
    if(!ride||!Number.isFinite(kept.result?.seconds)||Date.now()-kept.began>864e5){try{localStorage.removeItem('bikeview-riding');}catch{}if(kept)remove('trip','now').catch(()=>{});return false;}
    const [a,b]=[ride.route.points[0],ride.route.points.at(-1)];
    map.routes([ride.route],0);map.pins(haversine(a,b)<300?[{...a,kind:'start',label:'A',name:'Départ'}]:[{...a,kind:'start',label:'A',name:'Départ'},{...b,kind:'end',label:'B',name:'Arrivée'}]);start({route:ride.route,bike:cleanBike(kept.bike),latest:()=>kept.result,name:ride.name,began:kept.began,kept:kept.tracker});if(trip)trip.resumed=true;
    return Boolean(trip);
  }
  function start({route,bike,latest,name,began=Date.now(),kept=null}){
    if(!navigator.geolocation){toast('Votre appareil ne donne pas sa position.');return;}
    trip={route,bike,latest,name,began,tracker:createTracker(route,{speed:Math.max(2,Math.min(12,route.distance/latest().seconds)),kept}),centred:true,said:new Set(),last:null,heard:Date.now(),lock:null,mark:null,state:null};
    try{localStorage.setItem('bikeview-riding','1');}catch{}
    app.classList.add('following');box.hidden=false;settle(box,[{transform:'translateY(60px)',opacity:0},{transform:'none',opacity:1}],420);trip.ui=build();
    draw('here','Un instant','Recherche de votre position…');facts();
    look();listen();hold();
    trip.clock=setInterval(()=>{if(trip&&Date.now()-trip.heard>SILENCE&&trip.last)draw('warn','Position en attente','Pas de signal GPS récent. Fiez-vous à la carte et aux panneaux.',{away:true});},2000);
    awake();map.pad({left:40,right:84,top:60,bottom:box.offsetHeight+40});
  }
  const soon=text=>(text=say(text)).charAt(0).toLowerCase()+text.slice(1);
  function moved({coords,timestamp}){
    if(!trip)return;
    const found=trip.tracker.update({lon:coords.longitude,lat:coords.latitude,accuracy:coords.accuracy,time:timestamp}),{state:now,turn,far}=found;
    // A vague position never brings an old instruction back to life.
    if(now==='weak'){if(!trip.last)draw('here','Un instant','Signal GPS faible. Cherchez un endroit dégagé.');return;}
    if(Date.now()-trip.saved>30000)hold();
    trip.heard=Date.now();trip.last={lon:coords.longitude,lat:coords.latitude,heading:coords.speed>1?coords.heading:null};
    map.me(trip.last);if(trip.centred||trip.woke){const woke=trip.woke;trip.woke=false;woke?near():map.centre(trip.last,15.5);look();}
    const changed=now!==trip.state;trip.state=now;
    if(now==='wait')return;
    if(now==='start'){draw('flag',say('Départ à {0}',km(found.gap)),'Rejoignez le tracé pour commencer.');return;}
    if(now==='away'){if(changed)warn('Vous n’êtes plus sur l’itinéraire.');draw('warn',say('À {0} du tracé',metres(found.gap)),'Rejoignez la ligne sur la carte.',{away:true});return;}
    facts();
    if(now==='reverse'){if(changed)warn('Vous roulez dans le mauvais sens.');draw('turn','Mauvais sens','Faites demi-tour dès que c’est sûr.',{away:true});return;}
    if(now==='end'){if(changed){tell('Vous êtes à l’arrivée.');}draw('cat','Vous y êtes !','Terminez la balade pour l’ajouter à votre journal.');return;}
    if(!turn){draw('straight',km(found.end-found.dist),'Suivez le tracé jusqu’à l’arrivée');return;}
    if(far>2000){draw('straight',km(far),'Suivez la route');return;}
    const round=Math.round(far/10)*10;
    if(far<130&&!trip.said.has(turn.dist)){trip.said.add(turn.dist);navigator.vibrate?.(150);tell(`${say(round<20?'Maintenant':`Dans ${round} mètres`)}, ${soon(turn.text)}${found.then?`, ${say('puis {0}',soon(found.then.text))}`:''}`);}
    draw(turn.icon,round<20?'Maintenant':far<1000?metres(round):km(far),say(turn.text)+(found.then?`, ${say('puis {0}',soon(found.then.text))}`:''));
  }
  function tell(text){text=say(text);trip.ui.live.textContent=text;speak(text);}
  function warn(text){navigator.vibrate?.([200,100,200]);tell(text);}
  function draw(mark,big,text,{away=false}={}){
    const {ui}=trip,set=(element,value)=>{if(element.textContent!==value)element.textContent=value;};
    box.classList.toggle('away',away);set(ui.big,say(big).replace(' !','\u00a0!'));set(ui.text,say(text));
    if(mark!==trip.mark){trip.mark=mark;ui.mark.replaceChildren(mark==='cat'?cat({small:true}):icon(mark));}
  }
  function facts(){
    const {route,ui}=trip,at=trip.tracker.dist??0,end=route.points.at(-1).dist,rest=route.points.filter(({dist})=>dist>=at);
    ui.left.textContent=km(end-at);ui.climb.textContent=route.heights===false?say('Inconnue'):metres(rest.length>1?climb(rest).ascent:0);ui.time.textContent=duration(trip.latest().seconds*(end-at)/end);
    // Two more turns to remember before the phone goes back in the pocket.
    const coming=trip.tracker.next(3).slice(1);ui.then.hidden=!coming.length;
    ui.then.replaceChildren(...coming.map(({dist,icon:mark,text})=>make('li',null,icon(mark),make('b',null,km(dist-at)),make('span',null,text))));
  }
  async function stop(){
    if(!trip)return;
    const {ridden}=trip.tracker;
    if(!await ask('Terminer la balade ?',ridden>300?say('Vous avez roulé {0}. La sortie sera ajoutée à votre journal.',km(ridden)):'Trop courte pour le journal : elle ne sera pas enregistrée.','Terminer')||!trip)return;
    const done=trip,{tracker}=done;trip=null;try{localStorage.removeItem('bikeview-riding');}catch{}remove('trip','now').catch(()=>{});navigator.geolocation.clearWatch(done.watch);clearInterval(done.clock);done.lock?.release().catch(()=>{});window.speechSynthesis?.cancel();
    app.classList.remove('following');box.hidden=true;map.me(null);if(done.resumed){map.routes([],0);map.pins([]);}sheet.set('half');
    if(tracker.ridden>300){
      const passed=done.route.points.filter(({dist})=>dist>=tracker.from&&dist<=(tracker.dist??0));
      const entry={id:crypto.randomUUID(),name:done.name,date:done.began,distance:tracker.ridden,ascent:passed.length>1?climb(passed).ascent:0,seconds:Math.round((Date.now()-done.began)/1000),bikeId:done.bike.id,used:null};
      await keep(entry,()=>{
        // Only a whole ride says something about the battery: half of one may have missed the climb.
        if(done.bike.battery&&tracker.complete&&tracker.ridden<done.route.distance*1.15&&done.route.heights!==false)askBattery(done,entry);else toast('Sortie ajoutée à votre journal.');
      });
    }
    onEnd();
  }
  async function keep(entry,then){
    try{await put('log',entry);}catch{toast('La sortie n’a pas pu être enregistrée.',{label:'Réessayer',run:()=>keep(entry,then)});return;}
    then();onEnd();
  }
  // What the battery really used makes the next estimates closer.
  function askBattery(done,entry){
    const dialog=$('notice'),output=make('output',null,'30 %'),range=make('input',{type:'range',min:1,max:100,value:30,'aria-label':'Batterie utilisée',oninput(){output.textContent=this.value+' %';}});
    dialog.oncancel=null;
    dialog.replaceChildren(cat(),make('h2',{id:'notice-title'},'Bravo ! Combien de batterie utilisée ?'),make('p',null,'Comparez l’affichage du vélo au départ et à l’arrivée. Les prochaines estimations seront plus justes.'),make('div','wanted',make('span',null,'Utilisée'),output),range,
      make('div','pair',make('button',{type:'button',class:'quiet',onclick:()=>dialog.close()},'Passer'),make('button',{type:'button',class:'main-action',async onclick(){
        dialog.close();entry.used=Number(range.value);
        const bike=state.bikes.find(({id})=>id===done.bike.id);let kept=true;
        if(bike?.battery){bike.factor=learn(done.bike.factor,done.latest().battery.likely,entry.used,bike);kept=state.save();}
        await keep(entry,()=>toast(kept?'Merci, l’estimation est ajustée.':'L’appareil refuse d’enregistrer l’ajustement.'));
      }},'Enregistrer')));
    dialog.showModal();
  }
  return {start,resume,free(){if(trip&&trip.centred){trip.centred=false;look();}},get route(){return trip?.route??null;},get on(){return Boolean(trip);}};
}
