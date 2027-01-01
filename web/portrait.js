// The picture of the rider: one of the drawings, or a photo of their own.
import {make,icon,toast} from './dom.js';
import {state,get,put,remove} from './store.js';
import {cat} from './mascot.js';
import {FACES,drawFace} from './faces.js';
import {pop,ripple} from './motion.js';

export const ME='me';
// A photo is drawn again at a modest size: lighter, and without the place where it was taken.
export async function shrink(file){
  if(!file.type.startsWith('image/')||file.size>4e7)throw Error('Not a photo');
  const picture=await createImageBitmap(file,{imageOrientation:'from-image'}),scale=Math.min(1,1280/Math.max(picture.width,picture.height));
  const canvas=make('canvas',{width:Math.round(picture.width*scale),height:Math.round(picture.height*scale)});
  canvas.getContext('2d').drawImage(picture,0,0,canvas.width,canvas.height);picture.close();
  return new Promise((done,fail)=>canvas.toBlob(blob=>blob?done(blob):fail(Error('No picture')),'image/jpeg',.82));
}
const photo=async()=>(await get('photos',ME).catch(()=>null))?.blob??null;
function shown(blob){const url=URL.createObjectURL(blob),free=()=>URL.revokeObjectURL(url);return make('img',{src:url,alt:'',onload:free,onerror:free});}
// Without a choice, the cat of BikeView keeps the place.
export function portrait(){
  const drawing=drawFace(state.me.face),holder=make('span','face',drawing??cat());
  if(!drawing)photo().then(blob=>{if(blob)holder.replaceChildren(shown(blob));});
  return holder;
}
// The pictures to choose from. What is touched is kept at once.
export function gallery(){
  const stage=make('div','my-face',portrait()),mine=make('div','mine'),root=make('div',{class:'gallery',role:'group','aria-label':'Image de profil'});
  const keep=face=>{state.me={...state.me,face};if(!state.keepMe())toast('L’appareil refuse d’enregistrer cette image.');dispatchEvent(new Event('mechange'));};
  const marks=()=>{for(const button of root.querySelectorAll('[data-face]'))button.setAttribute('aria-pressed',String(button.dataset.face===(drawFace(state.me.face)?state.me.face:own?'photo':'')));};
  let own=null,busy=false,turn=0;
  function choose(face,button){
    turn++;keep(face);marks();
    const next=portrait();stage.replaceChildren(next);ripple(stage,next);pop(button?.firstElementChild);
  }
  const input=make('input',{type:'file',accept:'image/*',hidden:true,async onchange(){
    const file=this.files[0];this.value='';if(!file||busy)return;busy=true;
    // A drawing touched while a large photo is being prepared stays chosen.
    const mine=turn;try{const blob=await shrink(file);await put('photos',{id:ME,blob});own=blob;tools();if(mine===turn)choose('photo');}
    catch{toast('Cette photo n’a pas pu être enregistrée. Essayez-en une autre.');}
    busy=false;
  }});
  function tools(){
    const held=mine.contains(document.activeElement)?document.activeElement.dataset.part:null;
    mine.replaceChildren(...[own&&make('button',{type:'button',class:'pick','data-part':'own','data-face':'photo','aria-label':'Ma photo',onclick(){choose('photo',this);}},shown(own)),
      make('button',{type:'button',class:'quiet small','data-part':'add',onclick:()=>input.click()},icon('camera'),'Choisir une photo'),
      own&&make('button',{type:'button',class:'icon','data-part':'drop',title:'Retirer ma photo','aria-label':'Retirer ma photo',async onclick(){
        if(busy)return;busy=true;try{await remove('photos',ME);own=null;tools();if(!drawFace(state.me.face))choose('photo');}catch{toast('La suppression a échoué.');}busy=false;
      }},icon('trash'))].filter(Boolean));
    marks();if(held)(mine.querySelector(`[data-part=${held}]`)??mine.querySelector('[data-part=add]')).focus({preventScroll:true});
  }
  const shelf=(kind,title)=>[make('h3',null,title),make('div','faces',FACES.filter(one=>one.kind===kind).map(({id,name},i)=>{
    const button=make('button',{type:'button',class:'pick','data-face':id,'aria-label':name,title:name,onclick(){choose(id,this);}},drawFace(id));button.style.setProperty('--i',i);return button;}))];
  root.append(stage,mine,input,...shelf('cat','Chats'),...shelf('bike','Vélos'));
  tools();photo().then(blob=>{if(blob&&!own){own=blob;tools();}});
  return root;
}
