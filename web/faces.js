// The pictures anyone can choose for their profile: a dozen cats and a dozen bicycles, drawn here.
// A name is kept in the profile and travels with the account: it is never changed once published.
import {svg} from './dom.js';

const INK='#1d2126',WHITE='#ffffff';
const line=(d,stroke,width=4.5,props={})=>svg('path',{d,fill:'none',stroke,'stroke-width':width,...props});
const shape=(d,fill)=>svg('path',{d,fill,stroke:'none'});
const round=(cx,cy,rx,fill,ry=rx)=>svg('ellipse',{cx,cy,rx,ry,fill,stroke:'none'});
const ground=fill=>svg('rect',{width:100,height:100,fill,stroke:'none'});

/* Cats */
const EYES={
  open:colour=>[38,62].map(x=>svg('g',{class:'eye'},round(x,57,6,colour,6.6),round(x,57.5,3.2,INK,5.2),round(x+1.4,54.8,1.5,WHITE))),
  side:colour=>[38,62].map(x=>svg('g',{class:'eye'},round(x,57,6,colour,6.6),round(x+2,57.5,3.2,INK,5),round(x+3.2,55,1.4,WHITE))),
  happy:(_,stroke)=>[line('M32 58q6-7 12 0M56 58q6-7 12 0',stroke,2.8)],
  sleepy:(_,stroke)=>[line('M32 56q6 6 12 0M56 56q6 6 12 0',stroke,2.8)],
  wink:(colour,stroke)=>[svg('g',{class:'eye'},round(38,57,6,colour,6.6),round(38,57.5,3.2,INK,5.2),round(39.4,54.8,1.5,WHITE)),line('M56 58q6-7 12 0',stroke,2.8)],
};
const MARKS={
  plain:()=>[],
  tabby:dark=>[line('M50 33v9M42 35l2 8M58 35l-2 8M21 60l8 1M22 67l8-1M79 60l-8 1M78 67l-8-1',dark,3.2)],
  mask:dark=>[round(50,64,19,dark,16)],
  tuxedo:light=>[shape('M50 46c3 8 6 11 14 15 3 12-6 22-14 22s-17-10-14-22c8-4 11-7 14-15z',light)],
  calico:(one,two)=>[shape('M50 32c16-1 29 9 30 25-7 5-20 3-25-5-4-6-6-13-5-20z',one),shape('M21 66c5-5 13-4 15 2 2 7-3 11-8 11-4-3-7-8-7-13z',two)],
  patches:(one,two)=>[shape('M50 32c-16-1-29 9-30 25 8 6 19 5 25-3 4-6 6-14 5-22z',one),shape('M79 66c-6-6-14-4-15 3-1 6 4 10 9 9 3-3 6-7 6-12z',two),line('M58 34l3 7M66 37l1 6',one,3.4)],
  blaze:light=>[shape('M47 33h6l4 20c6 3 10 9 8 15-2 7-9 11-15 11s-13-4-15-11c-2-6 2-12 8-15z',light)],
};
function cat({back,fur,ear='#eb9a98',eye='#c9ec7a',look='open',mark='plain',tones=[],stroke=INK,scarf='#e2574c',nose='#eb9a98'}){
  const whisker=stroke===INK?'#5b626b':'#aab1ba',tips=mark==='mask'?tones[0]:mark==='calico'?tones[1]:fur,other=mark==='calico'?tones[0]:mark==='patches'?fur:tips,left=mark==='patches'?tones[0]:tips;
  return [ground(back),shape('M29 70c1 12-10 15-14 31h70c-4-16-15-19-14-31z',fur),...mark==='tuxedo'?[round(50,101,13,tones[0],14)]:[],
    // The collar goes around the neck: its ends turn behind the head.
    line('M28.500 79.500Q50 95 71.500 79.500',scarf,5.400,{'stroke-linecap':'butt'}),svg('circle',{cx:50,cy:90.500,r:4,fill:'#ffcf4d',stroke:'#c9922a','stroke-width':1}),line('M50 91v2.200',INK,1.200),
    svg('g',{class:'ears'},shape('M22 52l-2-28q0-5 5-3l22 15z',left),shape('M78 52l2-28q0-5-5-3l-22 15z',other),shape('M26 40l-1-12 11 8z',ear),shape('M74 40l1-12-11 8z',ear)),
    round(50,58,30,fur,25),...MARKS[mark](...tones),
    ...EYES[look](eye,stroke),shape('M46.500 64h7l-3.500 4z',nose),line('M50 68q-3.500 5-7 1M50 68q3.500 5 7 1',stroke,1.9),
    line('M30 66l-14-2M30 70l-13 3M70 66l14-2M70 70l13 3',whisker,1.3)];
}

