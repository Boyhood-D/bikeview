// Runs before the first paint, so a chosen theme never flashes.
(()=>{
  const root=document.documentElement,system=matchMedia('(prefers-color-scheme: dark)'),still=matchMedia('(prefers-reduced-motion: reduce)');
  const choices={theme:['auto','light','dark'],motion:['auto','full','reduced'],text:['normal','large'],voice:['off','on'],awake:['off','on'],overlay:['off','on']};
  const settings=Object.fromEntries(Object.entries(choices).map(([name,values])=>[name,values[0]]));
  try{
    const raw=localStorage.getItem('bikeview-settings'),kept=raw?.length<4096?JSON.parse(raw):null;
    for(const name in choices)if(choices[name].includes(kept?.[name]))settings[name]=kept[name];
  }catch{}
  function apply(){
    const dark=settings.theme==='auto'?system.matches:settings.theme==='dark',was=root.dataset.theme;
    root.dataset.theme=dark?'dark':'light';
    root.dataset.motion=settings.motion==='reduced'||settings.motion==='auto'&&still.matches?'reduced':'full';
    root.dataset.text=settings.text;
    document.querySelector('meta[name=theme-color]').content=dark?'#0f1b16':'#dce8d8';
    if(was&&was!==root.dataset.theme)dispatchEvent(new Event('themechange'));
  }
  system.addEventListener('change',apply);still.addEventListener('change',apply);apply();
  window.bikeviewSettings={get:name=>settings[name],set(name,value){
    if(!choices[name]?.includes(value))return;
    settings[name]=value;apply();
    try{localStorage.setItem('bikeview-settings',JSON.stringify(settings));}catch{}
  }};
})();
