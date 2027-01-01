// Settings, privacy, sources, and the notice of the first visit.
import {$,make,icon,segments,head,iconButton,toast,ask,download} from './dom.js';
import {cat} from './mascot.js';
import {state,read,write,erase,all,add,cleanBike,cleanRider,cleanRide,cleanLog} from './store.js';

export const VERSION='0.1.0';
const SOURCES=[['swisstopo et geo.admin.ch','Carte, recherche de lieux, gares','https://www.geo.admin.ch/fr/conditions-utilisation-geoservices'],['SuisseMobile et OFROU','Itinéraires officiels et fermetures','https://schweizmobil.ch/fr/la-suisse-a-velo'],['BRouter','Calcul des itinéraires, code libre (MIT)','https://github.com/abrensch/brouter'],['OpenStreetMap','Routes et chemins, licence ODbL','https://www.openstreetmap.org/copyright'],['Open-Meteo','Prévisions, licence CC BY 4.0','https://open-meteo.com/'],['Bosch eBike Systems','Moteurs, batteries et niveaux d’aide','https://www.bosch-ebike.com/en/products/riding-modes/bes2'],['MapLibre GL JS','Affichage de la carte, licence BSD','https://maplibre.org/'],['Fredoka','Police des titres, licence OFL','https://github.com/hafontia/Fredoka-One'],['BPA','Règles et sécurité','https://www.bfu.ch/fr/conseils/faire-du-velo']];

