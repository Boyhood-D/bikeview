// The saved rides, and those that were ridden.
import {$,make,named,icon,head,iconButton,toast,ask,km,metres,duration} from './dom.js';
import {all,put,remove,cleanRide} from './store.js';
import {say,locale} from './lang.js';
import {sleeper} from './mascot.js';
import {fromGpx,climb} from './route.js';

const date=value=>new Date(value).toLocaleDateString(locale(),{day:'numeric',month:'long',year:'numeric'});

export function createRides({onOpen,onPlan}){
  const view=$('view-rides');
  const input=make('input',{type:'file',accept:'.gpx,application/gpx+xml',hidden:true,async onchange(){
    const file=this.files[0];this.value='';if(!file)return;
    try{
      if(file.size>1e7)throw Error('Too large');
      const points=fromGpx(await file.text()),{ascent,descent}=climb(points);
      const entry={id:crypto.randomUUID(),name:file.name.replace(/\.gpx$/i,'').slice(0,60)||'Balade importée',date:Date.now(),route:{points,distance:points.at(-1).dist,heights:points.heights,ascent,descent,surfaces:{paved:0,gravel:0,rough:0,unknown:1},turns:[],ways:{path:0,main:0,cycle:0}}};
      await put('rides',entry);await draw();toast(points.heights?'Balade importée.':'Balade importée, mais sans altitudes : la montée et la batterie ne seront pas calculées.');
    }catch(error){if(error.message==='Tracés séparés'){toast('Ce fichier contient plusieurs tracés séparés. Importez-les un par un.');return;}toast('Ce fichier GPX n’est pas lisible ou est loin de la Suisse.');}
  }});
  async function draw(){
    let rides=[],log=[];
    try{[rides,log]=await Promise.all([all('rides'),all('log')]);}catch{view.replaceChildren(head('Mes balades'),make('p','note','L’appareil refuse l’accès aux balades enregistrées. La navigation privée peut en être la cause.'));return;}
    rides=rides.map(cleanRide).filter(Boolean).sort((a,b)=>b.date-a.date);log.sort((a,b)=>b.date-a.date);
    const bin=(table,entry,name,done)=>iconButton('trash',say('Supprimer {0}',name),async()=>{
      if(!await ask('Supprimer ?',say('{0} sera effacé de cet appareil.',name),'Supprimer'))return;
      try{await remove(table,entry.id);draw();toast(done,{label:'Annuler',run:()=>put(table,entry).then(draw)});}catch{toast('La suppression a échoué.');}
    });
    view.replaceChildren(...[
      head('Mes balades',iconButton('plus','Importer un fichier GPX',()=>input.click())),input,
      rides.length?make('ul','rows',rides.map(ride=>make('li',null,make('button',{type:'button',class:'row',onclick:()=>onOpen(ride)},make('span','text',make('strong',null,named(ride.name)),make('small',null,`${km(ride.route.distance)}${ride.route.heights===false?'':`, ${metres(ride.route.ascent)} de montée`}`))),bin('rides',ride,ride.name,'Balade supprimée.')))):
        make('div','scene',sleeper(),make('h3',null,'Aucune balade pour l’instant'),make('p','note','Enregistrez un itinéraire pour le retrouver ici, même sans connexion. Le fond de carte a besoin d’internet.'),make('button',{type:'button',class:'main-action',onclick:onPlan},'Préparer une balade')),
      log.length>0&&make('div','section',make('h3',null,'Déjà roulées'),make('ul','rows',log.slice(0,60).map(ride=>make('li',null,make('div','row',make('span','text',make('strong',null,named(ride.name)),make('small',null,`${date(ride.date)}, ${km(ride.distance)}, ${duration(ride.seconds)}${ride.used?`, ${ride.used} % de batterie`:''}`))),bin('log',ride,ride.name,'Sortie supprimée.'))))),
    ].filter(Boolean));
  }
  return {draw};
}
