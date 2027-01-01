// The first visit: one question at a time about the bike, a short tour, and the rules of the road.
// Every question can be left out, and all of it at once. Only the safety page is always shown.
import {$,make,fill,icon,iconButton,segments,num,toast} from './dom.js';
import {state,read,write,cleanBike,cleanRider} from './store.js';
import {BATTERIES,drivesBySystem,modesOf,modeName,modeText} from './systems.js';
import {reach} from './energy.js';
import {bicycle} from './art.js';
import {cat} from './mascot.js';
import {settle,calm,file,depart,unasked} from './motion.js';
import {say} from './lang.js';
import {place,find} from './place.js';
import {unblock} from './help.js';
import {openAccount} from './account.js';
import {cloud} from './cloud.js';

export const WEIGHTS={muscle:13,e25:24,e45:28};
const NAMES={muscle:'Mon vélo',e25:'Mon vélo électrique',e45:'Mon vélo 45'};
const electric=bike=>bike.kind!=='muscle',bosch=bike=>electric(bike)&&bike.system==='bosch';
// The makers write these names on the battery: the ones that fit the system of the motor come first.
const SYSTEM=[['smart','App eBike Flow','Système intelligent, vélos depuis 2022'],['system2','App eBike Connect, ou un écran Purion, Intuvia, Kiox, Nyon','Système 2, vélos de 2014 à aujourd’hui'],['classic','Très ancien','Classic Line, avant 2014'],['all','Je ne sais pas','Voir tous les moteurs']];

const QUESTIONS=[
  {id:'kind',title:'Quel vélo avez-vous ?',text:'L’itinéraire, le temps et la batterie en dépendent.',pick:[['e25','Électrique 25 km/h','Le plus courant, sans plaque','bolt'],['e45','Électrique 45 km/h','Avec une plaque jaune','fast'],['muscle','Sans moteur','Seulement vos jambes','bike']],
    save:(bike,kind)=>({...bike,kind,name:NAMES[kind],weight:WEIGHTS[kind]})},
  {id:'type',title:'Quel genre de vélo ?',text:'Les pneus et la position changent la vitesse et les chemins possibles.',pick:[['trekking','Trekking','Polyvalent, pour tout faire'],['city','Ville','Position droite, pneus lisses'],['mtb','VTT','Gros pneus, pour les sentiers'],['gravel','Gravel','Route et chemins'],['road','Route','Léger, pneus fins'],['cargo','Cargo','Pour des enfants ou des charges']],
    save:(bike,type)=>({...bike,type})},
  {id:'system',when:electric,title:'Un moteur Bosch ?',text:'Le nom est écrit sur le moteur, près des pédales.',pick:[['bosch','Oui, Bosch','Le calcul suit votre moteur exact'],['other','Non, une autre marque','Calcul avec un moteur moyen']],
    save:(bike,system)=>({...bike,system,drive:null,mode:'tour'})},
  {id:'family',when:bosch,title:'Quelle app va avec ?',text:'C’est le plus simple pour trouver la génération du moteur.',pick:SYSTEM,note:(more,family)=>({...more,family})},
  {id:'drive',when:bosch,title:'Quel moteur exactement ?',text:'Le code BDU est sur l’étiquette, sous le moteur.',
    pick:(bike,more)=>[['unknown','Je ne sais pas','Calcul avec un moteur moyen'],...drivesBySystem(bike.kind).filter(({drives})=>drives.some(([,{system}])=>system&&(!more.family||more.family==='all'||system===more.family))).flatMap(({drives})=>drives.map(([id,{name,detail,torque}])=>[id,name,`${detail.replace(/\s*·\s*/g,', ')}${torque&&!detail.includes('Nm')?`, ${torque} Nm`:''}`]))],
    save:(bike,drive)=>({...bike,drive})},
  {id:'battery',when:electric,title:'Quelle batterie ?',text:'La capacité en Wh est écrite dessus.',
    pick:bike=>(bosch(bike)?BATTERIES.filter(([name])=>!/^PowerPack \d+$/.test(name)).map(([name,wh])=>[name,name,`${wh} Wh`]):[300,400,500,625,750,900].map(wh=>[String(wh),`${wh} Wh`,wh===500?'La taille la plus courante':`Environ ${num(wh/36,1)} Ah en 36 V`])),
    save:(bike,name)=>{const [model,wh]=BATTERIES.find(([one])=>one===name)??[null,Number(name)];return {...bike,battery:{...bike.battery,model,wh}};}},
  {id:'health',when:electric,title:'Dans quel état est-elle ?',text:'Une batterie perd de sa capacité avec les années et les recharges.',pick:[['1','Neuve ou presque','Moins de deux ans'],['0.9','Encore bonne','Deux à quatre ans'],['0.8','Fatiguée','Plus de quatre ans'],['0.7','Très fatiguée','Elle tient nettement moins qu’avant']],
    save:(bike,health)=>({...bike,battery:{...bike.battery,health:Number(health)}})},
  {id:'mode',when:electric,title:'Quelle assistance d’habitude ?',text:'Vous pourrez comparer les autres pour chaque balade.',pick:bike=>Object.keys(modesOf(bike)).map(mode=>[mode,modeName(mode),modeText(mode)]),
    save:(bike,mode)=>({...bike,mode})},
  {id:'weight',title:'Combien pèse le vélo ?',text:'Avec la batterie. Dans le doute, gardez cette valeur : elle est courante.',amount:{min:5,max:60,step:1,unit:'kg',get:({bike})=>bike.weight,set:(draft,value)=>{draft.bike={...draft.bike,weight:value};}}},
  {id:'level',rider:true,title:'Comment roulez-vous ?',text:'La difficulté et le temps sont calculés pour vous.',pick:[['1','Découverte','De temps en temps, à mon rythme'],['2','Régulier','Une à deux heures sans souci'],['3','Sportif','Les montées ne me font pas peur'],['4','Confirmé','Longues distances et cols']],
    rides:(rider,level)=>({...rider,level:Number(level)}),note:(more,level)=>({...more,level})},
  {id:'rider',rider:true,title:'Et vous, habillé ?',text:'Le poids compte surtout dans les montées.',amount:{min:35,max:150,step:1,unit:'kg',get:({rider})=>rider.weight,set:(draft,value)=>{draft.rider={...draft.rider,weight:value};}}},
  {id:'roads',rider:true,title:'Quelles routes aimez-vous ?',text:'C’est un souhait, modifiable à chaque balade.',roads:true},
];

