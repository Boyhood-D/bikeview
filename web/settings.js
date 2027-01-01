// Settings: one short list, and a page for each subject.
import {$,make,icon,segments,toggle,opener,head,iconButton,toast,ask,download} from './dom.js';
import {state,read,erase,all,add,cleanBike,cleanRider,cleanRide,cleanLog} from './store.js';
import {bicycle} from './art.js';
import {swap} from './motion.js';
import {language} from './lang.js';

export const VERSION='0.2.0';
const SOURCES=[['swisstopo, geo.admin.ch','Carte, frontière, recherche de lieux, gares','https://www.geo.admin.ch/fr/conditions-utilisation-geoservices'],['SuisseMobile et OFROU','Itinéraires officiels et fermetures','https://schweizmobil.ch/fr/la-suisse-a-velo'],['BRouter','Calcul des itinéraires, code libre (MIT)','https://github.com/abrensch/brouter'],['OpenStreetMap','Routes et chemins, licence ODbL','https://www.openstreetmap.org/copyright'],['Open-Meteo','Prévisions, licence CC BY 4.0','https://open-meteo.com/'],['Bosch eBike Systems','Moteurs, batteries et niveaux d’aide','https://www.bosch-ebike.com/en/products/riding-modes/bes2'],['MapLibre GL JS','Affichage de la carte, licence BSD','https://maplibre.org/'],['Fredoka','Police de l’app, licence OFL','https://github.com/hafontia/Fredoka-One'],['BPA','Règles et sécurité','https://www.bfu.ch/fr/conseils/faire-du-velo']];

