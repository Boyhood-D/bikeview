// Draws the PNG icons from icon.svg with an installed Chrome, Chromium or Edge: node scripts/icons.mjs <browser>
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const browser=process.argv[2],icons=fileURLToPath(new URL('../web/icons/',import.meta.url));
if(!browser)throw Error('Give the path of a browser');
const folder=await mkdtemp(join(tmpdir(),'bikeview-icons-')),svg=await readFile(join(icons,'icon.svg'),'utf8');
// Phones round the corners themselves; a maskable icon keeps its drawing inside the safe circle.
const square=svg.replace('rx="15" ','').replace('V49a15 15 0 0 1-15 15H15A15 15 0 0 1 0 49z','V64H0z'),safe=square.replace('viewBox="0 0 64 64"','viewBox="-8 -8 80 80"').replace('<rect width="64" height="64"','<rect x="-8" y="-8" width="80" height="80"').replace('M0 45.500Q32 40 64 45.500V64H0z','M-8 46.500Q32 39 72 46.500V72H-8z');
try{
  for(const [name,size,drawing] of [['icon-192.png',192,svg],['icon-512.png',512,svg],['icon-maskable.png',512,safe],['apple-touch-icon.png',180,square]]){
    const page=join(folder,'icon.html');
    await writeFile(page,`<!doctype html><style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${drawing}`);
    execFileSync(browser,['--headless=new','--disable-gpu','--hide-scrollbars','--default-background-color=00000000','--force-device-scale-factor=1',`--user-data-dir=${join(folder,'profile')}`,`--window-size=${size},${size}`,`--screenshot=${join(folder,'shot.png')}`,pathToFileURL(page).href],{stdio:'ignore',timeout:30000});
    await writeFile(join(icons,name),await readFile(join(folder,'shot.png')));
  }
}finally{await rm(folder,{recursive:true,force:true,maxRetries:5,retryDelay:300}).catch(()=>{});}
