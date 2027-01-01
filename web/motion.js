// How things move. Same curves everywhere, short, and nothing moves when the rider asked for calm.
export const calm=()=>document.documentElement.dataset.motion==='reduced';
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
  if(!ghost){if(!document.hidden)view.animate([{opacity:0},{opacity:1}],{duration:120});return;}
  leaving=ghost;scroller.append(ghost);
  const done=()=>{ghost.remove();if(leaving===ghost)leaving=null;};
  ghost.animate([{opacity:1,transform:'none'},{opacity:0,transform:`translateX(${side*-22}px)`}],{duration:150,easing:OUT,fill:'forwards'}).finished.then(done,done);
  view.animate([{opacity:0,transform:`translateX(${side*34}px)`},{opacity:1,transform:'none'}],{duration:340,easing:OUT});
}
// The parts of a result come up one after the other, once.
export function cascade(parts){
  if(calm()||document.hidden)return;
  [...parts].slice(0,8).forEach((part,i)=>part.animate([{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'none'}],{duration:380,delay:40*i,easing:OUT,fill:'backwards'}));
}
export const settle=(element,frames,duration=260)=>calm()||document.hidden?null:element.animate(frames,{duration,easing:MOVE});
