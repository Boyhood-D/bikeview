// Motors, batteries and riding modes as their maker names them. Support is motor power as a share of the rider's own.
// Bosch figures: drive unit manuals and the riding modes page, see docs/SOURCES.md. They are maxima and dealers can change them.
const TEXT={eco:'Aide légère, autonomie maximale.',tour:'Aide régulière pour les longues sorties.',tourplus:'Aide qui suit l’effort, de Tour à Turbo.',auto:'Le moteur s’adapte seul à la pente et au vent.',emtb:'Aide qui suit l’effort, pour les sentiers.',sport:'Aide franche, pour la ville et les côtes.',turbo:'Aide maximale, batterie vite consommée.',race:'Aide brutale, pour la compétition.',cargo:'Aide maximale pour les lourdes charges.'};
const NAMES={eco:'Eco',tour:'Tour',tourplus:'Tour+',auto:'Auto',emtb:'eMTB',sport:'Sport',turbo:'Turbo',race:'Race',cargo:'Cargo'};
// The modes that vary by themselves between 140 and 340 % count for the middle.
const VARY={tourplus:2.4,auto:2.4,emtb:2.4};
export const DRIVES={
  unknown:{name:'Je ne sais pas',kinds:['e25','e45'],modes:{eco:.6,tour:1.4,sport:2.4,turbo:3.4}},
  active:{name:'Active Line',kinds:['e25'],modes:{eco:.4,tour:1,sport:1.5,turbo:2.5}},
  activeplus:{name:'Active Line Plus',kinds:['e25'],modes:{eco:.4,tour:1,sport:1.8,turbo:2.7}},
  performance:{name:'Performance Line',kinds:['e25'],modes:{eco:.6,tour:1.4,auto:VARY.auto,sport:2.4,turbo:3.4}},
  sx:{name:'Performance Line SX',kinds:['e25'],modes:{eco:.6,tour:1.4,auto:VARY.auto,sport:2.4,turbo:3.4}},
  cx:{name:'Performance Line CX',kinds:['e25'],modes:{eco:.6,tour:1.4,tourplus:VARY.tourplus,auto:VARY.auto,emtb:VARY.emtb,sport:2.4,turbo:3.4,race:4}},
  cargo:{name:'Cargo Line',kinds:['e25','e45'],modes:{eco:.6,tour:1.4,auto:VARY.auto,sport:2.4,turbo:3.4,cargo:4}},
  speed:{name:'Performance Line Speed',kinds:['e45'],modes:{eco:.6,tour:1.4,auto:VARY.auto,sport:2.4,turbo:3.4}},
};
export const BATTERIES=[['PowerPack 300',300],['PowerPack 400',400],['PowerPack 500',500],['PowerPack 540',540],['PowerPack 800',800],['CompactTube 400',400],['PowerTube 360',360],['PowerTube 400',400],['PowerTube 500',500],['PowerTube 540',540],['PowerTube 600',600],['PowerTube 625',625],['PowerTube 720',720],['PowerTube 750',750],['PowerTube 800',800]];
const OTHER={eco:1,tour:2.2,sport:3,turbo:4};
export const drivesFor=kind=>Object.entries(DRIVES).filter(([,{kinds}])=>kinds.includes(kind));
export const modesOf=bike=>bike.system==='bosch'?(DRIVES[bike.drive]??DRIVES.unknown).modes:OTHER;
export const support=bike=>modesOf(bike)[bike.mode]??modesOf(bike).tour;
export const modeName=mode=>NAMES[mode]??mode,modeText=mode=>TEXT[mode]??'';
