// Loads the app's scripts into one sandbox, in index.html order, with just enough of a browser
// (storage, document stub) for the logic objects. The UI never starts: DOMContentLoaded is not fired.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');

function scriptsFromIndex() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  return [...html.matchAll(/<script src="([^":?]+\.js)(?:\?[^"]*)?" defer><\/script>/g)].map(m => m[1]);
}

function loadApp() {
  const store = new Map();
  const noop = () => {};
  const el = () => ({ classList: { toggle: noop, add: noop, remove: noop }, style: {}, setAttribute: noop, addEventListener: noop });
  const sandbox = {
    console, Date, Math, JSON, Intl, URL, URLSearchParams, setTimeout, clearTimeout,
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
      clear: () => store.clear()
    },
    location: { hash: '', search: '', protocol: 'http:', hostname: 'localhost', replace: noop },
    navigator: { language: 'en', userAgent: 'node' },
    document: { documentElement: el(), addEventListener: noop, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] }
  };
  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const src of scriptsFromIndex()) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, src), 'utf8'), ctx, { filename: src });
  }
  return { get: name => vm.runInContext(name, ctx), store };
}

module.exports = { loadApp, scriptsFromIndex };
