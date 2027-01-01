// The map: the swisstopo base, the route coloured by its slope, and the places around it.
import {Map as Base,Marker,setWorkerUrl,setTrustedTypesPolicy} from './vendor/maplibre-gl.mjs';
import {$,make,icon,policy} from './dom.js';
import {haversine} from './route.js';

const STYLE='https://vectortiles.geo.admin.ch/styles/ch.swisstopo.lightbasemap.vt/style.json';
const HOSTS=['https://vectortiles.geo.admin.ch/','https://vectortiles0.geo.admin.ch/','https://vectortiles1.geo.admin.ch/','https://vectortiles2.geo.admin.ch/','https://vectortiles3.geo.admin.ch/','https://vectortiles4.geo.admin.ch/','https://wmts.geo.admin.ch/'];
const SWISS=[[5.95,45.82],[10.5,47.81]];
// One hue that deepens with the climb. Flat ground and descents stay neutral.
export const SLOPES=[{from:-Infinity,label:'Moins de 3 % ou descente',light:'#4d6475',dark:'#a9bccb'},{from:3,label:'3 à 6 %',light:'#e88a1c',dark:'#c56a22'},{from:6,label:'6 à 10 %',light:'#bd5408',dark:'#f29a4b'},{from:10,label:'10 % et plus',light:'#742c04',dark:'#ffd7a8'}];
export const slopeClass=percent=>SLOPES.findLastIndex(({from})=>percent>=from);
// What is under the wheels: three hues told apart by everyone, and a broken line wherever it is not sealed.
export const GROUNDS={paved:{label:'Goudronné',light:'#1a5fb4',dark:'#3d86dd'},gravel:{label:'Gravier',light:'#12a085',dark:'#1fb894'},rough:{label:'Terre, herbe ou pavés',light:'#a01f73',dark:'#c9408f'},unknown:{label:'Non renseigné',light:'#6b7780',dark:'#93a1ab'}};
const dark=()=>document.documentElement.dataset.theme==='dark',calm=()=>document.documentElement.dataset.motion==='reduced';

// The night version of the official style: the same hues with their lightness turned over.
function night(value){
  if(Array.isArray(value))return value.map(night);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,part])=>[key,night(part)]));
  if(typeof value!=='string')return value;
  let r,g,b,a=1,match;
  if(match=value.match(/^#([\da-f]{3}|[\da-f]{6})$/i)){const hex=match[1].length===3?[...match[1]].map(c=>c+c).join(''):match[1];[r,g,b]=[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255);}
  else if(match=value.match(/^rgba?\(([^)]+)\)$/i)){const parts=match[1].split(/[,\s/]+/).filter(Boolean).map(Number);[r,g,b]=parts.slice(0,3).map(part=>part/255);a=parts[3]??1;}
  else if(match=value.match(/^hsla?\(([^)]+)\)$/i)){const [h,s,l,o]=match[1].split(/[,\s/]+/).filter(Boolean).map(parseFloat);return turned(h,s/100,l/100,o??1);}
  else if(value==='white'||value==='black')r=g=b=value==='white'?1:0;
  else return value;
  const high=Math.max(r,g,b),low=Math.min(r,g,b),l=(high+low)/2,d=high-low;
  const s=d?d/(1-Math.abs(2*l-1)||1):0,h=!d?0:60*(high===r?((g-b)/d+6)%6:high===g?(b-r)/d+2:(r-g)/d+4);
  return turned(h,s,l,a);
}
const turned=(h,s,l,a)=>`hsla(${Math.round(h)},${Math.round(Math.min(s,.45)*70)}%,${Math.round(92-l*80)}%,${a})`;

let official;
async function style(){
  official??=fetch(STYLE,{credentials:'omit'}).then(answer=>{if(!answer.ok)throw Error('No map');return answer.json();}).catch(error=>{official=null;throw error;});
  const copy=structuredClone(await official);
  if(dark())for(const layer of copy.layers)if(layer.paint)layer.paint=Object.fromEntries(Object.entries(layer.paint).map(([name,value])=>[name,/color/.test(name)?night(value):value]));
  return copy;
}
const nothing={type:'FeatureCollection',features:[]};
// The head of an arrow, drawn here: it follows the line and tells which way to ride.
function arrow(){
  const canvas=document.createElement('canvas'),size=canvas.width=canvas.height=52,pen=canvas.getContext('2d');
  pen.lineJoin='round';pen.beginPath();pen.moveTo(13,9);pen.lineTo(43,26);pen.lineTo(13,43);pen.lineTo(21,26);pen.closePath();
  pen.lineWidth=11;pen.strokeStyle=pen.fillStyle=dark()?'#0b1014':'#ffffff';pen.stroke();pen.fill();
  pen.lineWidth=3;pen.strokeStyle=pen.fillStyle=dark()?'#ffffff':'#17352a';pen.stroke();pen.fill();
  return pen.getImageData(0,0,size,size);
}
const AT_HOME=60;

