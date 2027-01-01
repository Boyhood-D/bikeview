// Runs before the first paint, so a chosen theme never flashes.
(()=>{
  const root=document.documentElement,system=matchMedia('(prefers-color-scheme: dark)'),still=matchMedia('(prefers-reduced-motion: reduce)');
  const choices={theme:['auto','light','dark'],motion:['auto','full','reduced'],text:['normal','large'],opening:['on','off'],line:['slope','ground'],lang:['auto','fr','de','it','en'],voice:['off','on'],awake:['off','on'],overlay:['off','on'],base:['plan','satellite'],zoom:['on','off'],vibrate:['on','off'],tint:['forest','lagoon','lake','lavender','rose','cherry','cocoa','slate'],focus:['ride','shape']};
  const settings=Object.fromEntries(Object.entries(choices).map(([name,values])=>[name,values[0]]));
  try{
    const raw=localStorage.getItem('bikeview-settings'),kept=raw?.length<4096?JSON.parse(raw):null;
    for(const name in choices)if(choices[name].includes(kept?.[name]))settings[name]=kept[name];
  }catch{}
  // The page behind the system bar, light then dark: the same as --outside in app.css.
  const EDGE={forest:['#e3e9de','#0f1b16'],lagoon:['#dbeaed','#0d1b1d'],lake:['#e0e7f2','#121821'],lavender:['#e8e4f1','#191621'],rose:['#f0e3e8','#1f1419'],cherry:['#f0e3e3','#201515'],cocoa:['#efe4de','#1f1610'],slate:['#e5e7e9','#16181a']};
  function apply(){
    const dark=settings.theme==='auto'?system.matches:settings.theme==='dark',was=root.dataset.theme;
    root.dataset.theme=dark?'dark':'light';
    root.dataset.motion=settings.motion==='reduced'||settings.motion==='auto'&&still.matches?'reduced':'full';
    root.dataset.tint=settings.tint;root.dataset.base=settings.base;root.dataset.text=settings.text;root.dataset.zoom=settings.zoom;
    document.querySelector('meta[name=theme-color]').content=EDGE[settings.tint][dark?1:0];
    if(was&&was!==root.dataset.theme)dispatchEvent(new Event('themechange'));
  }
  system.addEventListener('change',apply);still.addEventListener('change',apply);apply();
  // The opening never plays during a ride: the rider only wants to see the map.
  let riding=false;try{riding=localStorage.getItem('bikeview-riding')!==null;}catch{}
  if(settings.opening==='on'&&root.dataset.motion==='full'&&!riding)root.classList.add('opening');
  // Shown inside another site, the page could be dressed up to steal touches: it stays hidden there.
  if(self!==top)root.hidden=true;
  // Until someone chooses, the language is the first one of the device that the page speaks.
  const language=()=>settings.lang!=='auto'?settings.lang:(navigator.languages??[navigator.language]).map(name=>String(name).toLowerCase().replace(/^gsw/,'de').slice(0,2)).find(name=>choices.lang.includes(name))??'en';
  if(language()!=='fr'){
    root.classList.add('translating');
    const early=document.createElement('link');early.rel='modulepreload';early.href='words.js';document.head.append(early);
  }
  window.bikeviewSettings={language,get:name=>settings[name],set(name,value){
    if(!choices[name]?.includes(value))return;
    const other=settings[name]!==value;settings[name]=value;apply();
    try{localStorage.setItem('bikeview-settings',JSON.stringify(settings));}catch{}
    if(other)dispatchEvent(new Event('localchange'));
    if(name==='base'&&other)dispatchEvent(new Event('basechange'));
    if(name==='line')dispatchEvent(new CustomEvent('linechange',{detail:value}));
  }};
})();
