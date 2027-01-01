// The windows of the optional account: create it, sign in, confirm the address, a new password, leave or delete.
import {get,state,cleanMe} from './store.js';
import {make,fill,icon,iconButton,segments,field,opener,toast,ask,steady} from './dom.js';
import {file,burst} from './motion.js';
import {gallery} from './portrait.js';
import {say,locale} from './lang.js';
import {cloud,SHORTEST,signUp,signIn,again,confirmed,forgotten,sync,signOut,close as closeAccount} from './cloud.js';

const WRONG=[
  [/^(INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND|MISSING_PASSWORD)/,'Adresse ou mot de passe incorrect.'],
  [/^EMAIL_EXISTS/,'Ce compte n’a pas pu être créé. Si vous en avez déjà un, connectez-vous ou demandez un nouveau mot de passe.'],
  [/^(WEAK_PASSWORD|PASSWORD_DOES_NOT_MEET)/,'Choisissez un mot de passe de 10 caractères au minimum.'],
  [/^(INVALID_EMAIL|MISSING_EMAIL|INVALID_RECIPIENT_EMAIL)/,'Cette adresse e-mail n’est pas valable.'],
  [/^(TOO_MANY_ATTEMPTS|QUOTA_EXCEEDED|RESOURCE_EXHAUSTED|EMAIL_TOO_MANY)/,'Trop d’essais pour l’instant. Réessayez plus tard.'],
  [/^(SIGNED_OUT|TOKEN_EXPIRED|USER_NOT_FOUND|INVALID_ID_TOKEN)/,'Votre session est terminée. Connectez-vous à nouveau.'],
  [/^OLD_BROWSER/,'Ce navigateur est trop ancien pour lire la sauvegarde. Mettez-le à jour.'],
  [/^USER_DISABLED/,'Ce compte est bloqué.'],
  [/^OFFLINE/,'Le service ne répond pas. Vérifiez votre connexion et réessayez.'],
  [/^STORAGE/,'L’appareil refuse d’enregistrer. La navigation privée peut en être la cause.'],
];
const why=error=>WRONG.find(([code])=>code.test(error?.code??''))?.[1]??'Quelque chose n’a pas marché. Réessayez plus tard.';
const typed=text=>document.createTextNode(text);
const STATUS={wait:'Adresse e-mail à confirmer',busy:'Sauvegarde en cours…',ok:'Tout est sauvegardé',late:'Sauvegarde en attente de connexion',lost:'Connectez-vous à nouveau'};
const status=()=>cloud.status==='ok'&&cloud.tooBig?'Un élément est trop lourd pour la sauvegarde':cloud.status==='ok'&&cloud.unread?'Un élément est illisible et n’est pas sauvegardé':STATUS[cloud.status]??'Aucun compte';
const WHAT=['Profil, vélos et photos','Balades enregistrées et sorties','Réglages et préférences de route'];

let page='up',email='',done=null,waitUntil=0;
const box=globalThis.document?.getElementById('account');
const ORDER=['up','in','forgot','sent','me','check'];
function go(next){const side=ORDER.indexOf(next)<ORDER.indexOf(page)?-1:1;page=next;draw();file((box.querySelector('form')??box).children,side,{far:22});}
function shut(){if(box.open)box.close();}
box?.addEventListener('close',()=>{const after=done;done=null;box.replaceChildren();if(page==='me'||page==='check')dispatchEvent(new Event('mechange'));after?.();});

