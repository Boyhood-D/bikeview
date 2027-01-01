// Settings: one short list, and a page for each subject.
import {$,make,svg,icon,segments,toggle,opener,head,iconButton,toast,ask,download} from './dom.js';
import {state,read,write,erase,all,add,cleanBike,cleanMe,cleanRider,cleanRide,cleanLog} from './store.js';
import {bicycle} from './art.js';
import {swap,soften} from './motion.js';
import {place,find,device} from './place.js';
import {say,language,locale} from './lang.js';
import {wishes} from './welcome.js';
import {QUIET} from './plan.js';
import {openAccount,accountState} from './account.js';
import {cloud,signOut} from './cloud.js';

export const VERSION='0.7.0';
const SOURCES=[['swisstopo, geo.admin.ch','Carte, frontière, recherche de lieux, gares','https://www.geo.admin.ch/fr/conditions-utilisation-geoservices'],['SuisseMobile et OFROU','Itinéraires officiels et fermetures','https://schweizmobil.ch/fr/la-suisse-a-velo'],['Valhalla','Calcul des itinéraires, serveur de FOSSGIS, code libre (MIT)','https://github.com/valhalla/valhalla'],['BRouter','Itinéraires de secours, code libre (MIT)','https://github.com/abrensch/brouter'],['OpenStreetMap','Routes et chemins, licence ODbL','https://www.openstreetmap.org/copyright'],['Corriger la carte','Signaler une route fausse à OpenStreetMap','https://www.openstreetmap.org/fixthemap'],['Open-Meteo','Prévisions, licence CC BY 4.0','https://open-meteo.com/'],['Bosch eBike Systems','Moteurs, batteries et niveaux d’aide','https://www.bosch-ebike.com/en/products/riding-modes/bes2'],['Firebase','Comptes et sauvegarde, service de Google','https://firebase.google.com/support/privacy'],['MapLibre GL JS','Affichage de la carte, licence BSD','https://maplibre.org/'],['Fredoka','Police de l’app, licence OFL','https://github.com/hafontia/Fredoka-One'],['Phosphor Icons','Pictogrammes, licence MIT','https://github.com/phosphor-icons/core'],['BPA','Règles et sécurité','https://www.bfu.ch/fr/conseils/faire-du-velo']];

