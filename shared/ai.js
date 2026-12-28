// CPU opponent. It only sees the ball, reads spin imperfectly, reacts late, and plays through the same move()/swing() inputs a person uses.
import { gauss, SW } from './match.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
//            react  move  timing  read  power  spin  place  smart smash  adapt  mist
export const PROFILE = [
  [.33, 2.3, .088, .74, .16, .08, .20, .00, .05, 0, .06], [.29, 2.55, .074, .785, .25, .18, .30, .12, .15, 0, .035], [.25, 2.8, .062, .825, .34, .36, .40, .28, .35, 0, .022], [.22, 3.0, .053, .86, .44, .50, .52, .45, .50, .1, .014],
  [.195, 3.2, .045, .888, .54, .64, .62, .60, .65, .3, .009], [.172, 3.4, .038, .912, .64, .76, .72, .74, .78, .6, .006], [.152, 3.6, .032, .932, .74, .86, .80, .86, .88, .8, .004], [.135, 3.8, .027, .95, .84, .94, .87, .95, .95, 1, .002]];
export class AI {
  constructor(level = 3, lean = {}, rnd = Math.random) { this.lv = clamp(level, 1, 8); const a = PROFILE[this.lv - 1]; [this.react, this.spd, this.tim, this.read, this.pow, this.spin, this.place, this.smart, this.smashy, this.adapt, this.miss] = a; this.l = lean; this.rnd = rnd; this.seen = [0, 0, 0]; this.wingErr = [1, 1]; this.job = null; this.serveAt = 0; this.tempo = 0; }
  attach(p) { const l = this.l; p.ai = 1; p.vmax = this.spd * (1 + (l.speed || 0) * .12); p.acc = 9 + this.lv * 1.1; p.read = this.read; p.back = clamp((l.back || 0) * .9, -.15, 1); p.fhPref = l.fh || 0; p.sharp = 1; p.loopy = Math.max(0, 4 - this.lv) * .06; }
  act(m, side) {
    const p = m.P[side], o = m.P[1 - side], r = this.rnd, l = this.l;
    for (const e of m.newEv || []) {
      if (e.k === 'plan' && e.side === side) this.job = { at: m.t + (this.job?.fresh === m.rally ? .03 : this.react * (.85 + r() * .3) * (1 - (l.tempo || 0) * .12)), fresh: m.rally };
      if (e.k === 'point') { if (this.adapt && e.w === side && e.hitter === 1 - side) this.wingErr[m.wing === 'fh' ? 0 : 1] += .4; }
      if (e.k === 'bounce' && e.on === 'table' && m.hitter === 1 - side && e.side === side) { const x = side ? -e.p[0] : e.p[0]; this.seen = this.seen.map(v => v * .88); this.seen[x < -.25 ? 0 : x > .25 ? 2 : 1]++; }
    }
    if (m.phase === 'ready' && m.sv === side) { if (!this.serveAt || this.serveAt < m.at) this.serveAt = m.at + .35 + r() * .9; if (m.t >= this.serveAt) { this.serveAt = 0; m.swing(side, this.serve()); } return; }
    if (m.phase !== 'rally') { this.job = null; return; }
    if (m.hitter === side) { // recover, shading toward where the opponent has been playing
      const s = this.seen, n = s[0] + s[1] + s[2] + 1, sh = this.adapt * (s[2] - s[0]) / n * .4; if (m.t > (p.last?.t || 0) + .16) p.tgt = { x: sh + clamp(-(m.ball.p[0] * (side ? -1 : 1)) * .12, -.15, .15) - .12, z: 1.95 + p.back * .9 }; return;
    }
    const j = this.job; if (!j || m.t < j.at) return; const pl = p.plan; if (!pl) return;
    if (!j.set || j.pt !== pl.t) { const er = (1 - this.read) * .28; j.set = 1; j.pt = pl.t; j.x = pl.bx + gauss(r) * er; j.z = pl.bz + gauss(r) * er * .7; j.off = gauss(r) * this.tim + (r() < this.miss ? (r() < .5 ? -.2 : .3) : 0); j.shot = this.choose(m, side, pl, o); }
    p.tgt = { x: j.x, z: j.z }; if (!p.sw && !j.done && m.t >= pl.t - SW + j.off) { j.done = 1; m.swing(side, j.shot); }
  }
  serve() { const r = this.rnd, l = this.l, k = this.lv, var_ = k > 3 ? 1 : k / 5, short = r() < (k > 3 ? .5 : .25); const a = r(); return { power: short ? .15 + r() * .15 : lerp(.4, .55 + .4 * this.pow, r()), ax: (r() * 2 - 1) * (.25 + .7 * this.place), az: r() * .8 - .2, top: k < 3 ? .1 : a < .45 ? -(.3 + .7 * this.spin * r()) : (.2 + .7 * this.spin * r()), sd: (r() * 2 - 1) * var_ * this.spin * (1 + (l.side || 0) * .4) }; }
  choose(m, side, pl, o) {
    const r = this.rnd, l = this.l, hi = pl.y > 1.14, over = pl.z < 1.3, tight = Math.hypot(pl.bx - m.P[side].x, pl.bz - m.P[side].z) / m.P[side].vmax > (pl.t - m.t) * .85, v = Math.hypot(...pl.v);
    // incoming spin in our frame: topspin drives toward us (+z) so w.x > 0; backspin w.x < 0
    const under = pl.w[0] < -110; let aggr = clamp(this.pow + (l.aggr || 0) * .22 + (hi ? .22 : 0) - (tight ? .25 : 0) + (pl.fh ? (l.fh || 0) * .16 : -(l.fh || 0) * .12) + (r() - .5) * .22, .06, 1);
    if (this.lv >= 6 && r() < .16 + (l.chaos || 0) * .25) aggr *= .55; // change of tempo
    const ox = -o.x; // opponent's position in our left/right
    let ax; const open = clamp(-Math.sign(ox || r() - .5) * (.55 + .45 * this.place), -1, 1); const weak = this.wingErr[0] > this.wingErr[1] * 1.5 ? -1 : this.wingErr[1] > this.wingErr[0] * 1.5 ? 1 : 0; // opponent forehand is on our left
    if (r() < this.smart) ax = Math.abs(ox) < .22 ? (weak && r() < this.adapt ? weak * .8 : (r() < .5 ? -1 : 1) * this.place) : open; else ax = (r() * 2 - 1) * (.35 + .4 * this.place); ax = clamp(ax * (1 + (l.wide || 0) * .25), -.98, .98); const acc = 1 - (l.acc || 0) * .4; ax = clamp(ax + gauss(r) * .14 * (1 - this.place) * acc, -1.02, 1.02);
    let top = .15 + this.spin * .75 * (.6 + r() * .4) + (l.spin || 0) * .15, sd = 0, power = aggr, lob = false, smash = false, az = .1 + r() * .5;
    if (hi && r() < this.smashy) { smash = pl.y > 1.13; power = clamp(aggr + .15, .4, 1); top = .1; }
    else if (r() < (l.chop || 0) && !hi) { top = -.75; power = .3 + r() * .4; }
    else if (under && (r() > this.spin * .85 || over)) { top = over && this.lv > 4 && r() < .45 ? .35 : -.6; power = top < 0 ? .3 : .5; if (top < 0 && this.lv > 3 && r() < .35) az = -.8; }
    else if (r() < .1 + (l.side || 0) * .3 && this.lv > 2) { sd = (r() < .5 ? -1 : 1) * (.55 + .4 * this.spin); top = .4; }
    if (tight && pl.z > 2.5 && r() < .5) { lob = true; power = .5; } else if (v > 10 && !hi && r() < .3 - (l.aggr || 0) * .2) { power = .14; top = .2; }
    if (this.lv >= 5 && o.z > 2.7 && !hi && r() < .3 * this.smart) { power = .16; az = -1; top = under ? -.5 : .1; }
    return { power, ax, az, top: clamp(top, -1, 1), sd, lob, smash };
  }
}
/** advance a match with any number of CPU sides; returns the events that happened */
export function tick(m, dt, ais = []) {
  m.acc += Math.min(dt, .1); let seen = 0, carry = m.carry || [];
  while (m.acc >= 1 / 240) { m.acc -= 1 / 240; m.newEv = carry.concat(m.ev.slice(seen)); carry = []; seen = m.ev.length; for (const [i, a] of ais) a.act(m, i); m.step(); }
  m.carry = carry.concat(m.ev.slice(seen)); return m.drain();
}
