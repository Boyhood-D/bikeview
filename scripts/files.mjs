import {createHash} from 'node:crypto';
import {readdir,readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const web=new URL('../web/',import.meta.url);
const hash=data=>createHash('sha256').update(data).digest('base64');

export async function publication(){
  const files={};
  const names=(await readdir(web,{recursive:true})).map(name=>name.replaceAll('\\','/')).sort();
  for(const name of names){
    if(name==='files.json'||name==='sw.js'||!/\.(html|css|m?js|svg|png|webmanifest|json|txt|woff2)$/.test(name))continue;
    files[name]=hash(await readFile(new URL(name,web)));
  }
  // A change to any asset must also trigger a browser worker update.
  const version=hash(JSON.stringify(files));
  const worker=(await readFile(new URL('sw.js',web),'utf8')).replace(/^const VERSION='[^']*';/m,()=> "const VERSION='"+version+"';");
  files['sw.js']=hash(worker);
  return {worker,manifest:JSON.stringify(files,null,2)+'\n'};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {worker,manifest}=await publication();
  await writeFile(new URL('sw.js',web),worker);
  await writeFile(new URL('files.json',web),manifest);
}