export function firstNotice(){
  if(read('notice',0)>=1)return;
  const dialog=$('notice');dialog.oncancel=event=>event.preventDefault();
  dialog.replaceChildren(cat(),make('h2',{id:'notice-title'},'Avant de rouler'),
    make('ul','points',[['warn','Regardez la route, pas l’écran. Arrêtez-vous pour lire la carte.'],['flag','Les panneaux et les règles passent toujours avant l’itinéraire proposé, qui peut être faux, fermé ou interdit à votre vélo.'],['battery','Le temps, la batterie et la météo sont des estimations. Gardez de la marge.'],['heart','Vous roulez sous votre responsabilité. En cas d’urgence, appelez le 144 ou le 112.']].map(([mark,text])=>make('li',null,icon(mark),make('span',null,text)))),
    make('p','note','Gratuit, sans compte ni publicité. Vos vélos et vos balades restent sur cet appareil.'),
    make('button',{type:'button',class:'main-action',onclick(){write('notice',1);dialog.close();}},'J’ai compris'));
  dialog.showModal();
}
export function createSettings({onClose,onErase}){
  const view=$('view-settings'),settings=window.bikeviewSettings;
  const choice=(name,title,options)=>make('div','section',make('h3',null,title),segments(title,options,settings.get(name),value=>settings.set(name,value)));
  const input=make('input',{type:'file',accept:'.json,application/json',hidden:true,async onchange(){
    const file=this.files[0];this.value='';if(!file)return;
    try{
      if(file.size>5e7){toast('Ce fichier est trop grand pour être une copie BikeView.');return;}
      let copy=null;try{copy=JSON.parse(await file.text());}catch{}
      if(copy?.app!=='bikeview'){toast('Ce fichier n’est pas une copie BikeView lisible.');return;}
      const list=(value,clean)=>(Array.isArray(value)?value:[]).slice(0,5000).map(clean),once=values=>[...new Map(values.filter(Boolean).map(value=>[value.id,value])).values()],rides=once(list(copy.rides,cleanRide)),log=once(list(copy.log,cleanLog)),sent=[copy.rides,copy.log].reduce((sum,value)=>sum+(Array.isArray(value)?value.length:0),0);
      const {added,known}=await add({rides,log});
      const own=new Set(state.bikes.map(({id})=>id)),extra=list(copy.bikes,cleanBike).filter(({id})=>!own.has(id)),room=extra.slice(0,Math.max(0,20-state.bikes.length)),fresh=!state.bikes.length;
      state.bikes.push(...room);if(fresh&&copy.rider)state.rider=cleanRider(copy.rider);
      if(!state.save())throw Error('Storage refused');
      const lost=sent-rides.length-log.length,left=extra.length-room.length;
      toast([`Copie restaurée : ${added} balade${added>1?'s':''} et ${room.length} vélo${room.length>1?'s':''} ajoutés.`,known&&`${known} déjà présentes, gardées telles quelles.`,lost&&`${lost} illisibles, en double ou en trop, ignorées.`,left&&`${left} vélos en trop (20 au maximum).`].filter(Boolean).join(' '));
    }catch{toast('L’appareil a refusé d’enregistrer la copie.');}
  }});
  function draw(){
    view.replaceChildren(head('Réglages',iconButton('close','Fermer les réglages',onClose)),
      choice('theme','Apparence',[['auto','Automatique'],['light','Clair'],['dark','Sombre']]),
      choice('text','Taille du texte',[['normal','Normale'],['large','Grande']]),
      choice('motion','Animations',[['auto','Automatique'],['full','Normales'],['reduced','Réduites']]),
      choice('awake','Écran allumé pendant la balade',[['off','Non, en poche'],['on','Oui, au guidon']]),
      choice('voice','Virages à voix haute',[['off','Non'],['on','Oui']]),
      make('p','note','La voix a besoin de l’écran allumé : une app web s’arrête quand le téléphone est verrouillé. En poche, votre place est retrouvée dès que vous le ressortez.'),
      make('div','section',make('h3',null,'Mes données'),make('p','note','Vos vélos, photos et balades sont seulement sur cet appareil. Le navigateur peut les effacer si vous videz ses données : gardez une copie.'),
        make('div','pair',make('button',{type:'button',class:'quiet',async onclick(){try{download('bikeview-copie.json','application/json',JSON.stringify({app:'bikeview',version:1,bikes:state.bikes,rider:state.rider,rides:await all('rides'),log:await all('log')}));toast('Copie créée, sans les photos.');}catch{toast('La copie a échoué.');}}},'Créer une copie'),make('button',{type:'button',class:'quiet',onclick:()=>input.click()},'Restaurer')),input,
        make('button',{type:'button',class:'quiet',async onclick(){if(!await ask('Tout effacer ?','Vélos, photos, balades et réglages seront effacés de cet appareil. C’est définitif.','Tout effacer'))return;try{await erase();onErase();}catch{toast('L’effacement a échoué.');}}},icon('trash'),'Tout effacer')),
      make('details',null,make('summary',null,'Ce qui quitte votre appareil'),make('div',null,
        make('p','note','Pour calculer une balade, les points que vous placez vont à brouter.de, en Allemagne, qui garde ses journaux environ deux semaines.'),
        make('p','note','Les lieux cherchés, les points touchés sur la carte et la zone affichée vont à geo.admin.ch, le service de la Confédération. Ouvrir une balade, même enregistrée ou importée, y envoie aussi sa zone pour trouver les gares et les fermetures. Quelques points du trajet, arrondis à 100 mètres environ, vont à Open-Meteo pour la météo.'),
        make('p','note','Ces services voient aussi votre adresse IP. BikeView ne leur envoie ni votre nom, ni votre poids, ni vos photos. Il n’y a ni compte, ni publicité, ni mesure d’audience.'))),
      make('details',null,make('summary',null,'Sources et licences'),make('div',null,make('ul','rows',SOURCES.map(([name,text,href])=>make('li',null,make('a',{class:'row',href,target:'_blank',rel:'noopener noreferrer'},make('span','text',make('strong',null,name),make('small',null,text)))))))),
      make('details',null,make('summary',null,'Sécurité et responsabilité'),make('div',null,make('p','note','BikeView est un projet personnel et gratuit, sans lien avec les services et les marques cités. Il ne remplace ni les panneaux, ni votre jugement, ni un avis médical.'),make('p','note','Un itinéraire peut être faux, fermé, enneigé ou interdit à votre vélo. Les fermetures affichées ne concernent que les itinéraires officiels.'))),
      make('p','note',`BikeView Suisse ${VERSION}`));
  }
  return {draw};
}
