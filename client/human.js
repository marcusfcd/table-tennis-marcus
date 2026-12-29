import * as THREE from 'three';
const V3 = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4;
let H = null, skinImg, maskImg;
export async function loadHumans(assets) {
  if (H) return;
  const [hdr, bin, a, b] = await Promise.all([assets.json('humans.json'), assets.bin('humans.bin'), assets.img('skin.jpg'), assets.img('skinmask.jpg')]);
  H = { hdr, bin, bi: Object.fromEntries(hdr.bones.map((n, i) => [n, i])) }; skinImg = a; maskImg = b;
}
const T = { uint16: Uint16Array, float32: Float32Array, uint8: Uint8Array, int16: Int16Array, int8: Int8Array };
const rd = ([o, n, t]) => new T[t](H.bin, o, n);
const topoCache = {};
function geo(part, cid) {
  const P = H.hdr.parts[part], C = H.hdr.chars[cid].parts[part], g = new THREE.BufferGeometry();
  const t = topoCache[part] ||= { idx: new THREE.BufferAttribute(rd(P.idx), 1), uv: new THREE.BufferAttribute(rd(P.uv), 2), si: new THREE.BufferAttribute(rd(P.si), 4), sw: new THREE.BufferAttribute(rd(P.sw), 4, true) };
  const q = rd(C[0]), p = new Float32Array(q.length); for (let i = 0; i < q.length; i++) p[i] = q[i] / 12000;
  g.setIndex(t.idx); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(rd(C[1]), 3, true));
  g.setAttribute('uv', t.uv); g.setAttribute('skinIndex', t.si); g.setAttribute('skinWeight', t.sw); return g;
}
const hex = c => { const n = new THREE.Color(c); const s = n.getHex(); return [s >> 16 & 255, s >> 8 & 255, s & 255]; };
function skinTexture(L) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(maskImg, 0, 0, S, S); const m = x.getImageData(0, 0, S, S).data; x.drawImage(skinImg, 0, 0, S, S); const im = x.getImageData(0, 0, S, S), d = im.data;
  const t = hex(L.skin), h = hex(L.hair).map(v => v * .8), be = L.beard || 0, sc = L.style === 'bald' ? .12 : L.style === 'buzz' ? .75 : .9, k = 1.15 / 255;
  for (let i = 0; i < d.length; i += 4) {
    const a = Math.min(1, m[i] / 255 * (L.brow ?? .9) + m[i + 1] / 255 * be + m[i + 2] / 255 * sc);
    for (let j = 0; j < 3; j++) { const v = t[j] * d[i + j] * k; d[i + j] = v * (1 - a) + h[j] * a; }
  }
  x.putImageData(im, 0, 0); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; return tx;
}
// tiling detail normals
const nCache = {};
export function noiseNormal(kind, S = 256) {
  if (nCache[kind]) return nCache[kind];
  const h = new Float32Array(S * S), rnd = mul(7);
  const oct = (f, a) => { const g = []; for (let i = 0; i < f * f; i++) g.push(rnd()); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S * f, v = y / S * f, i = u | 0, j = v | 0, fu = u - i, fv = v - j, s = t => t * t * (3 - 2 * t), G = (a, b) => g[(a % f) + (b % f) * f]; h[y * S + x] += a * ((G(i, j) * (1 - s(fu)) + G(i + 1, j) * s(fu)) * (1 - s(fv)) + (G(i, j + 1) * (1 - s(fu)) + G(i + 1, j + 1) * s(fu)) * s(fv)); } };
  if (kind === 'skin') { oct(64, .6); oct(128, .5); } else if (kind === 'cloth') { oct(5, 5); oct(11, 2.4); oct(23, .8); for (let i = 0; i < S * S; i++) h[i] += .16 * ((i % S % 4 < 2) ^ (((i / S) | 0) % 4 < 2)); } else { oct(8, 1); oct(32, .7); oct(128, .6); }
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), im = x.createImageData(S, S), s = 1;
  for (let y = 0; y < S; y++) for (let X = 0; X < S; X++) { const a = h[y * S + (X + 1) % S] - h[y * S + (X + S - 1) % S], b = h[((y + 1) % S) * S + X] - h[((y + S - 1) % S) * S + X], l = 1 / Math.hypot(a * s, b * s, 1), i = (y * S + X) * 4; im.data[i] = 128 - a * s * l * 127; im.data[i + 1] = 128 + b * s * l * 127; im.data[i + 2] = 128 + l * 127; im.data[i + 3] = 255; }
  x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return nCache[kind] = t;
}
export function mul(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function jersey(L) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), [a, b, d] = L.kit, n = L.pattern || 0;
  x.fillStyle = a; x.fillRect(0, 0, 1024, 512);
  for (const o of [0, 512]) {
    x.save(); x.beginPath(); x.rect(o, 0, 512, 512); x.clip(); x.translate(o, 0); x.fillStyle = b; x.strokeStyle = b;
    if (n === 0) { x.beginPath(); x.moveTo(0, 0); x.lineTo(190, 0); x.lineTo(150, 512); x.lineTo(0, 512); x.fill(); x.beginPath(); x.moveTo(512, 0); x.lineTo(322, 0); x.lineTo(362, 512); x.lineTo(512, 512); x.fill(); x.fillStyle = d; x.fillRect(148, 0, 5, 512); x.fillRect(359, 0, 5, 512); }
    if (n === 1) { for (let i = 0; i < 9; i++) { x.globalAlpha = .9 - i * .08; x.beginPath(); x.moveTo(0, 230 + i * 34); x.lineTo(256, 290 + i * 34); x.lineTo(512, 230 + i * 34); x.lineTo(512, 246 + i * 34 - i); x.lineTo(256, 306 + i * 34 - i); x.lineTo(0, 246 + i * 34 - i); x.fill(); } }
    if (n === 2) { x.beginPath(); x.moveTo(0, 330); x.lineTo(512, 120); x.lineTo(512, 210); x.lineTo(0, 420); x.fill(); x.fillStyle = d; x.beginPath(); x.moveTo(0, 430); x.lineTo(512, 220); x.lineTo(512, 232); x.lineTo(0, 442); x.fill(); }
    if (n === 3) { const g = x.createLinearGradient(0, 60, 0, 480); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, 512, 512); const r = mul(9); x.globalAlpha = .35; x.fillStyle = d; for (let i = 0; i < 90; i++) { const X = r() * 512, Y = 160 + r() * 340, s = 6 + r() * 26; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + s, Y + s * .5); x.lineTo(X, Y + s); x.fill(); } }
    if (n === 4) { x.fillRect(0, 0, 256, 512); x.fillStyle = d; x.fillRect(250, 0, 12, 512); }
    if (n === 5) { for (let i = 0; i < 512; i += 34) { x.globalAlpha = .8; x.fillRect(i, 0, 11, 512); } }
    x.globalAlpha = 1; x.restore();
  }
  if (!L.plain) { x.textAlign = 'center'; x.fillStyle = d; x.font = '700 17px "Barlow Condensed",Arial Narrow,sans-serif'; x.fillText('THOMPSON', 256, 118);
  x.font = '700 34px "Barlow Condensed",Arial Narrow,sans-serif'; x.fillText((L.name || '').split(' ').pop().toUpperCase().slice(0, 11), 768, 112); x.font = '800 128px "Barlow Condensed",Arial Narrow,sans-serif'; x.fillText(L.num ?? 7, 768, 222); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
let eyeTex = {};
function eyeTexture(col) {
  if (eyeTex[col]) return eyeTex[col];
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#e9e4df'; x.fillRect(0, 0, 256, 256);
  const X = 128, Y = 128; let g = x.createRadialGradient(X, Y, 4, X, Y, 42); g.addColorStop(0, col); g.addColorStop(.7, col); g.addColorStop(1, '#0c0907'); x.fillStyle = g; x.beginPath(); x.arc(X, Y, 42, 0, 7); x.fill();
  x.strokeStyle = 'rgba(255,255,255,.16)'; for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; x.beginPath(); x.moveTo(X + Math.cos(a) * 18, Y + Math.sin(a) * 18); x.lineTo(X + Math.cos(a) * 38, Y + Math.sin(a) * 38); x.stroke(); }
  x.fillStyle = '#050404'; x.beginPath(); x.arc(X, Y, 17, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return eyeTex[col] = t;
}
// ------------ hair: layered strand shells grown from the scalp mesh
export const STYLES = {
  bald: null, buzz: { len: .007, n: 6, cell: 620, comb: 0 },
  crop: { len: .026, n: 13, cell: 430, comb: .5, up: .35, side: .45 }, swept: { len: .046, n: 18, cell: 360, comb: 1.0, up: .5, side: .28 },
  spiky: { len: .045, n: 16, cell: 170, comb: .25, up: 1.0, side: .32 }, afro: { len: .06, n: 18, cell: 300, comb: 0, up: 0, side: .85, curl: 1 },
  curls: { len: .042, n: 16, cell: 230, comb: .1, up: .1, side: .8, curl: 1 }, ponytail: { len: .016, n: 10, cell: 480, comb: 1.1, up: 0, side: .9, tail: 1 }, bun: { len: .015, n: 10, cell: 480, comb: 1.1, up: 0, side: .9, bun: 1 },
};
function hairGeo(cid, st) {
  const P = H.hdr.parts.scalp, C = H.hdr.chars[cid].parts.scalp, ps = rd(C[0]), ns = rd(C[1]), hf = rd(P.ex), az = rd(P.az), J = H.hdr.chars[cid].j; let tri = Array.from(rd(P.idx));
  let v = []; for (let i = 0; i < P.n; i++) v.push([ps[i * 3] / 12000, ps[i * 3 + 1] / 12000, ps[i * 3 + 2] / 12000, ns[i * 3] / 127, ns[i * 3 + 1] / 127, ns[i * 3 + 2] / 127, hf[i], az[i]]);
  for (let s = 0; s < 2; s++) { const e = {}, o = [], mid = (a, b) => { const k = a < b ? a * 1e5 + b : b * 1e5 + a; if (k in e) return e[k]; const A = v[a], B = v[b], m = A.map((q, i) => (q + B[i]) / 2); const l = Math.hypot(m[3], m[4], m[5]) || 1; m[3] /= l; m[4] /= l; m[5] /= l; const dA = (m[0] - A[0]) * A[3] + (m[1] - A[1]) * A[4] + (m[2] - A[2]) * A[5], dB = (m[0] - B[0]) * B[3] + (m[1] - B[1]) * B[4] + (m[2] - B[2]) * B[5], f = -(dA + dB) / 2 * .6; m[0] += m[3] * f; m[1] += m[4] * f; m[2] += m[5] * f; v.push(m); return e[k] = v.length - 1; }; for (let i = 0; i < tri.length; i += 3) { const [a, b, c] = tri.slice(i, i + 3), x = mid(a, b), y = mid(b, c), z = mid(c, a); o.push(a, x, z, x, b, y, z, y, c, x, y, z); } tri = o; }
  const n = v.length, N = st.n, p = new Float32Array(n * N * 3), nn = new Float32Array(n * N * 3), at = new Float32Array(n * N * 4), ix = [], hd = J.head, tp = H.hdr.chars[cid].top;
  for (let k = 0; k < N; k++) {
    const t = k / (N - 1); for (let i = 0; i < n; i++) {
      const q = v[i], topw = THREE.MathUtils.smoothstep(q[4], -.1, .75), front = THREE.MathUtils.smoothstep(q[5], .2, .9);
      let L = st.len * (st.side !== undefined ? st.side + (1 - st.side) * topw : 1) * THREE.MathUtils.smoothstep(q[6], -.12, .22) + .0012; if (st.up > .4) L *= 1 + .45 * front * topw;
      const o = (k * n + i) * 3; let dx = q[3], dy = q[4], dz = q[5]; const cm = (st.comb || 0) * t; dz -= cm * (.8 + .5 * topw); dy += (st.up || 0) * t * topw - (topw < .3 ? cm * .5 : 0); if (st.comb > .6 && !st.tail && !st.bun) dx += cm * .35 * topw; if (st.bob) { dy -= 1.4 * t * (1 - topw); }
      const l = Math.hypot(dx, dy, dz), nd = (dx * q[3] + dy * q[4] + dz * q[5]) / l; dx /= l; dy /= l; dz /= l; const ad = Math.max(0, .35 - nd); dx += q[3] * ad; dy += q[4] * ad; dz += q[5] * ad;
      p[o] = q[0] + dx * L * t; p[o + 1] = q[1] + dy * L * t; p[o + 2] = q[2] + dz * L * t; nn[o] = q[3]; nn[o + 1] = q[4]; nn[o + 2] = q[5]; const a = (k * n + i) * 4; at[a] = q[0]; at[a + 1] = q[1]; at[a + 2] = q[2]; at[a + 3] = t + Math.min(0, q[6]) * 6;
    } for (const i of tri) ix.push(i + k * n);
  }
  const g = new THREE.BufferGeometry(); g.setIndex(ix); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('hr', new THREE.BufferAttribute(at, 4)); return g;
}
function hairMat(color, st) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: .52, side: THREE.DoubleSide, envMapIntensity: .8 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 hr;varying vec4 vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH=hr;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vH;float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 hp=vH.xyz*${st.cell.toFixed(1)};${st.curl ? 'hp+=sin(hp.yzx*.45+vH.w*9.)*.9;' : ''}vec3 hi=floor(hp),hf=fract(hp)-.5;float hh=h31(hi),hl=clamp(vH.w,0.,1.);
      if(vH.w<0.&&hh<-vH.w*1.6)discard;if(hl>.04){if(hh*.55+.45<hl||length(hf)>mix(.86,.28,hl*hl))discard;}
      diffuseColor.rgb*=mix(.32,1.25,hl)*(.72+.56*hh);`);
  };
  m.customProgramCacheKey = () => 'hair' + st.cell + (st.curl || 0); return m;
}
// ------------ paddle
export function buildPaddle(spec) {
  const g = new THREE.Group(), R = .0755, sh = new THREE.Shape(); const pts = []; for (let i = 0; i <= 40; i++) { const a = -Math.PI / 2 + .42 + (i / 40) * (Math.PI * 2 - .84); pts.push([Math.cos(a) * R, Math.sin(a) * R * 1.05]); }
  sh.moveTo(...pts[0]); pts.slice(1).forEach(q => sh.lineTo(...q)); sh.quadraticCurveTo(-.018, -.078, -.0145, -.09); sh.lineTo(.0145, -.09); sh.quadraticCurveTo(.018, -.078, ...pts[0]);
  const rs = new THREE.Shape(); pts.forEach((q, i) => rs[i ? 'lineTo' : 'moveTo'](q[0] * .992, q[1] * .992)); rs.closePath();
  const ex = (s, d, b = .0004) => { const e = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 24 }); e.translate(0, 0, -d / 2); return e; };
  const wood = new THREE.MeshPhysicalMaterial({ map: woodTex(spec.wood || '#c89a62'), roughness: .5, clearcoat: .25 }), rub = c => new THREE.MeshPhysicalMaterial({ color: c, roughness: .42, clearcoat: .25, clearcoatRoughness: .45, bumpMap: pipTex(), bumpScale: .25, sheen: .2 }), sponge = new THREE.MeshStandardMaterial({ color: spec.sponge || '#e8b04a', roughness: .95 });
  const add = (geo, m, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.z = z; o.castShadow = true; g.add(o); return o; };
  add(ex(sh, .0058), wood); add(ex(rs, .002, 0), sponge, .0041); add(ex(rs, .002, 0), sponge, -.0041); add(ex(rs, .0014), rub(spec.rubber || '#c4131f'), .0060); add(ex(rs, .0014), rub(spec.rubber2 || '#0d0d10'), -.0060);
  const pr = []; for (let i = 0; i <= 14; i++) { const t = i / 14, y = -.066 - t * .108; pr.push([y, .0125 + .003 * Math.pow(Math.max(0, t - .45) / .55, 2) + .0018 * Math.sin(t * 5), .0112 + .0012 * Math.sin(t * 5.2)]); }
  const hp = [], hi = [], uv = []; const M = 20; pr.forEach(([y, a, b], i) => { for (let k = 0; k <= M; k++) { const t = k / M * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); hp.push(Math.sign(c) * Math.abs(c) ** .7 * a, y, Math.sign(s) * Math.abs(s) ** .7 * b); uv.push(k / M * 2, i / 14 * 2); if (i && k < M) { const q = (i - 1) * (M + 1) + k; hi.push(q, q + M + 1, q + 1, q + 1, q + M + 1, q + M + 2); } } }); const cen = hp.length / 3; hp.push(0, pr[14][0] - .001, 0); uv.push(0, 0); for (let k = 0; k < M; k++) hi.push(14 * (M + 1) + k, cen, 14 * (M + 1) + k + 1);
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); hg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); hg.setIndex(hi); hg.computeVertexNormals();
  add(hg, new THREE.MeshPhysicalMaterial({ map: handleTex(spec.handle || '#1d3a8a', spec.wood || '#c89a62'), roughness: .42, clearcoat: .5, side: THREE.DoubleSide })); return g;
}
let pt; function pipTex() { if (pt) return pt; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#888'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#aaa'; for (const [a, b] of [[16, 16], [48, 16], [0, 48], [32, 48], [64, 48]]) { x.beginPath(); x.arc(a, b, 9, 0, 7); x.fill(); } pt = new THREE.CanvasTexture(c); pt.wrapS = pt.wrapT = THREE.RepeatWrapping; pt.repeat.set(160, 160); return pt; }
const wc = {}; export function woodTex(col) { if (wc[col]) return wc[col]; const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'), r = mul(5); x.fillStyle = col; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 150; i++) { x.strokeStyle = r() > .5 ? 'rgba(60,30,10,.13)' : 'rgba(255,225,170,.12)'; x.lineWidth = .5 + r() * 2; const X = r() * 256; x.beginPath(); x.moveTo(X, 0); x.bezierCurveTo(X + r() * 12 - 6, 80, X + r() * 12 - 6, 170, X, 256); x.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); return wc[col] = t; }
function handleTex(a, w) { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d'); x.fillStyle = a; x.fillRect(0, 0, 128, 128); x.fillStyle = w; x.fillRect(0, 0, 14, 128); x.fillRect(60, 0, 10, 128); x.fillRect(114, 0, 14, 128); x.fillStyle = 'rgba(255,255,255,.75)'; x.fillRect(30, 0, 3, 128); x.fillRect(94, 0, 3, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

// ------------ rig
const v = () => new V3(), tmp = [v(), v(), v(), v(), v(), v()], clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const mA = new M4(), mB = new M4();
function basis(m, d, p) { const x = tmp[0].copy(d).normalize(), z = tmp[1].copy(p).addScaledVector(x, -p.dot(x)); if (z.lengthSq() < 1e-8) z.set(x.y, -x.x, .01); z.normalize(); const y = tmp[2].crossVectors(z, x); return m.makeBasis(x, y, z); }
function delta(out, d0, p0, d1, p1) { basis(mA, d0, p0); mA.transpose(); basis(mB, d1, p1); mB.multiply(mA); return out.setFromRotationMatrix(mB); }
const X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);
const F = i => [1, 2, 3].map(k => `finger${i}-${k}`);
export class Human {
  constructor(look, paddle, quality = 2) {
    this.look = look; const cid = look.body, ch = H.hdr.chars[cid]; this.root = new THREE.Group(); this.J = Object.fromEntries(Object.entries(ch.j).map(([k, a]) => [k, new V3(...a)]));
    this.bones = H.hdr.bones.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; }); this.R = {}; this.P = {}; H.hdr.bones.forEach(n => { this.R[n] = new Q(); this.P[n] = this.J[n].clone(); });
    const inv = H.hdr.bones.map(n => new M4().makeTranslation(-this.J[n].x, -this.J[n].y, -this.J[n].z)); this.skel = new THREE.Skeleton(this.bones, inv); this.build(look, quality);
    this.paddle = buildPaddle(paddle || {}); this.root.add(this.paddle); this.setupHand('R', 1); this.setupHand('L', -1);
    this.feet = { L: { p: new V3(), f: new V3(), t: new V3(), k: 1, yaw: 0 }, R: { p: new V3(), f: new V3(), t: new V3(), k: 1, yaw: 0 } }; this.sp = { x: 0, z: 0, tw: 0, lean: .3, crouch: .1, hy: 0, hp: 0, up: new V3(.3, .8, -.4), n: new V3(-1, 0, 0), rp: null, lh: null }; this.stepped = 0;
  }
  build(L, quality) {
    for (const m of [...this.root.children]) if (m !== this.paddle) { this.root.remove(m); }
    const cid = L.body, mk = (part, mat) => { const m = new THREE.SkinnedMesh(geo(part, cid), mat); m.bindMode = 'detached'; m.bind(this.skel, new M4()); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = quality > 0; this.root.add(m); return m; };
    const cn = noiseNormal('cloth'), sn = noiseNormal('skin').clone(); sn.repeat.set(9, 9); const c2 = cn.clone(); c2.repeat.set(4, 3); const c3 = cn.clone(); c3.repeat.set(2, 2);
    this.skinM = new THREE.MeshPhysicalMaterial({ map: skinTexture(L), roughness: .56, normalMap: sn, normalScale: new THREE.Vector2(.35, .35), sheen: .35, sheenRoughness: .5, sheenColor: new THREE.Color(L.skin).multiply(new THREE.Color('#ff8a70')), specularIntensity: .55 });
    mk('body', this.skinM); mk('shirt', new THREE.MeshPhysicalMaterial({ map: jersey(L), roughness: .82, normalMap: c2, normalScale: new THREE.Vector2(.55, .55), sheen: .3, sheenRoughness: .6, side: THREE.DoubleSide }));
    mk('shorts', new THREE.MeshPhysicalMaterial({ color: L.shorts, roughness: .85, normalMap: c3, normalScale: new THREE.Vector2(.6, .6), sheen: .25, side: THREE.DoubleSide })); mk('sock', new THREE.MeshStandardMaterial({ color: L.sock || '#f1f1f1', roughness: .95 }));
    for (const s of 'LR') { const g = geo('shoe' + s, cid), u = g.attributes.uv, col = new Float32Array(u.count * 3), a = new THREE.Color(L.shoe || '#ffffff'), b = new THREE.Color('#f4f4f4'), d = new THREE.Color(L.shoe2 || L.kit[1]); for (let i = 0; i < u.count; i++) { const k = Math.round(u.getY(i) * 20), y = u.getX(i), sole = k > 10 || k === 0 || k === 10; let c = sole ? (k > 12 && k < 18 ? new THREE.Color('#a8683a') : b) : a; if (!sole && ((y > .3 && y < .62 && (k === 1 || k === 2 || k === 8 || k === 9)) || y < .1)) c = d; col.set([c.r, c.g, c.b], i * 3); } const sm = mk('shoe' + s, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .6, normalMap: cn, normalScale: new THREE.Vector2(.12, .12), clearcoat: .1, side: THREE.DoubleSide })); sm.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    mk('lash', new THREE.MeshStandardMaterial({ color: '#0c0908', roughness: 1, side: THREE.DoubleSide })).castShadow = false;
    this.head = new THREE.Group(); this.head.matrixAutoUpdate = false; this.root.add(this.head); const hd = this.J.head; const ch = H.hdr.chars[cid]; this.eyes = ch.eyes.map(e => { const m = new THREE.Mesh(new THREE.SphereGeometry(e[3] * .985, 24, 18), new THREE.MeshPhysicalMaterial({ map: eyeTexture(L.eye || '#4a2f1b'), roughness: .12, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: .7 })); const p = m.geometry.attributes.position, u = m.geometry.attributes.uv, r = e[3]; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r, a = Math.acos(clamp(z, -1, 1)) / Math.PI, l = Math.hypot(x, y) || 1; u.setXY(i, .5 + x / l * a, .5 + y / l * a); } m.position.set(e[0] - hd.x, e[1] - hd.y, e[2] - hd.z); this.head.add(m); return m; });
    const st = STYLES[L.style]; if (st) { const g = hairGeo(cid, st); g.translate(-hd.x, -hd.y, -hd.z); const hm = hairMat(L.hair, st), m = new THREE.Mesh(g, hm); m.castShadow = true; this.head.add(m);
      if (st.tail || st.bun) { const top = ch.top - hd.y, bz = -.098, pts = st.bun ? null : [[0, top - .075, bz], [0, top - .07, bz - .045], [0, top - .13, bz - .075], [0, top - .22, bz - .07], [0, top - .29, bz - .055]].map(a => new V3(...a)); let tg; if (st.bun) { tg = new THREE.SphereGeometry(.037, 24, 18); tg.translate(0, top - .055, bz - .018); } else { const cv = new THREE.CatmullRomCurve3(pts); tg = new THREE.TubeGeometry(cv, 24, .024, 12); const p = tg.attributes.position; for (let i = 0; i <= 24; i++) { const c = cv.getPointAt(i / 24), k = Math.sin(Math.pow(i / 24, .6) * Math.PI * .92 + .22) * 1.05; for (let j = 0; j <= 12; j++) { const q = i * 13 + j; p.setXYZ(q, c.x + (p.getX(q) - c.x) * k * 1.2, c.y + (p.getY(q) - c.y) * k, c.z + (p.getZ(q) - c.z) * k); } } tg.computeVertexNormals(); }
        const pm = new THREE.MeshStandardMaterial({ color: L.hair, roughness: .5, normalMap: strandTex(), normalScale: new THREE.Vector2(1.4, 1.4) }); const o = new THREE.Mesh(tg, pm); o.castShadow = true; this.head.add(o); this.tail = st.tail ? o : null; } }
    if (L.band) { const e = this.J; const g = new THREE.CylinderGeometry(1, 1, .026, 28, 1, true); }
    this.wrist = null; if (L.wristband) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.0335, .0325, .05, 20, 1, false), new THREE.MeshStandardMaterial({ color: L.wristband, roughness: 1, normalMap: cn })); m.castShadow = true; m.matrixAutoUpdate = false; this.root.add(m); this.wrist = m; }
  }
  setupHand(s, sg) { const J = this.J, k = 'hand.' + s, w = J[k], fd = J['finger3-1.' + s].clone().sub(w).normalize(), ac = J['finger2-1.' + s].clone().sub(J['finger5-1.' + s]).normalize(), pn = v().crossVectors(fd, ac).normalize(); if (pn.y > 0 || Math.abs(pn.y) < .2 && pn.z < 0) { } if (s === 'R' ? pn.x < 0 : pn.x > 0) pn.negate(); /* palm faces the body when arms hang */ pn.copy(this.palm(s)); const ax = ac.clone().multiplyScalar(.80).addScaledVector(fd, .60); ax.addScaledVector(pn, -ax.dot(pn)).normalize(); const grip = fd.clone().multiplyScalar(.078).addScaledVector(pn, .0245); (this.hd ||= {})[s] = { fd, ac, pn, ax, grip, flex: v().crossVectors(fd, pn).normalize(), blade: grip.clone().addScaledVector(ax, .118) }; }
  palm(s) { const J = this.J, a = J['finger3-1.' + s], w = J['hand.' + s], fd = a.clone().sub(w), ac = J['finger2-1.' + s].clone().sub(J['finger5-1.' + s]), n = v().crossVectors(fd, ac).normalize(); const t = J['tip3.' + s].clone().sub(a); return n.dot(t.addScaledVector(fd, -t.dot(fd) / fd.lengthSq())) < 0 ? n.negate() : n; }
  fk(c, p) { this.P[c].copy(this.J[c]).sub(this.J[p]).applyQuaternion(this.R[p]).add(this.P[p]); }
  limb(a, b, c, target, pole, restPole, bend) { // a->b->c two-bone IK, pole = world direction the middle joint moves toward
    const J = this.J, A = this.P[a], l1 = J[a].distanceTo(J[b]), l2 = J[b].distanceTo(J[c]), d = v().subVectors(target, A); let L = d.length(); const mx = (l1 + l2) * .998; if (L > mx) { d.multiplyScalar(mx / L); L = mx; target = A.clone().add(d); } L = Math.max(L, Math.abs(l1 - l2) + .02);
    const n = d.clone().normalize(), q = pole.clone().addScaledVector(n, -pole.dot(n)).normalize(), co = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), h = l1 * Math.sqrt(1 - co * co), B = A.clone().addScaledVector(n, l1 * co).addScaledVector(q, h);
    delta(this.R[a], tmp[3].subVectors(J[b], J[a]), restPole, tmp[4].subVectors(B, A), q); this.P[b].copy(B); delta(this.R[b], tmp[3].subVectors(J[c], J[b]), restPole, tmp[4].subVectors(target, B), q); this.P[c].copy(target); return target;
  }
  /* pose in player space: x right... root at (x,z), yaw: facing direction angle, rotating +Z */
  update(dt, S) {
    const R = this.R, P = this.P, J = this.J, sp = this.sp, k = r => 1 - Math.exp(-dt * r), yaw = S.yaw, cy = Math.cos(yaw), sy = Math.sin(yaw), W = (r, u, f, o = v()) => o.set(-cy * r + sy * f, u, sy * r + cy * f); // right, up, forward → world
    const scale = J.hips.y, move = S.speed || 0;
    sp.crouch += ((S.crouch ?? .13) * scale / .95 - sp.crouch) * k(9); sp.lean += ((S.lean ?? .42) - sp.lean) * k(9); sp.tw += ((S.twist || 0) - sp.tw) * k(S.fast ? 26 : 12); sp.roll = lerp(sp.roll || 0, S.roll || 0, k(8));
    const yq = new Q().setFromAxisAngle(Y, yaw), hq = yq.clone().multiply(new Q().setFromAxisAngle(Y, sp.tw * .35)).multiply(new Q().setFromAxisAngle(X, sp.lean * .42)).multiply(new Q().setFromAxisAngle(Z, sp.roll * .4)); R.hips.copy(hq);
    const hb = S.breathe ? Math.sin(S.time * 2.2) * .006 : 0, base = W(0, 0, -.10 * Math.sin(sp.lean) - .05 - (S.hb || 0)); P.hips.set(S.x + base.x, J.hips.y - sp.crouch + hb + (S.hop || 0), S.z + base.z);
    const j = (n, p, tw, ln, rl = 0) => { this.fk(n, p); R[n].copy(yq).multiply(new Q().setFromAxisAngle(Y, sp.tw * tw)).multiply(new Q().setFromAxisAngle(X, sp.lean * ln)).multiply(new Q().setFromAxisAngle(Z, sp.roll * rl)); };
    j('spine', 'hips', .6, .7, .6); j('chest', 'spine', 1, 1, 1); this.fk('neck', 'chest'); const look = S.look || W(0, 1.1, 5).add(P.hips);
    this.P.head.copy(P.neck); const dl = tmp[5].copy(look).sub(P.neck); let hy = Math.atan2(dl.x, dl.z) - yaw; hy = Math.atan2(Math.sin(hy), Math.cos(hy)); hy = clamp(hy, -1.1, 1.1); const hp = clamp(-Math.atan2(dl.y - .12, Math.hypot(dl.x, dl.z)), -.6, .65); sp.hy += (hy - sp.hy) * k(11); sp.hp += (hp - sp.hp) * k(11);
    R.head.copy(yq).multiply(new Q().setFromAxisAngle(Y, sp.hy)).multiply(new Q().setFromAxisAngle(X, sp.hp)); R.neck.copy(R.chest).slerp(R.head, .5); this.fk('head', 'neck');
    // legs with planted feet
    const st = (S.stance ?? .27) * scale / .95; for (const s of 'LR') { const f = this.feet[s], sd = s === 'L' ? -1 : 1, o = this.feet[s === 'L' ? 'R' : 'L'], w = W(sd * st, 0, (s === 'L' ? .1 : -.1) * (S.stagger ?? 1)); w.x += S.x + (S.vx || 0) * .09; w.z += S.z + (S.vz || 0) * .09; const fy = yaw - sd * .28 + sp.tw * .12;
      if (!f.init) { f.p.copy(w); f.init = 1; f.yaw = fy; } if (f.k >= 1) { const d = f.p.distanceTo(w), lim = move > .3 ? .11 : .07; if (d > lim && (o.k >= .55 || d > .5)) { f.k = 0; f.f.copy(f.p); f.y0 = f.yaw; } }
      if (f.k < 1) { f.k = Math.min(1, f.k + dt / (move > 1.5 ? .135 : .19)); const e = f.k * f.k * (3 - 2 * f.k); f.p.lerpVectors(f.f, w, e); f.p.y = Math.sin(f.k * Math.PI) * (.035 + Math.min(.05, move * .02)); f.yaw = lerp(f.y0, fy, e); if (f.k >= 1) { f.p.y = 0; this.stepped = Math.max(this.stepped, move); } } }
    for (const s of 'LR') { const f = this.feet[s], sd = s === 'L' ? -1 : 1; this.fk('thigh.' + s, 'hips'); const heel = (S.heel ?? .32) * (f.k < 1 ? 1.3 : 1) + (s === 'R' && S.push ? S.push * .5 : 0), fq = new Q().setFromAxisAngle(Y, f.yaw).multiply(new Q().setFromAxisAngle(X, heel)); const tr = J['toe.' + s], an = tmp[5].copy(J['foot.' + s]).sub(tr); const off = an.clone().applyQuaternion(fq), t0 = v().set(0, 0, 0).copy(tr).sub(J['foot.' + s]).applyAxisAngle(Y, f.yaw); const ank = f.p.clone().add(v().set(t0.x, 0, t0.z)).add(off); ank.y += tr.y;
      const pole = W(sd * .32, 0, 1); this.limb('thigh.' + s, 'calf.' + s, 'foot.' + s, ank, pole, Z); R['foot.' + s].copy(fq); this.fk('toe.' + s, 'foot.' + s); R['toe.' + s].setFromAxisAngle(Y, f.yaw); }
    // arms
    for (const s of 'LR') { const sd = s === 'L' ? -1 : 1, c = 'clav.' + s; this.fk(c, 'chest'); const sh = S.shrug?.[s] || 0; R[c].copy(R.chest).multiply(new Q().setFromAxisAngle(Y, (s === 'R' ? 1 : -1) * sh)).multiply(new Q().setFromAxisAngle(Z, (s === 'R' ? -1 : 1) * .05)); this.fk('uarm.' + s, c); }
    const arm = (s, rp, n, up, held) => { const h = this.hd[s], hq = delta(new Q(), h.ax, h.pn, up, n), k = 'hand.' + s; let wr = rp.clone().sub(tmp[5].copy(held).applyQuaternion(hq)); const pole = S['elbow' + s] ? S['elbow' + s] : W(s === 'R' ? .75 : -.75, -1, -.35); wr = this.limb('uarm.' + s, 'larm.' + s, k, wr, pole, tmpPole.set(0, 0, -1)); const lim = R['larm.' + s].angleTo(hq); R[k].copy(hq); this.fk('twist.' + s, 'larm.' + s); R['twist.' + s].copy(R['larm.' + s]); // roll forearm toward the hand
      const fd = tmp[3].copy(J[k]).sub(J['larm.' + s]).normalize().applyQuaternion(R['larm.' + s]); const rel = hq.clone().multiply(R['larm.' + s].clone().invert()), pr = fd.x * rel.x + fd.y * rel.y + fd.z * rel.z; let a = 2 * Math.atan2(pr, rel.w); a = Math.atan2(Math.sin(a), Math.cos(a)); a = clamp(a, -2.4, 2.4); R['twist.' + s].premultiply(new Q().setFromAxisAngle(fd, a * .62)); R['larm.' + s].premultiply(new Q().setFromAxisAngle(fd, a * .22)); return wr; };
    const rk = this.hd.R; sp.rp ||= S.racket.p.clone(); const rr = S.fast ? 60 : 16; sp.rp.lerp(S.racket.p, k(rr)); sp.up.lerp(S.racket.up, k(S.fast ? 40 : 14)).normalize(); turn(sp.n, S.racket.n, sp.up, k(S.fast ? 26 : 14)); const N = sp.n.clone().normalize(), U = sp.up.clone().addScaledVector(N, -sp.up.dot(N)).normalize();
    const wr = arm('R', sp.rp, N, U, rk.blade); sp.lh ||= S.left.p.clone(); sp.lh.lerp(S.left.p, k(S.left.fast ? 40 : 12)); (sp.ln ||= S.left.n.clone()).lerp(S.left.n, k(12)); (sp.lu ||= S.left.up.clone()).lerp(S.left.up, k(12)); arm('L', sp.lh, sp.ln, sp.lu, this.hd.L.grip);
    for (const s of 'LR') { const h = this.hd[s], hk = 'hand.' + s; for (let i = 1; i < 6; i++) { let pa = hk; F(i).forEach((f, q) => { const n = f + '.' + s; this.fk(n, pa); let a; if (s === 'R') a = i === 1 ? [.25, .5, .9][q] : i === 2 ? [1.0, 1.95, 2.5][q] : [1.2, 2.45, 3.2][q]; else a = (S.leftOpen ? [.12, .2, .25] : [.35, .75, 1.0])[q] * (i === 1 ? .5 : 1 + (i - 2) * .12); R[n].copy(R[hk]).multiply(new Q().setFromAxisAngle(i === 1 && s === 'R' ? h.ax : h.flex, i === 1 && s === 'R' ? -a * .6 : a)); pa = n; }); } }
    // racket
    const pq = delta(new Q(), Y, Z, U, N); this.paddle.quaternion.copy(pq); const hq2 = R['hand.R']; this.paddle.position.copy(rk.blade).applyQuaternion(hq2).add(P['hand.R']); this.leftPalm = tmp[3].copy(this.hd.L.grip).addScaledVector(this.hd.L.pn, .028).applyQuaternion(R['hand.L']).add(P['hand.L']).clone();
    H.hdr.bones.forEach((n, i) => { const b = this.bones[i]; b.matrixWorld.compose(P[n], R[n], ONE); }); this.skel.update?.(); this.head.matrix.compose(P.head, R.head, ONE); this.head.matrixWorldNeedsUpdate = true;
    const ey = clamp(hy - sp.hy, -.4, .4), ep = clamp(hp - sp.hp, -.3, .3); this.eyes.forEach(e => e.rotation.set(ep, ey, 0)); if (this.wrist) { const a = P['twist.R'].clone().lerp(P['hand.R'], .72), d = P['hand.R'].clone().sub(P['twist.R']).normalize(); this.wrist.matrix.compose(a, new Q().setFromUnitVectors(Y, d), ONE); this.wrist.matrixWorldNeedsUpdate = true; }
  }
}
// rotate a toward b; opposite directions turn around the handle, so the paddle flips over instead of getting stuck
function turn(a, b, up, k) { a.normalize(); const t = b.clone().normalize(), d = clamp(a.dot(t), -1, 1), ang = Math.acos(d); if (ang < 1e-3) return a.copy(t); const ax = d < -.8 ? up.clone().addScaledVector(a, -up.dot(a)) : a.clone().cross(t); if (ax.lengthSq() < 1e-6) ax.set(0, 1, 0); return a.applyAxisAngle(ax.normalize(), ang * k).normalize(); }
const ONE = new V3(1, 1, 1), tmpPole = new V3();
let stx; function strandTex() { if (stx) return stx; const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d'), r = mul(3); for (let i = 0; i < 128; i++) { x.fillStyle = `rgb(128,${60 + r() * 136 | 0},235)`; x.fillRect(0, i, 128, 1); } stx = new THREE.CanvasTexture(c); stx.wrapS = stx.wrapT = THREE.RepeatWrapping; stx.repeat.set(1, 3); return stx; }
export const poseVec = (x, y, z) => new V3(x, y, z);
