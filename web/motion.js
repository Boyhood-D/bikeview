// How things move. Same curves everywhere, short, and nothing moves when the rider asked for calm.
export const calm=()=>document.documentElement.dataset.motion==='reduced';
// A device can ask for calm without its owner knowing: it is said once, and can be changed.
export const unasked=()=>matchMedia('(prefers-reduced-motion: reduce)').matches&&window.bikeviewSettings.get('motion')==='auto';
const OUT='cubic-bezier(.23,1,.32,1)',MOVE='cubic-bezier(.32,.72,0,1)';

// One page follows another: a picture of the old one leaves while the new one comes, from the side it lives on.
let leaving=null;
export function swap(view,change,{side=1,from=view}={}){
  const scroller=view.parentElement;leaving?.remove();leaving=null;
  let ghost=null;
  if(!calm()&&!document.hidden&&!from.hidden&&from.childElementCount){
    const top=from.offsetTop-scroller.scrollTop;
    ghost=from.cloneNode(true);ghost.classList.add('gone');ghost.inert=true;ghost.setAttribute('aria-hidden','true');
    for(const part of [ghost,...ghost.querySelectorAll('[id]')])part.removeAttribute('id');
    ghost.style.top=top+'px';
  }
  change();scroller.scrollTop=0;
  if(!ghost){if(!calm()&&!document.hidden)view.animate([{opacity:0},{opacity:1}],{duration:120});return;}
  leaving=ghost;scroller.append(ghost);
  const done=()=>{ghost.remove();if(leaving===ghost)leaving=null;};
  ghost.animate([{opacity:1,transform:'none'},{opacity:0,transform:`translateX(${side*-22}px)`}],{duration:150,easing:OUT,fill:'forwards'}).finished.then(done,done);
  file(view.children,side);
}
// The parts of a page come in one just behind the other, so the eye follows from top to bottom.
export function file(parts,side=1,{far=34,wait=28}={}){
  if(calm()||document.hidden)return;
  [...parts].forEach((part,i)=>part.animate([{opacity:0,transform:side?`translateX(${side*far}px)`:'translateY(18px)'},{opacity:1,transform:'none'}],{duration:360,delay:50+wait*Math.min(i,9),easing:OUT,fill:'backwards'}));
  lines(parts);
}
// The lines of a list follow one another.
function lines(parts){
  let i=0;for(const part of parts)for(const row of part.matches('.rows,.folds')?part.children:part.querySelectorAll('.rows>li')){if(i>11)return;row.animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:340,delay:90+32*i++,easing:OUT,fill:'backwards'});}
}
// What was on screen leaves on its own, above the page that takes its place.
export function depart(part,holder,side=1,box=part?.getBoundingClientRect()){
  if(!part||calm()||document.hidden)return;
  const ghost=part.cloneNode(true),room=holder.getBoundingClientRect();
  for(const one of [ghost,...ghost.querySelectorAll('[id]')])one.removeAttribute('id');
  ghost.inert=true;ghost.setAttribute('aria-hidden','true');ghost.classList.add('ghost');
  Object.assign(ghost.style,{left:box.left-room.left+'px',top:box.top-room.top+'px',width:box.width+'px'});
  holder.append(ghost);const done=()=>ghost.remove();
  ghost.animate([{opacity:1,transform:'none'},{opacity:0,transform:`translateX(${side*-30}px)`}],{duration:170,easing:OUT,fill:'forwards'}).finished.then(done,done);
}
// The parts of a result come up one after the other, once.
export function cascade(parts){
  if(calm()||document.hidden)return;
  [...parts].slice(0,8).forEach((part,i)=>part.animate([{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'none'}],{duration:380,delay:40*i,easing:OUT,fill:'backwards'}));
}
export const settle=(element,frames,duration=260)=>calm()||document.hidden?null:element.animate(frames,{duration,easing:MOVE});

