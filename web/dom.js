// Small helpers to build the page without any HTML text.
import {GLYPHS} from './icons.js';
import {say,language,locale} from './lang.js';
import {stretch} from './motion.js';
export const $=id=>document.getElementById(id);

const SPOKEN=new Set(['aria-label','title','placeholder','label']);
// French keeps its double punctuation on the line of the word before.
const french=text=>language()!=='fr'?text:text.replace(/ (?=[?!:;%»])/g,'\u00a0');
export function make(tag,props,...children){
  const element=document.createElement(tag);
  for(const [name,value] of Object.entries(typeof props==='string'?{class:props}:props??{})){
    if(value===undefined||value===null||value===false)continue;
    if(name.startsWith('on'))element.addEventListener(name.slice(2),value);
    else if(name==='class')element.className=value;
    else if(name==='value')element.value=value;
    else element.setAttribute(name,value===true?'':SPOKEN.has(name)?say(value):value);
  }
  element.append(...children.flat(3).filter(child=>child!==null&&child!==undefined&&child!==false).map(child=>typeof child==='string'?french(say(child)):child));
  return element;
}

// A name someone typed stays as it is. Only the names BikeView gives by itself follow the language.
const GIVEN=new Set(['Mon vélo','Mon vélo électrique','Mon vélo 45','Balade','Balade importée']);
export const named=name=>document.createTextNode(GIVEN.has(name)?say(name):name);

// Arrows and signs stay plain strokes: they are read at a glance on the road.
const ICONS={
  close:['M6 6l12 12M18 6 6 18'],
  back:['M15 5l-7 7 7 7'],
  next:['M9 5l7 7-7 7'],
  plus:['M12 5v14M5 12h14'],
  minus:['M5 12h14'],
  check:['M5 12.500 10 17.500 19 7'],
  left:['M19 20v-7a4 4 0 0 0-4-4H5M9.500 4.500 5 9l4.500 4.500'],
  right:['M5 20v-7a4 4 0 0 1 4-4h10M14.500 4.500 19 9l-4.500 4.500'],
  straight:['M12 21V4M6.500 9.500 12 4l5.500 5.500'],
  turn:['M17 20V9a5 5 0 0 0-10 0v8M3.500 13.500 7 17l3.500-3.500'],
  round:['M12 21v-5M12 6a5 5 0 1 0 0 10 5 5 0 0 0 0-10z','M17 11l3-3M12 6l2.500-2.500'],
};
export function icon(name){
  const glyph=GLYPHS[name],picture=svg('svg',{viewBox:glyph?'0 0 256 256':'0 0 24 24','aria-hidden':'true',...glyph&&{class:'glyph i-'+name}});
  if(glyph)picture.append(svg('path',{class:'soft',d:glyph[0]}),svg('path',{d:glyph[1]}));
  else picture.append(...(ICONS[name]??[]).map(d=>svg('path',{d})));
  return picture;
}
export function svg(tag,props={},...children){
  const element=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [name,value] of Object.entries(props))element.setAttribute(name,value);
  element.append(...children);
  return element;
}

// Replaces the content, leaving out what does not apply.
export const fill=(element,...children)=>element.replaceChildren(...children.flat(3).filter(child=>child!==null&&child!==undefined&&child!==false));

