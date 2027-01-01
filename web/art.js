// The bicycle of BikeView, seen from the side.
import {svg} from './dom.js';
const line=(d,width=5,props={})=>svg('path',{d,fill:'none','stroke-width':width,...props});
const wheel=x=>svg('g',{class:'wheel'},svg('circle',{cx:x,cy:50,r:17,fill:'none','stroke-width':4.6}),line(`M${x-15} 50h30M${x} 35v30M${x-10.600} 39.400l21.200 21.200M${x+10.600} 39.400l-21.200 21.200`,1.100,{opacity:.55}),svg('circle',{cx:x,cy:50,r:2.600,fill:'currentColor',stroke:'none'}));
export const bicycle=(props={})=>svg('svg',{class:'bicycle',viewBox:'0 0 100 72','aria-hidden':'true',...props},wheel(21),wheel(79),
  svg('g',{class:'frame'},line('M21 50 38 27 70 25 48 50zM38 27l10 23'),line('M36 20l2 7M68 16l11 34')),
  line('M29 19h14M66 16h9q5 0 4 6',5),svg('circle',{cx:48,cy:50,r:4.600,fill:'currentColor',stroke:'none'}));
