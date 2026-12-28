// node test/shot.mjs <url> <out.png> [w h waitTitle]
import { chromium } from 'playwright';
const [, , url, out, w = 1400, h = 800] = process.argv; const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('console', m => ['error', 'warning'].includes(m.type()) && console.log(m.type(), m.text().slice(0, 400))); p.on('pageerror', e => console.log('PAGEERR', e.stack?.slice(0, 600))); await p.goto(url); await p.waitForFunction(() => document.title === 'ready', null, { timeout: 90000 }).catch(e => console.log('timeout')); await p.screenshot({ path: out }); await b.close();
