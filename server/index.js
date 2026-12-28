// Table Tennis: World Tour — web + multiplayer server. One process serves the game and runs every online match.
import http from 'http'; import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import crypto from 'crypto'; import { fileURLToPath } from 'url'; import { WebSocketServer } from 'ws';
import { Match } from '../shared/match.js'; import { PADDLES, ARENAS, DEFAULT_LOOK } from '../shared/data.js'; import { openStore, elo } from './store.js';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public'), PORT = +process.env.PORT || 3000, GRACE = +process.env.RECONNECT_MS || 20000; const store = await openStore();
// ---- static files
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.bin': 'application/octet-stream', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' }, cache = new Map();
const server = http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x'); r.setHeader('X-Content-Type-Options', 'nosniff'); r.setHeader('Referrer-Policy', 'same-origin');
  if (u.pathname === '/healthz') { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify({ ok: true, players: clients.size, rooms: rooms.size, store: store.kind })); }
  if (q.method !== 'GET' && q.method !== 'HEAD') { r.writeHead(405); return r.end(); }
  let f; try { f = path.normalize(path.join(ROOT, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname))); } catch { r.writeHead(400); return r.end(); } if (!f.startsWith(ROOT + path.sep)) { r.writeHead(403); return r.end(); }
  try { let c = cache.get(f); if (!c) { const b = await fs.promises.readFile(f), e = path.extname(f); c = { b, e, tag: '"' + crypto.createHash('sha1').update(b).digest('hex').slice(0, 16) + '"' }; if (/html|js|css|json|bin|svg/.test(e)) { c.gz = zlib.gzipSync(b); c.br = zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }); } cache.set(f, c); }
    const h = { 'Content-Type': MIME[c.e] || 'application/octet-stream', ETag: c.tag, 'Cache-Control': c.e === '.html' ? 'no-cache' : 'public, max-age=300, must-revalidate', Vary: 'Accept-Encoding' }; if (q.headers['if-none-match'] === c.tag) { r.writeHead(304, h); return r.end(); } const a = q.headers['accept-encoding'] || ''; let b = c.b; if (c.br && /\bbr\b/.test(a)) { b = c.br; h['Content-Encoding'] = 'br'; } else if (c.gz && /gzip/.test(a)) { b = c.gz; h['Content-Encoding'] = 'gzip'; } h['Content-Length'] = b.length; r.writeHead(200, h); r.end(q.method === 'HEAD' ? undefined : b);
  } catch { r.writeHead(404, { 'Content-Type': 'text/plain' }); r.end('Not found'); }
});
// ---- sockets
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8192, perMessageDeflate: false }), clients = new Set(), rooms = new Map(), queue = { casual: [], ranked: [] }, byToken = new Map(); const send = (c, m) => { if (c?.ws?.readyState === 1) c.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); };
const clean = s => String(s ?? '').replace(/[^\p{L}\p{N} ._'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Player'; const col = (c, d) => /^#[0-9a-f]{6}$/i.test(c) ? c : d;
const lookOf = (l = {}, name) => { const D = DEFAULT_LOOK, K = Array.isArray(l.kit) ? l.kit : D.kit; return { body: l.body === 'you_f' ? 'you_f' : 'you_m', name, num: Math.max(0, Math.min(99, l.num | 0)), skin: col(l.skin, D.skin), hair: col(l.hair, D.hair), style: /^[a-z]{3,9}$/.test(l.style) ? l.style : 'crop', eye: col(l.eye, D.eye), kit: [0, 1, 2].map(i => col(K[i], D.kit[i])), pattern: Math.max(0, Math.min(5, l.pattern | 0)), shorts: col(l.shorts, D.shorts), shoe: col(l.shoe, D.shoe), wristband: l.wristband ? col(l.wristband, null) : null, beard: Math.max(0, Math.min(1, +l.beard || 0)) }; };
const pub = c => ({ name: c.p.name, rating: c.p.rating, look: c.look, paddle: c.paddle.id, w: c.p.w, l: c.p.l, assist: c.assist });
const codeNew = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c; do c = Array.from(crypto.randomBytes(5), b => A[b % 32]).join(''); while (rooms.has(c)); return c; };
class Room {
  constructor(o) { this.code = codeNew(); this.o = { bestOf: [1, 3, 5, 7].includes(o.bestOf) ? o.bestOf : 3, to: o.to === 5 ? 5 : o.to === 7 ? 7 : 11, arena: ARENAS.some(a => a.id === o.arena) ? o.arena : 'tokyo', ranked: !!o.ranked, priv: !!o.priv }; this.s = [null, null]; this.w = new Set(); this.m = null; this.votes = new Set(); this.gone = [0, 0]; this.made = Date.now(); rooms.set(this.code, this); }
  all(m) { const t = JSON.stringify(m); this.s.forEach(c => send(c, t)); this.w.forEach(c => send(c, t)); }
  start() {
    this.votes.clear(); this.done = false; this.m = new Match({ bestOf: this.o.bestOf, to: this.o.to, first: Math.random() < .5 ? 0 : 1, equal: this.o.ranked, players: this.s.map(c => ({ name: c.p.name, paddle: c.paddle, assist: c.assist, vmax: 3.6 })) }); this.m.at += 2.2; this.last = performance.now(); this.n = 0; this.s.forEach((c, i) => { c.side = i; send(c, this.startMsg(i)); }); this.w.forEach(c => send(c, this.startMsg(-1)));
  }
  startMsg(side) { return { k: 'start', side, code: this.code, o: this.o, t: this.m.t, players: this.s.map(pub), first: this.m.sv, st: this.snap() }; }
  snap() { const m = this.m, r = v => Math.round(v * 1000) / 1000; return { t: r(m.t), ph: m.phase, sv: m.sv, sc: m.score, gm: m.games, no: m.gameNo, en: m.ends, ra: m.rally, P: m.P.map(p => [r(p.x), r(p.z), r(p.vx), r(p.vz)]) }; }
  tick(now) {
    const m = this.m; if (!m) return; const away = this.s.findIndex(c => !c || c.ws.readyState !== 1);
    if (away >= 0 && !this.done) { if (!this.gone[away]) { this.gone[away] = now; this.all({ k: 'opp', side: away, on: false, wait: GRACE }); } else if (now - this.gone[away] > GRACE) { m.finish(1 - away, 'Opponent disconnected'); this.flush(); } this.last = now; return; }
    let dt = (now - this.last) / 1000; this.last = now; while (dt > 0) { const d = Math.min(dt, .1); m.advance(d); dt -= d; if (dt > 2) break; } this.flush(); if (++this.n % 3 === 0) this.all({ k: 'st', ...this.snap() });
  }
  flush() { const ev = this.m.drain(); if (!ev.length) return; const out = ev.filter(e => e.k !== 'bounce'); if (out.length) this.all({ k: 'ev', t: this.m.t, e: out, sc: this.m.score, gm: this.m.games }); const over = ev.find(e => e.k === 'match'); if (over && !this.done) this.end(over).catch(e => console.error(e)); }
  async end(e) {
    this.done = true; const m = this.m, jobs = []; const [a, b] = this.s; const res = [0, 0]; if (a && b) { const won = e.w; for (const [i, c, o] of [[0, a, b], [1, b, a]]) { c.d = this.o.ranked ? elo(c.p.rating, o.p.rating, won === i, c.p.rw + c.p.rl) : 0; }
      for (const [i, c, o] of [[0, a, b], [1, b, a]]) { const w = won === i, p = c.p; p.rating = Math.max(100, p.rating + c.d); w ? p.w++ : p.l++; if (this.o.ranked) w ? p.rw++ : p.rl++; p.streak = w ? p.streak + 1 : 0; p.best = Math.max(p.best, p.streak); p.last = [{ o: o.p.name, w, g: [e.games[i], e.games[1 - i]], r: c.d, at: Date.now() }, ...(p.last || [])].slice(0, 20); res[i] = c.d; jobs.push(p); } }
    this.all({ k: 'over', w: e.w, why: e.why || null, games: m.games, history: m.history, stats: m.stats, longest: m.longest, dur: m.play, d: res, ratings: this.s.map(c => c?.p.rating) }); for (const p of jobs) await store.save(p).catch(x => console.error('save', x.message));
  }
  leave(c) { this.w.delete(c); const i = this.s.indexOf(c); c.room = null; if (i < 0) return; if (this.m && !this.done) { this.m.finish(1 - i, 'Opponent left'); this.flush(); } this.s[i] = null; this.votes.clear(); this.all({ k: 'left', side: i }); if (!this.s[0] && !this.s[1] || !this.m || this.done) this.close(); }
  close() { for (const c of [...this.s, ...this.w]) if (c) { c.room = null; } this.m = null; rooms.delete(this.code); }
}
function unqueue(c) { for (const k in queue) queue[k] = queue[k].filter(q => q.c !== c); }
function pair() { for (const k in queue) { const q = queue[k].filter(x => x.c.ws.readyState === 1).sort((a, b) => a.c.p.rating - b.c.p.rating); queue[k] = q; const now = Date.now(); for (let i = 0; i + 1 < q.length; i++) { const a = q[i], b = q[i + 1]; if (a.c.p.id === b.c.p.id) continue; const gap = Math.abs(a.c.p.rating - b.c.p.rating), ok = k === 'casual' ? 1e9 : 120 + Math.max(now - a.t, now - b.t) / 1000 * 25; if (gap <= ok) { const r = new Room({ ranked: k === 'ranked', bestOf: 3, to: 11, arena: ARENAS[Math.random() * ARENAS.length | 0].id }); for (const x of [a.c, b.c]) { unqueue(x); x.room = r; } r.s = Math.random() < .5 ? [a.c, b.c] : [b.c, a.c]; r.start(); return pair(); } } } }
const H = {
  async hello(c, m) { const tok = String(m.token || ''); if (!/^[\w-]{16,64}$/.test(tok)) return send(c, { k: 'err', m: 'Bad profile token' }); const p = await store.get(tok); if (c.ws.readyState !== 1) return; const old = byToken.get(p.id); c.p = p; p.name = clean(m.name); c.look = lookOf(m.look, p.name); c.paddle = PADDLES.find(x => x.id === m.paddle) || PADDLES[0]; c.assist = m.assist === 0 ? 0 : 1; byToken.set(p.id, c); store.save(p).catch(() => { }); let re = null;
    if (old && old !== c && old.room) { const r = old.room, i = r.s.indexOf(old); if (i >= 0 && r.m && !r.done) { r.s[i] = c; c.room = r; c.side = i; r.gone[i] = 0; old.room = null; r.last = performance.now(); re = r; } } if (old && old !== c && old.ws.readyState === 1) { send(old, { k: 'err', m: 'This profile connected from another tab', fatal: 1 }); old.p = null; old.ws.close(); }
    send(c, { k: 'welcome', p: { name: p.name, rating: p.rating, w: p.w, l: p.l, rw: p.rw, rl: p.rl, best: p.best, last: p.last }, on: clients.size }); if (re) { send(c, re.startMsg(c.side)); send(re.s[1 - c.side], { k: 'opp', side: c.side, on: true }); } },
  queue(c, m) { if (c.room) return; unqueue(c); queue[m.ranked ? 'ranked' : 'casual'].push({ c, t: Date.now() }); send(c, { k: 'queued', ranked: !!m.ranked }); pair(); },
  cancel(c) { unqueue(c); if (c.room && !c.room.m) c.room.leave(c); send(c, { k: 'idle' }); },
  create(c, m) { if (c.room) c.room.leave(c); unqueue(c); const r = new Room({ ...(m.o || {}), priv: true, ranked: false }); r.s[0] = c; c.room = r; send(c, { k: 'room', code: r.code, o: r.o }); },
  join(c, m) { const r = rooms.get(String(m.code || '').toUpperCase().trim()); if (!r) return send(c, { k: 'err', m: 'No room with that code. Check it with your friend.' }); if (c.room) { if (c.room === r) return; c.room.leave(c); } unqueue(c); if (r.m || (r.s[0] && r.s[1])) { r.w.add(c); c.room = r; c.side = -1; if (r.m) send(c, r.startMsg(-1)); return; } r.s[r.s[0] ? 1 : 0] = c; c.room = r; r.start(); },
  watch(c, m) { const r = m.code ? rooms.get(String(m.code).toUpperCase().trim()) : [...rooms.values()].find(r => r.m && !r.done && !r.o.priv); if (!r || !r.m) return send(c, { k: 'err', m: m.code ? 'No live match with that code.' : 'No public matches are live right now.' }); if (c.room) c.room.leave(c); unqueue(c); r.w.add(c); c.room = r; c.side = -1; send(c, r.startMsg(-1)); },
  leave(c) { unqueue(c); c.room?.leave(c); send(c, { k: 'idle' }); },
  in(c, m) { const r = c.room; if (r?.m && c.side >= 0 && r.s[c.side] === c) r.m.move(c.side, m.x, m.z, m.r); },
  swing(c, m) { const r = c.room; if (!r?.m || c.side < 0 || r.s[c.side] !== c || typeof m.s !== 'object' || !m.s) return; const lag = Math.max(0, Math.min(.2, r.m.t - (+m.t || r.m.t), (c.rtt ?? 200) / 1000 + .11)); r.m.swing(c.side, m.s, lag); },
  rematch(c) { const r = c.room; if (!r || !r.done || c.side < 0) return; r.votes.add(c.side); r.all({ k: 'vote', side: c.side }); if (r.votes.size === 2 && r.s[0] && r.s[1]) r.start(); },
  ping(c, m) { send(c, { k: 'pong', c: m.c, t: c.room?.m?.t ?? 0, on: clients.size }); if (+m.rtt >= 0) c.rtt = Math.min(400, +m.rtt); },
  async lb(c) { send(c, { k: 'lb', rows: await store.top(50) }); },
};
wss.on('connection', ws => { const c = { ws, p: null, side: -1, room: null, bucket: 60, at: Date.now(), alive: true }; clients.add(c); ws.on('pong', () => c.alive = true); ws.on('error', () => { });
  ws.on('message', async d => { const n = Date.now(); c.bucket = Math.min(90, c.bucket + (n - c.at) * .07); c.at = n; if (--c.bucket < 0) return; let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object' || !Object.hasOwn(H, m.k)) return; if (!c.p && m.k !== 'hello' && m.k !== 'ping' && m.k !== 'lb') return; try { await H[m.k](c, m); } catch (e) { console.error(m.k, e); } });
  ws.on('close', () => { clients.delete(c); unqueue(c); const r = c.room; if (r) { if (r.s.includes(c) && r.m && !r.done) return; r.leave(c); } if (c.p && byToken.get(c.p.id) === c) byToken.delete(c.p.id); }); });
setInterval(() => { const n = performance.now(); for (const r of rooms.values()) try { r.tick(n); } catch (e) { console.error('room', r.code, e); r.close(); } }, 1000 / 60);
setInterval(pair, 1000); setInterval(() => { for (const c of clients) { if (!c.alive) { c.ws.terminate(); continue; } c.alive = false; c.ws.ping(); } for (const r of rooms.values()) if (!r.m && Date.now() - r.made > 30 * 60e3) r.close(); }, 15000);
server.listen(PORT, '0.0.0.0', () => console.log(`World Tour on :${PORT} (${store.kind} profiles)`));
const stop = async () => { for (const c of clients) c.ws.close(1012, 'restart'); await store.close().catch(() => { }); server.close(); setTimeout(() => process.exit(0), 500).unref(); }; process.on('SIGTERM', stop); process.on('SIGINT', stop);
