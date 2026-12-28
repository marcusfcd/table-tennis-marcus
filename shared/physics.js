// Ball flight, table/net/floor contact and the rubber model. SI units; y up; table long axis = z; net at z = 0.
export const T = { L: 2.74, W: 1.525, H: 0.76, NET: 0.1525, OVER: 0.1525, R: 0.02 };
export const G = 9.81, KD = 0.112, KM = 0.0047, DT = 1 / 240;
const { L, W, H, NET, OVER, R } = T, HL = L / 2, HW = W / 2;
export const len = a => Math.hypot(a[0], a[1], a[2]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mulv = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const copyBall = b => ({ p: [...b.p], v: [...b.v], w: [...b.w] });

/** gravity + quadratic drag + Magnus lift, semi-implicit Euler */
export function fly(b, dt) {
  const { p, v, w } = b, s = Math.hypot(v[0], v[1], v[2]), d = KD * s;
  const ax = -d * v[0] + KM * (w[1] * v[2] - w[2] * v[1]), ay = -G - d * v[1] + KM * (w[2] * v[0] - w[0] * v[2]), az = -d * v[2] + KM * (w[0] * v[1] - w[1] * v[0]);
  v[0] += ax * dt; v[1] += ay * dt; v[2] += az * dt; p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
  const k = 1 - .10 * dt; w[0] *= k; w[1] *= k; w[2] *= k;
}
/** impulse on a surface with normal n: restitution e, friction mu, hollow-sphere spin exchange */
export function bounce(b, n, e, mu) {
  const vn = dot(b.v, n); if (vn >= 0) return 0;
  const rc = mulv(n, -R), sl = add(add(b.v, n, -vn), cross(b.w, rc)), s = len(sl), jn = -(1 + e) * vn, jt = Math.min(.4 * s, mu * jn);
  const t = s > 1e-6 ? mulv(sl, -jt / s) : [0, 0, 0]; b.v = add(add(b.v, n, jn), t); b.w = add(b.w, cross(rc, t), 1.5 / (R * R)); return -vn;
}
/** one sub-step with all static contacts. cb(kind, info) is called for table / net / edge / side / floor */
export function stepBall(b, dt, cb) {
  const z0 = b.p[2], x0 = b.p[0], y0 = b.p[1]; fly(b, dt); const p = b.p;
  // net, swept through z = 0
  if ((z0 > 0) !== (p[2] > 0) || Math.abs(p[2]) < R * .6) {
    const t = Math.abs(p[2] - z0) > 1e-9 ? Math.min(1, Math.max(0, z0 / (z0 - p[2]))) : 0, x = x0 + (p[0] - x0) * t, y = y0 + (p[1] - y0) * t, top = H + NET;
    if (Math.abs(x) < HW + OVER && y - R < top && y > H - .02 && !b.netT) {
      const d = y - top; b.netT = 1;
      if (d > -.006) { const n = unit([0, Math.max(.35, (d + .02) / .03), -Math.sign(b.v[2]) * .55]); bounce(b, n, .45, .12); b.v[2] = b.v[2] * .9; if (Math.sign(b.v[2]) !== Math.sign(p[2] - z0) && d > .004) b.v[2] *= -.5; p[2] = Math.sign(b.v[2]) * R * .7; p[1] = Math.max(p[1], top + R * .4); cb?.('net', { cord: true, p: [x, y, 0] }); }
      else { p[2] = Math.sign(z0) * R * 1.05; b.v[2] *= -.10; b.v[0] *= .3; b.v[1] *= .35; b.w = mulv(b.w, .3); cb?.('net', { cord: false, p: [x, y, 0] }); }
    }
  }
  if (Math.abs(p[2]) > .12) b.netT = 0;
  // table: closest point on the slab
  const cx = Math.max(-HW, Math.min(HW, p[0])), cz = Math.max(-HL, Math.min(HL, p[2]));
  if (p[1] < H + R && p[1] > H - .06 && Math.abs(p[0]) < HW + R && Math.abs(p[2]) < HL + R) {
    if (cx === p[0] && cz === p[2]) { if (y0 >= H + R * .2 && b.v[1] < 0) { p[1] = H + R; const s = bounce(b, [0, 1, 0], .885, .24); if (s > 0) cb?.('table', { p: [...p], speed: s, edge: Math.abs(p[0]) > HW - .012 || Math.abs(p[2]) > HL - .012 }); } }
    else { const d = [p[0] - cx, Math.max(0, p[1] - H), p[2] - cz], l = len(d); if (l < R && l > 1e-6) { const n = mulv(d, 1 / l), s = bounce(b, n, .8, .2); if (s > 0) { b.p = add([cx, Math.max(H, Math.min(p[1], H)), cz], n, R + .0005); cb?.(n[1] > .25 ? 'table' : 'side', { p: [...b.p], speed: s, edge: true }); } } }
  }
  if (b.p[1] < R && b.v[1] < 0) { b.p[1] = R; const s = bounce(b, [0, 1, 0], .74, .3); cb?.('floor', { p: [...b.p], speed: s }); }
}
// ---- rubber: normal restitution e, tangential grip kt (reverses ~55% of slip), limited by friction
export const RUB = { e: .78, kt: .4 * 1.55, mu: 1.15 };
/** racket (normal n from racket to ball, velocity V) needed to turn `b` into velocity v1 and spin w1 */
export function racketFor(b, v1, w1) {
  const dv = add(v1, b.v, -1), D = len(dv) || 1e-6, d = mulv(dv, 1 / D), dw = add(w1, b.w, -1), q0 = mulv(add(dw, d, -dot(dw, d)), -1 / (75 * D)); let q = q0; const ql = len(q); if (ql > .66) q = mulv(q, .66 / ql);
  const n = unit(add(mulv(d, Math.sqrt(1 - dot(q, q))), cross(d, q))), Jn = dot(dv, n), Jt = add(dv, n, -Jn), vn = dot(b.v, n), rc = mulv(n, -R);
  const vt = add(b.v, n, -vn), wr = cross(b.w, rc), V = add(add(add(vt, wr), Jt, 1 / RUB.kt), n, vn + Jn / (1 + RUB.e)); return { n, V };
}
/** collide the ball with a moving racket */
export function hitRacket(b, n, V) {
  const u = add(b.v, V, -1), un = dot(u, n), jn = Math.max(0, -(1 + RUB.e) * un), rc = mulv(n, -R), s = add(add(u, n, -un), cross(b.w, rc)), sl = len(s), jt = Math.min(RUB.kt * sl, RUB.mu * jn), t = sl > 1e-6 ? mulv(s, -jt / sl) : [0, 0, 0];
  b.v = add(add(b.v, n, jn), t); b.w = add(b.w, cross(rc, t), 1.5 / (R * R)); return b;
}
/** launch velocity from p0 with spin w that lands on (tx,tz) at horizontal speed ~vh and clears the net; slows down until it can */
export function solveShot(p0, w, tx, tz, vh, clear = .02) {
  let best = null;
  for (let k = 0; k < 18; k++, vh *= .925) {
    let lo = -14, hi = 9, dx = tx - p0[0], dz = tz - p0[2], aimx = tx, r;
    const D = Math.hypot(dx, dz);
    for (let i = 0; i < 15; i++) { const vy = (lo + hi) / 2, ax = aimx - p0[0], l = Math.hypot(ax, dz), v = [ax / l * vh, vy, dz / l * vh]; r = land(p0, v, w); r.v = v; const dist = (r.z - p0[2]) / dz * D; if (dist < D) lo = vy; else hi = vy; if (i > 2) aimx += (tx - r.x) * .6; }
    best = r; if (r.net === null || r.net > H + NET + R + clear) break;
  }
  return best;
}
function land(p0, v, w) { const b = { p: [...p0], v: [...v], w: [...w] }, dt = 1 / 120; let net = null; for (let i = 0; i < 420; i++) { const z = b.p[2], y = b.p[1]; fly(b, dt); if ((z > 0) !== (b.p[2] > 0)) { const t = z / (z - b.p[2]); net = Math.abs(b.p[0]) < HW + OVER ? y + (b.p[1] - y) * t : null; } if (b.p[1] < H + R && b.v[1] < 0) { const t = (y - H - R) / (y - b.p[1] || 1); return { x: b.p[0] - b.v[0] * dt * (1 - t), z: b.p[2] - b.v[2] * dt * (1 - t), net, t: i * dt }; } } return { x: b.p[0], z: b.p[2], net, t: 3.5 }; }
/** legal serve from local +z: bounces at z1 on own side, then lands on (tx,tz) */
export function solveServe(p0, w, tx, tz, fast) {
  let pick = null; const zs = fast ? [1.12, 1.0, .88, .74, .6, .46] : [.5, .62, .74, .4, .86, .98];
  for (const z1 of zs) {
    let lo = 1.2, hi = 15, r, vx = 0;
    for (let i = 0; i < 16; i++) { const vz = (lo + hi) / 2; r = serveSim(p0, w, vx, vz, z1); if (r.z2 > tz) lo = vz; else hi = vz; vx += (tx - r.x2) / Math.max(.2, r.t) * .6; }
    if (r.net !== null && r.net > H + NET + R + .018 && Math.abs(r.z2 - tz) < .1) { pick = r; r.ok = true; break; } if (!pick || (r.net || 0) > (pick.net || 0)) pick = r;
  }
  return pick;
}
function serveSim(p0, w, vx, vz, z1) {
  const T1 = (p0[2] - z1) / vz, h = p0[1] - H - R; let vy = -(h / T1) + G * T1 / 2; const b = { p: [...p0], v: [vx, vy, -vz], w: [...w] }, v0 = [...b.v]; let n = 0, net = null, t = 0; const dt = 1 / 120;
  while (t < 2.5) { const z = b.p[2], y = b.p[1]; fly(b, dt); t += dt; if (n === 1 && z > 0 && b.p[2] <= 0) net = y; if (b.p[1] < H + R && b.v[1] < 0) { if (n === 1) break; n = 1; b.p[1] = H + R; bounce(b, [0, 1, 0], .885, .24); } } return { v: v0, x2: b.p[0], z2: b.p[2], net, t };
}