/* Bicycles */
const wheel=(x,y,r,{tyre=INK,width=4,rim='#8f989f'}={})=>{const a=r*.7;return svg('g',{class:'wheel'},svg('circle',{cx:x,cy:y,r,fill:'none',stroke:tyre,'stroke-width':width}),line(`M${x-r} ${y}h${2*r}M${x} ${y-r}v${2*r}M${x-a} ${y-a}l${2*a} ${2*a}M${x+a} ${y-a}l${-2*a} ${2*a}`,rim,1),svg('circle',{cx:x,cy:y,r:2.2,fill:tyre,stroke:'none'}));};
const crank=(x,y)=>[round(x,y,4,INK),line(`M${x} ${y}l4 7M${x+2} ${y+7}h5`,INK,2.2)];
const STYLES={
  road:c=>[wheel(27,65,16,{width:2.6}),wheel(73,65,16,{width:2.6}),line('M27 65 42 43 64 41 47 65zM41 38l6 27',c,3.8),line('M62 34l11 31',c,3.8),line('M62 34h8q6 1 4 8',INK,3.4),line('M35 37h12',INK,4),...crank(47,65)],
  city:c=>[wheel(27,66,15,{width:3.4}),wheel(73,66,15,{width:3.4}),line('M12 62a16 16 0 0 1 24-11M58 62a16 16 0 0 1 24-11',c,2.6),line('M27 66 40 46l7 20zM47 66c4-14 9-19 17-21',c,4.4),line('M61 34l12 32',c,4.4),line('M61 34l-9 1',INK,3.6),line('M33 42h13M40 42v5',INK,4.4),shape('M67 33h17l-3 13H69z','#b98046'),line('M71 37h9M71 41h9',WHITE,1.2),...crank(47,66)],
  mountain:c=>[wheel(26,65,15,{width:6}),wheel(75,65,15,{width:6}),line('M26 65 42 47 64 40 47 65zM39 39l8 26',c,5),line('M63 35l5 14',c,5),line('M67 47l8 18',WHITE,4.4),line('M57 32l11 1',INK,4.4),line('M33 37h12',INK,4.6),...crank(47,65)],
  gravel:c=>[wheel(27,65,15.5,{width:4.4,tyre:'#7a4f2c'}),wheel(73,65,15.500,{width:4.4,tyre:'#7a4f2c'}),shape('M43 45l20-2-11 15z',INK),line('M27 65 42 43 64 41 47 65zM41 38l6 27',c,4.2),line('M62 34l11 31',c,4.2),line('M62 34h8q6 1 4 8',INK,3.6),line('M35 37h12',INK,4),shape('M26 38l13 2-2 7q-8 1-11-9z','#5c6a62'),...crank(47,65)],
  electric:c=>[wheel(27,66,15,{width:4.6}),wheel(73,66,15,{width:4.6}),line('M27 66 41 46l7 20z',c,4.6),line('M48 64 65 43',c,9),line('M51 60 61 48',WHITE,2.6),line('M62 34l11 32',c,4.6),line('M62 34l-9-1',INK,4),line('M34 41h13M40 41v5',INK,4.6),round(48,66,6,INK),shape('M87 14l-9 13h6l-3 11 10-14h-6z','#ffcf4d')],
  cargo:c=>[wheel(21,66,14,{width:4}),wheel(85,70,9,{width:4}),line('M21 66 34 46l7 20zM41 66l10-24M41 66h32l12 4',c,4.4),line('M50 34l1 9',c,4),line('M50 34l-8-1',INK,3.8),line('M28 41h12',INK,4.4),shape('M52 42h30l-5 20H57z',WHITE),shape('M52 42h30l-1.500 6h-27z',c),round(64,37,5,'#eb9a98'),round(72,38,4,'#9fd3f2'),...crank(41,66)],
  folding:c=>[wheel(29,70,10,{width:4}),wheel(71,70,10,{width:4}),line('M29 70 45 62 66 60M45 70V34M29 70h16',c,4.600),line('M65 30l6 40',c,4.400),line('M58 30h10',INK,4),line('M39 33h13',INK,4.600),round(55,61,3.400,WHITE),...crank(45,69)],
  tandem:c=>[wheel(18,67,12.500,{width:3.400}),wheel(82,67,12.500,{width:3.400}),line('M18 67 29 48l6 19zM29 48l46-3M35 67h24M35 67l20-20 4 20 16-22',c,3.800),line('M73 39l9 28',c,3.800),line('M73 39l-7-1M51 39l-7 0M50 40l3 8',INK,3.200),line('M23 43h11M50 43h10',INK,3.800),...crank(35,67),...crank(59,67)],
  penny:c=>[wheel(41,53,26,{width:3.400}),wheel(80,73,8,{width:3.400}),line('M41 53 44 22Q66 24 80 73',c,4.200),line('M35 21h13',INK,3.800),line('M49 20l12 3',INK,4.600),...crank(41,53)],
  cruiser:c=>[wheel(26,66,15,{width:6,tyre:'#f6efe0'}),wheel(74,66,15,{width:6,tyre:'#f6efe0'}),line('M26 66Q34 48 42 48l5 18zM42 48q14-8 22-3M47 66q4-14 18-17',c,5),line('M62 36l12 30',c,5),line('M63 36q-10-6-14 2',INK,3.600),line('M33 43h14',INK,5.200),...crank(47,66)],
  fixed:(c,rim)=>[wheel(27,65,16,{width:5,tyre:rim}),wheel(73,65,16,{width:5,tyre:rim}),line('M27 65 42 43 64 41 47 65zM41 38l6 27',c,4),line('M62 34l11 31',c,4),line('M62 34h13',INK,3.600),line('M35 37h12',rim,4.400),...crank(47,65)],
  small:c=>[wheel(30,68,11,{width:4.600}),wheel(70,68,11,{width:4.600}),line('M30 68 42 52l6 16zM48 68 62 50M42 52l20-2',c,5),line('M60 42l10 26',c,5),line('M60 42h-8',INK,4),line('M36 48h12',INK,5),line('M26 62V26',INK,1.800),shape('M26 25l17 6-17 7z','#e2574c'),...crank(48,68)],
};
const bike=({back,road,style,colour,rim})=>[ground(back),shape('M0 83q50-8 100 0v17H0z',road),svg('g',{transform:'translate(5 5) scale(.9)'},...STYLES[style](colour,rim))];