const TONGUES={fr:'Français',de:'Deutsch',it:'Italiano',en:'English'};
const THEMES={auto:'Automatique',light:'Clair',dark:'Sombre'};
export function createSettings({onClose,onErase,onTour,onLanguage}){
  const view=$('view-settings'),settings=window.bikeviewSettings;let page='home';
  const choice=(name,title,options)=>make('div','setting',make('h3',null,title),segments(title,options,settings.get(name),value=>settings.set(name,value)));
  const turn=(name,label,on='on',off='off',note)=>toggle(label,settings.get(name)===on,value=>settings.set(name,value?on:off),note);
  const input=make('input',{type:'file',accept:'.json,application/json',hidden:true,async onchange(){
    const file=this.files[0];this.value='';if(!file)return;
    try{
      if(file.size>5e7){toast('Ce fichier est trop grand pour être une copie BikeView.');return;}
      let copy=null;try{copy=JSON.parse(await file.text());}catch{}
      if(copy?.app!=='bikeview'){toast('Ce fichier n’est pas une copie BikeView lisible.');return;}
      const list=(value,clean)=>(Array.isArray(value)?value:[]).slice(0,5000).map(clean),once=values=>[...new Map(values.filter(Boolean).map(value=>[value.id,value])).values()],rides=once(list(copy.rides,cleanRide)),log=once(list(copy.log,cleanLog)),sent=[copy.rides,copy.log].reduce((sum,value)=>sum+(Array.isArray(value)?value.length:0),0);
      const {added,known}=await add({rides,log});
      const own=new Set(state.bikes.map(({id})=>id)),extra=list(copy.bikes,cleanBike).filter(({id})=>!own.has(id)),untouched=read('skipped','')===JSON.stringify([state.bikes,state.rider]),room=extra.slice(0,Math.max(0,20-(untouched?0:state.bikes.length))),fresh=!state.bikes.length||untouched;
      // The bike made for someone who skipped the questions gives way to the real ones.
      if(untouched&&room.length)state.bikes=[];
      state.bikes.push(...room);if(fresh&&copy.rider)state.rider=cleanRider(copy.rider);
      if(!state.save())throw Error('Storage refused');
      const lost=sent-rides.length-log.length,left=extra.length-room.length;
      toast([`Copie restaurée. Balades ajoutées : ${added}. Vélos ajoutés : ${room.length}.`,known&&`Déjà présentes et gardées telles quelles : ${known}.`,lost&&`Ignorées, car illisibles, en double ou en trop : ${lost}.`,left&&`Vélos en trop, 20 au maximum : ${left}.`].filter(Boolean).join(' '));
    }catch{toast('L’appareil a refusé d’enregistrer la copie.');}
  }});
  const open=(name,side=1)=>swap(view,()=>{page=name;draw();},{side});
  const group=(...rows)=>make('ul','rows',rows.map(row=>make('li',null,row))),back=title=>head(title,iconButton('back','Retour aux réglages',()=>open('home',-1)));
  const words=(...texts)=>texts.map(text=>make('p','note',text));
  const PAGES={
    home:()=>[head('Réglages',iconButton('close','Fermer les réglages',onClose)),
      group(opener('globe','Langue',TONGUES[language()],()=>open('lang')),opener('look','Apparence',THEMES[settings.get('theme')],()=>open('look')),opener('way','Pendant la balade',settings.get('awake')==='on'?'Écran allumé':'En poche',()=>open('ride'))),
      group(opener('folder','Mes données','Copie, effacement',()=>open('data')),opener('lock','Confidentialité','',()=>open('privacy'))),
      group(opener('book','Revoir la présentation','',onTour),opener('info','À propos','Sources',()=>open('about'))),
      make('footer','beta',bicycle(),make('p',null,make('strong',null,`BikeView Switzerland ${VERSION}`),make('span','tag','Version bêta')),make('p','note','En test : des erreurs sont possibles.'))],
    lang:()=>[back('Langue'),make('ul','rows answers',[['auto','Langue de l’appareil'],...Object.entries(TONGUES)].map(([code,name])=>make('li',null,make('button',{type:'button',class:'row',lang:code==='auto'?null:code,'aria-pressed':String(settings.get('lang')===code),onclick(){swap(view,()=>{onLanguage(code);draw();},{side:0});}},make('strong',null,name),icon('check')))))],
    look:()=>[back('Apparence'),make('div','rows settings',choice('theme','Thème',Object.entries(THEMES)),choice('text','Taille du texte',[['normal','Normale'],['large','Grande']]),choice('line','Couleurs du trajet',[['slope','Pente'],['ground','Revêtement']])),
      group(turn('opening','Animation d’ouverture'),turn('motion','Réduire les animations','reduced','auto'))],
    ride:()=>[back('Pendant la balade'),group(turn('awake','Garder l’écran allumé','on','off','Pour un téléphone fixé au guidon'),turn('voice','Dire les virages à voix haute','on','off','Seulement avec l’écran allumé')),
      ...words('En poche, l’écran s’éteint et l’app s’arrête avec lui. Votre place est retrouvée dès que vous ressortez le téléphone.')],
    data:()=>[back('Mes données'),group(make('button',{type:'button',class:'row',async onclick(){try{download('bikeview-copie.json','application/json',JSON.stringify({app:'bikeview',version:1,bikes:state.bikes,rider:state.rider,rides:await all('rides'),log:await all('log')}));toast('Copie créée, sans les photos.');}catch{toast('La copie a échoué.');}}},icon('save'),make('span','text',make('strong',null,'Créer une copie'),make('small',null,'Vélos, balades et journal, sans les photos'))),
        make('button',{type:'button',class:'row',onclick:()=>input.click()},icon('folder'),make('span','text',make('strong',null,'Restaurer une copie'),make('small',null,'Ce qui existe déjà est gardé')))),input,
      ...words('Tout est seulement sur cet appareil. Le navigateur peut l’effacer si vous videz ses données : gardez une copie.'),
      group(make('button',{type:'button',class:'row danger',async onclick(){if(!await ask('Tout effacer ?','Vélos, photos, balades et réglages seront effacés de cet appareil. C’est définitif.','Tout effacer'))return;try{await erase();onErase();}catch{toast('L’effacement a échoué.');}}},icon('trash'),make('strong',null,'Tout effacer')))],
    privacy:()=>[back('Confidentialité'),make('h3',null,'Ce qui reste ici'),...words('Vos vélos, votre poids, vos photos et vos balades. Il n’y a ni compte, ni publicité, ni mesure d’audience.'),
      make('h3',null,'Pour calculer une balade'),...words('Les points que vous placez vont à brouter.de, en Allemagne, qui garde ses journaux environ deux semaines. Vos préférences de route y vont aussi, sous forme de simples numéros.'),
      make('h3',null,'Pour la carte et les lieux'),...words('Les lieux cherchés, les points touchés et la zone affichée vont à geo.admin.ch, le service de la Confédération. Ouvrir une balade y envoie aussi sa zone, pour trouver les gares et les fermetures.'),
      make('h3',null,'Pour la météo'),...words('Quelques points du trajet, arrondis à 100 mètres environ, vont à Open-Meteo.','Ces services voient votre adresse IP, comme tout site que vous ouvrez.')],
    about:()=>[back('À propos'),...words('BikeView est un projet personnel, gratuit et au code ouvert, sans lien avec les services et les marques cités. Il est en version bêta.'),
      make('h3',null,'Sources et licences'),make('ul','rows',SOURCES.map(([name,text,href])=>make('li',null,make('a',{class:'row',href,target:'_blank',rel:'noopener noreferrer'},make('span','text',make('strong',null,name),make('small',null,text)),icon('next'))))),
      make('h3',null,'Votre responsabilité'),...words('BikeView ne remplace ni les panneaux, ni votre jugement, ni un avis médical. Un itinéraire peut être faux, fermé, enneigé ou interdit à votre vélo. Les fermetures affichées ne concernent que les itinéraires officiels.'),
      group(make('a',{class:'row',href:'https://github.com/Boyhood-D/bikeview/issues',target:'_blank',rel:'noopener noreferrer'},make('span','text',make('strong',null,'Signaler un problème'),make('small',null,'Sur GitHub')),icon('next')))],
  };
  function draw(){view.replaceChildren(...PAGES[page]().filter(Boolean));}
  return {draw,home(){page='home';draw();}};
}
