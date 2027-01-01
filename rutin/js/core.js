// Google sign-in from the Android app comes back to this page (the address registered with Google).
// Its state starts with "app-": oauth.html hands the answer over to the app.
if (location.hash.includes('state=app-')) location.replace(`oauth.html${location.hash}`);

// Helper to format Date objects to YYYY-MM-DD
function formatDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Parse "YYYY-MM-DD" as a local date (new Date("YYYY-MM-DD") is UTC and shifts the day west of GMT).
function parseDateKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

// Journal moods are stored as these emoji (older entries too); the screen shows a word and a colour.
const MOOD_TYPES = { "🤩": "awesome", "🙂": "good", "😐": "neutral", "😴": "tired", "😔": "bad" };

// How a journal day is shown: its score out of 10, or the mood word of an older entry
function journalMark(entry, dict) {
  const mood = MOOD_TYPES[entry.mood];
  const type = entry.score ? (entry.score >= 8 ? 'good' : entry.score >= 5 ? 'neutral' : 'bad') : (mood || 'neutral');
  return { type, label: entry.score ? `${entry.score}/10` : mood ? dict['mood_' + mood] : '' };
}
const journalText = entry => entry.content || entry.good || entry.bad || '';

// ================= PASSCODE (PBKDF2) =================
// Stored only on the device as hrt_passcode = {v, alg, iter, salt, hash} (base64). No hash of any
// passcode ships with the app: a device without a stored passcode asks the user to create one.
const PasscodeManager = {
  STORAGE_KEY: 'hrt_passcode',
  LEGACY_KEY: 'hrt_passcode_hash', // "pbkdf2$saltHex$hashHex", written by the first DriveSync build
  ITERATIONS: 310000,

  toB64(bytes) {
    return btoa(String.fromCharCode(...new Uint8Array(bytes)));
  },

  fromB64(str) {
    return Uint8Array.from(atob(str), c => c.charCodeAt(0));
  },

  toHex(bytes) {
    return Array.from(new Uint8Array(bytes)).map(b => b.toString(16).padStart(2, '0')).join('');
  },

  async derive(passcode, salt, iterations) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(passcode), 'PBKDF2', false, ['deriveBits']);
    return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  },

  getRecord() {
    try {
      const rec = JSON.parse(localStorage.getItem(this.STORAGE_KEY) || 'null');
      return rec && rec.salt && rec.hash && rec.iter ? rec : null;
    } catch (e) {
      return null;
    }
  },

  legacyRecord() {
    const m = (localStorage.getItem(this.LEGACY_KEY) || '').match(/^pbkdf2\$([0-9a-f]+)\$([0-9a-f]+)$/);
    return m ? { salt: m[1], hash: m[2] } : null;
  },

  hasPasscode() {
    return !!(this.getRecord() || this.legacyRecord());
  },

  async set(passcode) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await this.derive(passcode, salt, this.ITERATIONS);
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify({
      v: 1, alg: 'PBKDF2-SHA256', iter: this.ITERATIONS, salt: this.toB64(salt), hash: this.toB64(hash)
    }));
    localStorage.removeItem(this.LEGACY_KEY);
  },

  async verify(passcode) {
    const rec = this.getRecord();
    if (rec) {
      const actual = new Uint8Array(await this.derive(passcode, this.fromB64(rec.salt), rec.iter));
      const expected = this.fromB64(rec.hash);
      if (actual.length !== expected.length) return false;
      let diff = 0;
      for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
      return diff === 0;
    }
    const legacy = this.legacyRecord();
    if (!legacy) return false;
    const salt = new Uint8Array(legacy.salt.match(/../g).map(h => parseInt(h, 16)));
    const ok = this.toHex(await this.derive(passcode, salt, 150000)) === legacy.hash;
    if (ok) await this.set(passcode);
    return ok;
  }
};

