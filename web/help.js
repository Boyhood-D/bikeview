// Two windows that must be found fast: how to allow the position, and who to call.
import {$,make,icon,iconButton,deeds,toast,clock as hour} from './dom.js';
import {place,find,device,swissGrid} from './place.js';
import {say} from './lang.js';

const STEPS={
  ios:['Ouvrez Réglages, puis Confidentialité et sécurité, puis Service de localisation.','Touchez « Sites web Safari » et choisissez « Lorsque l’app est active ».','Dans Safari, touchez le bouton à gauche de l’adresse, puis les réglages du site, et mettez Position sur « Autoriser ».'],
  android:['Vérifiez que la localisation du téléphone est allumée.','Dans le navigateur, touchez l’icône à gauche de l’adresse, puis « Autorisations ».','Mettez Position sur « Autoriser ». Évitez « Cette fois-ci » : la question reviendrait.'],
  desk:['Cliquez sur l’icône à gauche de l’adresse.','Mettez Position sur « Autoriser », puis rechargez la page.'],
};
function open(title,...content){
  const dialog=$('notice');dialog.oncancel=null;
  dialog.replaceChildren(make('div','head',make('h2',{id:'notice-title'},title),iconButton('close','Fermer',()=>dialog.close())),...content.flat().filter(Boolean));
  if(!dialog.open)dialog.showModal();
}
export function unblock(){
  open('Autoriser la position',make('p',null,'Le navigateur ou l’appareil bloque la position. Voici comment la débloquer :'),
    make('ol','steps',STEPS[device()].map(text=>make('li',null,text))),
    make('p','note','Elle sert à placer le départ et à vous suivre. Ce qui est envoyé est expliqué dans Réglages, Données et confidentialité.'),
    make('button',{type:'button',class:'main-action',async onclick(){try{await find({fresh:true});$('notice').close();toast('Position autorisée.');}catch{toast(place.state==='granted'?'Position introuvable. Réessayez dehors.':'La position est encore bloquée.');}}},'Réessayer'));
}
const CALLS=[['144','Ambulance'],['112','Urgences, numéro européen'],['1414','Rega, secours par hélicoptère'],['117','Police']];
export function emergency(){
  const where=make('div',{class:'card fill',role:'status'},make('p','note','Recherche de votre position…'));let text='';
  function tell(){
    const {last}=place;if(!last){if(text){text='';where.replaceChildren(make('p','note','Position introuvable. Décrivez l’endroit : commune, route, panneaux.'));}return;}
    const {east,north}=swissGrid(last),split=value=>String(value).replace(/\B(?=(\d{3})+$)/g,'’'),grid=`${split(east)} / ${split(north)}`,degrees=`${last.lat.toFixed(5)}, ${last.lon.toFixed(5)}`,old=Date.now()-last.time>12e4;
    const before=text;text=[grid+' (LV95)',degrees+' (WGS84)',say('À {0} m près, lue à {1}.',Math.round(last.accuracy),hour(new Date(last.time))),old&&say('Attention, position ancienne : {0}.',hour(new Date(last.time)))].filter(Boolean).join('\n');if(text===before)return;
    where.replaceChildren(make('h3',null,'Votre position'),make('p','grid',grid),make('p','note',say('Coordonnées suisses. GPS : {0}',degrees)),
      make('p',{class:old?'note no':'note'},old?say('Attention, position ancienne : {0}.',hour(new Date(last.time))):say('À {0} m près, lue à {1}.',Math.round(last.accuracy),hour(new Date(last.time)))));
  }
  open('Urgence',make('ul','rows flat calls',CALLS.map(([number,name])=>make('li',null,make('a',{class:'row',href:'tel:'+number},icon('phone'),make('b',null,number),make('span','text',make('small',null,name)))))),where,
    deeds(['copy','Copier la position',async()=>{tell();if(!text){toast('Position introuvable. Réessayez dehors.');return;}try{await navigator.clipboard.writeText(text);toast('Position copiée.');}catch{toast('La copie a échoué.');}}],navigator.share&&['share','Envoyer la position',()=>{tell();if(text)navigator.share({text}).catch(()=>{});else toast('Position introuvable. Réessayez dehors.');}]),
    make('p','note','Dites où vous êtes, ce qui s’est passé et combien de personnes sont blessées. Restez en ligne.'));
  // While it is open, it follows the rider and says when the position grows old.
  const clock=setInterval(()=>where.isConnected&&$('notice').open?tell():clearInterval(clock),5000);
  tell();find({fresh:true}).then(tell,()=>{if(!place.last)where.replaceChildren(make('p','note','Position introuvable. Décrivez l’endroit : commune, route, panneaux.'));});
}
