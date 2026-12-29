// Waist-up cut-outs of any player, used on versus screens, brackets and the profile chip.
import * as THREE from 'three'; import { Human } from './human.js';
let R; const V = (x, y, z) => new THREE.Vector3(x, y, z), cache = new Map();
export function portrait(look, paddle, w = 460, h = 540) {
  const key = JSON.stringify([look, paddle?.id, w]); if (cache.has(key)) return cache.get(key);
  try {
    R ||= new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); R.setPixelRatio(1); R.setSize(w, h, false); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.02;
    const s = new THREE.Scene(), L = (c, i, x, y, z) => { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); s.add(l); }; s.add(new THREE.HemisphereLight('#dfe8ff', '#2a2430', 1.15)); L('#fff2e4', 2.3, -2, 2.6, 3); L('#5f9dff', 3.2, 3, 2, -2); L('#ffffff', 1.4, -3, 2.4, -2.4);
    const m = new Human(look, paddle || {}); for (let t = 0; t < 70; t++) m.update(.02, { x: 0, z: 0, yaw: -.3, time: 0, look: V(.1, 1.6, 5), lean: .1, crouch: 0, twist: .12, racket: { p: V(-.24, 1.20, .34), up: V(.28, .9, .2), n: V(.4, 0, 1) }, left: { p: V(.29, .84, .08), n: V(-.8, 0, .2), up: V(0, -1, .2) } });
    s.add(m.root); const y = m.P.head.y, c = new THREE.PerspectiveCamera(20.5, w / h, .05, 20); c.position.set(-.035, y - .19, 2.62); c.lookAt(-.035, y - .25, 0); R.render(s, c); const u = R.domElement.toDataURL('image/webp', .86); m.root.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); cache.set(key, u); return u;
  } catch (e) { console.warn('portrait', e.message); return ''; }
}
