import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const css=await readFile(new URL('../web/app.css',import.meta.url),'utf8'),theme=await readFile(new URL('../web/theme.js',import.meta.url),'utf8')
const rule=head=>Object.fromEntries([...(css.split('\n'+head+'{')[1]??'').split('}')[0].matchAll(/--([\w-]+):(#[0-9a-f]{6})/g)].map(([,name,value])=>[name,value]))
const light=h=>{const [r,g,b]=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b}
const contrast=(a,b)=>{const [x,y]=[light(a),light(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05)}
test('every colour stays readable in light and dark, and matches the system bar',()=>{
  const names=theme.match(/tint:\[([^\]]+)\]/)[1].split(',').map(name=>name.slice(1,-1));assert.equal(names.length,8)
  for(const name of names)for(const dark of [false,true]){
    const base={...rule(':root'),...dark&&rule(':root[data-theme=dark]')},own=name==='forest'?{}:rule(`:root[data-tint=${name}]`+(dark?'[data-theme=dark]':'')),all={...base,...own}
    if(name!=='forest')assert.ok(own.action&&own.outside,name)
    for(const back of ['outside','panel','fill','group','sheet'])for(const ink of ['text','muted','action','good'])assert.ok(contrast(all[ink],all[back])>=4.5,`${name} ${dark} ${ink} on ${back}: ${contrast(all[ink],all[back]).toFixed(2)}`)
    assert.ok(contrast(all['on-action'],all.action)>=4.5,name)
    assert.ok(theme.includes(`'${all.outside}'`),name)
  }
})