export async function createMap({onPick,onMove,onTrouble}){
  setTrustedTypesPolicy?.({createScriptURL:url=>policy.createScriptURL(url)});
  setWorkerUrl(new URL('./vendor/maplibre-gl-worker.mjs',import.meta.url).href);
  let shown={routes:nothing,empty:nothing,way:nothing},overlay=false,room={left:40,right:40,top:60,bottom:60},me=null,pins=[],ready=false,mode='slope',drawn=null,growing=0;
  const empty={version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':dark()?'#182027':'#eef1f2'}}]};
  const map=new Base({container:$('map'),style:empty,bounds:SWISS,fitBoundsOptions:{padding:24},maxBounds:[[0,40],[16,53]],minZoom:5,maxZoom:18,attributionControl:false,pitchWithRotate:false,dragRotate:false,
    transformRequest:url=>HOSTS.some(host=>url.startsWith(host))||url.startsWith(location.origin+'/')||url.startsWith('blob:')?{url}:{url:location.origin+'/blocked'}});
  map.touchZoomRotate.disableRotation();map.keyboard.disableRotation();
  const shade=()=>dark()?'dark':'light',colour=()=>['match',['get','tone'],...SLOPES.flatMap((slope,i)=>['s'+i,slope[shade()]]),...Object.entries(GROUNDS).flatMap(([kind,ground])=>[kind,ground[shade()]]),'#888'];
  function layers(){
    if(map.getSource('routes'))return;
    map.addSource('cycling',{type:'raster',tiles:['https://wmts.geo.admin.ch/1.0.0/ch.astra.veloland/default/current/3857/{z}/{x}/{y}.png'],tileSize:256,minzoom:8,maxzoom:18,bounds:[5.9,45.8,10.55,47.85]});
    map.addLayer({id:'cycling',type:'raster',source:'cycling',minzoom:8,layout:{visibility:overlay?'visible':'none'},paint:{'raster-opacity':['interpolate',['linear'],['zoom'],8,.35,11,.8]}});
    map.addSource('routes',{type:'geojson',data:shown.routes});map.addSource('empty',{type:'geojson',data:shown.empty});
    const line={'line-cap':'round','line-join':'round'},width=(a,b)=>['interpolate',['linear'],['zoom'],8,a,15,b];
    map.addLayer({id:'others',type:'line',source:'routes',filter:['==',['get','main'],false],layout:line,paint:{'line-color':dark()?'#7f95a5':'#71889a','line-width':width(2.5,5),'line-opacity':.75}});
    map.addLayer({id:'casing',type:'line',source:'routes',filter:['==',['get','main'],true],layout:line,paint:{'line-color':dark()?'#0b1014':'#ffffff','line-width':width(7,13)}});
    const tone=(...names)=>['all',['get','main'],['in',['get','tone'],['literal',names]]];
    map.addLayer({id:'route',type:'line',source:'routes',filter:['all',['get','main'],['!',['in',['get','tone'],['literal',['gravel','rough']]]]],layout:line,paint:{'line-color':colour(),'line-width':width(4,8)}});
    map.addLayer({id:'route-gravel',type:'line',source:'routes',filter:tone('gravel'),layout:{'line-join':'round'},paint:{'line-color':colour(),'line-width':width(4,8),'line-dasharray':[2.200,.7]}});
    map.addLayer({id:'route-rough',type:'line',source:'routes',filter:tone('rough'),layout:{'line-join':'round'},paint:{'line-color':colour(),'line-width':width(4,8),'line-dasharray':[.8,.6]}});
    map.addLayer({id:'empty',type:'line',source:'empty',layout:{'line-cap':'butt'},paint:{'line-color':dark()?'#0b1014':'#ffffff','line-width':width(1.6,3),'line-dasharray':[1.5,1.5]}});
    map.addImage('arrow',arrow(),{pixelRatio:2});map.addSource('way',{type:'geojson',data:shown.way});
    map.addLayer({id:'way',type:'symbol',source:'way',layout:{'symbol-placement':'line','symbol-spacing':['interpolate',['linear'],['zoom'],9,26,12,44,15,100],'icon-image':'arrow','icon-size':['interpolate',['linear'],['zoom'],8,.55,15,.95],'icon-keep-upright':false,'icon-allow-overlap':true,'icon-ignore-placement':true,'icon-padding':0}});
    map.addLayer({id:'hit',type:'line',source:'routes',filter:['==',['get','main'],false],paint:{'line-color':'#000','line-width':24,'line-opacity':0}});
  }
  map.on('style.load',()=>{layers();ready=true;});
  // The page does not wait for the map: on a slow network everything else can already be used.
  style().then(next=>map.setStyle(next,{diff:false})).catch(()=>onTrouble());
  map.on('error',event=>{if(/style|sprite|glyph/i.test(event.error?.message??''))onTrouble();});
  addEventListener('themechange',async()=>{try{const next=await style();ready=false;map.setStyle(next,{diff:false});}catch{}});
  map.on('click',event=>{
    const other=ready&&map.getLayer('hit')?map.queryRenderedFeatures(event.point,{layers:['hit']})[0]:null;
    onPick({lon:event.lngLat.lng,lat:event.lngLat.lat},{route:other?.properties.index??null,span:.004*2**(14-map.getZoom())});
  });
  for(const type of ['dragstart','zoomstart'])map.on(type,event=>{if(event.originalEvent)onMove();});
  const fit=(points,instant)=>{
    if(!points.length)return;
    let [w,s,e,n]=[180,90,-180,-90];for(const {lon,lat} of points){w=Math.min(w,lon);e=Math.max(e,lon);s=Math.min(s,lat);n=Math.max(n,lat);}
    const box=map.getContainer(),padding={...room},key=$('legend');
    // The route starts below the key of its colours.
    if(!key.hidden)padding.top=Math.max(padding.top,key.offsetTop+key.offsetHeight+22);
    if(padding.top+padding.bottom>box.clientHeight-90)padding.bottom=Math.max(20,box.clientHeight-90-padding.top);
    map.fitBounds([[w,s],[e,n]],{padding,maxZoom:15.5,duration:instant||calm()?0:700});
  };
  function segments(route,main,index){
    // Slopes are read over about 100 metres, so that one noisy point does not colour the line.
    const features=[],points=route.points;
    if(!main)return [{type:'Feature',properties:{main,index},geometry:{type:'LineString',coordinates:points.map(({lon,lat})=>[lon,lat])}}];
    if(mode==='ground'){
      // Cut where the ground changes; the two stretches share the point where they meet.
      let at=0,line=[];
      for(const {to,kind} of route.grounds??[{to:Infinity,kind:'unknown'}]){
        line=line.length?[line.at(-1)]:[];
        while(at<points.length&&points[at].dist<=to+.5){line.push([points[at].lon,points[at].lat]);at++;}
        if(at<points.length){const a=points[Math.max(0,at-1)],b=points[at],part=Math.max(0,Math.min(1,(to-a.dist)/(b.dist-a.dist||1)));line.push([a.lon+(b.lon-a.lon)*part,a.lat+(b.lat-a.lat)*part]);}
        if(line.length>1)features.push({type:'Feature',properties:{main,index,tone:kind},geometry:{type:'LineString',coordinates:line}});
      }
      return features;
    }
    let from=0,line=null,last=-1;
    for(let i=1;i<points.length;i++){
      if(points[i].dist-points[from].dist<100&&i<points.length-1)continue;
      const slope=slopeClass(100*(points[i].ele-points[from].ele)/Math.max(1,points[i].dist-points[from].dist)),part=points.slice(from,i+1).map(({lon,lat})=>[lon,lat]);
      if(slope===last)line.push(...part.slice(1));
      else{line=part;last=slope;features.push({type:'Feature',properties:{main,index,tone:'s'+slope},geometry:{type:'LineString',coordinates:line}});}
      from=i;
    }
    return features;
  }
  // The line is drawn from the start to the end, as it will be ridden.
  function trace(){
    const {features}=shown.routes,main=features.filter(({properties})=>properties.main),size=main.reduce((sum,{geometry})=>sum+geometry.coordinates.length,0),began=performance.now()+220;
    let last=-1;
    const step=now=>{
      const part=Math.max(0,Math.min(1,(now-began)/950)),eased=part<.5?4*part**3:1-(2-2*part)**3/2,count=Math.ceil(size*eased);
      if(count-last>size/60||part===1){
        last=count;let left=count;const visible=[];
        for(const feature of main){if(left<2)break;const line=feature.geometry.coordinates;visible.push(line.length<=left?feature:{...feature,geometry:{type:'LineString',coordinates:line.slice(0,left)}});left-=line.length;}
        map.getSource('routes')?.setData(part===1?shown.routes:{type:'FeatureCollection',features:visible});
      }
      if(part<1)growing=requestAnimationFrame(step);else{map.getSource('empty')?.setData(shown.empty);map.getSource('way')?.setData(shown.way);}
    };
    map.getSource('routes')?.setData(nothing);map.getSource('empty')?.setData(nothing);map.getSource('way')?.setData(nothing);growing=requestAnimationFrame(step);
  }
  // At the place of the rider, the blue point is enough: the start is not drawn over it.
  let spotted=null;
  const clear=()=>{for(const {marker,kind,lon,lat} of pins)if(kind==='start')marker.getElement().hidden=Boolean(spotted)&&haversine(spotted,{lon,lat})<AT_HOME;};
  const api={
    map,
    // Slope or ground: the same line, told in another way.
    tell(next){mode=next;if(drawn)api.routes(drawn.routes,drawn.chosen,{emptyAt:drawn.emptyAt,move:false});},
    country(){const a=map.project([5.956,47.808]),b=map.project([10.492,45.818]);return {left:a.x,top:a.y,width:b.x-a.x,height:b.y-a.y};},
    pad(next){room=next;},
    fit,
    routes(routes,chosen,{emptyAt=null,move=true,grow=false}={}){
      const route=routes[chosen];drawn={routes,chosen,emptyAt};cancelAnimationFrame(growing);
      shown={routes:{type:'FeatureCollection',features:routes.flatMap((one,i)=>segments(one,i===chosen,i))},
        empty:route&&emptyAt!==null?{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:route.points.filter(({dist})=>dist>=emptyAt).map(({lon,lat})=>[lon,lat])}}:nothing};
      shown.way=route?{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:route.points.map(({lon,lat})=>[lon,lat])}}:nothing;
      if(shown.empty.geometry?.coordinates.length<2)shown.empty=nothing;
      if(grow&&route&&!calm()&&!document.hidden)trace();else{map.getSource('routes')?.setData(shown.routes);map.getSource('empty')?.setData(shown.empty);map.getSource('way')?.setData(shown.way);}
      if(route&&move)fit(route.points);
    },
    pins(places){
      for(const {marker} of pins)marker.remove();
      pins=places.map(({lon,lat,kind,name,label,onclick})=>{
        const element=make(onclick?'button':'div',{class:'pin '+kind,title:name,'aria-label':name,...onclick&&{onclick:event=>{event.stopPropagation();onclick();}}},kind==='station'?icon('train'):label??'');
        return {marker:new Marker({element}).setLngLat([lon,lat]).addTo(map),kind,lon,lat};
      });clear();
    },
    me(position){
      spotted=position??null;clear();
      if(!position){me?.remove();me=null;return;}
      me??=new Marker({element:make('div','me',make('i'))}).setLngLat([position.lon,position.lat]).addTo(map);
      me.setLngLat([position.lon,position.lat]);
      const turn=position.heading;me.getElement().classList.toggle('turned',Number.isFinite(turn));
      if(Number.isFinite(turn))me.getElement().firstChild.style.transform=`rotate(${turn}deg)`;
    },
    spot:null,
    mark(point){
      if(!point){api.spot?.remove();api.spot=null;return;}
      api.spot??=new Marker({element:make('div','spot')}).setLngLat([point.lon,point.lat]).addTo(map);api.spot.setLngLat([point.lon,point.lat]);
    },
    // An offset, not a padding: MapLibre keeps a padding and would add it to the next one.
    centre({lon,lat},zoom=14){map.easeTo({center:[lon,lat],zoom:Math.max(zoom,Math.min(map.getZoom(),17)),offset:[(room.left-room.right)/2,(room.top-room.bottom)/2],duration:calm()?0:600});},
    zoom(step){map.easeTo({zoom:map.getZoom()+step,duration:calm()?0:250});},
    overlay(on){overlay=on;if(map.getLayer('cycling'))map.setLayoutProperty('cycling','visibility',on?'visible':'none');},
    get close(){return map.getZoom()>=8;},
    whole(){map.fitBounds(SWISS,{padding:{top:room.top,bottom:room.bottom,left:16,right:16},duration:0});},
  };
  return api;
}