const TONGUES={fr:'Français',de:'Deutsch',it:'Italiano',en:'English'};
const THEMES={auto:'Automatique',light:'Clair',dark:'Sombre'};
const WHERE={granted:'Autorisée',denied:'Bloquée',prompt:'À autoriser',none:'Absente'};
// Where the way back of a page leads, when it is not the first list.
const PARENT={privacy:'data',install:'help'};
// The two grounds of the map, drawn small.
const GROUNDS=[['plan','Plan'],['satellite','Satellite']];
const picture=name=>svg('svg',{viewBox:'0 0 120 64','aria-hidden':'true',preserveAspectRatio:'xMidYMid slice'},svg('path',{class:'g1',d:'M0 0h120v64H0z'}),svg('path',{class:'g2',d:'M0 0h46c4 10-4 15-14 19S10 26 0 37z'}),svg('path',{class:'g3',d:'M78 0h42v26c-14 7-27 5-36-2-6-6-9-14-6-24z'}),svg('path',{class:'g4',d:'M0 54c16-1 26-8 40-7s20 10 36 9 28-9 44-12v20H0z'}),svg('path',{class:'g5',d:'M-4 48C20 46 30 22 56 27s34 24 70 6'}));
// The device may ask for calm; the rider can still choose otherwise here.
const still=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
export function createSettings({onErase,onTrips,onTour,onLanguage,onUnblock,onEmergency}){
  const view=$('view-settings'),settings=window.bikeviewSettings;let page='home';
  const choice=(name,title,options)=>make('div','setting',make('h3',null,title),segments(title,options,settings.get(name),value=>name==='theme'?soften(()=>settings.set(name,value)):settings.set(name,value)));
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
      const me=cleanMe(copy.me);state.me={name:state.me.name||me.name,bio:state.me.bio||me.bio};
      if(![state.save(),state.keepMe()].every(Boolean))throw Error('Storage refused');
      const lost=sent-rides.length-log.length,left=extra.length-room.length;
      toast([`Copie restaurée. Balades ajoutées : ${added}. Vélos ajoutés : ${room.length}.`,known&&`Déjà présentes et gardées telles quelles : ${known}.`,lost&&`Ignorées, car illisibles, en double ou en trop : ${lost}.`,left&&`Vélos en trop, 20 au maximum : ${left}.`].filter(Boolean).join(' '));
    }catch{toast('L’appareil a refusé d’enregistrer la copie.');}
  }});
  const open=(name,side=1)=>swap(view,()=>{page=name;draw();},{side});
  const group=(...rows)=>make('ul','rows',rows.filter(Boolean).map(row=>make('li',null,row))),back=title=>head(title,iconButton('back','Retour aux réglages',()=>open(PARENT[page]??'home',-1)));
  const link=(mark,name,note,href)=>make('a',{class:'row',href,target:'_blank',rel:'noopener noreferrer'},mark&&icon(mark),make('span','text',make('strong',null,name),note&&make('small',null,note)),icon('next'));
  // The wishes of the next rides: the same as on the first page, kept in the same place.
  const trips=()=>({quiet:'calm',ground:'any',sky:true,...read('plan',{})}),wish=(name,value)=>{write('plan',{...read('plan',{}),[name]:value});onTrips();};
  function hear(){if(!window.speechSynthesis)return;speechSynthesis.cancel();const words=new SpeechSynthesisUtterance(say('Dans {0} mètres, tournez à droite',100));words.lang=language()==='fr'?'fr-FR':locale();speechSynthesis.speak(words);}
  const words=(...texts)=>texts.map(text=>make('p','note',text));
  const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  async function locate(){
    if(place.state==='denied'){onUnblock();return;}
    try{await find({fresh:true});toast('Position autorisée et trouvée.');}catch{if(place.state==='denied')onUnblock();else toast('Position introuvable. Réessayez dehors.');}
  }
  async function setup(){
    const offer=api.install;if(offer){api.install=null;try{await offer.prompt();if((await offer.userChoice)?.outcome==='accepted'){draw();return;}}catch{}}
    open('install');
  }
  const PAGES={
    install:()=>[back('Installer l’app'),...words('BikeView s’ajoute à l’écran d’accueil comme une app. Elle s’ouvre en plein écran et garde mieux vos données et vos autorisations.'),
      make('ol','steps',(device()==='ios'?['Ouvrez cette page dans Safari.','Touchez le bouton Partager.','Choisissez « Sur l’écran d’accueil ».']:['Ouvrez le menu du navigateur.','Choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».']).map(text=>make('li',null,text)))],
    home:()=>{const {quiet}=trips();return [head('Réglages'),
      group(opener('user','Compte',accountState(),()=>openAccount())),
      group(opener('look','Carte et apparence',THEMES[settings.get('theme')],()=>open('look')),opener('globe','Langue',TONGUES[language()],()=>open('lang'))),
      group(opener('road','Trajets',QUIET[quiet]??QUIET.calm,()=>open('trips')),opener('bike','Pendant la balade',settings.get('awake')==='on'?'Écran allumé':'En poche',()=>open('ride')),opener('pin','Position',WHERE[place.state],locate)),
      group(opener('sos','Aide et urgence','112, 144',()=>open('help')),opener('lock','Données et confidentialité','',()=>open('data')),opener('info','À propos',VERSION,()=>open('about'))),
      make('footer','beta',bicycle(),make('p',null,make('strong',null,`BikeView Switzerland ${VERSION}`),make('span','tag','Version bêta')),make('p','note','En test : des erreurs sont possibles.'))];},
    trips:()=>[back('Trajets'),make('div','card',wishes(state.bike??{kind:'e25'},trips(),wish)),
      state.bike?.battery&&make('div','card',make('h3',null,'Calcul de l’autonomie'),segments('Calcul de l’autonomie',[['on','Avec la météo','cloud'],['off','Vélo seul','bike']],trips().sky!==false?'on':'off',value=>wish('sky',value==='on')),make('p','note','Avec la météo, le vent et la température prévus comptent aussi.')),
      make('div','card',make('h3',null,'Couleurs du trajet'),segments('Couleurs du trajet',[['slope','Pente'],['ground','Revêtement']],settings.get('line'),value=>settings.set('line',value))),
      ...words('Ces choix servent pour vos prochaines recherches. Vous pouvez les changer pour chaque balade.')],
    help:()=>[back('Aide et urgence'),group(opener('sos','Numéros d’urgence','112, 144, 1414',onEmergency)),
      group(opener('book','Revoir la présentation','',onTour),!installed()&&opener('install','Installer l’app','',setup)),
      group(link('warn','Signaler un problème','Sur GitHub','https://github.com/Boyhood-D/bikeview/issues'))],
    lang:()=>[back('Langue'),make('ul','rows answers',[['auto','Langue de l’appareil'],...Object.entries(TONGUES)].map(([code,name])=>make('li',null,make('button',{type:'button',class:'row',lang:code==='auto'?null:code,'aria-pressed':String(settings.get('lang')===code),onclick(){swap(view,()=>{onLanguage(code);draw();},{side:0});}},make('strong',null,name),icon('check')))))],
    look:()=>[back('Carte et apparence'),
      make('div',{class:'grounds',role:'group','aria-label':'Fond de carte'},GROUNDS.map(([name,label])=>make('button',{type:'button','aria-pressed':String(settings.get('base')===name),onclick(){for(const one of this.parentElement.children)one.setAttribute('aria-pressed',String(one===this));settings.set('base',name);}},make('span','ground-'+name,picture(name)),label))),
      make('p','note','Les photos satellite de swisstopo utilisent plus de données mobiles.'),
      make('div','rows settings',choice('theme','Apparence',Object.entries(THEMES)),choice('text','Taille du texte',[['normal','Normale'],['large','Grande']])),
      group(turn('overlay','Itinéraires de La Suisse à vélo','on','off','Les itinéraires officiels, sur la carte'),turn('zoom','Boutons de zoom','on','off','Deux doigts suffisent sur un téléphone')),
      group(turn('opening','Animation d’ouverture'),toggle('Animations',document.documentElement.dataset.motion==='full',on=>settings.set('motion',on?still()?'full':'auto':'reduced'),still()?'Votre appareil demande de les réduire':null))],
    ride:()=>[back('Pendant la balade'),group(turn('awake','Garder l’écran allumé','on','off','Pour un téléphone fixé au guidon'),toggle('Dire les virages à voix haute',settings.get('voice')==='on',on=>{settings.set('voice',on?'on':'off');if(on)hear();else window.speechSynthesis?.cancel();},'Seulement avec l’écran allumé'),'vibrate' in navigator&&turn('vibrate','Vibrer avant un virage')),
      ...words('En poche, l’écran s’éteint et l’app s’arrête avec lui. Votre place est retrouvée dès que vous ressortez le téléphone.')],
    data:()=>[back('Données et confidentialité'),group(opener('lock','Où vont vos données','',()=>open('privacy'))),group(make('button',{type:'button',class:'row',async onclick(){try{download('bikeview-copie.json','application/json',JSON.stringify({app:'bikeview',version:1,bikes:state.bikes,rider:state.rider,me:state.me,rides:await all('rides'),log:await all('log')}));toast('Copie créée, sans les photos.');}catch{toast('La copie a échoué.');}}},icon('save'),make('span','text',make('strong',null,'Créer une copie'),make('small',null,'Profil, vélos, balades et journal, sans les photos'))),
        make('button',{type:'button',class:'row',onclick:()=>input.click()},icon('folder'),make('span','text',make('strong',null,'Restaurer une copie'),make('small',null,'Ce qui existe déjà est gardé')))),input,
      ...words(cloud.account?.verified?'Vos données sont sur cet appareil et dans votre compte.':'Tout est seulement sur cet appareil. Le navigateur peut l’effacer si vous videz ses données : créez un compte ou gardez une copie.'),
      group(make('button',{type:'button',class:'row danger',async onclick(){if(cloud.account?.verified){openAccount('erase');return;}if(!await ask('Tout effacer ?','Profil, vélos, photos, balades et réglages seront effacés de cet appareil. C’est définitif.','Tout effacer'))return;try{if(cloud.account)await signOut(true);await erase();onErase();}catch{toast('L’effacement a échoué.');}}},icon('trash'),make('strong',null,'Tout effacer')))],
    privacy:()=>[back('Où vont vos données'),make('h3',null,'Votre position'),...words('Elle est lue à l’ouverture pour placer le départ, puis pendant la balade. Vous pouvez la refuser. La carte affichée autour de vous révèle votre zone à geo.admin.ch, dès l’ouverture. Un trajet calculé depuis « Ma position » envoie ce point à brouter.de, et arrondi à 100 mètres environ à geo.admin.ch pour le nom du lieu.'),
      make('h3',null,'Sans compte'),...words('Votre prénom, votre texte, vos vélos, votre poids, vos photos, vos balades et vos derniers lieux restent sur cet appareil. Il n’y a ni publicité, ni mesure d’audience.'),
      make('h3',null,'Avec un compte'),...words('Une copie de votre profil, de vos vélos, de vos photos, de vos balades et de vos réglages est gardée par Google Firebase, à Zurich. Vos derniers lieux cherchés n’y vont pas. Une balade peut montrer où vous habitez.','Votre adresse e-mail et votre mot de passe sont gérés par Firebase, qui peut les traiter hors de Suisse. Votre adresse sert seulement au compte.','Seul votre compte peut lire cette copie dans l’app. Le responsable du projet peut techniquement la lire, mais pas votre mot de passe. La copie n’est pas chiffrée de bout en bout.','Supprimer le compte efface la copie en ligne. C’est possible à tout moment, dans « Compte ».'),
      make('h3',null,'Pour calculer une balade'),...words('Les points que vous placez et vos préférences de route vont au serveur d’itinéraires de l’association FOSSGIS, en Allemagne, qui garde des journaux. S’il ne répond pas ou près de la frontière, ils vont à brouter.de, en Allemagne aussi, qui garde ses journaux environ deux semaines.'),
      make('h3',null,'Pour la carte et les lieux'),...words('Les lieux cherchés, les points touchés et la zone affichée vont à geo.admin.ch, le service de la Confédération. Ouvrir une balade y envoie aussi sa zone, pour trouver les gares et les fermetures.'),
      make('h3',null,'Pour la voix'),...words('Les virages dits à voix haute utilisent la voix du navigateur, qui peut traiter le texte en ligne.'),
      make('h3',null,'Pour la météo'),...words('Quelques points du trajet, arrondis à 100 mètres environ, vont à Open-Meteo.','Ces services voient votre adresse IP, comme tout site que vous ouvrez.')],
    about:()=>[back('À propos'),group(link('info',`Version ${VERSION}`,'Voir les nouveautés','https://github.com/Boyhood-D/bikeview/releases')),...words('BikeView est un projet personnel, gratuit et au code ouvert, sans lien avec les services et les marques cités. Il est en version bêta.'),
      make('h3',null,'Sources et licences'),make('ul','rows',SOURCES.map(([name,text,href])=>make('li',null,make('a',{class:'row',href,target:'_blank',rel:'noopener noreferrer'},make('span','text',make('strong',null,name),make('small',null,text)),icon('next'))))),
      make('h3',null,'Votre responsabilité'),...words('BikeView ne remplace ni les panneaux, ni votre jugement, ni un avis médical. Un itinéraire peut être faux, fermé, enneigé ou interdit à votre vélo. Les fermetures affichées ne concernent que les itinéraires officiels.')],
  };
  function draw(){view.replaceChildren(...PAGES[page]().filter(Boolean));}
  const api={draw,home(){page='home';draw();},install:null};
  return api;
}
