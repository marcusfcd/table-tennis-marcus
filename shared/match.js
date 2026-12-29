// Match engine: players, swings, rules, scoring and statistics. Runs identically in the browser and on the server.
import { T, DT, stepBall, copyBall, racketFor, hitRacket, solveShot, solveServe, len, add, mulv, unit, cross } from './physics.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const gauss = r => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.28318 * r());
export const SW = .12;           // seconds from swing input to ideal contact
export const NAMES = { drive: 'Drive', topspin: 'Topspin', backspin: 'Backspin', sidespin: 'Sidespin', smash: 'Smash', chop: 'Chop', push: 'Push', block: 'Block', flick: 'Flick', counter: 'Counterattack', lob: 'Lob', short: 'Short serve', long: 'Long serve', heavy: 'Heavy spin serve' };
const EQ = { speed: 78, spin: 78, control: 78, weight: 84, forgive: 66 };
const statRow = () => ({ points: 0, shots: 0, vsum: 0, vmax: 0, serves: 0, servesIn: 0, aces: 0, smashW: 0, winners: 0, unforced: 0, fh: 0, fhIn: 0, bh: 0, bhIn: 0, heat: [] });
// 180° turn about y: converts world <-> the player's own frame (own end at +z, right hand at +x)
const flip = (a, s) => s ? [-a[0], a[1], -a[2]] : [a[0], a[1], a[2]];
export class Match {
  constructor(o = {}) {
    this.bestOf = o.bestOf || 5; this.to = o.to || 11; this.arcade = !!o.arcade; this.rnd = rng(o.seed ?? (Math.random() * 1e9 | 0)); this.t = 0; this.acc = 0; this.ev = []; this.log = !!o.log; this.practice = o.practice || null;
    this.P = [0, 1].map(i => { const q = (o.players || [])[i] || {}; return { name: q.name || 'P' + (i + 1), assist: q.assist ?? 1, pad: o.equal ? EQ : (q.paddle || EQ), read: q.read ?? .9, vmax: q.vmax || 3.6, acc: q.acc || 24, back: q.back || 0, sharp: q.sharp || 1, ai: q.ai || 0, x: 0, z: 1.95, vx: 0, vz: 0, mx: 0, mz: 0, run: 0, sw: null, cool: 0, plan: null, tgt: null, last: null }; });
    this.score = [0, 0]; this.games = [0, 0]; this.history = []; this.first = o.first ?? 0; this.ends = 0; this.gameNo = 0; this.rally = 0; this.longest = 0; this.stats = [statRow(), statRow()]; this.play = 0; this.startServe(1.2);
  }
  emit(k, d = {}) { d.k = k; d.t = this.t; this.ev.push(d); return d; }
  drain() { const e = this.ev; this.ev = []; return e; }
  get server() { if (this.practice) return 0; const [a, b] = this.score, n = a + b, f = (this.first + this.gameNo) % 2, d = this.to - 1; if (this.arcade && this.to < 11) return (f + (n >> 1)) % 2; return a >= d && b >= d ? (f + n) % 2 : (f + (n >> 1)) % 2; }
  startServe(delay = 1) {
    this.phase = 'ready'; this.at = this.t + delay; this.sv = this.server; this.hitter = -1; this.rally = 0; this.touch = false; this.hist = []; this.bn = [];
    this.P.forEach((p, i) => { p.sw = null; p.plan = null; p.tgt = null; p.last = null; p.missed = false; }); this.ball = { p: [0, 1, 0], v: [0, 0, 0], w: [0, 0, 0] }; this.hold(); this.emit('serve', { side: this.sv });
  }
  hold() { const p = this.P[this.sv], s = this.sv; this.ball.p = flip([p.x - .05, 1.04, p.z - .42], s); this.ball.v = [0, 0, 0]; this.ball.w = [0, 0, 0]; }
  local(side) { const b = this.ball; return { p: flip(b.p, side), v: flip(b.v, side), w: flip(b.w, side) }; }
  move(side, mx, mz, run) { const p = this.P[side]; p.mx = clamp(+mx || 0, -1, 1); p.mz = clamp(+mz || 0, -1, 1); p.run = run ? 1 : 0; }
  /** s: {power 0..1, ax -1..1, az -1..1, top -1..1, sd -1..1, lob, smash}; lag: seconds the input is late (network) */
  swing(side, s, lag = 0) {
    const n = (v, d, a, b) => Number.isFinite(+v) ? clamp(+v, a, b) : d; s = { power: n(s.power, .5, 0, 1), ax: n(s.ax, 0, -1, 1), az: n(s.az, .3, -1, 1), top: n(s.top, .3, -1, 1), sd: n(s.sd, 0, -1, 1), lob: !!s.lob, smash: !!s.smash, hx: Number.isFinite(s.hx) ? clamp(s.hx, -3, 3) : null, hy: Number.isFinite(s.hy) ? clamp(s.hy, .2, 2.4) : null };
    lag = clamp(lag, 0, .2);
    if (this.phase === 'ready' && side === this.sv && this.t >= this.at - .3) { this.phase = 'toss'; this.sSwing = s; this.tossT = this.t; this.tap = null; this.ball.v = [0, 3.05, 0]; this.emit('toss', { side }); return true; }
    if (this.phase === 'toss' && side === this.sv) { if (this.tap === null && this.t - this.tossT > .25) { this.tap = this.t - lag; Object.assign(this.sSwing, { power: s.power, ax: s.ax || this.sSwing.ax, top: s.top, sd: s.sd }); } return true; }
    const p = this.P[side]; if (this.phase !== 'rally' || p.cool > this.t - lag || p.sw) return false; p.sw = { ...s, t0: this.t - lag }; this.emit('swing', { side, t0: this.t - lag }); return true;
  }
  /** choose the side of the paddle for the next ball: 1 forehand, -1 backhand, 0 automatic */
  setWing(side, v) { const p = this.P[side]; p.wing = v > 0 ? 1 : v < 0 ? -1 : 0; if (this.phase === 'rally' && this.hitter === 1 - side && !p.sw) this.replan(); }
  advance(dt) { this.acc += Math.min(dt, .1); while (this.acc >= DT) { this.acc -= DT; this.step(); } }
  step() {
    this.t += DT; const t = this.t; if (this.phase === 'over') { this.players(); return; } this.play += DT; this.players();
    if (this.phase === 'ready') { this.hold(); return; }
    if (this.phase === 'between') { if (t >= this.at) this.startServe(1.4); return; }
    if (this.phase === 'dead') { stepBall(this.ball, DT, (k, i) => k !== 'side' && i.speed > .6 && this.emit('bounce', { on: k, p: i.p, speed: i.speed })); if (t >= this.at) this.afterPoint(); return; }
    if (this.phase === 'toss') { stepBall(this.ball, DT); const y = this.ball.p[1]; if (this.ball.v[1] < 0 && y < .99) this.serveHit(); return; }
    stepBall(this.ball, DT, (k, i) => this.contact(k, i)); if (this.phase !== 'rally') return;
    this.hist.push([t, copyBall(this.ball)]); if (this.hist.length > 100) this.hist.shift();
    const r = 1 - this.hitter; if (this.bn.length && this.bn[this.bn.length - 1] === r) this.tryHit(r);
    for (const p of this.P) if (p.sw && t > p.sw.t0 + SW + .44) { p.sw = null; p.cool = t + .16; this.emit('whiff', { side: this.P.indexOf(p) }); }
  }
  players() {
    for (let i = 0; i < 2; i++) {
      const p = this.P[i]; let gx = 0, gz = 0; const man = Math.hypot(p.mx, p.mz) > .15, vm = p.vmax * (p.run ? 1.28 : 1) * (1.06 - (p.pad.weight - 74) / 21 * .1); let tx = 0, tz = 1.95 + p.back * .9;
      if (this.phase === 'ready' || this.phase === 'toss') { if (i === this.sv) { tx = -.38; tz = 1.72; } else { tx = 0; tz = 1.98 + p.back * .3; } }
      if (p.tgt && this.phase === 'rally') { tx = p.tgt.x; tz = p.tgt.z; }
      if (man && this.phase !== 'toss') { const l = Math.max(1, Math.hypot(p.mx, p.mz)); gx = p.mx / l * vm; gz = p.mz / l * vm; }
      else if (p.assist || this.phase !== 'rally') { const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), sp = Math.min(vm, d * 9); if (d > .01) { gx = dx / d * sp; gz = dz / d * sp; } }
      const a = p.acc * DT, ex = gx - p.vx, ez = gz - p.vz, e = Math.hypot(ex, ez), k = e > a ? a / e : 1; p.vx += ex * k; p.vz += ez * k; p.x += p.vx * DT; p.z += p.vz * DT;
      if (p.x < -2.6 || p.x > 2.6) { p.x = clamp(p.x, -2.6, 2.6); p.vx = 0; } const zm = Math.abs(p.x) < 1.0 ? 1.56 : 1.1; if (p.z < zm || p.z > 5) { p.z = clamp(p.z, zm, 5); p.vz = 0; }
    }
  }
  /** where, when and with which wing this player should meet the ball */
  predict(side) {
    const p = this.P[side], b = this.ball, q = { p: flip(b.p, side), v: flip(b.v, side), w: flip(b.w, side) }; let n = this.bn[this.bn.length - 1] === side ? 1 : 0, best = null, t = 0; const h = 1 / 120;
    while (t < 2.4) {
      let end = false; stepBall(q, h, (k, i) => { if (k === 'table') { if (i.p[2] > 0) n++; else if (n) end = true; } else if (k !== 'net') end = true; }); t += h; if (end || n > 1) break; if (n !== 1) continue;
      const [x, y, z] = q.p; if (z < .62 || q.v[2] < 0 && z < 1) continue; if (y < .5 || y > 2.05 || (y < .8 && z < 1.45)) continue;
      const fh = p.wing ? p.wing > 0 : x > p.x - .08 + (p.fhPref || 0) * -.35, bx = x - (fh ? .44 : -.24), bz = Math.max(z + .42, 1.56), d = Math.hypot(bx - p.x, bz - p.z), need = d / p.vmax + .06; let c = (y < .98 ? .98 - y : y > 1.28 ? y - 1.28 : 0) * 1.6 - Math.min(.12, Math.max(0, y - 1.05)) + Math.max(0, need - t) * 9 + Math.abs(bz - (1.95 + p.back)) * .35 + d * .12 + (z + .42 < 1.56 ? (1.56 - z - .42) * .25 : 0) + (q.v[1] < 0 ? 0 : .05);
      if (!best || c < best.c) best = { c, t: this.t + t, x, y, z, bx, bz, fh, w: q.w, v: [...q.v] };
    }
    p.plan = best; return best;
  }
  replan() { const r = 1 - this.hitter, pl = this.predict(r), p = this.P[r]; if (!p.ai) p.tgt = pl ? { x: pl.bx, z: pl.bz } : null; this.emit('plan', { side: r, plan: pl && { t: pl.t, x: pl.x, y: pl.y, z: pl.z, bx: pl.bx, bz: pl.bz, fh: pl.fh } }); }
  tryHit(side) {
    const p = this.P[side], s = p.sw, b = this.local(side), plane = p.z - .42; if (p.crossT == null && b.p[2] >= plane) p.crossT = this.t; if (!s) return;
    let tc = this.t, lb = b;
    if (p.crossT == null) { // very short ball that never reaches the plane: reach in once it starts to drop
      if (!(p.plan && this.t >= p.plan.t && p.plan.z < plane + .02)) return; p.crossT = this.t;
    }
    const want = Math.max(p.crossT, s.t0 + .07); if (this.t < want) return;
    if (want < this.t - DT * 1.5) { const h = this.hist.find(q => q[0] >= want); if (h) { tc = h[0]; lb = { p: flip(h[1].p, side), v: flip(h[1].v, side), w: flip(h[1].w, side) }; } }
    const dx = lb.p[0] - p.x, dz = lb.p[2] - plane; if (Math.abs(dx) > .98 || dz > .62 || dz < -.62 || lb.p[1] < .3 || lb.p[1] > 2.2) return;
    const e = p.crossT - (s.t0 + SW), easy = p.assist && !p.ai ? 1.35 : 1, sig = (e > 0 ? .19 : .13) * easy * (this.arcade ? 1.4 : 1) * p.sharp, fh = p.wing ? p.wing > 0 : dx > -.06, stretch = Math.max(0, Math.abs(dx - (fh ? .44 : -.24)) - .16 - p.pad.forgive / 100 * .16) / .5;
    // where on the blade it lands: a paddle placed by hand can find the sweet spot or miss it; an automatic one is always a touch off-centre
    let off = [0, 0], qC = p.ai ? 1 : .9; if (s.hx != null && s.hy != null && !p.ai) { const ox = lb.p[0] - s.hx, oy = lb.p[1] - s.hy, d = Math.hypot(ox, oy), free = .06 + p.pad.forgive / 100 * .05; if (d > .62) { if (!p.missed) { p.missed = true; this.emit('reach', { side }); } return; } qC = d < free ? 1 : Math.max(.48, 1 - (d - free) * 1.25); off = [clamp(ox / .3, -1, 1), clamp(oy / .3, -1, 1)]; }
    const vi = len(lb.v), mv = Math.hypot(p.vx, p.vz) / 3.6;
    const qT = Math.exp(-e * e / (sig * sig)), qS = 1 - .75 * Math.min(1, stretch) ** 2, qP = 1 - .30 * clamp((vi - 5) / 12, 0, 1), qM = 1 - .22 * Math.min(1, mv * mv), q = qT * qS * (p.assist && !p.ai ? (1 + qP * qM) / 2 : qP * qM) * qC; p.off = off; p.sweet = qC >= 1 && qT > .8; this.strike(side, lb, s, q, e, fh, stretch); if (tc < this.t - DT) { let n = Math.round((this.t - tc) / DT); while (n-- > 0 && this.phase === 'rally') stepBall(this.ball, DT, (k, i) => this.contact(k, i)); }
  }
  strike(side, b, s, q, e, fh, stretch) {
    const p = this.P[side], pd = p.pad, g = () => gauss(this.rnd), y = b.p[1], vi = len(b.v), inTop = b.w[0]; let kind, pw = s.power * (1 - .35 * Math.min(1, stretch)), over = b.p[2] < 1.32;
    if (s.lob) kind = 'lob'; else if ((s.smash || pw > .74) && y > 1.13 && s.top > -.25) kind = 'smash'; else if (s.top < -.22) kind = over ? 'push' : b.p[2] > 2.25 ? 'chop' : 'backspin'; else if (Math.abs(s.sd) > .45) kind = 'sidespin'; else if (over && pw > .3) kind = 'flick'; else if (pw < .2) kind = 'block'; else if (vi > 9.5 && pw > .55 && s.top < .75) kind = 'counter'; else kind = s.top > .42 ? 'topspin' : 'drive';
    const K = { drive: [6.5, 7, 100, 40], topspin: [7.2, 10, 270, 260], smash: [13, 12, 50, 10], counter: [9, 10, 150, 60], block: [5.2, 3, 30, 0], push: [3.5, 2.2, -190, -70], backspin: [4.6, 2.6, -240, -110], chop: [5.2, 2.2, -330, -130], flick: [5.8, 6, 140, 60], sidespin: [6.4, 6, 170, 80], lob: [3.7, .9, 110, 60] }[kind];
    const sp = .9 + (pd.speed - 55) / 45 * .22, ss = .86 + (pd.spin - 60) / 40 * .3; let vh = (K[0] + K[1] * pw) * sp + (kind === 'block' ? vi * .18 : 0) + (p.ai ? 0 : .4), top = (K[2] + K[3] * pw) * ss * (kind === 'topspin' ? .75 + .35 * Math.max(0, s.top) : 1), sd = s.sd * 300 * ss;
    if (y < .78 && vh > 9) vh = 9 + (vh - 9) * .4; const deep = { push: .5, block: .74, lob: .92, flick: .76, smash: .84 }[kind] ?? .80; const tz = -clamp(deep + s.az * .30, .26, 1.2), tx = clamp(s.ax, -1, 1) * .66;
    // spin is about the axis across the direction of travel (local -z): topspin = -x
    const w = [-top, -sd, 0], from = [b.p[0], y, b.p[2]]; let v;
    // friction limits how much spin a stroke can really put on, so plan the flight around the spin that will come off the rubber
    for (let i = 0; i < 3; i++) {
      v = kind === 'lob' ? solveLob(from, w, tx, tz, 2.7 + pw * .9) : solveShot(from, w, tx, tz, vh * (1 - .4 * Math.max(0, .75 - q)), .012 + Math.max(0, .75 - q) * .45 + (1 - pd.control / 100) * .03 + (p.ai ? p.loopy || 0 : .012)).v;
      const k = racketFor(b, v, w), r = hitRacket({ p: b.p, v: [...b.v], w: [...b.w] }, k.n, k.V).w, d = len(add(r, w, -1)); w[0] = r[0]; w[1] = r[1]; w[2] = r[2]; if (d < 12) break;
    }
    // the racket is set from how the player *reads* the incoming spin; the real spin decides what happens
    let read = p.read; const sees = len(b.w); if (!p.ai && sees > 200 && (kind === 'block' || (kind === 'drive' && inTop < 0) || (kind === 'push' && inTop > 0))) read -= .16; const seen = { p: b.p, v: b.v, w: mulv(b.w, clamp(1 - .22 * (1 - read) + g() * .85 * (1 - read), .1, 1.8)) };
    const { n, V } = racketFor(seen, v, w), ctl = 1.28 - pd.control / 100 * .55, sg = (.006 + .050 * (1 - q)) * ctl * (.75 + .5 * pw) * (this.arcade ? .7 : 1); let N = [...n];
    const yaw = g() * sg * 1.9 - (fh ? 1 : -1) * clamp(e, -.2, .3) * .16, pit = g() * sg * .85; N = unit(add(add(N, [1, 0, 0], yaw), [0, 1, 0], pit)); const V2 = mulv(V, (p.sweet && !p.ai ? 1.05 : 1) * (1 - .16 * (1 - q)) * (1 + g() * .02 * ctl)); const sl = len(V2), cap = 25; if (sl > cap) V2.forEach((_, i) => V2[i] *= cap / sl);
    const o = hitRacket({ p: [...b.p], v: [...b.v], w: [...b.w] }, N, V2); if (o.v[2] > -1.2) o.v[2] = -1.2;
    this.ball = { p: flip(o.p, side), v: flip(o.v, side), w: flip(o.w, side) }; this.vIn = vi; this.netHit = false; this.finishHit(side, kind, q, e, fh, N, V2, b.p);
  }
  finishHit(side, kind, q, e, fh, N, V, lp) {
    const p = this.P[side], sp = len(this.ball.v), st = this.stats[side]; const off = p.off || [0, 0], sweet = !!p.sweet; p.off = null; p.sweet = p.missed = false; p.wing = 0; p.sw = null; p.cool = this.t + .30 + (p.pad.weight - 74) / 21 * .08; p.crossT = null; p.plan = null; p.tgt = null; this.P[1 - side].crossT = null; this.P[1 - side].sw = null; this.lastQ = q; this.hitter = side; this.bn = []; this.hist = []; this.ball.netT = 0; this.rally++; this.longest = Math.max(this.longest, this.rally); st.shots++; st.vsum += sp; st.vmax = Math.max(st.vmax, sp); this.kind = kind; this.wing = fh ? 'fh' : 'bh'; if (this.rally > 1) st[this.wing]++;
    p.last = { t: this.t, kind, fh, n: N, V, p: lp }; this.replan(); this.emit('hit', { side, kind, q, e, fh, speed: sp, spin: len(this.ball.w), top: -flip(this.ball.w, side)[0], p: [...this.ball.p], v: [...this.ball.v], w: [...this.ball.w], n: N, V, lp, off, sweet, rally: this.rally });
  }
  serveHit() {
    const side = this.sv, p = this.P[side], s = this.sSwing, b = this.local(side), g = () => gauss(this.rnd), pd = p.pad; const e = this.tap == null ? null : this.t - (this.tap + .06), q = e == null ? .82 : Math.exp(-e * e / .018); const long = s.power >= .36, heavy = Math.abs(s.top - .2) + Math.abs(s.sd) > .8, ss = .86 + (pd.spin - 60) / 40 * .3;
    const w = [-(s.top * 330) * ss * (long ? 1 : .8), -s.sd * 330 * ss, 0], tz = long ? -(1.0 + s.az * .16 + (s.power - .36) * .08) : -(.44 + s.az * .14), tx = s.ax * .62; const zt = clamp(tz, -1.24, -.26); let r; for (let i = 0; i < 5; i++) { r = solveServe(b.p, w, tx, zt, long && s.power > .55); if (r.ok) break; w[0] *= .62; w[1] *= .8; } const { n, V } = racketFor(b, r.v, w);
    const sg = (.0035 + .016 * (1 - q) + Math.max(0, s.power - .8) * .03) * (1.28 - pd.control / 100 * .55) * (this.arcade ? .3 : 1), N = unit(add(add(n, [1, 0, 0], g() * sg), [0, 1, 0], g() * sg)), o = hitRacket(b, N, mulv(V, 1 + g() * sg * .6)); if (o.v[2] > -1) o.v[2] = -1;
    this.ball = { p: flip(o.p, side), v: flip(o.v, side), w: flip(o.w, side) }; this.phase = 'rally'; this.serving = true; this.netServe = this.netHit = false; this.vIn = 0; this.stats[side].serves++; this.rally = 0; this.finishHit(side, heavy ? 'heavy' : long ? 'long' : 'short', q, e || 0, true, N, V, b.p);
  }
  contact(k, i) {
    if (this.phase !== 'rally') return; const h = this.hitter, r = 1 - h;
    if (k === 'net') { if (this.serving) this.netServe = true; this.netHit = !i.cord; this.emit('net', { cord: i.cord, p: i.p }); this.sync(); if (i.cord) this.replan(); return; }
    this.emit('bounce', { on: k, p: i.p, speed: i.speed, edge: i.edge, side: i.p[2] > 0 ? 0 : 1 });
    if (k === 'table') {
      const s = i.p[2] > 0 ? 0 : 1; this.bn.push(s); const n = this.bn.length;
      if (this.serving) { if (n === 1) { if (s !== h) this.fault('Serve missed own side'); return; } if (n === 2) { if (s !== r) return this.fault('Double bounce on serve'); if (this.netServe && !this.arcade) { this.emit('let', {}); this.phase = 'dead'; this.at = this.t + 1; this.let = true; return; } this.good(h, i); this.replan(); this.sync(); return; } }
      else if (n === 1) { if (s === h) return this.point(r, this.netHit ? 'Into the net' : 'Into own court'); this.good(h, i); if (i.edge) this.replan(); this.sync(); return; }
      if (s === r) return this.point(h, this.touch ? 'Double bounce' : 'Winner', true); return this.point(h, 'Winner', true);
    }
    const good = this.serving ? this.bn.length >= 2 : this.bn.length >= 1; if (good) this.point(h, 'Winner', true); else if (this.serving && k !== 'x') this.fault(this.bn.length ? 'Serve out' : this.netHit ? 'Serve into the net' : 'Serve missed the table'); else this.point(r, this.netHit ? 'Into the net' : 'Out');
  }
  sync() { this.emit('ball', { p: [...this.ball.p], v: [...this.ball.v], w: [...this.ball.w] }); }
  good(h, i) { const st = this.stats[h], l = flip(i.p, h); if (this.serving) st.servesIn++; else st[this.wing + 'In']++; if (st.heat.length < 400) st.heat.push([+l[0].toFixed(2), +(-l[2]).toFixed(2)]); this.lastIn = { side: h, x: l[0], z: -l[2] }; this.serving = false; }
  fault(why) { this.serving = false; if (this.arcade) { this.emit('let', { why }); this.phase = 'dead'; this.at = this.t + .8; this.let = true; return; } this.emit('fault', { why }); this.point(1 - this.hitter, why); }
  point(w, why, winner) {
    if (this.phase !== 'rally') return; const h = this.hitter, st = this.stats[w]; this.serving = false; this.phase = 'dead'; this.at = this.t + 1.9; this.let = false; this.P.forEach(p => { p.sw = null; p.tgt = null; p.plan = null; });
    if (this.practice) { this.emit('point', { w, why, winner: !!winner, rally: this.rally, kind: this.kind, score: [0, 0] }); this.let = true; this.at = this.t + .6; return; }
    st.points++; if (winner) { st.winners++; if (this.rally === 1) st.aces++; if (this.kind === 'smash') st.smashW++; } else if ((this.vIn || 0) < 9 && this.rally > 1) this.stats[1 - w].unforced++;
    const s = this.score; s[w]++; const a = s[w], b = s[1 - w], game = a >= this.to && a - b >= 2; const need = (this.bestOf >> 1) + 1, match = game && this.games[w] + 1 >= need; this.won = game ? w : -1; if (match) this.at = this.t + 2.6;
    this.emit('point', { w, why, winner: !!winner, rally: this.rally, kind: this.kind, hitter: h, score: [...s], game, match, speed: len(this.ball.v) });
    if (game) { this.games[w]++; this.history.push([...s]); }
  }
  afterPoint() {
    if (this.let) { this.let = false; if (this.practice) { this.phase = 'idle'; return; } this.startServe(.7); return; }
    if (this.won >= 0) { const w = this.won; this.won = -1; if (this.games[w] >= (this.bestOf >> 1) + 1) { this.finish(w); return; } this.score = [0, 0]; this.gameNo++; this.ends ^= 1; this.mid = false; this.phase = 'between'; this.at = this.t + 3; this.emit('game', { w, games: [...this.games], ends: this.ends }); return; }
    if (this.gameNo === this.bestOf - 1 && this.bestOf > 1 && !this.mid && Math.max(...this.score) === Math.ceil(this.to / 2) - (this.to === 11 ? 1 : 0)) { this.mid = true; this.ends ^= 1; this.emit('ends', { ends: this.ends }); }
    this.startServe(.9);
  }
  finish(w, why) { if (this.phase === 'over') return; this.phase = 'over'; this.winner = w; this.emit('match', { w, why, games: [...this.games], history: this.history }); }
  /** training feed: launch a ball from the far end */
  feed({ x = 0, z = .95, speed = 6, top = 100, side = 0, from = 0 }) { this.phase = 'rally'; this.serving = false; this.rally = 0; const w = [top, side, 0], p = [from, 1.12, -1.55], r = solveShot([p[0], p[1], -p[2]].map((v, i) => i === 0 ? -v : v), [-top, side, 0], -x, -z, speed); this.ball = { p, v: flip(r.v, 1), w: flip([-top, side, 0], 1) }; this.hitter = 1; this.bn = []; this.hist = []; this.touch = false; this.vIn = 0; this.kind = 'feed'; this.wing = 'fh'; const P = this.P[0]; P.sw = null; P.crossT = null; P.last = null; this.replan(); this.emit('feed', { p: [...p], v: [...this.ball.v], w: [...this.ball.w] }); }
  view() { return { t: this.t, phase: this.phase, ball: this.ball, P: this.P, score: this.score, games: this.games, sv: this.sv, rally: this.rally, ends: this.ends, gameNo: this.gameNo }; }
}
function solveLob(p, w, tx, tz, apex) { // pick vy for the apex, then shoot vx/vz
  const vy = Math.sqrt(2 * 9.81 * Math.max(.5, apex - p[1])) * 1.09; let vx = (tx - p[0]) * .8, vz = (tz - p[2]) * .8;
  for (let i = 0; i < 9; i++) { const b = { p: [...p], v: [vx, vy, vz], w: [...w] }; let t = 0; while (t < 3 && !(b.p[1] < .78 && b.v[1] < 0)) { flyRef(b); t += 1 / 120; } vx += (tx - b.p[0]) / t; vz += (tz - b.p[2]) / t; } return [vx, vy, vz];
}
import { fly } from './physics.js'; const flyRef = b => fly(b, 1 / 120);