// ================= JSON BACKUP / RESTORE =================
// Only user data keys are exported; passcode and Google credentials never leave the device.
const BackupManager = {
  KEYS: ['hrt_db', 'hrt_journal', 'hrt_finance', 'hrt_calendar', 'hrt_best_streak', 'hrt_lang', 'hrt_theme', 'hrt_rewards', 'hrt_sport', 'hrt_reading', 'hrt_tesbit', 'hrt_mosques', 'hrt_learn'],
  UNDO_KEY: 'hrt_restore_undo',

  build() {
    const data = {};
    this.KEYS.forEach(k => {
      const raw = localStorage.getItem(k);
      if (raw === null) return;
      try { data[k] = JSON.parse(raw); } catch (e) { data[k] = raw; }
    });
    return { app: 'horizon-tracker', format: 1, exportedAt: new Date().toISOString(), keys: this.KEYS, data };
  },

  toJSON() {
    return JSON.stringify(this.build(), null, 2);
  },

  fileName() {
    return `horizon-backup-${formatDateKey(new Date())}.json`;
  },

  download() {
    const blob = new Blob([this.toJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = this.fileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  // Returns { backup, summary } or throws Error with a translation key as message.
  parse(text) {
    let backup;
    try { backup = JSON.parse(text); } catch (e) { throw new Error('backup_invalid'); }
    const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
    if (!isObj(backup) || backup.app !== 'horizon-tracker' || !isObj(backup.data)) throw new Error('backup_invalid');
    const d = backup.data;
    if ('hrt_db' in d && !(isObj(d.hrt_db) && Object.values(d.hrt_db).every(isObj))) throw new Error('backup_invalid');
    if ('hrt_journal' in d && !isObj(d.hrt_journal)) throw new Error('backup_invalid');
    if ('hrt_finance' in d && !(isObj(d.hrt_finance) && isObj(d.hrt_finance.accounts) && Array.isArray(d.hrt_finance.transactions))) throw new Error('backup_invalid');
    if ('hrt_calendar' in d && !Array.isArray(d.hrt_calendar)) throw new Error('backup_invalid');
    return {
      backup,
      summary: {
        days: d.hrt_db ? Object.keys(d.hrt_db).length : 0,
        journal: d.hrt_journal ? Object.keys(d.hrt_journal).length : 0,
        transactions: d.hrt_finance ? d.hrt_finance.transactions.length : 0,
        events: d.hrt_calendar ? d.hrt_calendar.length : 0,
        exportedAt: backup.exportedAt || ''
      }
    };
  },

  write(data) {
    this.KEYS.forEach(k => {
      if (!(k in data)) return;
      const v = data[k];
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    });
  },

  restore(backup) {
    localStorage.setItem(this.UNDO_KEY, JSON.stringify(this.build()));
    this.write(backup.data);
  },

  hasUndo() {
    return localStorage.getItem(this.UNDO_KEY) !== null;
  },

  undo() {
    const prev = JSON.parse(localStorage.getItem(this.UNDO_KEY));
    // Only what that copy covered: one made by an older version says nothing about newer keys
    (prev.keys || []).forEach(k => { if (this.KEYS.includes(k) && !(k in prev.data)) localStorage.removeItem(k); });
    this.write(prev.data);
    localStorage.removeItem(this.UNDO_KEY);
  }
};

// Google OAuth client IDs are public by design; never put a client secret or refresh token in this file.
const GOOGLE_CLIENT_ID = "335043330325-2jmm3bel2c5pe6c5km2ndbqafd64dmrn.apps.googleusercontent.com";
const GOOGLE_CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.readonly";
// drive.appdata: a hidden per-app folder; the app cannot see any other Drive files.
const GOOGLE_DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
const GOOGLE_NATIVE_REDIRECT = 'https://firnastechnologies.com/rutin/';
// Hidden file (Drive app data) that carries the permanent sync connection to the user's other devices.
const BRIDGE_FILE_NAME = 'istikamet-bridge.json';

// ================= APPLICATION STATE =================
const STATE = {
  activeDate: new Date(), // Date object currently displayed in the checklist
  todayDate: new Date(),  // Real system date
  authenticated: false,
  selectedMonth: formatDateKey(new Date()).slice(0, 7), // "YYYY-MM", starts at the current month
  db: {}, // Loaded daily records
  journal: {}, // Loaded journal entries {"YYYY-MM-DD": {score, good, bad, content, tags}}, older ones {mood, content, tags}
  finance: {
    accounts: {},
    transactions: []
  },
  calendar: [], // Loaded calendar events [{id, title, startTime, endTime, desc}]
  language: 'en' // Default starting language
};

// Verse and hadith of the day come from daily.js (DAILY_VERSES, DAILY_HADITHS). The index advances
// by one every calendar day, so two consecutive days never show the same item.
function dailyItem(list, date) {
  if (!Array.isArray(list) || list.length === 0) return null;
  const dayNumber = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  return list[dayNumber % list.length];
}

// Countries start over from the first of the list on this day
const COUNTRIES_FROM = Date.UTC(2026, 11, 31);
function countryDay(date) {
  return Math.max(0, Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - COUNTRIES_FROM) / 86400000));
}

const ROUTINE_KEYS = [
  'fajr_sunnah', 'fajr_fard', 'fajr_tasbih',
  'morning_dhikr',
  'quran_devotion',
  'intellectual_growth',
  'tafsir_reading', 'daily_hifz', 'arabic_calligraphy', 'english_video',
  'physical_training',
  'nutritional_fuel', 'snack_morning', 'lunch', 'snack_afternoon', 'dinner',
  'horizon_sync',
  'duha_prayer',
  'dhuhr_sunnah1', 'dhuhr_fard', 'dhuhr_sunnah2', 'dhuhr_tasbih',
  'asr_sunnah', 'asr_fard', 'asr_tasbih',
  'evening_dhikr',
  'maghrib_fard', 'maghrib_sunnah', 'maghrib_tasbih',
  'isha_sunnah1', 'isha_fard', 'isha_sunnah2', 'isha_tasbih',
  'witr_prayer',
  'mind_log',
  'fin_flow'
];

// Routines added later count from the day they were added. Days before that (and days that never
// got these fields) keep the score they had, so streaks and perfect days stay as they were.
const KEY_SINCE = {
  fajr_tasbih: '2026-10-04', dhuhr_tasbih: '2026-10-04', asr_tasbih: '2026-10-04', maghrib_tasbih: '2026-10-04', isha_tasbih: '2026-10-04',
  tafsir_reading: '2026-10-09', daily_hifz: '2026-10-09', arabic_calligraphy: '2026-10-09', english_video: '2026-10-09',
  snack_morning: '2026-10-09', lunch: '2026-10-09', snack_afternoon: '2026-10-09', dinner: '2026-10-09'
};
const MEAL_KEYS = ['nutritional_fuel', 'snack_morning', 'lunch', 'snack_afternoon', 'dinner'];

// Features switched off in the interface. Their code stays: set one to true to bring it back.
const FEATURES = { journal: true, calendar: false };
document.documentElement.classList.toggle('no-journal', !FEATURES.journal);
document.documentElement.classList.toggle('no-calendar', !FEATURES.calendar);
// Routines no longer tracked from a date on. Earlier days keep their score (the routine still counts
// where the day has it). The journal is back, but writing it is not a routine: it never breaks the streak.
const RETIRED_KEYS = { mind_log: '2026-11-04' };

// Rows of the weekly / monthly summary. Labels come from sum_group_<id>.
const SUMMARY_GROUPS = [
  { id: 'fard', keys: ['fajr_fard', 'dhuhr_fard', 'asr_fard', 'maghrib_fard', 'isha_fard'] },
  { id: 'sunnah', keys: ['fajr_sunnah', 'dhuhr_sunnah1', 'dhuhr_sunnah2', 'asr_sunnah', 'maghrib_sunnah', 'isha_sunnah1', 'isha_sunnah2', 'duha_prayer', 'witr_prayer'] },
  { id: 'tasbih', keys: ['fajr_tasbih', 'dhuhr_tasbih', 'asr_tasbih', 'maghrib_tasbih', 'isha_tasbih'] },
  { id: 'dhikr', keys: ['morning_dhikr', 'quran_devotion', 'evening_dhikr'] },
  { id: 'meals', keys: MEAL_KEYS },
  { id: 'learning', keys: ['intellectual_growth', 'tafsir_reading', 'daily_hifz', 'arabic_calligraphy', 'english_video'] },
  { id: 'body', keys: ['physical_training', 'horizon_sync'] },
  { id: 'close', keys: ['mind_log', 'fin_flow'] }
];

// One-time-sign-in sync: a small Google Apps Script in the user's own account stores the sync file
// in their Drive and reads their calendar. It runs as the user, so after the single authorization
// when it is deployed, no device ever needs a Google sign-in again (browser tokens last only an
// hour). Requests carry a random key that only the user's devices know.
const BRIDGE_SCRIPT = `// İstikâmet sync bridge: runs in your own Google account.
// Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
const SYNC_KEY = '__KEY__';
const FILE_NAME = 'istikamet-sync.json';

function doGet(e) { return handle_((e && e.parameter) || {}); }

function doPost(e) {
  let req = {};
  try { req = JSON.parse(e.postData.contents); } catch (err) {}
  return handle_(req);
}

function handle_(req) {
  if (!req.key || req.key !== SYNC_KEY) return json_({ ok: false, error: 'key' });
  if (req.action === 'ping') return json_({ ok: true, email: Session.getEffectiveUser().getEmail() });
  if (req.action === 'get') return json_({ ok: true, data: read_() });
  if (req.action === 'put') { write_(req.data); return json_({ ok: true }); }
  if (req.action === 'events') return json_({ ok: true, events: events_(req.from, req.to) });
  return json_({ ok: false, error: 'action' });
}

function file_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('fileId');
  if (id) {
    try { const f = DriveApp.getFileById(id); if (!f.isTrashed()) return f; } catch (err) {}
  }
  const found = DriveApp.getFilesByName(FILE_NAME);
  if (found.hasNext()) { const f = found.next(); props.setProperty('fileId', f.getId()); return f; }
  return null;
}

function read_() {
  const f = file_();
  if (!f) return null;
  try { return JSON.parse(f.getBlob().getDataAsString()); } catch (err) { return null; }
}

function write_(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const text = JSON.stringify(data);
    const f = file_();
    if (f) f.setContent(text);
    else PropertiesService.getScriptProperties().setProperty('fileId', DriveApp.createFile(FILE_NAME, text, MimeType.PLAIN_TEXT).getId());
  } finally {
    lock.releaseLock();
  }
}

function events_(from, to) {
  return CalendarApp.getDefaultCalendar().getEvents(new Date(from), new Date(to)).map(function (ev) {
    return {
      id: ev.getId(), title: ev.getTitle(), desc: ev.getDescription() || '', allDay: ev.isAllDayEvent(),
      start: ev.getStartTime().toISOString(), end: ev.getEndTime().toISOString()
    };
  });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
`;

// Fard prayers have three states, one tap each: not marked → prayed with the congregation →
// also caught the opening takbir (iftitah) with the imam → not marked. The fard key stays a plain
// true/false (score, streaks and sync are unchanged); the takbir is kept in "<key>_tekbir".
function jamaatLevel(dayData, fardKey) {
  if (!dayData || dayData[fardKey] !== true) return 0;
  return dayData[`${fardKey}_tekbir`] === true ? 2 : 1;
}

// The routines that count for a given day record.
function trackedKeys(dayData) {
  return ROUTINE_KEYS.filter(k => (!KEY_SINCE[k] && !RETIRED_KEYS[k]) || (dayData && k in dayData));
}

const HABIT_DISPLAY_NAMES = {
  fajr_sunnah: "Fajr Sunnah",
  fajr_fard: "Fajr Fard",
  morning_dhikr: "Morning Dhikr",
  quran_devotion: "Quran Devotion",
  intellectual_growth: "Intellectual Reading",
  physical_training: "Workout & Sports",
  nutritional_fuel: "Healthy Breakfast",
  horizon_sync: "Horizon Planning",
  duha_prayer: "Duha Prayer",
  dhuhr_sunnah1: "Dhuhr Pre-Sunnah",
  dhuhr_fard: "Dhuhr Fard",
  dhuhr_sunnah2: "Dhuhr Post-Sunnah",
  asr_sunnah: "Asr Sunnah",
  asr_fard: "Asr Fard",
  evening_dhikr: "Evening Dhikr",
  maghrib_fard: "Maghrib Fard",
  maghrib_sunnah: "Maghrib Sunnah",
  isha_sunnah1: "Isha Pre-Sunnah",
  isha_fard: "Isha Fard",
  isha_sunnah2: "Isha Post-Sunnah",
  witr_prayer: "Witr Prayer",
  fajr_tasbih: "Fajr Tasbihat",
  dhuhr_tasbih: "Dhuhr Tasbihat",
  asr_tasbih: "Asr Tasbihat",
  maghrib_tasbih: "Maghrib Tasbihat",
  isha_tasbih: "Isha Tasbihat",
  tafsir_reading: "Tafsir Reading",
  daily_hifz: "Daily Memorization",
  arabic_calligraphy: "Arabic Calligraphy",
  english_video: "English Video",
  snack_morning: "Morning Snack",
  lunch: "Lunch",
  snack_afternoon: "Afternoon Snack",
  dinner: "Dinner",
  mind_log: "Mind Log (Journal)",
  fin_flow: "FinFlow (Expense)"
};

// Line icons from the page's SVG sprite (index.html)
const HABIT_ICONS = {
  fajr_sunnah: "i-h-mosque", fajr_fard: "i-h-mosque", morning_dhikr: "i-h-sunrise", quran_devotion: "i-h-quran",
  intellectual_growth: "i-h-book", physical_training: "i-cat-sport", nutritional_fuel: "i-cat-cafe", horizon_sync: "i-h-target",
  duha_prayer: "i-h-sunrise", dhuhr_sunnah1: "i-h-mosque", dhuhr_fard: "i-h-mosque", dhuhr_sunnah2: "i-h-mosque",
  asr_sunnah: "i-h-mosque", asr_fard: "i-h-mosque", evening_dhikr: "i-h-moon", maghrib_fard: "i-h-mosque",
  maghrib_sunnah: "i-h-mosque", isha_sunnah1: "i-h-mosque", isha_fard: "i-h-mosque", isha_sunnah2: "i-h-mosque",
  witr_prayer: "i-h-mosque", mind_log: "i-journal", fin_flow: "i-wallet",
  fajr_tasbih: "i-tasbih", dhuhr_tasbih: "i-tasbih", asr_tasbih: "i-tasbih", maghrib_tasbih: "i-tasbih", isha_tasbih: "i-tasbih",
  tafsir_reading: "i-h-tafsir", daily_hifz: "i-h-hifz", arabic_calligraphy: "i-h-pen", english_video: "i-h-play",
  snack_morning: "i-snack", lunch: "i-cat-food", snack_afternoon: "i-snack", dinner: "i-cat-food"
};
