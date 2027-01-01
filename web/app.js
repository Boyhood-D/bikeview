// Puts the map, the panel and the pages together.
import {$,policy,toast} from './dom.js';
import {state} from './store.js';
import {createMap} from './map.js';
import {createSheet} from './sheet.js';
import {createPlan} from './plan.js';
import {createBikes} from './bikes.js';
import {createRides} from './rides.js';
import {createProgress} from './progress.js';
import {createFollow} from './follow.js';
import {createSettings,firstNotice} from './settings.js';

const settings=window.bikeviewSettings,status=(text='')=>{$('status').textContent=text;$('status').hidden=!text;};
let pages=null,follow=null,tab='plan',before='plan';

const map=await createMap({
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
function goTo(next){
  if(next!=='settings')before=next;
  tab=next;
  for(const view of document.querySelectorAll('.view'))view.hidden=view.id!=='view-'+next;
  for(const button of document.querySelectorAll('.tabs button'))button.dataset.tab===next?button.setAttribute('aria-current','page'):button.removeAttribute('aria-current');
  if(next==='bikes')pages.bikes.home();else if(next!=='plan')pages[next].draw();else pages.plan.refresh();
  $('scroller').scrollTop=0;if(sheet.stop()==='peek')sheet.set('half');
}
follow=createFollow({map,sheet,onEnd(){if(tab!=='plan')pages[tab].draw?.();}});
pages={
  plan:createPlan({map,sheet,goTo,onSaved(){},onFollow:trip=>follow.start(trip)}),
  bikes:createBikes(),
  rides:createRides({onOpen:ride=>pages.plan.openSaved(ride),onPlan:()=>goTo('plan')}),
  progress:createProgress({onPlan(distance){pages.plan.wish(distance);goTo('plan');}}),
  settings:createSettings({onClose:()=>goTo(before),onErase:()=>location.reload()}),
};
document.querySelector('.tabs').addEventListener('click',({target})=>{const next=target.closest('[data-tab]')?.dataset.tab;if(next)goTo(next);});
$('open-settings').addEventListener('click',()=>{goTo(tab==='settings'?before:'settings');sheet.set('full');});
$('zoom-in').addEventListener('click',()=>map.zoom(1));$('zoom-out').addEventListener('click',()=>map.zoom(-1));
$('locate').addEventListener('click',()=>{if(tab==='plan'&&state.bike&&!pages.plan.busy()&&!follow.on){pages.plan.locate();return;}navigator.geolocation?.getCurrentPosition(({coords})=>{const spot={lon:coords.longitude,lat:coords.latitude};map.me(spot);map.centre(spot);},()=>toast('Position introuvable. Vérifiez l’autorisation du navigateur.'),{enableHighAccuracy:true,timeout:12000});});
function overlay(on){settings.set('overlay',on?'on':'off');$('cycling').setAttribute('aria-pressed',String(on));map.overlay(on);}
$('cycling').addEventListener('click',()=>{const on=settings.get('overlay')!=='on';overlay(on);toast(on?map.close?'Itinéraires de La Suisse à vélo affichés.':'Approchez la carte pour voir les itinéraires de La Suisse à vélo.':'Itinéraires officiels masqués.');});
overlay(settings.get('overlay')==='on');
addEventListener('online',()=>status());addEventListener('offline',()=>status('Hors ligne'));if(!navigator.onLine)status('Hors ligne');
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&tab==='plan')pages.plan.refresh();});
sheet.set('half',{instant:true});
if(!await follow.resume())firstNotice();
navigator.storage?.persist?.().catch(()=>{});
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register(policy.createScriptURL('sw.js')).catch(()=>{});
