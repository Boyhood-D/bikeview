// The rider: who they are, what they rode, and their bikes. With an account, a copy is kept online.
import {make,named,icon,segments,head,iconButton,field,km,metres,num} from './dom.js';
import {state,all,cleanLog,cleanMe,cleanRider} from './store.js';
import {say,locale} from './lang.js';
import {cat} from './mascot.js';
import {driveOf} from './systems.js';
import {settle} from './motion.js';
import {accountCard} from './account.js';

export const ME='me';
export const KIND={muscle:'Musculaire',e25:'25 km/h',e45:'45 km/h'},TYPE={trekking:'Trekking',city:'Ville',road:'Route',gravel:'Gravel',mtb:'VTT',cargo:'Cargo'};
const LEVELS=[[1,'Découverte'],[2,'Régulier'],[3,'Sportif'],[4,'Confirmé']];
const LEVEL_TEXT=['Je roule de temps en temps, à mon rythme.','Je roule souvent, une à deux heures sans souci.','Je m’entraîne et les montées ne me font pas peur.','Longues distances et cols, toute l’année.'];
// What someone typed is shown as it is, never translated.
const typed=text=>document.createTextNode(text);

export function totals(log){
  return {count:log.length,distance:log.reduce((sum,one)=>sum+one.distance,0),ascent:log.reduce((sum,one)=>sum+one.ascent,0),longest:log.reduce((most,one)=>Math.max(most,one.distance),0),since:log.reduce((first,one)=>Math.min(first,one.date),Infinity)};
}

export function createProfile({view,photo,chooser,open,keep,add,onRides}){
  let log=null,turn=0,refused=false;
  const face=()=>{const holder=make('span','face',cat());queueMicrotask(()=>photo(ME,holder.firstChild));return holder;};
  function numbers(){
    if(refused&&!log)return [make('h3',null,'Mes chiffres'),make('p','note','L’appareil refuse l’accès aux balades enregistrées. La navigation privée peut en être la cause.')];
    if(log&&!log.length)return [make('h3',null,'Mes chiffres'),make('p','note','Terminez une balade : vos kilomètres et votre montée s’ajouteront ici.')];
    const sum=log&&totals(log),since=sum&&new Date(sum.since).toLocaleDateString(locale(),{month:'long',year:'numeric'});
    return [make('h3',null,'Mes chiffres',make('small',null,since?say('Depuis {0}',since):'')),
      make('dl','stats',[['Distance',sum&&km(sum.distance)],['Montée',sum&&metres(sum.ascent)],['Sorties',sum&&num(sum.count)],['Plus longue sortie',sum&&km(sum.longest)]].map(([name,value])=>make('div',null,make('dt',null,name),make('dd',null,value||'\u00a0'))))];
  }
  function recent(){
    return log?.length?[make('h3',null,'Dernières sorties'),make('ul','rows',log.slice(0,3).map(one=>make('li',null,make('div','row',icon('check'),make('span','text',make('strong',null,named(one.name)),make('small',null,`${new Date(one.date).toLocaleDateString(locale(),{day:'numeric',month:'long',year:'numeric'})}, ${km(one.distance)}`)))))),
      make('button',{type:'button',class:'quiet',onclick:onRides},'Voir toutes mes sorties')]:[];
  }
  // How far each bike went, once the log is read.
  const gone=new Map(),distances=()=>{const sums=new Map();for(const {bikeId,distance} of log??[])sums.set(bikeId,(sums.get(bikeId)??0)+distance);for(const [id,spot] of gone){const far=sums.get(id);spot.textContent=far?say('{0} parcourus',km(far)):'';}};
  const bikes=()=>make('ul','rows',state.bikes.map(bike=>{
    const spot=icon('bike');const far=make('small','far');gone.set(bike.id,far);queueMicrotask(()=>photo(bike.id,spot,'thumb'));
    return make('li',null,make('button',{type:'button',class:'row',onclick(){state.chosen=bike.id;keep();open(bike.id);}},spot,
      make('span','text',make('strong',null,named(bike.name)),make('small',null,`${TYPE[bike.type]}, ${KIND[bike.kind]}${bike.drive&&bike.drive!=='unknown'?`, ${driveOf(bike).name}`:''}${bike.battery?`, ${num(bike.battery.wh)} Wh`:''}`),far),
      state.bikes.length>1&&state.bike===bike?make('span','note','Utilisé'):null,icon('next')));
  }),make('li',null,make('button',{type:'button',class:'row add',onclick:add},icon('plus'),make('strong',null,'Ajouter un vélo'))));

  async function home(){
    const mine=++turn,{me,rider}=state,stats=make('div','card',numbers()),last=make('div','section',recent());gone.clear();last.hidden=!log?.length;
    view.replaceChildren(head('Profil',iconButton('edit','Modifier mon profil',()=>open(ME))),
      make('div','card about',face(),make('div',null,make('h3',null,me.name?typed(me.name):'Mon profil'),make('span','tag',LEVELS[rider.level-1][1])),
        me.bio?make('p','bio',typed(me.bio)):null,
        me.name||me.bio?null:make('button',{type:'button',class:'quiet small',onclick:()=>open(ME)},'Ajouter mon prénom et une photo')),
      accountCard(),stats,make('div','section',make('h3',null,'Mes vélos'),bikes()),last);
    distances();
    let fresh=log;try{fresh=(await all('log')).map(cleanLog).filter(Boolean).sort((a,b)=>b.date-a.date);refused=false;}catch{refused=true;}
    if(mine!==turn||!stats.isConnected)return;
    log=fresh;stats.replaceChildren(...numbers());last.replaceChildren(...recent());last.hidden=!log?.length;distances();
  }
  function edit(){
    turn++;
    const {me,rider}=state,words=make('p','note',LEVEL_TEXT[rider.level-1]),left=make('small',null);
    const amount=(name,label,min,max,unit)=>field(label,make('input',{type:'number',inputmode:'decimal',min,max,value:rider[name],onchange(){state.rider=cleanRider({...state.rider,[name]:this.value});this.value=state.rider[name];keep();}}),unit);
    // Kept at each letter: leaving the page with the keyboard open loses nothing.
    const write=(name,limit)=>({maxlength:limit,value:me[name],autocomplete:'off',oninput(){state.me={...state.me,[name]:this.value};count();},onchange(){state.me=cleanMe(state.me);this.value=state.me[name];count();}});
    const bio=make('textarea',{rows:3,...write('bio',160)}),count=()=>{keep(state.keepMe());left.textContent=`${bio.value.length} / 160`;};left.textContent=`${bio.value.length} / 160`;
    const portrait=make('div','portrait',face(),...chooser(ME));
    view.replaceChildren(head('Modifier mon profil',iconButton('back','Retour au profil',()=>open(null,-1))),
      portrait,
      field('Prénom ou surnom',make('input',{type:'text',...write('name',30),autocomplete:'given-name'})),
      make('label','field',make('span',null,'Quelques mots sur vous'),bio,left),
      make('p','note','Tout est facultatif. Rien n’est partagé ni publié.'),
      make('div','section',make('h3',null,'Mon niveau'),segments('Mon niveau',LEVELS,rider.level,value=>{state.rider=cleanRider({...state.rider,level:value});words.textContent=say(LEVEL_TEXT[value-1]);settle(words,[{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],280);keep();}),words),
      make('div','pair',amount('weight','Mon poids',30,200,'En kg, avec les habits'),amount('luggage','Bagages',0,60,'En kg, siège enfant compris')),
      make('p','note','Le poids sert seulement au calcul du temps et de la batterie.'));
  }
  return {home,edit};
}
