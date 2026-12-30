import {readFileSync} from 'node:fs';
import path from 'node:path';
import {configDir} from './environment.mjs';
function savedLocale(){try{return JSON.parse(readFileSync(path.join(configDir,'shared.json'),'utf8'))['desk.locale'];}catch{return 'en';}}
export const sessionTabName=(role,locale=savedLocale())=>role==='coordinator'?(locale==='id'?'Koordinator':'Coordinator'):'Worker';
