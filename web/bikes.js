// The bikes and their rider.
import {$,make,named,icon,segments,toggle,head,iconButton,field,fold,toast,ask,num} from './dom.js';
import {swap} from './motion.js';
import {say} from './lang.js';
import {WEIGHTS} from './welcome.js';
import {state,cleanBike,cleanRider,get,put,remove} from './store.js';
import {reach} from './energy.js';
import {BATTERIES,DRIVES,driveOf,drivesBySystem,modesOf,modeName,modeText} from './systems.js';

const KIND={muscle:'Musculaire',e25:'25 km/h',e45:'45 km/h'},TYPE={trekking:'Trekking',city:'Ville',road:'Route',gravel:'Gravel',mtb:'VTT',cargo:'Cargo'},MOTOR={mid:'Pédalier',rear:'Roue arrière',front:'Roue avant'};
const LEVELS=[[1,'Découverte'],[2,'Régulier'],[3,'Sportif'],[4,'Confirmé']];
const LEVEL_TEXT=['Je roule de temps en temps, à mon rythme.','Je roule souvent, une à deux heures sans souci.','Je m’entraîne et les montées ne me font pas peur.','Longues distances et cols, toute l’année.'];

// A photo is drawn again at a modest size: lighter, and without the place where it was taken.
async function shrink(file){
  if(!file.type.startsWith('image/')||file.size>4e7)throw Error('Not a photo');
  const picture=await createImageBitmap(file,{imageOrientation:'from-image'}),scale=Math.min(1,1280/Math.max(picture.width,picture.height));
  const canvas=make('canvas',{width:Math.round(picture.width*scale),height:Math.round(picture.height*scale)});
  canvas.getContext('2d').drawImage(picture,0,0,canvas.width,canvas.height);picture.close();
  return new Promise((done,fail)=>canvas.toBlob(blob=>blob?done(blob):fail(Error('No picture')),'image/jpeg',.82));
}

