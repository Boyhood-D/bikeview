// Puts the map, the panel and the pages together.
import {$,policy,toast} from './dom.js';
import {state,read,write} from './store.js';
import {createMap} from './map.js';
import {createSheet} from './sheet.js';
import {createPlan} from './plan.js';
import {createBikes} from './bikes.js';
import {createRides} from './rides.js';
import {createProgress} from './progress.js';
import {createFollow} from './follow.js';
import {createSettings} from './settings.js';
import {createWelcome} from './welcome.js';
import {createLayers} from './layers.js';
import {legend,relegend} from './legend.js';
import {place,find,opening} from './place.js';
import {unblock,emergency} from './help.js';
import {swap,unasked,stretch} from './motion.js';
import {say,language,setLanguage} from './lang.js';
import {begin} from './cloud.js';

const settings=window.bikeviewSettings,status=(text='')=>{$('status').textContent=say(text);$('status').hidden=!text;};
let pages=null,follow=null,tab='plan';

const map=createMap({
  async onPick(spot,{route,span}){
    if(follow?.on)return;
    if(pages.plan.choose(route))return;
    if(tab==='plan'&&!pages.plan.busy()&&await pages.plan.pick(spot))return;
    if(settings.get('overlay')==='on')pages.plan.official(spot,span);
  },
  onMove:()=>follow?.free(),
  onTrouble:()=>status(navigator.onLine?'Le fond de carte ne répond pas':'Hors ligne, sans fond de carte'),
});
const sheet=createSheet({onChange:room=>map.pad(room)});
const ORDER=['plan','rides','progress','bikes','settings'],tabs=document.querySelector('.tabs');
function goTo(next,id){
  const from=$('view-'+tab),to=$('view-'+next),same=next===tab,side=ORDER.indexOf(next)>=ORDER.indexOf(tab)?1:-1;
  const change=()=>{
    for(const view of document.querySelectorAll('.view:not(.gone)'))view.hidden=view!==to;
    if(next==='bikes')pages.bikes.home(id);else if(next==='settings')pages.settings.home();else if(next!=='plan')pages[next].draw(id);else pages.plan.refresh();
    pages.plan.paint();document.querySelector('.app').classList.toggle('planning',next==='plan');
  };
  tab=next;
  for(const button of tabs.querySelectorAll('button'))button.dataset.tab===next?button.setAttribute('aria-current','page'):button.removeAttribute('aria-current');
  tabs.style.setProperty('--at',ORDER.indexOf(next));if(!same)stretch(tabs.querySelector('.slider'));
  if(same)change();else swap(to,change,{side,from});
  $('scroller').scrollTop=0;if(sheet.stop()==='peek')sheet.set('half');
}
follow=createFollow({map,sheet,onEnd(){pages.plan.back();if(!pages.plan.busy())legend(null);if(tab!=='plan')pages[tab].draw?.();}});
const welcome=createWelcome({onDone(mode,id){pages.plan.again();if(mode==='bike')pages.bikes.show(id);}});
pages={
  plan:createPlan({map,sheet,goTo,onWelcome:()=>welcome.start(read('notice',0)?'bike':'first'),onUnblock:unblock,onFollow:trip=>follow.start(trip)}),
  bikes:createBikes({onAdd:()=>welcome.start('bike'),onRides:()=>goTo('rides','ridden')}),
  rides:createRides({onOpen:ride=>pages.plan.openSaved(ride),onPlan:()=>goTo('plan')}),
  progress:createProgress({onPlan(distance){pages.plan.wish(distance);goTo('plan');}}),
  settings:createSettings({onLayers:()=>layers.open(),onErase:()=>location.reload(),onUnblock:unblock,onEmergency:emergency,onTour:()=>welcome.start('tour'),onLanguage:speak}),
};
document.querySelector('.tabs').addEventListener('click',({target})=>{const next=target.closest('[data-tab]')?.dataset.tab;if(next){goTo(next);if(next==='settings')sheet.set('full');}});
$('zoom-in').addEventListener('click',()=>map.zoom(1));$('zoom-out').addEventListener('click',()=>map.zoom(-1));
$('locate').addEventListener('click',async({currentTarget:button})=>{if(follow.on){follow.centre();return;}button.classList.add('busy');await pages.plan.locate();button.classList.remove('busy');});
// The blue dot, as soon as the position is known.
addEventListener('placechange',()=>{if(!follow.on)map.me(place.last);if(tab==='settings')pages.settings.draw();});
let official=null;
function overlay(on){official=on;if((settings.get('overlay')==='on')!==on)settings.set('overlay',on?'on':'off');map.overlay(on);}
const layers=createLayers({onOverlay(on){overlay(on);if(on&&!map.close)toast('Approchez la carte pour voir les itinéraires de La Suisse à vélo.');}});
overlay(settings.get('overlay')==='on');addEventListener('localchange',()=>{const on=settings.get('overlay')==='on';if(on!==official)overlay(on);});
// Another language: the page is written again. During a ride it starts again, and the ride comes back at its place.
async function speak(code){if(follow.on){if(!await follow.hold()){toast('L’appareil refuse de garder la balade en cours. La langue changera après.');return;}settings.set('lang',code);location.reload();return;}const before=settings.get('lang');settings.set('lang',code);try{await setLanguage(settings.language());}catch{settings.set('lang',before);toast('Cette langue n’a pas pu être chargée. Réessayez avec une connexion.');return;}if(!navigator.onLine)status('Hors ligne');pages.plan.again();if(tab==='bikes')pages.bikes.taken();else if(tab!=='plan')pages[tab].draw();relegend();if(sheet.stop()!=='side')sheet.set(sheet.stop());}
// Something came from the account: what is on screen is written again, never under a ride or something typed.
addEventListener('cloudtake',async()=>{
  const other=settings.language()!==language();if(other&&!follow.on){await setLanguage(settings.language()).catch(()=>{});relegend();}
  if((settings.get('overlay')==='on')!==official)overlay(settings.get('overlay')==='on');
  if(follow.on||document.activeElement?.matches('input,textarea,select'))return;
  if(tab==='plan'){if(other||!pages.plan.busy())pages.plan.again();}else if(tab==='bikes')pages.bikes.taken();else pages[tab].draw();
});
addEventListener('cloudchange',()=>{if(tab==='settings')pages.settings.draw();});
addEventListener('linechange',({detail})=>map.tell(detail));map.tell(settings.get('line'));
addEventListener('online',()=>status());addEventListener('offline',()=>status('Hors ligne'));if(!navigator.onLine)status('Hors ligne');
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)return;
  if(tab==='plan')pages.plan.refresh();
  if(place.state==='granted'&&!follow.on&&!(Date.now()-place.last?.time<12e4))find().catch(()=>{});
});
// The browser may offer to install the page: kept for the settings.
addEventListener('beforeinstallprompt',event=>{event.preventDefault();pages.settings.install=event;});
sheet.set('half',{instant:true});map.whole();
// The opening leaves once the map is there: the drawn country lands on the real one.
async function enter(){
  const intro=$('intro'),root=document.documentElement;
  if(!root.classList.contains('opening')){intro.remove();return;}
  // Who knows the app waits less: the same film, faster.
  const known=Boolean(read('notice',0)),until=performance.now();
  if(known)for(const one of intro.getAnimations({subtree:true}))one.playbackRate=1.8;
  const tap=new Promise(done=>intro.addEventListener('pointerdown',done,{once:true}));
  await Promise.race([new Promise(done=>setTimeout(done,Math.max(0,(known?1750:2650)-until))),tap]);
  const country=$('intro-map'),box=country.getBoundingClientRect(),there=map.country();
  root.classList.add('entering');root.classList.remove('opening');intro.classList.add('leaving');
  if(there.width>60)country.animate([{transform:'none'},{transform:`translate(${there.left-box.left}px,${there.top-box.top}px) scale(${there.width/box.width})`}],{duration:900,easing:'cubic-bezier(.65,0,.2,1)',fill:'forwards'});
  setTimeout(()=>{intro.remove();root.classList.remove('entering');},1000);
}
// The page is painted first: the library of the map is as large as all the rest.
requestAnimationFrame(()=>setTimeout(()=>map.bring()));if(document.hidden)map.bring();
// A shortcut of the icon opens its page at once.
const wanted=new URLSearchParams(location.search).get('go');if(location.search)history.replaceState(history.state,'',location.pathname);
const resumed=await follow.resume();
if(!resumed&&ORDER.includes(wanted)&&read('notice',0))goTo(wanted);
if(resumed){document.documentElement.classList.remove('opening');$('intro').remove();legend(follow.route);}
else{
  const entered=enter();
  entered.then(()=>{if(!read('notice',0))welcome.start(state.bikes.length?'rules':'first');else if(unasked()&&!read('calmasked',0)){write('calmasked',1);toast('Votre appareil réduit les animations.',{label:'Les activer',run:()=>settings.set('motion','full')});}});
  opening(entered);
}
// The back key of the phone goes up one step in the app, and only leaves it from the first page.
function up(){
  const dialog=[...document.querySelectorAll('dialog[open]')].at(-1);
  if(dialog?.id==='welcome'&&!dialog.querySelector('.back')&&!read('notice',0))return null;
  if(dialog)return ()=>{if(dialog.dispatchEvent(new Event('cancel',{cancelable:true})))dialog.close();};
  if(follow.on)return follow.stop;
  const button=document.querySelector('.view:not([hidden],.gone) :is(.head .icon.back,.wait button:last-child)');
  return button?()=>button.click():tab==='plan'?null:()=>goTo('plan');
}
const mark=()=>{if(up()&&!history.state?.inner)history.pushState({inner:true},'');};
addEventListener('click',()=>setTimeout(mark));
addEventListener('popstate',({state})=>{if(state?.inner)return;const step=up();if(!step){history.back();return;}step();setTimeout(mark);});
begin();
navigator.storage?.persist?.().catch(()=>{});
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register(policy.createScriptURL('sw.js')).then(renew).catch(()=>{});
// A new version takes its place when the app is left or opened again, never under a ride, a result or something typed.
function renew(worker){
  const busy=()=>follow.on||pages.plan.busy()||document.querySelector('dialog[open],.app.typing')||[...document.querySelectorAll('.facts,.wait')].some(one=>one.getClientRects().length)||[...document.querySelectorAll('.place input')].some(({value})=>value&&value!==say('Ma position'));
  let asked=false;
  const change=()=>{if(worker.waiting&&!busy()){asked=true;worker.waiting.postMessage('renew');}};
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(asked&&!busy())location.reload();});
  document.addEventListener('visibilitychange',()=>{change();if(!document.hidden)worker.update().catch(()=>{});});
}
