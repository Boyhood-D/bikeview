// The language of the page. The code is written in French, and words.js holds the same texts in German, Italian and English.

const LANGUAGES=['fr','de','it','en'],LOCALES=['fr-CH','de-CH','it-CH','en-GB'];
let at=0,table=new Map(),words=null;
export const language=()=>LANGUAGES[at];
export const locale=()=>LOCALES[at];
const NUMBER=/\d(?:[\d’'.,:\u00a0\u202f]*\d)?/g;
const MEASURE=/\d(?:[\d’'.,:\u00a0\u202f]*\d)?(?: k?m(?![\p{L}\/]))?/gu;
// A text that mixes values and fixed numbers is also known with every number as a value.
function spread([text,told]){
  const order=[],shape=text.replace(/\{(\d)\}|\d(?:[\d’.,:]*\d)?/g,(whole,n)=>`{${order.push(n)-1}}`);
  return order.includes(undefined)&&order.some(n=>n!==undefined)?[shape,told.replace(/\{(\d)\}/g,(whole,n)=>`{${order.indexOf(n)}}`)]:null;
}
const put=(text,values)=>text.replace(/\{(\d)\}/g,(whole,n)=>values[n]??whole);
// A whole text, or the same text with other numbers in it.
function find(text){
  const key=text.replaceAll('\u00a0',' ');
  if(table.has(key))return table.get(key);
  for(const part of [NUMBER,MEASURE]){
    const numbers=[],shape=key.replace(part,number=>`{${numbers.push(number)-1}}`);
    if(numbers.length&&numbers.length<10&&table.has(shape))return put(table.get(shape),numbers);
  }
  // A short text that became a sentence.
  return /[^.]\.$/.test(key)&&table.has(key.slice(0,-1))?table.get(key.slice(0,-1))+'.':null;
}
// A text in the language of the page. Several sentences or a list may also be known piece by piece; names stay as they are.
// French signs stay with their word at the end of a line.
const stick=text=>typeof text==='string'?text.replace(/« /g,'«\u00a0').replace(/ (?=[»?!:;%])/g,'\u00a0'):text;
export function say(text,...values){
  if(!at)return stick(values.length?put(text,values):text);
  if(typeof text!=='string'||!/\p{L}/u.test(text))return values.length?put(text,values):text;
  if(values.length)return put(table.get(text)??text,values);
  const [,before,core,after]=text.match(/^(\s*)([\s\S]*?)(\s*)$/),whole=find(core);
  if(whole!==null)return before+whole+after;
  for(const cut of [/(?<=[.!?…]) +(?=\p{Lu}|\d)/u,/(?<=,) /]){const parts=core.split(cut);if(parts.length>1)return before+parts.map(part=>{const comma=part.endsWith(',');return (find(comma?part.slice(0,-1):part)??(cut.source.includes('…')?say(part):comma?part.slice(0,-1):part))+(comma?',':'');}).join(' ')+after;}
  return text;
}

// The texts of index.html, found once.
let places=null;
function collect(){
  places=[];
  const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,node=>/^(svg|script|noscript)$/i.test(node.nodeName)||node.id==='intro'?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT);
  while(walk.nextNode()){
    const node=walk.currentNode;
    if(node.nodeType===3){if(/\p{L}/u.test(node.data))places.push({node,source:node.data});}
    else for(const name of ['aria-label','title'])if(node.hasAttribute(name))places.push({node,name,source:node.getAttribute(name)});
  }
}
// French needs no table: the others fetch it once.
let asked=0;
export async function setLanguage(code){
  const mine=++asked,next=Math.max(0,LANGUAGES.indexOf(code));
  if(next&&!words)({words}=await import('./words.js'));
  if(mine!==asked)return;
  at=next;const rows=at?words.map(row=>[row[0],row[at]]):[];table=new Map([...rows.map(spread).filter(Boolean),...rows]);
  if(!globalThis.document?.body)return;
  if(!places)collect();
  for(const {node,name,source} of places)if(name)node.setAttribute(name,say(source));else node.data=say(source);
  const root=document.documentElement;root.lang=code;document.title=say('BikeView : balades à vélo en Suisse');root.classList.remove('translating');
}
if(globalThis.document?.body)await setLanguage(window.bikeviewSettings.language());