// A row of choices where one is pressed. The mark slides to the choice, also when the page was drawn again meanwhile.
const marks=new Map();
export function segments(label,options,value,choose){
  const columns=Math.min(4,options.length),rows=Math.ceil(options.length/columns),slider=make('i','slider'),row=make('div',{class:'segments',role:'group','aria-label':label},slider),buttons=[];
  row.style.setProperty('--columns',columns);row.style.setProperty('--rows',rows);
  const put=at=>{slider.hidden=at<0;slider.style.setProperty('--x',at%columns);slider.style.setProperty('--y',Math.floor(at/columns));};
  const draw=chosen=>{const at=options.findIndex(([key])=>String(key)===String(chosen));buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===at)));put(at);return at;};
  buttons.push(...options.map(([key,text,mark])=>make('button',{type:'button','data-value':key,onclick(){if(this.getAttribute('aria-pressed')==='true')return;marks.set(label,{at:buttons.findIndex(one=>one.getAttribute('aria-pressed')==='true'),time:Date.now()});draw(key);stretch(slider);choose(key);}},mark&&icon(mark),text)));
  row.append(...buttons);
  const at=draw(value),last=marks.get(label);
  if(last&&last.at!==at&&last.at>=0&&last.at<options.length&&Date.now()-last.time<250){put(last.at);requestAnimationFrame(()=>requestAnimationFrame(()=>{put(at);stretch(slider);}));}
  return row;
}
// A setting that is on or off, and a row that opens a page.
export function toggle(label,on,change,note){
  return make('button',{type:'button',class:'row toggle',role:'switch','aria-checked':String(on),onclick(){const next=this.getAttribute('aria-checked')!=='true';this.setAttribute('aria-checked',String(next));change(next);}},make('span','text',make('strong',null,label),note&&make('small',null,note)),make('i'));
}
export const opener=(mark,label,value,onclick)=>make('button',{type:'button',class:'row opener',onclick},icon(mark),make('strong',null,label),value&&make('small',null,value),icon('next'));
export const field=(label,input,note)=>make('label','field',make('span',null,label),input,note&&make('small',null,note));
// The way back comes before the title, the other actions after it.
// Written again without losing the place of someone who uses the keyboard.
export function steady(view,change){
  const list=()=>[...view.querySelectorAll('button,input')],name=one=>one.type+(one.getAttribute('aria-label')??one.textContent),held=document.activeElement,was=view.contains(held)?name(held):null;change();if(was)list().find(one=>name(one)===was)?.focus({preventScroll:true});
}
export const head=(title,...actions)=>{const back=actions.flat().filter(one=>one?.classList?.contains('back'));return make('header','head',back,make('h2',null,title),actions.flat().filter(one=>!back.includes(one)));};
export const iconButton=(name,label,onclick,props)=>make('button',{type:'button',class:name==='back'?'icon back':'icon','aria-label':label,title:label,onclick,...props},icon(name));
// A few actions side by side, each with its picture and its name.
export const deeds=(...list)=>make('div','deeds',list.filter(Boolean).map(([mark,label,onclick,props])=>make('button',{type:'button',onclick,...props},icon(mark),make('span',null,label))));
// A row that unfolds: its value is readable without opening it.
export const fold=(name,mark,title,value,open,...content)=>make('details',{class:'fold','data-name':name,open},make('summary',null,mark&&icon(mark),make('strong',null,title),value&&make('small',null,value)),make('div',null,content));
// Common values, one touch away.
export const quick=(label,options,now,choose)=>make('div',{class:'quick',role:'group','aria-label':label},options.map(([value,text])=>make('button',{type:'button','data-value':value,'aria-pressed':String(value===now),onclick:()=>choose(value)},text)));

export const buzz=pattern=>{if(window.bikeviewSettings.get('vibrate')==='on')navigator.vibrate?.(pattern);};
let hide=0;
export function toast(message,action){
  const box=$('toast'),button=$('toast-action');
  clearTimeout(hide);$('toast-text').textContent=french(say(message));
  button.hidden=!action;button.textContent=say(action?.label??'');
  const leave=()=>{clearTimeout(hide);box.classList.remove('on');button.onclick=null;};
  button.onclick=()=>{leave();action?.run();};
  box.classList.add('on');hide=setTimeout(leave,action?8000:4200);
}
export function ask(title,text,label='Continuer'){
  return new Promise(done=>{
    const dialog=$('ask');
    $('ask-title').textContent=french(say(title));$('ask-text').textContent=french(say(text));$('ask-yes').textContent=say(label);
    dialog.returnValue='';dialog.onclose=()=>done(dialog.returnValue==='yes');
    dialog.showModal();
  });
}

// One line of text, asked in the same window as the other questions.
export function askText(title,label,value,yes){
  return new Promise(done=>{
    const dialog=$('notice'),input=make('input',{type:'text',maxlength:60,value,autocomplete:'off','aria-label':label});let answer=null;
    const form=make('form',{method:'dialog',onsubmit(){answer=input.value.trim()||null;}},make('h2',{id:'notice-title'},title),field(label,input),make('div','pair',make('button',{type:'button',class:'quiet',onclick:()=>dialog.close()},'Annuler'),make('button',{class:'main-action'},yes)));
    dialog.oncancel=null;dialog.replaceChildren(form);dialog.addEventListener('close',()=>done(answer),{once:true});
    dialog.showModal();input.select();
  });
}

// Making a formatter is slow on a phone: one for each language and precision.
const formats=new Map();
const number=(value,digits=0)=>{const key=locale()+digits;if(!formats.has(key))formats.set(key,new Intl.NumberFormat(locale(),{maximumFractionDigits:digits,minimumFractionDigits:digits}));return formats.get(key).format(value);};
export const km=metres=>number(metres/1000,metres<9950?1:0)+' km';
export const metres=value=>number(Math.round(value))+' m';
export const num=number;
export function duration(seconds){
  const minutes=Math.max(1,Math.round(seconds/60)),hours=Math.floor(minutes/60);
  return hours?`${hours} h ${String(minutes%60).padStart(2,'0')}`:`${minutes} min`;
}
export const clock=date=>date.toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Zurich'});
export const day=date=>date.toLocaleDateString(locale(),{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/Zurich'});

// Only our own scripts may be started as workers.
const own=url=>{const full=new URL(url,location.href);if(full.origin!==location.origin)throw TypeError('Foreign script');return full.href;};
export const policy=globalThis.trustedTypes?.createPolicy('bikeview',{createScriptURL:own})??{createScriptURL:own};

export function download(name,type,text){
  const url=URL.createObjectURL(new Blob([text],{type})),link=make('a',{href:url,download:name});
  link.click();setTimeout(()=>URL.revokeObjectURL(url),20000);
}
export const fileName=name=>(name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'balade').toLowerCase();
