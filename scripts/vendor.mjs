// The map library is a copy in web/vendor: this tells when a flaw is published for that version, or when a newer one exists.
import {readFile} from 'node:fs/promises';

const [,version]=(await readFile(new URL('../web/vendor/maplibre-gl.mjs',import.meta.url),'utf8')).slice(0,2000).match(/\bv(\d+\.\d+\.\d+)\b/)??[];
if(!version)throw Error('The version of MapLibre cannot be read.');
const ask=async(url,options)=>{const answer=await fetch(url,{...options,signal:AbortSignal.timeout(20000)});if(!answer.ok)throw Error(url+' answered '+answer.status);return answer.json();};
const flaws=(await ask('https://registry.npmjs.org/-/npm/v1/security/advisories/bulk',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({'maplibre-gl':[version]})}))['maplibre-gl']??[];
const {version:latest}=await ask('https://registry.npmjs.org/maplibre-gl/latest');
console.log(`MapLibre ${version}, latest ${latest}, known flaws: ${flaws.length}`);
if(latest!==version)console.log(`::notice::MapLibre ${latest} is available.`);
for(const {title,severity,url} of flaws)console.log(`::error::${severity}: ${title} ${url}`);
if(flaws.length)process.exitCode=1;
