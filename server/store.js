// Player profiles and ratings. Uses Postgres when DATABASE_URL is set, otherwise a JSON file.
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const FILE = path.join(process.env.DATA_DIR || './data', 'profiles.json'); const hash = t => crypto.createHash('sha256').update(String(t)).digest('hex').slice(0, 32);
// Each player's browser keeps a signed copy of their own record, so ratings survive a server that lost its files.
const SECRET = process.env.PROFILE_SECRET || crypto.randomBytes(32).toString('hex'); const mac = b => crypto.createHmac('sha256', SECRET).update(b).digest('base64url');
export const seal = p => { const b = Buffer.from(JSON.stringify({ id: p.id, n: p.n || 0, rating: p.rating, w: p.w, l: p.l, rw: p.rw, rl: p.rl, best: p.best, last: (p.last || []).slice(0, 6) })).toString('base64url'); return b + '.' + mac(b); };
export function unseal(p, t) { if (typeof t !== 'string' || t.length > 4000) return false; const [b, m] = t.split('.'), w = Buffer.from(mac(b || '')), g = Buffer.from(m || ''); if (w.length !== g.length || !crypto.timingSafeEqual(w, g)) return false; try { const q = JSON.parse(Buffer.from(b, 'base64url')); if (q.id !== p.id || (q.n || 0) <= (p.n || 0)) return false; Object.assign(p, q); return true; } catch { return false; } }
export async function openStore() {
  const mem = new Map(); let pool = null, timer = null;
  if (process.env.DATABASE_URL) {
    const { default: pg } = await import('pg'); const local = /localhost|127\.0\.0\.1|@dpg-[^.]+(:|\/)/.test(process.env.DATABASE_URL); pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: local ? false : { rejectUnauthorized: false }, max: 4 });
    await pool.query('create table if not exists players(id text primary key, data jsonb not null, rating int not null default 1200, updated timestamptz not null default now())'); await pool.query('create index if not exists players_rating on players(rating desc)');
  } else { try { for (const p of JSON.parse(fs.readFileSync(FILE, 'utf8'))) mem.set(p.id, p); } catch { } }
  const flush = () => { timer = null; try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE + '.tmp', JSON.stringify([...mem.values()])); fs.renameSync(FILE + '.tmp', FILE); } catch (e) { console.error('profile save failed', e.message); } };
  return {
    kind: pool ? 'postgres' : 'file',
    async get(token) { const id = hash(token); let p = mem.get(id); if (!p && pool) p = (await pool.query('select data from players where id=$1', [id])).rows[0]?.data; if (!p) p = { id, name: 'Player', rating: 1200, w: 0, l: 0, rw: 0, rl: 0, streak: 0, best: 0, last: [] }; mem.set(id, p); return p; },
    async save(p) { mem.set(p.id, p); if (pool) await pool.query('insert into players(id,data,rating) values($1,$2,$3) on conflict(id) do update set data=$2, rating=$3, updated=now()', [p.id, p, p.rating]); else timer ||= setTimeout(flush, 800); },
    async top(n = 50) { const rows = pool ? (await pool.query("select data from players where (data->>'rw')::int + (data->>'rl')::int > 0 order by rating desc limit $1", [n])).rows.map(r => r.data) : [...mem.values()].filter(p => p.rw + p.rl > 0).sort((a, b) => b.rating - a.rating).slice(0, n); return rows.map(p => ({ name: p.name, rating: p.rating, w: p.rw, l: p.rl })); },
    async close() { if (timer) { clearTimeout(timer); flush(); } await pool?.end(); },
  };
}
export const elo = (a, b, won, games = 0) => Math.round((games < 10 ? 40 : 24) * ((won ? 1 : 0) - 1 / (1 + 10 ** ((b - a) / 400))));
