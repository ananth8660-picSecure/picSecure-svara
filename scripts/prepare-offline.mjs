import {readdirSync,readFileSync,writeFileSync,statSync,existsSync} from 'node:fs';
import {join,relative} from 'node:path';
const root=existsSync('www/browser')?'www/browser':existsSync('www/index.html')?'www':'dist/svara/browser';
function files(dir){return readdirSync(dir).flatMap(name=>{const path=join(dir,name);return statSync(path).isDirectory()?files(path):[path]});}
const assets=files(root).filter(path=>/\.(?:js|css|svg|png|webmanifest|woff2?)$/.test(path)&&!/[\\/]sw\.js$/.test(path)).map(path=>'/'+relative(root,path).replaceAll('\\','/'));
const template=readFileSync('src/sw.js','utf8');
writeFileSync(join(root,'sw.js'),template.replace('/*__PRECACHE__*/',JSON.stringify([...new Set(['/','/index.html',...assets])])));
console.log('Offline assets precached:',assets.length);
