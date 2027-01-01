// The colours of the route, and a map that answers before it is there: what the pages ask is kept and done once it is drawn.
// One hue that deepens with the climb. Flat ground and descents stay neutral.
export const SLOPES=[{from:-Infinity,label:'Moins de 3 %',light:'#4d6475',dark:'#a9bccb'},{from:3,label:'3 à 6 %',light:'#e88a1c',dark:'#c56a22'},{from:6,label:'6 à 10 %',light:'#bd5408',dark:'#f29a4b'},{from:10,label:'10 % et plus',light:'#742c04',dark:'#ffd7a8'}];
export const slopeClass=percent=>SLOPES.findLastIndex(({from})=>percent>=from);
// What is under the wheels: three hues told apart by everyone, and a broken line wherever it is not sealed.
export const GROUNDS={paved:{label:'Goudronné',light:'#1a5fb4',dark:'#3d86dd'},gravel:{label:'Gravier',light:'#12a085',dark:'#1fb894'},rough:{label:'Terre, herbe ou pavés',light:'#a01f73',dark:'#c9408f'},unknown:{label:'Non renseigné',light:'#6b7780',dark:'#93a1ab'}};

// Before the map is there, only the last request of each kind matters: a long ride without network piles nothing up.
const ORDERS=['tell','pad','fit','routes','pins','me','mark','centre','zoom','overlay','whole'];
export function createMap(events){
  const asked=[];let real=null,coming=false;
  async function bring(){
    if(real||coming)return;
    coming=true;
    try{
      const {drawMap}=await import('./canvas.js');real=drawMap(events);
      // One request that fails must not take the next ones with it.
      for(const [name,given] of asked.splice(0))try{real[name](...given);}catch(error){console.error(error);}
    }catch(error){console.error(error);events.onTrouble();}
    finally{coming=false;}
  }
  addEventListener('online',bring);
  const api={bring,get close(){return real?.close??false;},country:()=>real?.country()??{left:0,top:0,width:0,height:0}};
  for(const name of ORDERS)api[name]=(...given)=>{if(real)real[name](...given);else{const at=name==='zoom'?-1:asked.findIndex(([other])=>other===name);if(at>=0)asked.splice(at,1);asked.push([name,given]);}};
  return api;
}