// One form: its button waits for the answer, and what went wrong is said under the fields.
function form(title,parts,label,send,{back,danger}={}){
  const wrong=make('p',{class:'wrong',role:'alert'}),button=make('button',{class:danger?'main-action danger':'main-action'},label);wrong.hidden=true;
  return make('form',{novalidate:true,async onsubmit(event){
    event.preventDefault();if(button.disabled)return;
    wrong.hidden=true;button.disabled=true;button.setAttribute('aria-busy','true');
    try{await send(this);}
    catch(error){wrong.textContent=say(error?.say??why(error));wrong.hidden=false;}
    finally{button.disabled=false;button.removeAttribute('aria-busy');}
  }},top(title,back),parts,wrong,button);
}
const top=(title,back)=>make('div','top',back?iconButton('back','Retour',()=>go(back)):null,make('h2',{id:'account-title'},title),iconButton('close','Fermer',shut));
const refuse=text=>{throw Object.assign(Error(text),{say:text});};
const mail=()=>field('Adresse e-mail',make('input',{type:'email',name:'email',value:email,autocomplete:'username',inputmode:'email',autocapitalize:'none',spellcheck:'false',maxlength:254,oninput(){email=this.value.trim();}}));
function secret(fresh,note){
  const input=make('input',{type:'password',name:'password',autocomplete:fresh?'new-password':'current-password',autocapitalize:'none',spellcheck:'false',maxlength:200});
  const show=make('button',{type:'button','aria-pressed':'false',onclick(){const seen=input.type==='password';input.type=seen?'text':'password';this.setAttribute('aria-pressed',String(seen));this.textContent=say(seen?'Masquer':'Afficher');}},'Afficher');
  return field('Mot de passe',make('span','secret',input,show),note);
}
const password=form=>form.elements.password.value;
function checkMail(){if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))refuse('Cette adresse e-mail n’est pas valable.');}
const truth=()=>make('details','truth',make('summary',null,'Ce qui est sauvegardé, et où'),make('div',null,make('ul',null,WHAT.map(text=>make('li',null,text))),
  make('p',null,'La copie est gardée par Google Firebase, sur des serveurs à Zurich. Votre adresse et votre mot de passe sont gérés par Firebase, qui peut les traiter hors de Suisse.'),
  make('p',null,'Personne d’autre n’y a accès dans l’app. Le responsable de BikeView peut techniquement lire la copie, mais pas votre mot de passe. Rien n’est vendu ni publié.'),
  make('p',null,'Vous pouvez supprimer le compte et toute la copie à tout moment.')));
const which=()=>segments('Compte',[['up','Nouveau compte'],['in','J’ai un compte']],page,go);