const sample=(className,...children)=>make('div','sample '+className,children);
const TOUR=[
  {title:'Une balade pour vous',text:'Une boucle depuis chez vous ou un trajet de A à B, loin des voitures si vous voulez. BikeView calcule le temps, la montée et la difficulté.',art:()=>sample('roads',bicycle(),make('i','lane'))},
  {title:'Les couleurs du trajet',text:'Au choix, la pente ou le revêtement. Un trait plein est goudronné, un trait coupé ne l’est pas.',art:()=>sample('tones',make('div',null,...['s0','s1','s2','s3'].map(tone=>make('i','tone-'+tone))),make('div',null,...['paved','gravel','rough'].map(tone=>make('i','tone-'+tone))))},
  {title:'La batterie et la météo',text:'Le vent, le froid et la pluie sont lus à l’heure où vous passerez. Vous savez avant de partir si la batterie suffit, et quoi mettre.',art:()=>sample('power',make('div','gauge ok',make('i'),make('i')),make('p',null,icon('wind'),icon('sun'),icon('battery')))},
  {title:'Le téléphone en poche',text:'Lancez la balade, rangez le téléphone. À chaque coup d’œil, votre place et le prochain virage sont retrouvés.',art:()=>sample('pocket',cat())},
];

export function createWelcome({onDone}){
  const box=$('welcome');let draft=null,list=[],at=0,mode='first',chosen=null;
  const steps=()=>list.filter(step=>step.part==='place'?step.wanted:step.part==='keep'?!cloud.account||step.kept:step.part!=='ask'||!step.question.when||step.question.when(draft.bike));
  box.addEventListener('cancel',event=>{event.preventDefault();if(mode!=='first')box.close();else if(at>0)go(-1);});

  function start(next='first'){
    mode=next;at=0;chosen=null;
    draft={bike:cleanBike({kind:'e25',name:NAMES.e25}),rider:{...state.rider},more:{},asked:{},roads:{quiet:'calm',ground:'any',...read('plan',{})}};
    const ask=QUESTIONS.filter(({rider})=>mode==='first'||!rider).map(question=>({part:'ask',question})),tour=TOUR.map(page=>({part:'tour',page}));
    list=mode==='bike'?ask:mode==='tour'?tour:[{part:'hello'},{part:'place',wanted:true},...ask,...tour,{part:'keep'},{part:'rules'}];
    // The bike is known already, only the rules were not read: nothing to ask again.
    if(mode==='rules')list=[{part:'rules'}];
    show(0);if(!box.open)box.showModal();
  }
  function keepBike(){
    // Gone back to an answer: the same bike is put right.
    const bike=cleanBike({...draft.bike,id:draft.kept}),at=state.bikes.findIndex(({id})=>id===bike.id);
    if(at<0)state.bikes.push(bike);else state.bikes[at]=bike;
    draft.kept=state.chosen=bike.id;
    if(mode==='first'){state.rider=cleanRider(draft.rider);write('plan',{...read('plan',{}),quiet:draft.roads.quiet,ground:draft.roads.ground});}
    draft.lost=!state.save();
  }
  function finish(){
    if(mode!=='tour')write('notice',1);
    const id=draft.kept??state.bike?.id,was=mode;
    const close=()=>{box.close();box.replaceChildren();onDone(was,id);if(draft.lost&&was==='bike')toast('L’appareil refuse d’enregistrer. Vos réponses seront perdues à la fermeture.');
      // The app comes up around the map, as after the opening.
      if(was==='first'&&!calm()){const root=document.documentElement;root.classList.add('entering');setTimeout(()=>root.classList.remove('entering'),1000);}};
    const move=settle(box,[{opacity:1,transform:'none'},{opacity:0,transform:'scale(1.03)'}],260);if(move){move.finished.then(close,close);}else close();
  }
  // With an account that already knows the bikes, there is nothing left to ask.
  function join(page,step){openAccount(page,()=>{if(!cloud.account)return;if(step.part==='keep'){step.kept=true;go(1);}else if(state.bikes.length)skip();else show(0);});}
  const last=()=>at>=steps().length-1;
  function go(by){
    chosen=null;
    // Decided once, when leaving the first page: later changes never move the questions.
    if(by>0&&steps()[at].part==='hello')for(const step of list)if(step.part==='place')step.wanted=place.state!=='granted';
    const now=steps(),step=now[at];
    if(by>0&&step.part==='ask'&&!now.slice(at+1).some(({part})=>part==='ask'))keepBike();
    if(by>0&&last()){finish();return;}
    at=Math.max(0,at+by);show(by);
  }
  // Leaves out the questions, then the tour. The rules stay.
  function skip(){
    chosen=null;
    if(mode==='tour'){finish();return;}
    if(mode==='bike'){keepBike();finish();return;}
    if(draft.kept)keepBike();
    else if(!state.bikes.length){
      keepBike();if(!Object.keys(draft.asked).length)write('skipped',JSON.stringify([state.bikes,state.rider]));
      if(draft.asked.kind)toast('Réponses gardées. Complétez-les dans « Profil ».');}
    at=steps().length-1;show(1);
  }
  function options(question){
    const {bike,more}=draft,choices=typeof question.pick==='function'?question.pick(bike,more):question.pick,value=draft.asked[question.id];
    return make('ul','rows answers',choices.map(([key,name,text,mark])=>make('li',null,make('button',{type:'button',class:'row','aria-pressed':String(key===value),onclick(){
      draft.asked[question.id]=key;
      if(question.save)draft.bike=cleanBike(question.save(bike,key));
      if(question.rides)draft.rider=question.rides(draft.rider,key);
      if(question.note)draft.more=question.note(more,key);
      for(const button of box.querySelectorAll('.answers button'))button.setAttribute('aria-pressed',String(button===this));
      const mine=chosen={};setTimeout(()=>{if(chosen===mine&&box.open)go(1);},calm()?0:210);
    }},mark&&icon(mark),make('span','text',make('strong',null,name),text&&make('small',null,text)),icon('check')))));
  }
  function amount({min,max,step,unit,get,set},id){
    const output=make('output','figure'),tell=value=>{output.replaceChildren(num(value),make('small',null,unit));range.setAttribute('aria-valuetext',`${value} ${unit}`);},range=make('input',{type:'range',min,max,step,value:get(draft),'aria-labelledby':'welcome-title',oninput(){draft.asked[id]=Number(this.value);set(draft,Number(this.value));tell(Number(this.value));}});
    tell(get(draft));
    const nudge=by=>()=>{range.value=Number(range.value)+by;range.dispatchEvent(new Event('input'));};
    return make('div','amount',output,make('div','nudge',iconButton('minus','Moins',nudge(-step)),range,iconButton('plus','Plus',nudge(step))));
  }
  function roads(){return wishes(draft.bike,draft.roads,(name,value)=>{draft.roads[name]=draft.asked.roads=value;});}
  function body(step){
    if(step.part==='hello')return [make('div','hello',bicycle(),make('h2',{id:'welcome-title'},'Bienvenue sur BikeView'),make('p',null,'Des balades à vélo dans toute la Suisse, calculées pour votre vélo et la météo du moment.'),make('p','note','Quelques questions, puis un petit tour de l’app. Deux minutes, et vous pouvez tout passer.'),unasked()&&make('button',{type:'button',class:'link',onclick(){window.bikeviewSettings.set('motion','full');this.remove();}},'Votre appareil réduit les animations. Les activer'))];
    if(step.part==='place'){const ok=place.state==='granted';return [make('div','tour',make('div',`sample where${ok?' found':''}`,make('i'),icon('here')),make('h2',{id:'welcome-title'},ok?'Position trouvée':'Votre position'),make('p',null,ok?'Le départ se placera tout seul, et l’app vous suivra sur le trajet.':'Elle place le départ toute seule et vous suit sur le trajet. Sans elle, vous cherchez un lieu ou touchez la carte.'),
      !ok&&make('p','note',place.state==='denied'?'Elle est bloquée pour l’instant. Vous pouvez le changer maintenant ou plus tard.':'Choisissez « Lorsque l’app est active » ou « Autoriser » : le navigateur s’en souviendra.'))];}
    if(step.part==='ask'){const {question}=step;return [make('header',null,make('h2',{id:'welcome-title'},question.title),make('p','note',question.text)),question.amount?amount(question.amount,question.id):question.roads?roads():options(question)];}
    if(step.part==='tour')return [make('div','tour',step.page.art(),make('h2',{id:'welcome-title'},step.page.title),make('p',null,step.page.text),step===list.find(({part})=>part==='tour')&&draft.kept&&result())];
    if(step.part==='keep')return [make('div','tour',make('div','sample safe',icon('cloud'),icon('check')),make('h2',{id:'welcome-title'},'Ne perdez rien'),make('p',null,'Avec un compte, vos balades, vos vélos et votre profil vous suivent, même si vous changez de téléphone ou effacez l’app.'),make('p','note','Gratuit et facultatif : une adresse e-mail suffit. Vous pourrez aussi le faire plus tard, dans « Profil ».'))];
    return [make('header',null,make('h2',{id:'welcome-title'},'Avant de rouler')),make('ul','points',[['warn','Regardez la route, pas l’écran. Arrêtez-vous pour lire la carte.'],['signs','Les panneaux et les règles passent avant l’itinéraire proposé, qui peut être faux, fermé ou interdit à votre vélo.'],['battery','Le temps, la batterie et la météo sont des estimations. Gardez de la marge.'],['heart','Vous roulez sous votre responsabilité. En cas d’urgence, appelez le 144 ou le 112.']].map(([mark,text])=>make('li',null,icon(mark),make('span',null,text)))),
      make('p','note','BikeView est en version bêta : des erreurs sont possibles. Gratuit et sans publicité. Sans compte, vos vélos et vos balades restent seulement sur cet appareil.')];
  }
  // The answers are worth something at once.
  function result(){
    const far=state.bike&&reach(state.bike,state.rider,{climbPerKm:10,temp:15});
    return far&&make('p','gain',icon('battery'),make('span',null,say('Autonomie estimée de votre vélo : {0} à {1} km en {2}.',Math.round(far.low),Math.round(far.high),modeName(state.bike.mode))));
  }
  function show(by){
    const all=steps(),step=all[at],bar=make('i'),asks=step.part==='ask';
    const before=box.querySelector('.bar i')?.style.transform??'scaleX(0)';
    const pace=make('div','pace',bicycle()),old=by?box.querySelector('.step'):null,part=(at+1)/all.length,was=by?box.querySelector('.pace')?.style.transform:null,opening=!box.open;
    bar.style.transform=before;pace.style.transform=was??(by||opening?'translateX(0)':`translateX(${part*100}%)`);
    if(opening)bar.style.transform='scaleX(0)';
    const main=make('div','step',body(step)),label=step.part==='hello'?'Commencer':step.part==='rules'?'J’ai compris':last()?'Terminer':'Continuer';
    // Said here: a message of the app would be hidden under this page.
    if(draft.lost)main.prepend(make('p',{class:'alert',role:'alert'},icon('warn'),make('span',null,'L’appareil refuse d’enregistrer. Vos réponses seront perdues à la fermeture.')));
    const needs=asks&&step.question.pick&&!draft.asked[step.question.id];
    const spot=old?.getBoundingClientRect();
    fill(box,make('div','road',make('div','bar',bar),pace),
      make('div','head',at>0?iconButton('back','Retour',()=>go(-1)):mode!=='first'&&mode!=='rules'?iconButton('close','Fermer',()=>box.close()):make('span','icon'),make('span','grow'),step.part!=='rules'&&make('button',{type:'button',class:'skip',onclick:skip},mode==='first'?'Tout passer':'Passer')),
      make('div','middle',main),
      make('div','foot',step.part==='place'&&place.state!=='granted'&&place.state!=='none'?[make('button',{type:'button',class:'main-action',onclick:locate},icon('here'),place.state==='denied'?'Voir comment l’autoriser':'Autoriser la position'),make('button',{type:'button',class:'quiet',onclick:()=>go(1)},'Plus tard')]:step.part==='keep'&&!cloud.account?[make('button',{type:'button',class:'main-action',onclick:()=>join('up',step)},'Créer un compte'),make('button',{type:'button',class:'quiet',onclick:()=>go(1)},'Plus tard')]:step.part==='hello'?[make('button',{type:'button',class:'main-action',onclick:()=>go(1)},label),!cloud.account&&make('button',{type:'button',class:'quiet',onclick:()=>join('in',step)},'J’ai déjà un compte')]:needs?make('button',{type:'button',class:'quiet',onclick:()=>go(1)},'Passer cette question'):make('button',{type:'button',class:'main-action',onclick:()=>go(1)},label)));
    if(old)depart(old,box,by,spot);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{bar.style.transform=`scaleX(${part})`;pace.style.transform=`translateX(${part*100}%)`;}));
    // The title, the sentence, then each answer.
    if(by||opening)file(main.querySelectorAll(':scope>header>*,:scope>.hello>*,:scope>.tour>*,:scope>:not(header,.hello,.tour,.answers),.answers>li'),by,{wait:opening?70:34});
    const picked=main.querySelector('[aria-pressed=true]');if(picked)picked.scrollIntoView({block:'center'});
    main.tabIndex=-1;main.focus({preventScroll:true});
  }
  async function locate(){if(place.state==='denied'){unblock();return;}await find().catch(()=>{});if(place.state==='denied')unblock();}
  addEventListener('placechange',()=>{if(box.open&&steps()[at]?.part==='place')show(0);});
  return {start,get open(){return box.open;}};
}

