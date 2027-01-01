import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir,stat} from 'node:fs/promises';
import {get} from 'node:http';
import {runInNewContext} from 'node:vm';
import {site} from '../scripts/serve.mjs';
import {publication} from '../scripts/files.mjs';

const root=new URL('../web/',import.meta.url);
const read=name=>readFile(new URL(name,root),'utf8');
const html=await read('index.html');
const scripts={};
for(const file of await readdir(root))if(file.endsWith('.js'))scripts[file]=await read(file);
const csp=html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/i)[1];
const directives=new Map(csp.split(';').map(rule=>{
  const [name,...values]=rule.trim().split(/\s+/);
  return [name,values];
}));

test('HTML, module imports, worker and manifest point to real files',async()=>{
  async function check(name,base='index.html'){
    const url=new URL(name,new URL(base,root));
    assert.ok(url.href.startsWith(root.href)&& (await stat(url)).isFile(),base+' -> '+name);
  }
  // A host that is only greeted early must be one the page may talk to.
  const early=/<link rel="preconnect" href="(https:[^"]+)"[^>]*>/g,allowed=html.match(/connect-src ([^;]+)/)[1].split(' ');
  for(const [,host] of html.matchAll(early))assert.ok(allowed.includes(host),host);
  for(const [,name] of html.replace(early,'').matchAll(/\b(?:href|src)=["']([^"'#]+)["']/gi))await check(name);
  for(const [file,code] of Object.entries(scripts)){
    for(const [,name] of code.matchAll(/\b(?:from\s*|import\s*(?:\(\s*)?|new URL\(\s*(?!['"]\.\/['"]))["']([^"']+)["']/g))await check(name,file);
  }
  const {icons,shortcuts}=JSON.parse(await read('app.webmanifest'));for(const icon of icons)await check(icon.src);
  for(const {url} of shortcuts)assert.ok(html.includes('data-tab="'+url.split('?go=')[1]+'"'),url);
  await check('sw.js');
});

test('restrictive CSP and no executable HTML strings',()=>{
  for(const name of ['default-src','base-uri','form-action'])assert.deepEqual(directives.get(name),["'none'"]);
  for(const name of ['script-src','style-src','worker-src','manifest-src'])assert.deepEqual(directives.get(name),["'self'"]);
  assert.doesNotMatch(csp,/unsafe-|\*|(?:^|\s)(?:http:|https:(?!\/\/))/i);
  assert.doesNotMatch(html,/\son\w+\s*=|javascript:|<script\b(?![^>]*\bsrc=)/i);
  for(const [name,code] of Object.entries(scripts)){
    assert.doesNotMatch(code,/\binnerHTML\b|\beval\s*\(|\bsetAttribute\s*\(\s*['"]on\w+|<[^>]*\son\w+\s*=|javascript:/i,name);
  }
});

test('remote resources are documented and allowed by the relevant CSP directive',async()=>{
  const sources=await read('../docs/SOURCES.md');
  const connections=directives.get('connect-src');
  const images=directives.get('img-src');
  for(const source of [...connections,...images]){
    if(source.startsWith('https://'))assert.ok(sources.includes(new URL(source).hostname),source);
    else assert.ok(source==="'self'"||(['data:','blob:'].includes(source)&&!connections.includes(source)),source);
  }
  for(const [name,code] of Object.entries({...scripts,'index.html':html,'app.css':await read('app.css')})){
    for(const [,scheme,host] of code.matchAll(/\b(https?):\/\/([\w.-]+)/g)){
      if(scheme==='http'&&['www.w3.org','www.topografix.com'].includes(host))continue; // XML namespaces
      assert.ok(sources.includes(host),host);
      // These modules present links to readers. CSP connect-src governs resource loads.
      if(['settings.js','training.js','progress.js','advice.js'].includes(name)&&
        ['www.geo.admin.ch','schweizmobil.ch','github.com','www.openstreetmap.org','open-meteo.com','maplibre.org','www.bfu.ch','www.who.int','www.bosch-ebike.com','www.nhs.uk','www.bhf.org.uk','firebase.google.com','www.harvardhealth.org','pubmed.ncbi.nlm.nih.gov'].includes(host)&&!/\bfetch\s*\(/.test(code))continue;
      assert.ok(connections.some(value=>value.split('/')[2]===host)&&scheme==='https',host);
    }
  }
});

test('offline publication matches the current shell',async()=>{
  const {worker,manifest}=await publication();
  assert.equal(scripts['sw.js'],worker,'Run npm run files');
  assert.equal(await read('files.json'),manifest,'Run npm run files');
});

test('server serves the shell and rejects raw and encoded traversal',async t=>{
  await new Promise(resolve=>site.listen(0,'127.0.0.1',resolve));
  t.after(()=>site.close());
  const request=path=>new Promise((resolve,reject)=>{
    get({host:'127.0.0.1',port:site.address().port,path},response=>{
      response.resume();
      resolve(response.statusCode);
    }).on('error',reject);
  });
  for(const path of ['/',...Object.keys(JSON.parse(await read('files.json'))).map(name=>'/'+name)])assert.equal(await request(path),200,path);
  for(const path of ['/../package.json','/%2e%2e%2fpackage.json','/..%5cpackage.json','/icons/../index.html','/%ZZ','//index.html'])assert.equal(await request(path),404,path);
});

test('worker stages only local files and retires old copies only on activation',async()=>{
  const home='https://example.org/bike/',events={},removed=[];
  const old='bikeview:'+home+':old';
  let list=await read('files.json'),batch;
  const self={location:home+'sw.js',addEventListener(name,handler){events[name]=handler;}};
  const caches={
    open:async()=>({addAll(requests){batch=requests;}}),
    keys:async()=>[old,'bikeview:https://example.org/other/:v1'],
    delete:key=>removed.push(key)
  };
  runInNewContext(scripts['sw.js'],{self,caches,URL,crypto,TextEncoder,btoa,Request,Response,fetch:async(url,options)=>{
    assert.equal(url,home+'files.json');assert.equal(options.cache,'no-store');return new Response(list);
  }});
  const fire=name=>new Promise(resolve=>events[name]({waitUntil:resolve}));
  await fire('install');
  assert.equal(batch.length,Object.keys(JSON.parse(list)).length);
  for(const request of batch){
    assert.ok(request.url.startsWith(home));
    assert.equal(request.cache,'no-cache');
    assert.equal(request.integrity,'sha256-'+JSON.parse(list)[request.url.slice(home.length)]);
  }
  list='{}';
  await assert.rejects(fire('install'),/Publication changed/);
  assert.deepEqual(removed,[]);
  await fire('activate');
  assert.deepEqual(removed,[old]);
  for(const host of ['brouter.de','api3.geo.admin.ch','api.open-meteo.com'])events.fetch({request:new Request('https://'+host)});
});
