// The panel: a sheet dragged between three heights on a phone, a fixed column elsewhere.
// The drag and its resistance come from RailView.
import {say} from './lang.js';
import {$} from './dom.js';

export function createSheet({onChange}){
  const panel=$('panel'),grip=$('grip'),scroller=$('scroller'),tools=document.querySelector('.tools'),legend=$('legend');
  const isSheet=()=>getComputedStyle(grip).display!=='none';
  let stop='half',offset=0,drag=null;
  const calm=()=>document.documentElement.dataset.motion==='reduced';
  function offsets(){
    const full=panel.offsetHeight,screen=innerHeight;
    return {full:0,half:Math.max(0,full-Math.round(screen*(screen<620?.7:.56))),peek:Math.max(0,full-Math.min(226,screen*.4))};
  }
  function place(value){
    offset=value;panel.style.transform=`translateY(${value}px)`;
    const open=1-value/Math.max(1,offsets().half);
    tools.style.opacity=Math.max(0,Math.min(1,1-open*2.2));tools.style.visibility=open>.46?'hidden':'';legend.style.opacity=tools.style.opacity;legend.style.visibility=tools.style.visibility;
  }
  function tell(){
    if(isSheet()){const all=offsets();onChange({left:28,right:80,top:44,bottom:panel.offsetHeight-Math.max(all[stop],all.half)+96});}
    else onChange({left:panel.offsetLeft+panel.offsetWidth+36,right:84,top:60,bottom:48});
  }
  function set(next,{instant=false}={}){
    stop=next;drag=null;
    panel.classList.remove('dragging');
    if(!isSheet()){panel.style.transform=tools.style.cssText=legend.style.cssText='';scroller.style.paddingBottom='';panel.classList.remove('full');tell();return;}
    panel.classList.toggle('full',next==='full');panel.classList.toggle('instant',instant||calm());
    const target=offsets()[next];
    place(target);scroller.style.paddingBottom=`calc(${target}px + var(--foot) + env(safe-area-inset-bottom))`;
    grip.setAttribute('aria-expanded',String(next!=='peek'));grip.setAttribute('aria-label',say(next==='full'?'Réduire le panneau':'Agrandir le panneau'));
    tell();
  }
  function move(x,y,time){
    const dy=y-drag.y;
    if(!drag.moved){
      if(Math.abs(dy)<7&&Math.abs(x-drag.x)<7)return false;
      // Sideways moves belong to the page; an open sheet scrolls its content first.
      if(!drag.free&&(Math.abs(x-drag.x)>Math.abs(dy)||stop==='full'&&(dy<0||scroller.scrollTop>0))){drag=null;return false;}
      drag.moved=true;drag.y=y;panel.classList.add('dragging');return true;
    }
    drag.trail.push([y,time]);if(drag.trail.length>6)drag.trail.shift();
    const wanted=drag.start+dy,limit=offsets().peek,resist=over=>over*110/(200+Math.abs(over));
    place(wanted<0?resist(wanted):wanted>limit?limit+resist(wanted-limit):wanted);
    return true;
  }
  function end(time){
    if(!drag?.moved){drag=null;return false;}
    const [y0,t0]=drag.trail[0]??[0,0],[y1,t1]=drag.trail.at(-1)??[0,0];
    const aim=offset+(time-t1>80?0:(y1-y0)/Math.max(16,t1-t0))*190,all=offsets();
    set(Object.keys(all).reduce((best,name)=>Math.abs(all[name]-aim)<Math.abs(all[best]-aim)?name:best,'peek'));
    return true;
  }
  panel.addEventListener('touchstart',event=>{
    if(!isSheet()||event.touches.length>1||event.target.closest('input,select,textarea,.chart')){if(drag)set(stop);return;}
    const {clientX:x,clientY:y}=event.touches[0];drag={x,y,start:offset,free:!scroller.contains(event.target),moved:false,trail:[]};
  },{passive:true});
  panel.addEventListener('touchmove',event=>{if(drag&&move(event.touches[0].clientX,event.touches[0].clientY,event.timeStamp)&&event.cancelable)event.preventDefault();},{passive:false});
  panel.addEventListener('touchend',event=>{if(end(event.timeStamp)&&event.cancelable)event.preventDefault();},{passive:false});
  panel.addEventListener('touchcancel',()=>{if(drag)set(stop);},{passive:true});
  grip.addEventListener('click',()=>set(stop==='full'?'peek':stop==='peek'?'half':'full'));
  scroller.addEventListener('wheel',event=>{if(isSheet()&&stop!=='full'&&event.deltaY>0)set('full');},{passive:true});
  scroller.addEventListener('focusin',event=>{if(isSheet()&&stop!=='full'&&event.target.matches('input:not([type=range],[type=checkbox]),:focus-visible'))set('full');});
  const app=panel.parentElement;app.addEventListener('scroll',()=>{app.scrollTop=app.scrollLeft=0;});
  addEventListener('resize',()=>set(stop,{instant:true}));
  return {set,stop:()=>isSheet()?stop:'side'};
}
