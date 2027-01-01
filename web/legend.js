// What the colours of the line mean, always beside the map, with the choice between slope and ground.
import {$,make,segments} from './dom.js';
import {SLOPES,GROUNDS,slopeClass} from './map.js';
import {settle} from './motion.js';


const line=()=>window.bikeviewSettings.get('line');
// Only the colours that this route has.
export function tonesOf(route,mode=line()){
  if(mode==='ground'){const seen=new Set((route.grounds??[{kind:'unknown'}]).map(({kind})=>kind));return Object.entries(GROUNDS).filter(([kind])=>seen.has(kind)).map(([kind,{label}])=>({tone:kind,label}));}
  const seen=new Set();let from=route.points[0];
  for(const point of route.points)if(point.dist-from.dist>=100){seen.add(slopeClass(100*(point.ele-from.ele)/(point.dist-from.dist)));from=point;}
  return SLOPES.map(({label},i)=>({tone:'s'+i,label,i})).filter(({i})=>!i||seen.has(i));
}
export const swatches=tones=>tones.map(({tone,label})=>make('span',`tone-${tone}`,make('i'),label));

let shown=null;
export const relegend=()=>legend(shown);
globalThis.addEventListener?.('linechange',relegend);
export function legend(route){
  const box=$('legend'),fresh=box.hidden;shown=route;box.hidden=!route;if(!route)return;
  box.replaceChildren(segments('Couleurs du trajet',[['slope','Pente'],['ground','Revêtement']],line(),mode=>window.bikeviewSettings.set('line',mode)),make('div','legend',swatches(tonesOf(route))));
  if(fresh)settle(box,[{opacity:0,transform:'translateY(-12px)'},{opacity:1,transform:'none'}],360);
}