async function enter(send){
  if(await send({})!=='other')return true;
  if(!await ask('Changer de compte ?','Cet appareil contient les données d’un autre compte. Elles seront retirées d’ici, même celles qui ne sont pas encore sauvegardées.','Changer de compte'))return false;
  await send({replace:true});return true;
}
const PAGES={
  up:()=>form('Votre compte BikeView',[which(),make('p','note','Gratuit et facultatif. Vos balades, vos vélos et votre profil vous suivent, même si vous changez de téléphone.'),mail(),secret(true,'10 caractères au minimum'),truth()],'Créer mon compte',async form=>{
    checkMail();if(password(form).length<SHORTEST)refuse('Choisissez un mot de passe de 10 caractères au minimum.');
    const value=password(form);if(!await enter(how=>signUp(email,value,how)))return;waitUntil=cloud.mailed?Date.now()+60000:0;go('me');
  }),
  // While the e-mail travels: a picture and a name, if they want.
  me(){
    let told=false;
    const next=()=>{if(cloud.account?.verified){toast('Adresse confirmée. La sauvegarde commence.');shut();}else{go('check');if(state.me.name||state.me.face)burst(box);}};
    return [top('Votre profil'),make('p','note',cloud.mailed?'L’e-mail de confirmation est parti. En attendant, choisissez une image et un prénom.':'Choisissez une image et un prénom. Tout est facultatif.'),gallery(),
      field('Prénom ou surnom',make('input',{type:'text',maxlength:30,value:state.me.name,autocomplete:'given-name',oninput(){state.me={...state.me,name:this.value};if(!state.keepMe()&&!told){told=true;toast('L’appareil refuse d’enregistrer. La navigation privée peut en être la cause.');}},onchange(){state.me=cleanMe(state.me);this.value=state.me.name;}})),
      make('div','foot-actions',make('button',{type:'button',class:'main-action',onclick:next},'Continuer'),make('button',{type:'button',class:'link',onclick:next},'Plus tard'))];
  },
  in:()=>form('Votre compte BikeView',[which(),mail(),secret(false),make('button',{type:'button',class:'link',onclick:()=>go('forgot')},'Mot de passe oublié ?')],'Me connecter',async form=>{
    checkMail();const value=password(form);if(!value)refuse('Adresse ou mot de passe incorrect.');
    if(!await enter(how=>signIn(email,value,how)))return;
    if(cloud.status==='wait'){waitUntil=cloud.mailed?Date.now()+60000:0;go('check');return;}
    toast(cloud.status==='ok'?'Connecté. Vos données sont là.':'Connecté. Vos données arrivent dès que possible.');shut();
  }),
  forgot:()=>form('Mot de passe oublié',[make('p','note','Vous recevrez un lien pour en choisir un nouveau.'),mail()],'Envoyer le lien',async()=>{checkMail();await forgotten(email);go('sent');},{back:'in'}),
  sent:()=>[top('Regardez vos e-mails'),make('p',null,'Si un compte existe avec cette adresse, un lien vient de partir :'),make('p','address',typed(email)),make('p','note','Rien après quelques minutes ? Regardez dans les indésirables.'),make('button',{type:'button',class:'main-action',onclick:()=>go('in')},'Me connecter')],
  check(){
    const resend=make('button',{type:'button',class:'quiet',async onclick(){
      resend.disabled=true;try{await again();waitUntil=Date.now()+60000;toast('E-mail envoyé.');}catch(error){toast(why(error));}count();
    }},'Renvoyer l’e-mail');
    const count=()=>{const left=Math.ceil((waitUntil-Date.now())/1000);resend.disabled=left>0;resend.textContent=left>0?say('Renvoyer dans {0} s',left):say('Renvoyer l’e-mail');if(left>0)setTimeout(()=>{if(resend.isConnected)count();},1000);};
    count();
    return [top('Confirmez votre adresse'),make('p',null,cloud.mailed?'Ouvrez le lien envoyé à :':'L’e-mail n’est pas parti. Renvoyez-le à :'),make('p','address',typed(cloud.account?.email??email)),
      make('p','note','La sauvegarde en ligne commence après. En attendant, tout reste sur ce téléphone. L’e-mail peut arriver dans les indésirables.'),
      make('button',{type:'button',class:'main-action',async onclick(){this.disabled=true;try{if(!await confirmed())toast('Adresse pas encore confirmée. Ouvrez le lien reçu par e-mail.');}catch(error){toast(why(error));}this.disabled=false;}},'J’ai ouvert le lien'),resend,
      make('button',{type:'button',class:'link',async onclick(){await signOut(true);go('up');}},'Utiliser une autre adresse')];
  },
  home:()=>{
    const {account}=cloud;
    return [top('Mon compte'),make('div','state is-'+cloud.status,icon(cloud.status==='ok'?'check':cloud.status==='lost'?'warn':'cloud'),make('span','text',make('strong',null,status()),make('small',null,typed(account.email)),cloud.at?make('small',null,say('Dernière sauvegarde : {0}',new Date(cloud.at).toLocaleString(locale(),{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}))):null)),
      cloud.status==='lost'?make('button',{type:'button',class:'main-action',onclick(){email=account.email;go('in');}},'Me connecter'):make('button',{type:'button',class:'quiet',disabled:cloud.status==='busy',onclick:()=>sync()},'Sauvegarder maintenant'),
      truth(),
      make('ul','rows',[opener('lock','Changer de mot de passe','',async()=>{try{await forgotten(account.email);email=account.email;go('sent');}catch(error){toast(why(error));}}),opener('leave','Me déconnecter','',()=>go('leave')),opener('trash','Supprimer mon compte','',()=>go('delete'))].map(row=>make('li',null,row)))];
  },
  leave:()=>form('Se déconnecter ?',[make('p',null,'Vos données seront retirées de ce téléphone et resteront dans votre compte. Vous les retrouverez en vous connectant.')],'Me déconnecter',()=>leave(),{back:'home'}),
  erase:()=>[top('Tout effacer'),make('ul','rows',make('li',null,make('button',{type:'button',class:'row',onclick:()=>go('leave')},icon('phone'),make('span','text',make('strong',null,'Ce téléphone seulement'),make('small',null,'Votre compte garde sa copie')),icon('next'))),
    make('li',null,make('button',{type:'button',class:'row danger',onclick:()=>go('delete')},icon('trash'),make('span','text',make('strong',null,'Ce téléphone et mon compte'),make('small',null,'Plus rien ne sera gardé')),icon('next'))))],
  delete:()=>form('Supprimer mon compte',[make('p',null,'Le compte, sa copie en ligne et les données de ce téléphone seront effacés. C’est définitif.'),make('input',{type:'email',class:'sr',name:'email',value:cloud.account?.email??'',autocomplete:'username',readonly:true,tabindex:-1,'aria-hidden':'true'}),secret(false)],'Tout supprimer',async form=>{
    if(!password(form))refuse('Adresse ou mot de passe incorrect.');
    await closeAccount(password(form));location.reload();
  },{back:'home',danger:true}),
};
async function leave(){
  // The ride under way is only on this device: it is finished first.
  const riding=async()=>{const on=await get('trip','now').catch(()=>null);if(on)toast('Terminez la balade en cours avant de vous déconnecter.');return Boolean(on);};
  if(await riding())return;
  if(!await signOut()){
    if(await riding())return;
    if(!await ask('Se déconnecter quand même ?','Des changements ne sont pas encore sauvegardés en ligne. Ils seront perdus.','Me déconnecter'))return;
    await signOut(true);
  }
  location.reload();
}
function draw(){
  if(!cloud.account&&['home','me','check','leave','erase','delete'].includes(page))page='up';
  const again=box.contains(document.activeElement);fill(box,PAGES[page]());box.dataset.page=page;box.scrollTop=0;if(again||box.open){box.tabIndex=-1;box.focus({preventScroll:true});}
}
// Opens where it makes sense: the state of the account, the address to confirm, or the two ways in.
export function openAccount(wanted,after){
  done=after??null;page=!cloud.account?wanted??'up':cloud.status==='wait'?'check':wanted==='erase'||wanted==='delete'?wanted:'home';
  draw();if(!box.open)box.showModal();
}
globalThis.addEventListener?.('cloudchange',()=>{
  if(!box.open)return;
  if(page==='check'&&cloud.account?.verified){toast('Adresse confirmée. La sauvegarde commence.');shut();}
  else if(page==='home'){const at=box.scrollTop;steady(box,draw);box.scrollTop=at;}
});

// What the profile shows: an offer, or the state of the copy.
let showCard=null;
globalThis.addEventListener?.('cloudchange',()=>showCard?.());
export function accountCard(){
  const holder=make('div','keep');
  const show=()=>fill(holder,cloud.account?make('button',{type:'button',class:'row opener state '+cloud.status,onclick:()=>openAccount()},icon(cloud.status==='ok'?'check':cloud.status==='lost'?'warn':'cloud'),make('span','text',make('strong',null,status()),make('small',null,typed(cloud.account.email))),icon('next')):
    make('div','card',make('h3',null,'Gardez tout avec un compte'),make('p','note','Si vous changez de téléphone ou effacez l’app, vous retrouvez vos balades, vos vélos et votre profil.'),
      make('div','pair',make('button',{type:'button',class:'main-action',onclick:()=>openAccount('up')},'Créer un compte'),make('button',{type:'button',class:'quiet',onclick:()=>openAccount('in')},'Me connecter'))));
  show();showCard=()=>{if(holder.isConnected)show();else showCard=null;};return holder;
}
export const accountState=()=>cloud.account?status():'Aucun';
