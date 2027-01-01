import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {words} from '../web/words.js';
import {say,setLanguage} from '../web/lang.js';

const placeholders=text=>(text.match(/\{\d+\}/g)??[]).sort();

test('each French key occurs once with three complete translations',()=>{
  const keys=words.map(row=>row[0]);
  assert.equal(new Set(keys).size,keys.length);
  for(const row of words){
    assert.equal(row.length,4,row[0]);
    for(const text of row){
      assert.equal(typeof text,'string');
      assert.ok(text.trim(),row[0]);
      assert.doesNotMatch(text,/[ßẞ']/);
      assert.deepEqual(placeholders(text),placeholders(row[0]),text);
    }
    if(['Balade','Mes balades','Progrès','Profil'].includes(row[0])){
      for(const text of row)assert.ok(text.length<=12,text);
    }
  }
});

test('every French text in the code is known in the other languages',async t=>{
  t.after(()=>setLanguage('fr'));await setLanguage('de');
  const web=new URL('../web/',import.meta.url),internal=/^(Tracés séparés|Position inconnue|Point illisible|Point hors de la zone suisse|Trajet sans distance|Il faut entre|Fichier GPX illisible|Trop de points|\s*m de montée|Données de trajet incomplètes|Capacité de batterie inconnue|Serrez|Français$)|[<>=]|\$\{/,missing=[];
  for(const name of readdirSync(web).filter(name=>name.endsWith('.js')&&!/^(words|lang|border-data)\.js$/.test(name))){
    const code=readFileSync(new URL(name,web),'utf8').replace(/^\s*\/\/.*$/gm,'');
    for(const [,text] of code.matchAll(/'((?:[^'\\\n]|\\.)*)'/g))if(/[À-ÿ’]/.test(text)&&/\p{L}{3}/u.test(text)&&!internal.test(text)&&!/^(à|À)/.test(text)&&say(text.replace(/\s*·\s*/g,', '))===text.replace(/\s*·\s*/g,', '))missing.push(name+': '+text);
  }
  assert.deepEqual(missing,[]);
});

test('sentences built with values are known whole',async t=>{
  t.after(()=>setLanguage('fr'));
  for(const code of ['de','it','en']){
    await setLanguage(code);
    for(const text of ['Il resterait entre 60 et 72 % à l’arrivée, en partant avec 100 %.','Au km 0.2, à 0.3 km du trajet','Environ 2.4 km suivent une route principale sans bande cyclable connue.','Samedi. Balade à allure confortable.','En mode Tour+, à 15 °C, avec 10 m de montée par km. Chaque balade a son propre calcul.']){
      const told=text.startsWith('En mode')?say('En mode {0}, à 15 °C, avec 10 m de montée par km. Chaque balade a son propre calcul.','Tour+'):say(text);
      assert.doesNotMatch(told,/resterait|trajet|suivent|Samedi|Chaque|\{\d\}/,told);
      for(const number of text.match(/\d+(\.\d+)?/g)??[])assert.ok(told.includes(number),told);
    }
  }
});

const examples=[
  ['73 % pluie','Regen 73 %','Pioggia 73 %','Rain 73 %'],
  ['2 boucles trouvées, recherche en cours…','2 Runden gefunden, Suche läuft…','2 anelli trovati, ricerca in corso…','2 loops found, still searching…'],
  ['Au rond-point, sortie 2','Im Kreisel Ausfahrt 2 nehmen','Alla rotonda prendete l’uscita 2','At the roundabout, take exit 2'],
  ['Lundi, 12 min','Montag, 12 min','Lunedì, 12 min','Monday, 12 min'],
  [' Coucher du soleil à 16:45. Une partie de la balade sera dans le noir ou la pénombre. ',
   ' Sonnenuntergang um 16:45. Einen Teil der Tour fahren Sie im Dunkeln oder in der Dämmerung. ',
   ' Tramonto alle 16:45. Percorrerete parte del giro al buio o in penombra. ',
   ' Sunset at 16:45. You’ll ride part of the way in the dark or at dusk. ']
];
const wind=[
  'Vent du nord, 12 km/h en moyenne : de face sur 3 km.',
  'Wind aus Norden, im Schnitt 12 km/h: Gegenwind auf 3 km.',
  'Vento da nord, in media 12 km/h: contrario per 3 km.',
  'Wind from the north, averaging 12 km/h: headwind for 3 km.'
];
const turns=['puis tournez à gauche','dann links abbiegen','poi svoltate a sinistra','then turn left'];

for(const [i,code] of ['fr','de','it','en'].entries()){
  test(`say in ${code}`,async t=>{
    t.after(()=>setLanguage('fr'));
    await setLanguage(code);
    // In French the signs are tied to their word, so that none starts a line.
    const loose=text=>text.replaceAll('\u00a0',' ');
    for(const row of examples)assert.equal(loose(say(row[0])),row[i]);
    for(const name of ['La Chaux-de-Fonds','Monte San Giorgio','Rigi Kulm, Staffel','Biel/Bienne 2']){
      assert.equal(say(name),name);
    }
    const stretch=say('{0} sur {1}',say('de face'),'3 km');
    assert.equal(loose(say('Vent {0}, {1} km/h en moyenne : {2}.',say('du nord'),12,stretch)),wind[i]);
    assert.equal(say('puis {0}',say('Tournez à gauche').toLowerCase()),turns[i]);
  });
}