// The marks slide in from the side of the choice that was touched, and the figures of the page fill up, once.
export function turnTo(view,side=1){
  if(calm()||document.hidden)return;
  const parts=[...view.children],from=parts.findLastIndex(part=>part.matches('.segments'));
  parts.slice(from+1).forEach(part=>part.animate([{opacity:0,transform:`translateX(${side*26}px)`},{opacity:1,transform:'none'}],{duration:320,easing:OUT}));
  lines(parts.slice(from+1));enliven(view);
}
export function enliven(view){
  if(calm()||document.hidden)return;
  const grow=(list,from,wait=0)=>view.querySelectorAll(list).forEach((part,i)=>part.animate([from,{}],{duration:620,delay:120+wait*i,easing:OUT,fill:'backwards'}));
  grow('.gauge i,.mix i',{transform:'scaleX(0)'},60);grow('.week i',{transform:'scaleY(0)'},45);grow('.chart svg',{clipPath:'inset(-20px 100% -20px 0)'});grow('.weather li',{opacity:0,transform:'translateY(10px)'},35);
}
// A figure that changed rolls to its new value. Its text is the new one at once.
const figures=new Map();
export function roll(element,name){
  const now=element.textContent,was=figures.get(name);figures.set(name,now);
  if(!was||was===now||calm()||document.hidden)return element;
  const up=parseFloat(now.replace(/[^\d.]/g,''))>=parseFloat(was.replace(/[^\d.]/g,''))?1:-1;
  element.animate([{opacity:0,transform:`translateY(${up*45}%)`},{opacity:1,transform:'none'}],{duration:300,easing:OUT});
  return element;
}
export const pop=element=>{if(element&&!calm())element.animate([{transform:'scale(.6)'},{transform:'scale(1.28)',offset:.45},{transform:'none'}],{duration:420,easing:OUT});};
// What is deleted closes its place before the list is written again.
export async function shut(row){
  if(!row?.isConnected||calm()||document.hidden)return;
  row.style.overflow='hidden';
  await row.animate([{height:row.offsetHeight+'px',opacity:1},{height:0,opacity:0}],{duration:240,easing:MOVE,fill:'forwards'}).finished.catch(()=>{});
}
// A small burst for a ride or a workout that is done.
export function burst(holder){
  if(calm()||document.hidden)return;
  const box=document.createElement('i');box.className='burst';box.setAttribute('aria-hidden','true');holder.prepend(box);
  const all=Array.from({length:18},(_,i)=>{
    const dot=document.createElement('i'),angle=i/18*2*Math.PI,far=70+i%3*34;box.append(dot);
    return dot.animate([{transform:'translate(0,0) scale(0)',opacity:1},{transform:`translate(${Math.cos(angle)*far}px,${Math.sin(angle)*far*.8}px) scale(1)`,opacity:1,offset:.55},{transform:`translate(${Math.cos(angle)*far*1.1}px,${Math.sin(angle)*far*.8+46}px) scale(.5)`,opacity:0}],{duration:1000,delay:180,easing:OUT,fill:'both'}).finished;
  });
  Promise.allSettled(all).then(()=>box.remove());
}
// Light to dark, or a plan to a photo: one picture fades into the other.
export function soften(change){if(calm()||!document.startViewTransition)change();else document.startViewTransition(change);}
// A new colour spreads over the page from the place that was touched.
export function spread(from,change){
  if(calm()||!document.startViewTransition){change();return;}
  const {left,top,width,height}=from.getBoundingClientRect(),x=left+width/2,y=top+height/2,far=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y)),root=document.documentElement;
  root.classList.add('spreading');
  const turn=document.startViewTransition(change),done=()=>root.classList.remove('spreading');turn.finished.then(done,done);
  turn.ready.then(()=>root.animate({clipPath:[`circle(0 at ${x}px ${y}px)`,`circle(${far}px at ${x}px ${y}px)`]},{duration:620,easing:MOVE,pseudoElement:'::view-transition-new(root)'}),()=>{});
}
// What is shown in one place gives way to the next thing, softly.
export function swapIn(holder,next,quiet=false){holder.replaceChildren(next);if(!calm()&&!document.hidden)next.animate([{opacity:0,transform:quiet?'none':'scale(.94)'},{opacity:1,transform:'none'}],{duration:320,easing:OUT});}
// A picture that was chosen grows from the middle, with a ring that spreads behind it.
export function ripple(holder,picture){
  if(calm()||document.hidden)return;
  picture.animate([{transform:'scale(.5) rotate(-14deg)',opacity:0},{transform:'scale(1.09) rotate(3deg)',opacity:1,offset:.55},{transform:'none'}],{duration:520,easing:OUT});
  const ring=document.createElement('i');ring.className='ring';holder.prepend(ring);const done=()=>ring.remove();
  ring.animate([{transform:'scale(.8)',opacity:.7},{transform:'scale(1.55)',opacity:0}],{duration:700,easing:OUT}).finished.then(done,done);
}
// A mark that slides to another choice stretches on the way, like a drop.
export const stretch=mark=>{if(mark&&!calm()&&!document.hidden)mark.animate([{scale:'1 1'},{scale:'1.14 .86',offset:.35},{scale:'1 1'}],{duration:420,easing:OUT});};