const LIST=[
  ['cat-black','Chat noir',()=>cat({back:'#ffcf4d',fur:'#2a2e34',stroke:'#aab1ba'})],
  ['cat-white','Chat blanc',()=>cat({back:'#7cb7e8',fur:'#fbf8f2',eye:'#8fd0f5',scarf:'#1c6a4c'})],
  ['cat-ginger','Chat roux',()=>cat({back:'#bfe3cd',fur:'#f09a45',mark:'tabby',tones:['#c96a1e'],scarf:'#2a62a8',look:'happy',nose:'#c8524a'})],
  ['cat-grey','Chat gris',()=>cat({back:'#f7b7a8',fur:'#8b96a5',eye:'#ffd75e',scarf:'#ffffff'})],
  ['cat-calico','Chat tricolore',()=>cat({back:'#cdbdf0',fur:'#fdf9f1',mark:'calico',tones:['#ee9443','#3a3d44'],eye:'#b6dc72',scarf:'#a3155f'})],
  ['cat-siamese','Chat siamois',()=>cat({back:'#1c6a4c',fur:'#f0e0c8',mark:'mask',tones:['#5d463c'],eye:'#76c4f4',stroke:'#f0e0c8',nose:'#2f221d',ear:'#a98472'})],
  ['cat-tuxedo','Chat en smoking',()=>cat({back:'#f07f6e',fur:'#2a2e34',mark:'tuxedo',tones:['#fbf8f2'],scarf:'#ffffff',look:'side'})],
  ['cat-tabby','Chat tigré',()=>cat({back:'#ffe3a0',fur:'#a98a68',mark:'tabby',tones:['#5e4630'],scarf:'#1c6a4c',eye:'#d2f08a'})],
  ['cat-tortie','Chat écaille',()=>cat({back:'#9ad8d2',fur:'#3b3532',mark:'patches',tones:['#d9822f','#e7b071'],stroke:'#e9dccd',eye:'#ffd75e'})],
  ['cat-cream','Chat crème',()=>cat({back:'#2a62a8',fur:'#f5d9ac',look:'sleepy',scarf:'#ffcf4d'})],
  ['cat-blue','Chat bleu',()=>cat({back:'#f6d4e4',fur:'#63788f',look:'wink',eye:'#ffb54a',stroke:'#1d2126',scarf:'#ffcf4d'})],
  ['cat-brown','Chat brun',()=>cat({back:'#c9e59a',fur:'#6b4a38',mark:'blaze',tones:['#f7ead9'],eye:'#9fe0b4',scarf:'#f08a3c'})],
  ['bike-city','Vélo de ville',()=>bike({back:'#bfe3f5',road:'#8cc7a1',style:'city',colour:'#1c6a4c'})],
  ['bike-road','Vélo de route',()=>bike({back:'#ffcf4d',road:'#e8a92e',style:'road',colour:'#d6303a'})],
  ['bike-mountain','VTT',()=>bike({back:'#bfe3cd',road:'#7d9b5b',style:'mountain',colour:'#f07a22'})],
  ['bike-gravel','Vélo gravel',()=>bike({back:'#f4dcc0',road:'#c99f6d',style:'gravel',colour:'#2f8f86'})],
  ['bike-electric','Vélo électrique',()=>bike({back:'#2a4f8f',road:'#1b366a',style:'electric',colour:'#7fd1f2'})],
  ['bike-cargo','Vélo cargo',()=>bike({back:'#f7b7a8',road:'#d98672',style:'cargo',colour:'#2a62a8'})],
  ['bike-folding','Vélo pliant',()=>bike({back:'#cdbdf0',road:'#a38fd6',style:'folding',colour:'#a3155f'})],
  ['bike-tandem','Tandem',()=>bike({back:'#ffe3a0',road:'#9fca86',style:'tandem',colour:'#7a3fb0'})],
  ['bike-penny','Grand-bi',()=>bike({back:'#9ad8d2',road:'#5fb0a8',style:'penny',colour:'#7a4f2c'})],
  ['bike-cruiser','Vélo de plage',()=>bike({back:'#f6a5b8',road:'#f3d9a4',style:'cruiser',colour:'#12877b'})],
  ['bike-fixed','Vélo à pignon fixe',()=>bike({back:'#e4e8ec',road:'#b7c0c8',style:'fixed',colour:'#1d2126',rim:'#f0418a'})],
  ['bike-small','Vélo d’enfant',()=>bike({back:'#c9e59a',road:'#8fbf58',style:'small',colour:'#2f7fd6'})],
];
export const FACES=LIST.map(([id,name])=>({id,name,kind:id.split('-')[0]}));
const DRAW=new Map(LIST.map(([id,,draw])=>[id,draw]));
export const drawFace=id=>DRAW.has(id)?svg('svg',{class:'avatar',viewBox:'0 0 100 100','aria-hidden':'true'},...DRAW.get(id)()):null;
