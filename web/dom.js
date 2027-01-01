// Small helpers to build the page without any HTML text.
import {say,language,locale} from './lang.js';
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

const ICONS={
  gear:['M12 8.800a3.200 3.200 0 1 0 0 6.400 3.200 3.200 0 0 0 0-6.400z','M10.100 3h3.800l.6 2.700 1.700 1 2.600-.9 1.900 3.300-2 1.900v2l2 1.900-1.900 3.300-2.600-.9-1.700 1-.6 2.700h-3.800l-.6-2.700-1.700-1-2.600.9-1.900-3.300 2-1.900v-2l-2-1.900 1.900-3.300 2.600.9 1.700-1z'],help:['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z','M9.800 10a2.200 2.200 0 1 1 3.200 2c-.7.400-1 .8-1 1.500M12 16.200v.1'],
  globe:['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z','M4 12h16M12 4q-7 8 0 16 7-8 0-16'],look:['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z','M12 4v16M12 8h5M12 12h7M12 16h5'],lock:['M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3'],info:['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z','M12 11v5M12 8v.1'],folder:['M4 7h6l2 2.500h8V19H4z'],motor:['M13 3 6 13h5l-1 8 8-11h-5z'],road:['M8 4 4 20M16 4l4 16M12 5v2.500M12 11v3M12 17.500v2.500'],scale:['M5 8h14l1.500 12h-17zM9 8a3 3 0 1 1 6 0'],
  leave:['M13 4H6v16h7','M11 12h9M16.500 8.500 20 12l-3.500 3.500'],close:['M6 6l12 12M18 6 6 18'],back:['M15 5l-7 7 7 7'],next:['M9 5l7 7-7 7'],plus:['M12 5v14M5 12h14'],minus:['M5 12h14'],
  loop:['M19 12a7 7 0 1 1-2.2-5.1','M17 3v4h-4'],way:['M6 19a2 2 0 1 0 0-.1M18 5a2 2 0 1 0 0-.1','M8 19h7a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7'],
  here:['M20 4 4 11l7 2 2 7z'],edit:['M5 19l1-4L16.500 4.500l3 3L9 18z','M14 7l3 3'],swap:['M8 4v15M4.500 15.500 8 19l3.500-3.500','M16 20V5M12.500 8.500 16 5l3.500 3.500'],sos:['M12 3 5 6v5.500c0 4.500 3 7.500 7 9.500 4-2 7-5 7-9.500V6z','M12 8.500v6M9 11.500h6'],phone:['M7 4h3l1.500 4-2 1.500a11 11 0 0 0 5 5l1.500-2 4 1.500v3a2 2 0 0 1-2 2A14 14 0 0 1 5 6a2 2 0 0 1 2-2z'],copy:['M9 9h10v11H9z','M5 15V4h10'],home:['M4 11.500 12 4l8 7.500','M6.500 9.500V20h11V9.500M10.500 20v-5.500h3V20'],pin:['M12 21s-6.500-6-6.500-11a6.500 6.500 0 0 1 13 0c0 5-6.500 11-6.500 11z','M12 8a2.200 2.200 0 1 0 0 4.400A2.200 2.200 0 0 0 12 8z'],install:['M12 4v11M8 11l4 4 4-4','M5 16v4h14v-4'],legs:['M4 15h3l2-8 4 12 2.500-7H20'],search:['M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15.5 15.5 20 20'],
  battery:['M4 8h14v8H4zM20.5 11v2','M7 11v2M10 11v2'],climb:['M3 18l6-9 4 5 3-4 5 8z'],time:['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z','M12 8v4l3 2'],
  save:['M7 4h10v16l-5-4-5 4z'],share:['M12 15V4M8 8l4-4 4 4','M5 13v6h14v-6'],trash:['M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13'],
  bike:['M6 13a3.7 3.7 0 1 0 0 7.4A3.7 3.7 0 0 0 6 13zM18 13a3.7 3.7 0 1 0 0 7.4 3.7 3.7 0 0 0 0-7.4z','M6 16.7 9.5 9h6l2.5 7.7M9.5 9l3 7.7H6M12.500 16.700 15.500 9 14.500 6H17M8 6.500h3'],
  rain:['M7 14a4 4 0 0 1 .5-8 5 5 0 0 1 9.300 1.500A3.300 3.300 0 0 1 17 14z','M8 17l-1 3M12 17l-1 3M16 17l-1 3'],sun:['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z','M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400'],
  cloud:['M7 18a4.500 4.500 0 0 1 .5-9 5.500 5.500 0 0 1 10.300 1.700A3.700 3.700 0 0 1 17.500 18z'],snow:['M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9'],storm:['M13 3 6 13h5l-1 8 8-11h-5z'],wind:['M3 9h11a2.500 2.500 0 1 0-2.500-2.500M3 14h15a2.500 2.500 0 1 1-2.500 2.500'],
  wear:['M8 4 3.500 7l2 4L8 10v10h8V10l2.500 1 2-4L16 4a4 4 0 0 1-8 0z'],warn:['M12 4 2.500 20h19z','M12 10v5M12 17.500v.1'],train:['M7 4h10v12H7zM7 11h10M9 20l1.500-4M15 20l-1.500-4'],
  camera:['M4 8h4l1.500-2.500h5L16 8h4v11H4z','M12 10.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],play:['M8 5l11 7-11 7z'],pause:['M8 5v14M16 5v14'],check:['M5 12.500 10 17.500 19 7'],book:['M6 4h12v16H6zM9 8h6M9 12h6'],
  left:['M19 20v-7a4 4 0 0 0-4-4H5M9.500 4.500 5 9l4.500 4.500'],right:['M5 20v-7a4 4 0 0 1 4-4h10M14.500 4.500 19 9l-4.500 4.500'],straight:['M12 21V4M6.500 9.500 12 4l5.500 5.500'],turn:['M17 20V9a5 5 0 0 0-10 0v8M3.500 13.500 7 17l3.500-3.500'],round:['M12 21v-5M12 6a5 5 0 1 0 0 10 5 5 0 0 0 0-10z','M17 11l3-3M12 6l2.500-2.500'],flag:['M6 21V4h12l-2.500 4.500L18 13H6'],heart:['M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z'],
};
export function icon(name){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  for(const d of ICONS[name]??[]){const path=document.createElementNS(ns,'path');path.setAttribute('d',d);svg.append(path);}
  return svg;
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
  buttons.push(...options.map(([key,text,mark])=>make('button',{type:'button','data-value':key,onclick(){if(this.getAttribute('aria-pressed')==='true')return;marks.set(label,{at:buttons.findIndex(one=>one.getAttribute('aria-pressed')==='true'),time:Date.now()});draw(key);choose(key);}},mark&&icon(mark),text)));
  row.append(...buttons);
  const at=draw(value),last=marks.get(label);
  if(last&&last.at!==at&&last.at>=0&&last.at<options.length&&Date.now()-last.time<250){put(last.at);requestAnimationFrame(()=>requestAnimationFrame(()=>put(at)));}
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
