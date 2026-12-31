import { chromium } from 'playwright-core'; import http from 'http'; import fs from 'fs'; import path from 'path';
const root = import.meta.dirname, T = { '.js': 'text/javascript', '.html': 'text/html' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); fs.readFile(f.endsWith('/') ? f + 'index.html' : f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'text/html' }); r.end(d); }); }).listen(0, '127.0.0.1');
await new Promise(r => srv.once('listening', r)); const port = srv.address().port;
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const dsf = +(process.env.DSF || 1);
const t0 = Date.now();
const one = async s => { const wide = s !== 'game'; const p = await b.newPage({ viewport: wide ? { width: 1600, height: 900 } : { width: 1448, height: 1086 }, deviceScaleFactor: dsf });
  let fail; const failed = new Promise((_, rej) => fail = rej);
  p.on('console', m => console.log(s, m.text().slice(0, 300))); p.on('pageerror', e => fail(e));
  p.on('response', r => r.status() === 404 && !r.url().includes('favicon') && fail(new Error('404 ' + r.url())));
  try { await Promise.race([failed, (async () => { await p.goto(`http://127.0.0.1:${port}/?shot=${s}`); await p.waitForFunction('window.done', null, { timeout: 45000 }); await p.waitForTimeout(300); await p.screenshot({ path: `${root}/${s}.png` }); })()]); console.log(s, 'ok', Date.now() - t0, 'ms', JSON.stringify(await p.evaluate('window.info'))); }
  catch (e) { console.log(s, 'FAIL', e.message.slice(0, 400)); process.exitCode = 1; } };
await Promise.all(process.argv.slice(2).map(one));
await b.close(); srv.close();
