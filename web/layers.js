// What the map shows under the route: a plan or photos from the air, and the official cycling routes above.
import {$,make,svg,iconButton,toggle} from './dom.js';

const GROUNDS=[['plan','Plan'],['satellite','Satellite']];
const picture=()=>svg('svg',{viewBox:'0 0 120 64','aria-hidden':'true',preserveAspectRatio:'xMidYMid slice'},svg('path',{class:'g1',d:'M0 0h120v64H0z'}),svg('path',{class:'g2',d:'M0 0h46c4 10-4 15-14 19S10 26 0 37z'}),svg('path',{class:'g3',d:'M78 0h42v26c-14 7-27 5-36-2-6-6-9-14-6-24z'}),svg('path',{class:'g4',d:'M0 54c16-1 26-8 40-7s20 10 36 9 28-9 44-12v20H0z'}),svg('path',{class:'g5',d:'M-4 48C20 46 30 22 56 27s34 24 70 6'}));
export const groundName=()=>Object.fromEntries(GROUNDS)[window.bikeviewSettings.get('base')];

export function createLayers({onOverlay}){
  const dialog=$('layers'),settings=window.bikeviewSettings;
  // A touch beside it closes it: the map is right there to be looked at.
  dialog.addEventListener('click',({target})=>{if(target===dialog)dialog.close();});
  function open(){
    const note=make('p','note'),tell=()=>{const photo=settings.get('base')==='satellite';note.hidden=!photo;};
    dialog.replaceChildren(make('div','head',make('h2',{id:'layers-title'},'Fond de carte'),iconButton('close','Fermer',()=>dialog.close())),
      make('div',{class:'grounds',role:'group','aria-label':'Fond de carte'},GROUNDS.map(([name,label])=>make('button',{type:'button','aria-pressed':String(settings.get('base')===name),onclick(){for(const one of this.parentElement.children)one.setAttribute('aria-pressed',String(one===this));settings.set('base',name);tell();}},make('span','ground-'+name,picture()),label))),
      note,make('ul','rows',make('li',null,toggle('La Suisse à vélo',settings.get('overlay')==='on',onOverlay,'Itinéraires officiels'))));
    note.append(make('span',null,'Photos aériennes de swisstopo. Elles utilisent plus de données mobiles.'));tell();
    dialog.showModal();
  }
  $('layers-open').addEventListener('click',open);
  return {open};
}
