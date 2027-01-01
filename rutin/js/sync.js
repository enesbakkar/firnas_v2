// ================= GOOGLE DRIVE SYNC =================
// Routines, Mind Log, finance and local calendar events are kept in one JSON file in the user's
// hidden Drive appDataFolder and merged record by record: every day, journal entry, transaction,
// account and event carries the time it last changed on any device, and the newest one wins.
// Equal times (data from before sync existed) are combined: for a day, a routine checked on either
// device stays checked. Records that were only auto-created (blank days, first-run accounts) carry
// no time, so they never override real data coming from another device.
const SYNC_FILE_NAME = "horizon-sync.json";
const SYNC_COLLECTIONS = ['db', 'journal', 'tx', 'acc', 'cal', 'sport', 'prefs'];
// Seeded by old versions on first run; never treated as real data.
const DEMO_EVENT_IDS = ['cal-1', 'cal-2', 'cal-3'];
const DEMO_ACCOUNT_BALANCES = [1500, 8450, -450, 24500];

// JSON.stringify with sorted keys, so equal data always compares equal.
function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

const SyncEngine = {
  ENABLED_KEY: 'hrt_sync_enabled',
  META_KEY: 'hrt_sync_meta',
  FILE_ID_KEY: 'hrt_sync_file_id',
  LAST_KEY: 'hrt_sync_last',
  DELAY_MS: 2000,

  state: 'off', // off | syncing | ok | error | renew
  message: '',
  onApplied: null,
  _tokenClient: null,
  _snapshot: null,
  _timer: null,
  _syncing: false,
  _again: false,
  _waitingGesture: false,
  _requesting: null,
  BRIDGE_KEY: 'hrt_bridge',
  BRIDGE_PENDING_KEY: 'hrt_bridge_pending',
  BRIDGE_SHARED_KEY: 'hrt_bridge_shared',
  _publishArmed: false,
  _sharedChecked: false,
  CODE_PREFIX: 'istikamet:',

  // ---------- Apps Script bridge (one-time sign-in) ----------
  bridge() {
    try {
      const b = JSON.parse(localStorage.getItem(this.BRIDGE_KEY));
      return b && b.url && b.key ? b : null;
    } catch (e) {
      return null;
    }
  },

  // The key that goes into the script code; made once per setup and kept until it is connected.
  pendingKey() {
    let key = localStorage.getItem(this.BRIDGE_PENDING_KEY);
    if (!key) {
      key = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(this.BRIDGE_PENDING_KEY, key);
    }
    return key;
  },

  bridgeScript() {
    return BRIDGE_SCRIPT.replace('__KEY__', (this.bridge() || {}).key || this.pendingKey());
  },

  // What another device pastes to join: the script address and its key.
  connectionCode() {
    const b = this.bridge();
    if (!b) return '';
    return this.CODE_PREFIX + btoa(JSON.stringify({ u: b.url, k: b.key }));
  },

  // Accepts the web app address (on the device that made the script) or a connection code.
  parseBridgeInput(text) {
    const value = (text || '').trim();
    if (value.startsWith(this.CODE_PREFIX)) {
      try {
        const o = JSON.parse(atob(value.slice(this.CODE_PREFIX.length)));
        if (o.u && o.k) return { url: o.u, key: o.k };
      } catch (e) { /* invalid code */ }
      return null;
    }
    if (/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(value)) {
      return { url: value, key: localStorage.getItem(this.BRIDGE_PENDING_KEY) || '' };
    }
    return null;
  },

  // Plain-text POST: a "simple" request, so no CORS preflight; Apps Script answers through a redirect.
  async bridgeCall(action, extra = {}, cfg = this.bridge()) {
    if (!cfg) throw new Error('sync_error_bridge');
    let res;
    try {
      res = await fetch(cfg.url, { method: 'POST', body: JSON.stringify({ key: cfg.key, action, ...extra }), redirect: 'follow' });
    } catch (e) {
      throw new Error('sync_error_offline');
    }
    if (!res.ok) throw new Error('sync_error_bridge');
    let body;
    try {
      body = await res.json();
    } catch (e) {
      throw new Error('sync_error_bridge_access');
    }
    if (!body || !body.ok) throw new Error(body && body.error === 'key' ? 'sync_error_bridge_key' : 'sync_error_bridge');
    return body;
  },

  async connectBridge(text) {
    const cfg = this.parseBridgeInput(text);
    if (!cfg || !cfg.key) throw new Error('sync_error_bridge_input');
    const email = await this.useBridge(cfg);
    this.armBridgePublish();
    return email;
  },

  async useBridge(cfg) {
    const pong = await this.bridgeCall('ping', {}, cfg);
    localStorage.setItem(this.BRIDGE_KEY, JSON.stringify({ url: cfg.url, key: cfg.key, email: pong.email || '' }));
    localStorage.removeItem(this.BRIDGE_PENDING_KEY);
    localStorage.setItem(this.ENABLED_KEY, '1');
    await this.sync();
    return pong.email || '';
  },

  // ---------- Sharing the connection: sign in to Google once on any device ----------
  async findBridgeFile(token) {
    const q = encodeURIComponent(`name='${BRIDGE_FILE_NAME}' and trashed=false`);
    const res = await this.api(token, `/drive/v3/files?spaces=appDataFolder&q=${q}&pageSize=1&fields=files(id)`);
    if (!res.ok) return null;
    const file = ((await res.json()).files || [])[0];
    return file ? file.id : null;
  },

  // A device that signs in picks up the connection and never needs Google again.
  async adoptSharedBridge(token) {
    const id = await this.findBridgeFile(token);
    if (!id) return false;
    const res = await this.api(token, `/drive/v3/files/${id}?alt=media`);
    if (!res.ok) return false;
    let cfg = null;
    try { cfg = await res.json(); } catch (e) { return false; }
    if (!cfg || !cfg.url || !cfg.key) return false;
    await this.useBridge({ url: cfg.url, key: cfg.key });
    return true;
  },

  async publishBridge(token) {
    const b = this.bridge();
    if (!b) return;
    const body = JSON.stringify({ url: b.url, key: b.key });
    const id = await this.findBridgeFile(token);
    let res;
    if (id) {
      res = await this.api(token, `/upload/drive/v3/files/${id}?uploadType=media`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body
      });
    } else {
      const boundary = 'istikamet' + Date.now();
      const metadata = JSON.stringify({ name: BRIDGE_FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' });
      res = await this.api(token, '/upload/drive/v3/files?uploadType=multipart&fields=id', {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`
      });
    }
    if (res.ok) localStorage.setItem(this.BRIDGE_SHARED_KEY, b.key);
  },

  // A connected device shares the connection once. Google's window needs a tap, so this runs on the
  // next one; with the saved account the window closes by itself.
  armBridgePublish() {
    const b = this.bridge();
    if (!b || this.isNative() || this._publishArmed || localStorage.getItem(this.BRIDGE_SHARED_KEY) === b.key) return;
    this._publishArmed = true;
    const once = async () => {
      document.removeEventListener('click', once, true);
      this._publishArmed = false;
      try {
        const token = this.cachedToken() || await this.requestToken('');
        if (token) await this.publishBridge(token);
      } catch (e) { /* tried again the next time the app opens */ }
    };
    document.addEventListener('click', once, true);
  },
  HINT_KEY: 'google_account_hint',
  AUTO_RENEW_KEY: 'hrt_sync_autorenew',
  AUTO_RENEW_GAP_MS: 45 * 60 * 1000,

  isEnabled() {
    return localStorage.getItem(this.ENABLED_KEY) === '1';
  },

  setState(state, message = '') {
    this.state = state;
    this.message = message;
    UIController.renderSyncStatus();
  },

  // ---------- Google sign-in (Identity Services token client) ----------
  cachedToken() {
    const token = localStorage.getItem('google_access_token');
    const expiry = parseInt(localStorage.getItem('google_token_expiry') || '0', 10);
    return token && Date.now() < expiry - 60000 ? token : null;
  },

  hasCalendarScope() {
    return (localStorage.getItem('google_token_scopes') || '').includes(GOOGLE_CALENDAR_SCOPE);
  },

  isNative() {
    return !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
  },

  // Android app: the WebView origin (https://localhost) can't use Google's popup, so sign-in runs in
  // the system browser, which comes back through oauth.html and the istikamet:// deep link.
  nativeRequestToken(prompt) {
    const { Browser, App } = Capacitor.Plugins;
    if (!Browser || !App) return Promise.resolve(null);
    const state = `app-${Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')}`;
    const params = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: GOOGLE_NATIVE_REDIRECT,
      response_type: 'token',
      scope: `${GOOGLE_DRIVE_SCOPE} ${GOOGLE_CALENDAR_SCOPE}`,
      include_granted_scopes: 'true',
      state
    });
    if (prompt) params.set('prompt', prompt);
    const hint = localStorage.getItem(this.HINT_KEY);
    if (hint) params.set('login_hint', hint);
    return new Promise((resolve) => {
      let done = false, urlHandle = null, closeHandle = null, closeTimer = null;
      const finish = (token) => {
        if (done) return;
        done = true;
        clearTimeout(closeTimer);
        if (urlHandle) urlHandle.remove();
        if (closeHandle) closeHandle.remove();
        resolve(token);
      };
      Promise.resolve(App.addListener('appUrlOpen', ({ url }) => {
        if (!url || !url.startsWith('istikamet://oauth')) return;
        const q = new URLSearchParams(url.split('?')[1] || '');
        Browser.close().catch(() => {});
        if (q.get('state') !== state || !q.get('access_token')) return finish(null);
        localStorage.setItem('google_access_token', q.get('access_token'));
        localStorage.setItem('google_token_expiry', String(Date.now() + (Number(q.get('expires_in')) || 3600) * 1000));
        localStorage.setItem('google_token_scopes', q.get('scope') || '');
        finish(q.get('access_token'));
      })).then(h => { urlHandle = h; });
      // The tab also reports "finished" when the app comes back to the front, so give the deep link a moment.
      Promise.resolve(Browser.addListener('browserFinished', () => {
        closeTimer = setTimeout(() => finish(null), 4000);
      })).then(h => { closeHandle = h; });
      Browser.open({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params}` }).catch(() => finish(null));
    });
  },

  // One request at a time: on mobile web Google opens in another tab, and coming back to the app
  // must not start a second sign-in while the first is still answering.
  requestToken(prompt) {
    if (this._requesting) return this._requesting;
    const request = this.isNative() ? this.nativeRequestToken(prompt) : this.webRequestToken(prompt);
    this._requesting = request
      .then(token => {
        if (token) this.rememberAccount(token);
        return token;
      })
      .finally(() => { this._requesting = null; });
    return this._requesting;
  },

  // The signed-in address, so later renewals skip Google's account chooser and close by themselves.
  async rememberAccount(token) {
    if (localStorage.getItem(this.HINT_KEY) || this._hintTried) return;
    this._hintTried = true;
    try {
      const res = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) return;
      const body = await res.json();
      if (body.user && body.user.emailAddress) localStorage.setItem(this.HINT_KEY, body.user.emailAddress);
    } catch (e) { /* no hint: Google may show the account chooser */ }
  },

  // Must run inside a user gesture, otherwise the browser blocks Google's popup.
  webRequestToken(prompt) {
    return new Promise((resolve) => {
      if (!window.google || !google.accounts || !google.accounts.oauth2) return resolve(null);
      if (!this._tokenClient) {
        this._tokenClient = google.accounts.oauth2.initTokenClient({
          client_id: GOOGLE_CLIENT_ID,
          scope: `${GOOGLE_DRIVE_SCOPE} ${GOOGLE_CALENDAR_SCOPE}`,
          callback: () => {}
        });
      }
      this._tokenClient.callback = (resp) => {
        if (!resp || !resp.access_token) return resolve(null);
        localStorage.setItem('google_access_token', resp.access_token);
        localStorage.setItem('google_token_expiry', String(Date.now() + (Number(resp.expires_in) || 3600) * 1000));
        localStorage.setItem('google_token_scopes', resp.scope || '');
        resolve(resp.access_token);
      };
      this._tokenClient.error_callback = () => resolve(null);
      try {
        const hint = localStorage.getItem(this.HINT_KEY);
        this._tokenClient.requestAccessToken(hint ? { prompt, hint } : { prompt });
      } catch (e) {
        resolve(null);
      }
    });
  },

  // Interactive connect, called from a click.
  async connect() {
    const token = await this.requestToken('');
    if (!token) throw new Error('sync_error_auth');
    if (!(localStorage.getItem('google_token_scopes') || '').includes(GOOGLE_DRIVE_SCOPE)) {
      throw new Error('sync_error_scope');
    }
    this._sharedChecked = true;
    if (await this.adoptSharedBridge(token)) return token;
    localStorage.setItem(this.ENABLED_KEY, '1');
    await this.sync();
    return token;
  },

  // A valid token without any popup, or null. Google's tokens last an hour, and browsers allow its
  // sign-in window only inside a tap. So after expiry the next tap renews once, quietly (the account
  // hint lets Google close the window by itself), at most once per AUTO_RENEW_GAP_MS. Otherwise,
  // or if that fails, renewal waits for a tap on the sync indicator; other taps are never hijacked.
  getToken() {
    const cached = this.cachedToken();
    if (cached) return cached;
    if (!this.isEnabled()) return null;
    if (this.state !== 'renew') this.setState('renew');
    if (this._waitingGesture || this._requesting) return null;
    this._waitingGesture = true;
    const lastAuto = parseInt(localStorage.getItem(this.AUTO_RENEW_KEY) || '0', 10);
    const autoAllowed = !this.isNative() && !!localStorage.getItem(this.HINT_KEY) && Date.now() - lastAuto > this.AUTO_RENEW_GAP_MS;
    const renew = async (e) => {
      const onSync = !!(e.target.closest && e.target.closest('#topbar-sync, #sidebar-sync, #sync-status, #sync-now-btn'));
      if (!onSync && !autoAllowed) return;
      document.removeEventListener('click', renew, true);
      this._waitingGesture = false;
      if (!onSync) localStorage.setItem(this.AUTO_RENEW_KEY, String(Date.now()));
      if (await this.requestToken('')) this.sync();
      else this.setState('renew');
    };
    document.addEventListener('click', renew, true);
    return null;
  },

  disconnect() {
    const token = localStorage.getItem('google_access_token');
    if (token && window.google && google.accounts && google.accounts.oauth2) {
      try { google.accounts.oauth2.revoke(token, () => {}); } catch (e) {}
    } else if (token) {
      fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: 'POST' }).catch(() => {});
    }
    [this.ENABLED_KEY, this.FILE_ID_KEY, this.LAST_KEY, this.HINT_KEY, this.AUTO_RENEW_KEY, this.BRIDGE_KEY, this.BRIDGE_SHARED_KEY, 'google_access_token', 'google_token_expiry', 'google_token_scopes']
      .forEach(k => localStorage.removeItem(k));
    this.setState('off');
  },

  // ---------- Local records and change tracking ----------
  readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  },

  // All syncable records, keyed by id, straight from storage.
  collections() {
    const finance = this.readJSON('hrt_finance', { accounts: {}, transactions: [] });
    const tx = {};
    (finance.transactions || []).forEach(t => { if (t && t.id) tx[t.id] = t; });
    const cal = {};
    this.readJSON('hrt_calendar', []).forEach(e => {
      if (e && e.id && e.isLocal && !DEMO_EVENT_IDS.includes(e.id)) cal[e.id] = e;
    });
    return {
      db: this.readJSON('hrt_db', {}),
      journal: this.readJSON('hrt_journal', {}),
      tx,
      acc: finance.accounts || {},
      cal,
      sport: Sport.toRecords(),
      prefs: { ...Reminders.toRecords(), ...Reading.toRecords(), ...Tesbit.toRecords(), ...Mosques.toRecords(), ...Edu.toRecords() }
    };
  },

  meta() {
    const m = this.readJSON(this.META_KEY, {});
    SYNC_COLLECTIONS.forEach(c => { if (!m[c] || typeof m[c] !== 'object') m[c] = {}; });
    return m;
  },

  saveMeta(meta) {
    localStorage.setItem(this.META_KEY, JSON.stringify(meta));
  },

  // Auto-created records that must not count as a change: blank days, and the zero-balance
  // accounts a fresh install starts with.
  isPlaceholder(collection, value) {
    if (collection === 'db') return !Object.values(value || {}).some(v => v === true);
    if (collection === 'acc') {
      if (!value) return false;
      const balance = Number(value.balance);
      if (value.seed) return balance === 0;
      if (value.icon || value.bank) return false;
      return balance === 0 || DEMO_ACCOUNT_BALANCES.includes(balance);
    }
    return false;
  },

  // Remember current storage as the baseline, without stamping anything.
  primeSnapshot() {
    const snap = {};
    const all = this.collections();
    SYNC_COLLECTIONS.forEach(c => {
      snap[c] = {};
      Object.keys(all[c]).forEach(k => { snap[c][k] = stableStringify(all[c][k]); });
    });
    this._snapshot = snap;
  },

  // Called after every local save: stamps what changed since the baseline, then syncs soon.
  markChanged() {
    if (!this._snapshot) this.primeSnapshot();
    const now = Date.now();
    const meta = this.meta();
    const all = this.collections();
    SYNC_COLLECTIONS.forEach(c => {
      const before = this._snapshot[c];
      const after = {};
      Object.keys(all[c]).forEach(k => {
        const json = stableStringify(all[c][k]);
        after[k] = json;
        if (before[k] === json) return;
        // New blank days are not edits. Seeded accounts never are, even when a migration renames them;
        // a real edit clears the seed flag (or, in old versions, set an icon), which makes the account real.
        if ((!(k in before) || c === 'acc') && this.isPlaceholder(c, all[c][k])) return;
        meta[c][k] = { t: now };
      });
      Object.keys(before).forEach(k => {
        if (!(k in after)) meta[c][k] = { t: now, d: 1 };
      });
      this._snapshot[c] = after;
    });
    this.saveMeta(meta);
    if (this.isEnabled()) this.schedule();
  },

  // After a JSON restore: every restored record becomes the newest version everywhere.
  stampAll() {
    const now = Date.now();
    const meta = this.meta();
    const all = this.collections();
    SYNC_COLLECTIONS.forEach(c => {
      Object.keys(all[c]).forEach(k => {
        if (!this.isPlaceholder(c, all[c][k])) meta[c][k] = { t: now };
      });
    });
    this.saveMeta(meta);
  },

  schedule() {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.sync(), this.DELAY_MS);
  },

  // ---------- Payload and merge ----------
  localPayload() {
    const meta = this.meta();
    const all = this.collections();
    const payload = { app: 'horizon-tracker', v: 2 };
    SYNC_COLLECTIONS.forEach(c => {
      const out = {};
      Object.keys(all[c]).forEach(k => {
        const t = (meta[c][k] && meta[c][k].t) || 0;
        // Untouched placeholders stay on this device only.
        if (t === 0 && this.isPlaceholder(c, all[c][k])) return;
        out[k] = { t, v: all[c][k] };
      });
      Object.keys(meta[c]).forEach(k => {
        if (meta[c][k].d && !(k in all[c])) out[k] = { t: meta[c][k].t, d: 1 };
      });
      payload[c] = out;
    });
    payload.best_streak = parseInt(localStorage.getItem('hrt_best_streak') || '0', 10);
    return payload;
  },

  // Files written by the first DriveSync version stored finance and calendar as single blobs.
  upgradeRemote(remote) {
    if (!remote || remote.app !== 'horizon-tracker') return null;
    if (remote.v >= 2) return remote;
    const toRecords = (list, t) => {
      const out = {};
      list.forEach(item => { if (item && item.id) out[item.id] = { t, v: item }; });
      return out;
    };
    const fin = (remote.finance && remote.finance.v) || { accounts: {}, transactions: [] };
    const finT = (remote.finance && remote.finance.t) || 0;
    const acc = {};
    Object.keys(fin.accounts || {}).forEach(k => { acc[k] = { t: finT, v: fin.accounts[k] }; });
    const calList = ((remote.calendar && remote.calendar.v) || []).filter(e => e.isLocal && !DEMO_EVENT_IDS.includes(e.id));
    return {
      app: 'horizon-tracker', v: 2,
      db: remote.db || {}, journal: remote.journal || {},
      tx: toRecords(fin.transactions || [], finT), acc,
      cal: toRecords(calList, (remote.calendar && remote.calendar.t) || 0),
      best_streak: remote.best_streak || 0
    };
  },

  mergeRecord(collection, a, b) {
    if (!a) return b;
    if (!b) return a;
    if (a.t !== b.t) return a.t > b.t ? a : b;
    if (a.d && !b.d) return b;
    if (b.d && !a.d) return a;
    if (collection === 'db' && a.v && b.v) {
      const v = { ...a.v };
      Object.keys(b.v).forEach(k => { v[k] = a.v[k] === true || b.v[k] === true ? true : b.v[k]; });
      return { t: a.t, v };
    }
    return b;
  },

  merge(local, remote) {
    if (!remote) return local;
    const merged = { app: 'horizon-tracker', v: 2 };
    SYNC_COLLECTIONS.forEach(c => {
      const a = local[c] || {};
      const b = remote[c] || {};
      merged[c] = {};
      new Set([...Object.keys(a), ...Object.keys(b)]).forEach(k => {
        merged[c][k] = this.mergeRecord(c, a[k], b[k]);
      });
    });
    merged.best_streak = Math.max(local.best_streak || 0, remote.best_streak || 0);
    return merged;
  },

  // Write a merged payload back to the normal storage keys and rebuild the metadata.
  applyLocal(payload) {
    const meta = { db: {}, journal: {}, tx: {}, acc: {}, cal: {}, sport: {}, prefs: {} };
    const current = this.collections();
    const values = {};
    SYNC_COLLECTIONS.forEach(c => {
      values[c] = {};
      Object.entries(payload[c] || {}).forEach(([k, r]) => {
        if (r.d) {
          meta[c][k] = { t: r.t, d: 1 };
        } else {
          values[c][k] = r.v;
          if (r.t) meta[c][k] = { t: r.t };
        }
      });
      // Placeholders that were never sent stay as they are.
      Object.keys(current[c]).forEach(k => {
        if (!(k in values[c]) && !(meta[c][k] && meta[c][k].d)) values[c][k] = current[c][k];
      });
    });

    localStorage.setItem('hrt_db', JSON.stringify(values.db));
    localStorage.setItem('hrt_journal', JSON.stringify(values.journal));
    const transactions = Object.values(values.tx).sort((x, y) => (x.date || '').localeCompare(y.date || '') || String(x.id).localeCompare(String(y.id)));
    localStorage.setItem('hrt_finance', JSON.stringify({ accounts: values.acc, transactions }));
    // Google Calendar events stay per device; only local events sync.
    const googleEvents = this.readJSON('hrt_calendar', []).filter(e => e && !e.isLocal);
    localStorage.setItem('hrt_calendar', JSON.stringify([...Object.values(values.cal), ...googleEvents]));
    if (Object.keys(values.sport).length) Sport.fromRecords(values.sport);
    if (Object.keys(values.prefs).length) { Reminders.fromRecords(values.prefs); Reading.fromRecords(values.prefs); Tesbit.fromRecords(values.prefs); Mosques.fromRecords(values.prefs); Edu.fromRecords(values.prefs); }
    const best = Math.max(payload.best_streak || 0, parseInt(localStorage.getItem('hrt_best_streak') || '0', 10));
    localStorage.setItem('hrt_best_streak', String(best));

    this.saveMeta(meta);
    this.primeSnapshot();
  },

  // ---------- Drive file I/O ----------
  async api(token, path, options = {}) {
    const res = await fetch(`https://www.googleapis.com${path}`, {
      ...options,
      headers: { 'Authorization': `Bearer ${token}`, ...(options.headers || {}) }
    });
    if (res.status === 401) {
      localStorage.removeItem('google_access_token');
      throw new Error('401');
    }
    return res;
  },

  async findFile(token) {
    const cached = localStorage.getItem(this.FILE_ID_KEY);
    if (cached) return cached;
    const q = encodeURIComponent(`name='${SYNC_FILE_NAME}' and trashed=false`);
    const res = await this.api(token, `/drive/v3/files?spaces=appDataFolder&q=${q}&orderBy=modifiedTime%20desc&pageSize=1&fields=files(id,modifiedTime)`);
    if (!res.ok) throw new Error(`Drive ${res.status}`);
    const file = ((await res.json()).files || [])[0];
    if (file) localStorage.setItem(this.FILE_ID_KEY, file.id);
    return file ? file.id : null;
  },

  async download(token, id) {
    const res = await this.api(token, `/drive/v3/files/${id}?alt=media`);
    if (res.status === 404) {
      localStorage.removeItem(this.FILE_ID_KEY);
      return undefined; // file vanished: search again
    }
    if (!res.ok) throw new Error(`Drive ${res.status}`);
    try {
      return await res.json();
    } catch (e) {
      return null;
    }
  },

  async upload(token, id, payload) {
    const body = JSON.stringify(payload);
    if (id) {
      const res = await this.api(token, `/upload/drive/v3/files/${id}?uploadType=media`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body
      });
      if (!res.ok) throw new Error(`Drive ${res.status}`);
      return;
    }
    const boundary = 'horizon' + Date.now();
    const metadata = JSON.stringify({ name: SYNC_FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' });
    const res = await this.api(token, '/upload/drive/v3/files?uploadType=multipart&fields=id', {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`
    });
    if (!res.ok) throw new Error(`Drive ${res.status}`);
    localStorage.setItem(this.FILE_ID_KEY, (await res.json()).id);
  },

  // ---------- Full sync: download, merge, apply locally, upload ----------
  async sync() {
    if (!this.isEnabled()) return;
    if (this._syncing) {
      this._again = true;
      return;
    }
    clearTimeout(this._timer);
    this._syncing = true;
    try {
      const bridge = this.bridge();
      let token = null;
      let id = null;
      let remote;
      if (bridge) {
        this.setState('syncing');
        remote = (await this.bridgeCall('get')).data || null;
      } else {
        token = this.getToken();
        if (!token) return;
        this.rememberAccount(token);
        this.setState('syncing');
        // A device still on hourly sign-ins moves to the permanent connection once it exists
        if (!this._sharedChecked) {
          this._sharedChecked = true;
          if (await this.adoptSharedBridge(token)) return;
        }
        id = await this.findFile(token);
        remote = id ? await this.download(token, id) : null;
        if (remote === undefined) {
          id = await this.findFile(token);
          remote = id ? await this.download(token, id) : null;
        }
      }
      remote = this.upgradeRemote(remote);

      const local = this.localPayload();
      const merged = this.merge(local, remote);
      const mergedJson = stableStringify(merged);
      if (mergedJson !== stableStringify(local)) {
        this.applyLocal(merged);
        if (this.onApplied) this.onApplied();
      }
      if (!remote || mergedJson !== stableStringify(remote)) {
        if (bridge) await this.bridgeCall('put', { data: merged });
        else await this.upload(token, id, merged);
      }
      localStorage.setItem(this.LAST_KEY, String(Date.now()));
      this.setState('ok');
    } catch (e) {
      if (e.message === '401') this.getToken();
      else this.setState('error', e.message);
    } finally {
      this._syncing = false;
      if (this._again) {
        this._again = false;
        this.schedule();
      }
    }
  },

  // Keys from the first DriveSync build and from the earlier Drive backup feature.
  migrateLegacyKeys() {
    if (localStorage.getItem('drive_sync_enabled') === '1') localStorage.setItem(this.ENABLED_KEY, '1');
    ['drive_sync_enabled', 'drive_file_id', 'drive_last_sync', 'hrt_drive_file_id', 'hrt_drive_last_backup', 'hrt_drive_auto']
      .forEach(k => localStorage.removeItem(k));
    // That build stamped finance and calendar as a whole: spread the stamp over their records.
    const old = this.readJSON(this.META_KEY, null);
    if (old && (typeof old.finance === 'number' || typeof old.calendar === 'number')) {
      const meta = { db: old.db || {}, journal: old.journal || {}, tx: {}, acc: {}, cal: {} };
      const all = this.collections();
      if (old.finance) {
        Object.keys(all.tx).forEach(k => { meta.tx[k] = { t: old.finance }; });
        Object.keys(all.acc).forEach(k => { meta.acc[k] = { t: old.finance }; });
      }
      if (old.calendar) Object.keys(all.cal).forEach(k => { meta.cal[k] = { t: old.calendar }; });
      this.saveMeta(meta);
    }
  },

  // Sync when the app comes back into view, at most every few seconds.
  syncOnReturn() {
    const last = parseInt(localStorage.getItem(this.LAST_KEY) || '0', 10);
    if (STATE.authenticated && this.isEnabled() && Date.now() - last > 5000) this.sync();
  }
};
