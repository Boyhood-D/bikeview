// The saved rides, and those that were ridden.
import {$,make,named,icon,head,segments,iconButton,toast,ask,steady,km,metres,duration} from './dom.js';
import {all,put,remove,cleanRide,cleanLog} from './store.js';
import {say,locale} from './lang.js';
import {sleeper} from './mascot.js';
import {turnTo,shut} from './motion.js';
import {fromGpx,climb,haversine} from './route.js';

const near=points=>haversine(points[0],points.at(-1))<300;

const date=value=>new Date(value).toLocaleDateString(locale(),{day:'numeric',month:'long',year:'numeric'});

export function createRides({onOpen,onPlan}){
  const view=$('view-rides');let part='saved',turn=0,many=100;
  const input=make('input',{type:'file',accept:'.gpx,application/gpx+xml',hidden:true,async onchange(){
    const file=this.files[0];this.value='';if(!file)return;
    try{
      if(file.size>1e7)throw Error('Too large');
      const points=fromGpx(await file.text()),{ascent,descent}=climb(points);
      const entry={id:crypto.randomUUID(),name:file.name.replace(/\.gpx$/i,'').slice(0,60)||'Balade importée',date:Date.now(),route:{points,distance:points.at(-1).dist,heights:points.heights,ascent,descent,surfaces:{paved:0,gravel:0,rough:0,unknown:1},turns:[],ways:{path:0,main:0,cycle:0}}};
      try{await put('rides',entry);}catch{toast('L’appareil refuse d’enregistrer la balade. La place manque peut-être.');return;}
      part='saved';await draw();toast(points.heights?'Balade importée.':'Balade importée, mais sans altitudes : la montée et la batterie ne seront pas calculées.');
    }catch(error){if(error.message==='Tracés séparés'){toast('Ce fichier contient plusieurs tracés séparés. Importez-les un par un.');return;}toast('Ce fichier GPX n’est pas lisible ou est loin de la Suisse.');}
  }});
  async function draw(wanted){
    if(wanted==='ridden')part=wanted;
    const mine=++turn,section=part;let rides=[],log=[];
    try{if(section==='saved')rides=await all('rides');else log=await all('log');}catch{if(mine!==turn)return;view.replaceChildren(head('Mes balades'),make('p','note','L’appareil refuse l’accès aux balades enregistrées. La navigation privée peut en être la cause.'));return;}
    if(mine!==turn)return;
    rides=rides.map(cleanRide).filter(Boolean).sort((a,b)=>b.date-a.date);log=log.map(cleanLog).filter(Boolean).sort((a,b)=>b.date-a.date);
    const bin=(table,entry,name,done)=>iconButton('trash',say('Supprimer {0}',name),async event=>{
      const row=event.currentTarget.closest('li');
      if(!await ask('Supprimer ?',say('{0} sera effacé de cet appareil.',name),'Supprimer'))return;
      try{await remove(table,entry.id);await shut(row);draw();toast(done,{label:'Annuler',run:()=>put(table,entry).then(()=>draw(),()=>toast('La balade n’a pas pu être remise.'))});}catch{toast('La suppression a échoué.');}
    });
    const year=new Date().getFullYear(),done=log.filter(({date})=>new Date(date).getFullYear()===year),sum=key=>done.reduce((total,ride)=>total+(ride[key]??0),0);
    const saved=()=>[rides.length?make('ul','rows',rides.map(ride=>make('li',null,make('button',{type:'button',class:'row',onclick:()=>onOpen(ride)},icon(ride.route.points.length&&near(ride.route.points)?'loop':'way'),make('span','text',make('strong',null,named(ride.name)),make('small',null,`${km(ride.route.distance)}${ride.route.heights===false?'':`, ${metres(ride.route.ascent)} de montée`}`))),bin('rides',ride,ride.name,'Balade supprimée.')))):
        make('div','scene',sleeper(),make('h3',null,'Aucune balade pour l’instant'),make('p','note','Enregistrez un itinéraire pour le retrouver ici, même sans connexion. Le fond de carte a besoin d’internet.'),make('button',{type:'button',class:'main-action',onclick:onPlan},'Préparer une balade')),
      make('button',{type:'button',class:'quiet',onclick:()=>input.click()},icon('folder'),'Importer un fichier GPX')];
    const ridden=()=>[log.length?[make('div','card',make('h3',null,say('En {0}',String(year))),make('dl','facts',[['Distance',km(sum('distance'))],['Montée',metres(sum('ascent'))],['Sorties',String(done.length)]].map(([name,value])=>make('div',null,make('dt',null,name),make('dd',null,value))))),
        make('ul','rows',log.slice(0,many).map(ride=>make('li',null,make('div','row',icon('check'),make('span','text',make('strong',null,named(ride.name)),make('small',null,`${date(ride.date)}, ${km(ride.distance)}, ${duration(ride.seconds)}${ride.used?`, ${ride.used} % de batterie`:''}`))),bin('log',ride,ride.name,'Sortie supprimée.')))),log.length>many&&make('button',{type:'button',class:'quiet',onclick(){many+=100;draw();}},'Voir les sorties plus anciennes')]:
        make('div','scene',sleeper(),make('h3',null,'Aucune sortie pour l’instant'),make('p','note','Démarrez une balade, puis terminez-la : elle s’ajoute ici avec sa distance et sa durée.'),make('button',{type:'button',class:'main-action',onclick:onPlan},'Préparer une balade'))];
    steady(view,()=>view.replaceChildren(...[
      head('Mes balades'),input,
      segments('Mes balades',[['saved','Enregistrées'],['ridden','Effectuées']],part,value=>{part=value;draw().then(()=>turnTo(view,value==='ridden'?1:-1));}),
      ...(part==='saved'?saved():ridden()),
    ].flat(2).filter(Boolean)));
  }
  return {draw};
}