// The two wishes about the roads, with one sentence each that says what will change.
const CARS={direct:'Au plus court, aussi sur les routes cantonales.',calm:'Évite les grandes routes quand un détour raisonnable existe.',away:'Cherche les chemins agricoles, les pistes et les rues tranquilles, même si c’est plus long.'};
const SOIL={any:'Goudron et chemins, selon ce qui est le plus agréable.',paved:'Évite le gravier et la terre quand c’est possible.',natural:'Préfère les chemins en gravier et en terre.'};
export function wishes(bike,now,change){
  const cars=make('p','note',CARS[now.quiet]),soil=make('p','note',SOIL[now.ground]);
  return make('div','wishes',
    make('div','section',make('h3',null,'Voitures'),segments('Voitures',[['direct','Direct'],['calm','Calme'],['away','Loin des voitures']],now.quiet,value=>{cars.textContent=say(CARS[value]);change('quiet',value);}),cars),
    bike.kind==='e45'?make('p','note','Un vélo 45 km/h reste sur les routes et les rues : le choix du revêtement ne s’applique pas.'):make('div','section',make('h3',null,'Revêtement'),segments('Revêtement',[['any','Peu importe'],['paved','Goudronné'],['natural','Chemins']],now.ground,value=>{soil.textContent=say(SOIL[value]);change('ground',value);}),soil));
}
