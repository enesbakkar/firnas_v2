// Local test server for rutin/: static files plus a dev stub injected into HTML pages.
// Usage: node tools/devserver.js <rutin dir> [port]
// Stub: ?reset clears storage, ?lang=xx sets the language, the app unlocks itself (?lock keeps the
// lock screen), Google APIs are blocked, the market APIs pass through (?nomarket blocks them), and
// Apps Script web app calls go to an in-memory mock bridge here (key "devkey";
// /__mockbridge/_reset and /__mockbridge/_dump for tests). The service worker is not served.
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const port = Number(process.argv[3] || 5173);

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };

const STUB = `(function () {
  const params = new URLSearchParams(location.search);
  if (params.has('reset')) { localStorage.clear(); sessionStorage.clear(); }
  if (params.get('lang')) { try { localStorage.setItem('hrt_lang', params.get('lang')); } catch (e) {} }
  if (!params.has('lock')) { try { sessionStorage.setItem('hrt_session', 'unlocked'); } catch (e) {} }
  const realFetch = window.fetch.bind(window);
  window.__blocked = [];
  window.__bridgeCalls = [];
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : input.url;
    const u = new URL(url, location.href);
    if (u.origin === 'https://script.google.com' && /\\/macros\\/s\\/[\\w-]+\\/exec$/.test(u.pathname)) {
      window.__bridgeCalls.push(u.pathname);
      return realFetch('/__mockbridge' + u.pathname, init);
    }
    if (['https://api.binance.com', 'https://open.er-api.com', 'https://latest.currency-api.pages.dev'].includes(u.origin) && !params.has('nomarket')) return realFetch(input, init);
    if (u.origin !== location.origin) {
      window.__blocked.push(url.split('?')[0]);
      return Promise.reject(new TypeError('devserver: blocked outbound request'));
    }
    return realFetch(input, init);
  };
})();`;

// Mock Apps Script bridge, same protocol as BRIDGE_SCRIPT in app.js
let bridgeData = null;
const DEV_KEY = 'devkey';
function bridge(req, res, body) {
  const send = (obj) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
  if (req.url.endsWith('/_reset')) { bridgeData = null; return send({ ok: true }); }
  if (req.url.endsWith('/_dump')) return send({ ok: true, data: bridgeData });
  if (req.url.includes('/macros/s/noaccess/')) { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<html>Sign in</html>'); }
  let r = {};
  try { r = JSON.parse(body || '{}'); } catch (e) { /* ignore */ }
  if (r.key !== DEV_KEY) return send({ ok: false, error: 'key' });
  if (r.action === 'ping') return send({ ok: true, email: 'dev@example.com' });
  if (r.action === 'get') return send({ ok: true, data: bridgeData });
  if (r.action === 'put') { bridgeData = r.data; return send({ ok: true }); }
  if (r.action === 'events') {
    const day = r.from.slice(0, 10);
    return send({ ok: true, events: [
      { id: 'g1', title: 'Ders (mock)', desc: '', allDay: false, start: new Date(day + 'T10:00:00').toISOString(), end: new Date(day + 'T11:00:00').toISOString() }
    ] });
  }
  return send({ ok: false, error: 'action' });
}

http.createServer((req, res) => {
  if (req.url.startsWith('/__devstub.js')) {
    res.writeHead(200, { 'Content-Type': TYPES['.js'], 'Cache-Control': 'no-store' });
    return res.end(STUB);
  }
  if (req.url.startsWith('/__mockbridge')) {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => bridge(req, res, body));
    return;
  }
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  if (p.endsWith('/sw.js')) { res.writeHead(404); return res.end(); }
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404);
    return res.end('not found');
  }
  const ext = path.extname(file);
  let data = fs.readFileSync(file);
  if (ext === '.html') data = data.toString('utf8').replace('<head>', '<head>\n  <script src="/__devstub.js"></script>');
  res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(data);
}).listen(port, '0.0.0.0', () => console.log(`rutin dev server on http://127.0.0.1:${port}`));
