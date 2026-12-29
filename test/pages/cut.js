import {loadHumans} from '../../client/human.js';import {assets} from '../../client/assets.js';import {ROSTER} from '../../shared/data.js';import {portrait} from '../../client/portrait.js';
(async()=>{await loadHumans(assets);globalThis.__C=ROSTER.map(r=>[r.id,portrait(r.look,r.paddle)]);document.title='ready'})();
