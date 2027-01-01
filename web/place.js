// Where the phone is. Asked as soon as the app opens; what was allowed once is used at once the next times.
export const place={last:null,state:'prompt'};
const tell=()=>dispatchEvent(new Event('placechange'));
// An answer that comes late never replaces a newer position.
export function remember(spot){if(!(place.last?.time>spot.time))place.last=spot;return place.last;}
let watched=null;
async function permission(){
  try{
    const answer=await navigator.permissions.query({name:'geolocation'});
    if(watched)watched.onchange=null;watched=answer;
    answer.onchange=()=>{place.state=answer.state;if(answer.state==='denied')place.last=null;tell();if(answer.state==='granted')find().catch(()=>{});};
    return answer.state;
  }catch{return null;}
}
const asking={};
export function find({fresh=false}={}){
  if(!navigator.geolocation){place.state='none';return Promise.reject(Object.assign(Error('No position'),{code:2}));}
  // A fresh position is its own question: one already under way may answer with an older place.
  return asking[fresh]??=new Promise((done,fail)=>navigator.geolocation.getCurrentPosition(({coords,timestamp})=>{
    place.state='granted';done(remember({lon:coords.longitude,lat:coords.latitude,accuracy:coords.accuracy,time:timestamp}));tell();
  },async error=>{
    // A question that was only closed can be asked again; a refusal is kept by the browser.
    // Allowed here and refused all the same: the phone itself keeps its position switched off.
    if(error.code===1)place.state=await permission()==='prompt'?'prompt':'denied';
    if(place.state==='denied')place.last=null;
    fail(error);tell();
  },{enableHighAccuracy:true,timeout:15000,maximumAge:fresh?0:60000})).finally(()=>{asking[fresh]=null;});
}
// At the opening: read at once when allowed, asked when it was never answered, left alone when refused.
export async function opening(ready){
  place.state=await permission()??place.state;
  if(place.state==='prompt')await ready;
  if(place.state==='denied')tell();else await find().catch(()=>{});
}
export const device=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1?'ios':/Android/.test(navigator.userAgent)?'android':'desk';
// The Swiss map grid (LV95), as the rescue services and the paper maps write it. Official approximation by swisstopo, about 1 metre.
export function swissGrid({lon,lat}){
  const a=(lat*3600-169028.66)/10000,b=(lon*3600-26782.5)/10000;
  return {east:Math.round(2600072.37+211455.93*b-10938.51*b*a-.36*b*a*a-44.54*b**3),north:Math.round(1200147.07+308807.95*a+3745.25*b*b+76.63*a*a-194.56*b*b*a+119.79*a**3)};
}
