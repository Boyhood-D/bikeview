import {createServer} from 'node:http';
import {readFile,realpath} from 'node:fs/promises';
import {extname,join,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';

const root=await realpath(fileURLToPath(new URL('../web',import.meta.url)));
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.json':'application/json; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};

export const site=createServer(async (request,response)=>{
  if(request.method!=='GET'&&request.method!=='HEAD'){response.writeHead(405,{Allow:'GET, HEAD'}).end();return;}
  try{
    const path=decodeURIComponent(request.url.split('?')[0]);
    if(!/^\/(?:[\w-]+\/)*(?:[\w-]+(?:\.[\w-]+)*)?$/.test(path))throw Error('Invalid path');
    const file=await realpath(join(root,path.endsWith('/')?path+'index.html':path)),type=types[extname(file)];
    if(!file.startsWith(root+sep)||!type)throw Error('Not found');
    // Compressed like on GitHub Pages, so that loading times measured here are the real ones.
    const whole=await readFile(file),small=/gzip/.test(request.headers['accept-encoding']??'')&&!/png|woff2/.test(type),body=small?gzipSync(whole):whole;
    response.writeHead(200,{'Content-Type':type,...small&&{'Content-Encoding':'gzip'},Vary:'Accept-Encoding','Content-Length':body.length,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
    response.end(request.method==='HEAD'?undefined:body);
  }catch{response.writeHead(404).end();}
});

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const port=Number(process.env.PORT)||4174;
  site.listen(port,'127.0.0.1',()=>console.log('BikeView Suisse is running at http://127.0.0.1:'+port));
}