export function createBikes({onAdd}){
  const view=$('view-bikes');let edited=null,urls=[],turn=0;
  const clear=()=>{for(const url of urls)URL.revokeObjectURL(url);urls=[];};
  async function photo(id,holder,className){
    try{const found=await get('photos',id);if(!found?.blob||!holder.isConnected)return false;const url=URL.createObjectURL(found.blob);urls.push(url);holder.replaceWith(make('img',{src:url,alt:'',class:className}));return true;}catch{return false;}
  }
  const keep=()=>{if(!state.save())toast('L’appareil refuse d’enregistrer. Vos changements seront perdus à la fermeture.');};
  function add(){
    if(state.bikes.length>=20){toast('Vingt vélos au maximum.');return;}
    onAdd();
  }
  function list(){
    clear();
    const rider=state.rider,current=LEVEL_TEXT[rider.level-1],words=make('p','note',current);
    const amount=(name,label,min,max,unit)=>field(label,make('input',{type:'number',inputmode:'decimal',min,max,value:rider[name],onchange(){state.rider=cleanRider({...state.rider,[name]:this.value});this.value=state.rider[name];keep();}}),unit);
    view.replaceChildren(head('Mes vélos',iconButton('plus','Ajouter un vélo',add)),
      state.bikes.length?make('ul','rows',state.bikes.map(bike=>{
        const spot=icon('bike'),item=make('li',null,make('button',{type:'button',class:'row',onclick(){state.chosen=bike.id;keep();swap(view,()=>{edited=bike.id;draw();});}},spot,make('span','text',make('strong',null,named(bike.name)),make('small',null,`${TYPE[bike.type]}, ${KIND[bike.kind]}${bike.drive&&bike.drive!=='unknown'?`, ${driveOf(bike).name}`:''}${bike.battery?`, ${num(bike.battery.wh)} Wh`:''}`)),state.bike===bike?make('span',{class:'note'},'Utilisé'):null,icon('next')));
        queueMicrotask(()=>photo(bike.id,spot,'thumb'));return item;
      })):make('button',{type:'button',class:'main-action',onclick:add},icon('plus'),'Ajouter mon vélo'),
      make('div','section',make('h3',null,'Mon niveau'),segments('Mon niveau',LEVELS,rider.level,value=>{state.rider=cleanRider({...state.rider,level:value});words.textContent=say(LEVEL_TEXT[value-1]);keep();}),words),
      make('div','pair',amount('weight','Mon poids',30,200,'En kg, avec les habits'),amount('luggage','Bagages',0,60,'En kg, siège enfant compris')),
      make('p','note','Le poids sert seulement au calcul du temps et de la batterie. Il reste sur votre appareil.'));
  }
  function edit(bike){
    clear();const mine=++turn;
    const change=(values,again=false)=>{
      const at=state.bikes.findIndex(({id})=>id===bike.id);if(at<0)return;
      bike=state.bikes[at]=cleanBike({...bike,...values});keep();again?edit(bike):tell();
    };
    const tell=()=>{
      const far=reach(bike,state.rider,{climbPerKm:10,temp:15});
      range.replaceChildren(...far?[make('h3',null,'Autonomie estimée'),make('p','reach',`${Math.round(far.low)} à ${Math.round(far.high)} km`),make('p','note',say('En mode {0}, à 15 °C, avec 10 m de montée par km. Chaque balade a son propre calcul.',modeName(bike.mode)),Math.abs(bike.factor-1)>.02&&' '+say('Ajustée selon vos sorties.'))]:[]);range.hidden=!far;
    };
    const range=make('div','card'),numeric=(label,value,min,max,unit,save)=>field(label,make('input',{type:'number',inputmode:'decimal',min,max,value,onchange(){save(this);}}),unit);
    const spot=icon('bike'),input=make('input',{type:'file',accept:'image/*',hidden:true,async onchange(){
      const file=this.files[0];if(!file)return;
      try{await put('photos',{id:bike.id,blob:await shrink(file)});edit(bike);toast('Photo enregistrée sur votre appareil.');}
      catch{toast('Cette photo n’a pas pu être enregistrée. Essayez-en une autre.');}
      this.value='';
    }});
    const actions=make('div','photo-actions',make('button',{type:'button',onclick:()=>input.click()},icon('camera'),'Photo'));
    const more=view.querySelector('[data-name=more]')?.open;
    const erase=make('button',{type:'button',class:'quiet danger',async onclick(){
        if(!await ask('Supprimer ce vélo ?',say('{0} et sa photo seront effacés de cet appareil.',bike.name),'Supprimer'))return;
        state.bikes=state.bikes.filter(({id})=>id!==bike.id);if(state.chosen===bike.id)state.chosen=state.bikes[0]?.id??null;
        keep();remove('photos',bike.id).catch(()=>{});edited=null;draw();toast('Vélo supprimé.');
      }},icon('trash'),'Supprimer ce vélo');
    const electric=bike.kind!=='muscle',bosch=electric&&bike.system==='bosch',told=make('p','note',modeText(bike.mode));
    view.replaceChildren(...[
      head(named(bike.name),iconButton('back','Retour aux vélos',()=>swap(view,()=>{edited=null;draw();},{side:-1}))),
      make('div','photo',spot,actions),input,range,
      field('Nom',make('input',{type:'text',maxlength:40,value:bike.name,onchange(){change({name:this.value});this.value=bike.name;view.querySelector('.head h2').textContent=bike.name;}})),
      make('div','section',make('h3',null,'Moteur'),segments('Assistance',Object.entries(KIND),bike.kind,kind=>change({kind,weight:WEIGHTS[kind]},true))),
      field('Type de vélo',make('select',{value:bike.type,onchange(){change({type:this.value});}},Object.entries(TYPE).map(([value,name])=>make('option',{value,selected:value===bike.type},name)))),
      electric&&make('div','section',make('h3',null,'Marque du moteur'),segments('Marque du moteur',[['bosch','Bosch'],['other','Autre marque']],bike.system,system=>change({system,drive:null,mode:'tour'},true))),
      bosch&&field('Moteur',make('select',{onchange(){change({drive:this.value},true);}},drivesBySystem(bike.kind).map(({title,drives})=>make('optgroup',{label:title},drives.map(([value,{name,detail}])=>make('option',{value,selected:value===bike.drive},value==='unknown'?name:`${name}, ${detail.replace(/\s*·\s*/g,', ')}`))))),'Le nom et le code BDU sont écrits sur le moteur ou dans l’app Bosch.'),
      bosch&&bike.drive!=='unknown'&&make('dl','facts',[['Couple',`${driveOf(bike).torque} Nm`],['Puissance',`${driveOf(bike).power} W`],[say('Aide en {0}',modeName(bike.mode)),`${Math.round(modesOf(bike)[bike.mode]*100)} %`]].map(([name,value])=>make('div',null,make('dt',null,name),make('dd',null,value)))),
      bosch&&driveOf(bike).approx&&bike.drive!=='unknown'&&make('p','note','Certaines valeurs de ce moteur, surtout ses modes variables, sont estimées. Un vélociste peut aussi avoir changé les réglages.'),
      bosch&&field('Batterie',make('select',{onchange(){const [model,wh]=BATTERIES[this.value]??[null,bike.battery.wh];change({battery:{...bike.battery,model,wh}},true);}},make('option',{value:'',selected:!bike.battery.model},'Autre, ou deux batteries'),BATTERIES.map(([name,wh],i)=>make('option',{value:i,selected:name===bike.battery.model},name))),'Le nom est écrit sur la batterie.'),
      electric&&make('div',bike.battery.model?'section':'pair',
        !bike.battery.model&&numeric('Taille de la batterie',bike.battery.wh,100,2000,'En Wh, noté dessus',input=>{change({battery:{...bike.battery,wh:input.value}});input.value=bike.battery.wh;}),
        numeric('Santé de la batterie',Math.round(bike.battery.health*100),50,100,'En %. Neuve : 100',input=>{change({battery:{...bike.battery,health:input.value/100}});input.value=Math.round(bike.battery.health*100);})),
      bosch&&driveOf(bike).system==='smart'&&make('div','rows',toggle('PowerMore 250 en plus',bike.battery.extra>0,on=>change({battery:{...bike.battery,extra:on?250:0}}),'La petite batterie d’appoint de Bosch')),
      electric&&!bike.battery.model&&make('p','note','Seulement des V et des Ah ? Multipliez-les : 36 V × 14 Ah donnent 504 Wh. Avec deux batteries, additionnez les Wh.'),
      electric&&make('div','section',make('h3',null,'Assistance habituelle'),segments('Assistance habituelle',Object.keys(modesOf(bike)).map(mode=>[mode,modeName(mode)]),bike.mode,mode=>{const row=$('scroller').scrollTop;change({mode},bosch);told.textContent=say(modeText(mode));$('scroller').scrollTop=row;}),told),
      make('div','folds',fold('more','look','Réglages avancés',`${num(bike.weight)} kg`,more,...[
      electric&&!bosch&&make('div','section',make('h3',null,'Place du moteur'),segments('Place du moteur',Object.entries(MOTOR),bike.motor,motor=>change({motor}))),
      numeric('Poids du vélo',bike.weight,5,80,'En kg, batterie comprise',input=>{change({weight:input.value});input.value=bike.weight;}),
      Math.abs(bike.factor-1)>.02&&make('button',{type:'button',class:'quiet',onclick:()=>{change({factor:1},true);toast('Estimation remise à zéro.');}},'Oublier l’ajustement de mes sorties'),
      ].filter(Boolean))),
      erase,
    ].filter(Boolean));
    tell();
    photo(bike.id,spot).then(found=>{if(found&&mine===turn)actions.prepend(make('button',{type:'button',onclick:async()=>{await remove('photos',bike.id).catch(()=>{});edit(bike);}},icon('trash'),'Retirer'));});
  }
  function draw(){const bike=state.bikes.find(({id})=>id===edited);bike?edit(bike):list();}
  return {draw,show(id){if(!$('view-bikes').hidden)swap(view,()=>{edited=id;draw();});},home(id=null){edited=id;draw();}};
}
