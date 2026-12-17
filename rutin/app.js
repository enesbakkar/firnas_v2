// Google sign-in from the Android app comes back to this page (the address registered with Google).
// Its state starts with "app-": oauth.html hands the answer over to the app.
if (location.hash.includes('state=app-')) location.replace(`oauth.html${location.hash}`);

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
  KEYS: ['hrt_db', 'hrt_journal', 'hrt_finance', 'hrt_calendar', 'hrt_best_streak', 'hrt_lang', 'hrt_theme', 'hrt_rewards', 'hrt_sport'],
  UNDO_KEY: 'hrt_restore_undo',

  build() {
    const data = {};
    this.KEYS.forEach(k => {
      const raw = localStorage.getItem(k);
      if (raw === null) return;
      try { data[k] = JSON.parse(raw); } catch (e) { data[k] = raw; }
    });
    return { app: 'horizon-tracker', format: 1, exportedAt: new Date().toISOString(), data };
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
    this.KEYS.forEach(k => { if (!(k in prev.data)) localStorage.removeItem(k); });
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
  journal: {}, // Loaded journal entries {"YYYY-MM-DD": {mood, content, tags}}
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
const FEATURES = { journal: false, calendar: false };
document.documentElement.classList.toggle('no-journal', !FEATURES.journal);
document.documentElement.classList.toggle('no-calendar', !FEATURES.calendar);
// Routines no longer tracked from a date on: the Mind Log goes with the journal. Earlier days keep
// their score (the routine still counts where the day has it).
const RETIRED_KEYS = FEATURES.journal ? {} : { mind_log: '2026-11-04' };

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

const TRANSLATIONS = {
  en: {
    nav_journal: "Mind Log",
    nav_finance: "FinFlow+",
    nav_calendar: "Agenda",
    nav_settings: "Settings",
    nav_lock: "Lock",
    auth_label: "Access Passcode",
    auth_unlock: "Unlock",
    auth_footer: "© 2026 Firnas Technologies",
    brief_yesterday_score: "Yesterday's score",
    brief_yesterday_spend: "Spent yesterday",
    brief_today_events: "Events today",
    journal_title: "Mind Log",
    journal_history: "History",
    journal_new: "New",
    journal_date: "Date",
    journal_mood: "Mood",
    mood_awesome: "Awesome",
    mood_good: "Good",
    mood_neutral: "Neutral",
    mood_tired: "Tired",
    mood_bad: "Bad",
    journal_summary: "Notes",
    journal_placeholder: "What did you achieve today? What challenges did you face? Any thoughts occupying your mind?...",
    journal_tags: "Tags (comma separated)",
    journal_save: "Save",
    journal_delete: "Delete",
    journal_empty: "No entries yet. Write your first log.",
    finance_total_balance: "Total assets",
    finance_monthly_income: "Income",
    finance_monthly_expense: "Expenses",
    finance_new_tx: "Add transaction",
    finance_tx_income: "Income",
    finance_tx_expense: "Expense",
    finance_account: "Account",
    finance_category: "Category",
    finance_save: "Save",
    finance_category_title: "By category",
    finance_empty: "No transactions this month.",
    calendar_title: "Agenda",
    calendar_add_title: "New event",
    calendar_event_title: "Event Title",
    calendar_start_time: "Start Time",
    calendar_end_time: "End Time",
    calendar_notes: "Notes / Location",
    calendar_add_btn: "Add event",
    settings_title: "Settings",
    settings_subtitle: "Language, passcode and backups",
    language_label: "Language",
    

    focus_current_streak: "Current Streak",
    focus_personal_best: "Personal Best",
    focus_today: "Today",
    grid_title: "Monthly log",
    grid_subtitle: "Select a day to open its checklist.",
    grid_col_date: "Date",
    grid_col_score: "Score",
    weekday_mon: "Mon",
    weekday_tue: "Tue",
    weekday_wed: "Wed",
    weekday_thu: "Thu",
    weekday_fri: "Fri",
    weekday_sat: "Sat",
    weekday_sun: "Sun",
    analytics_title: "Progress",
    analytics_subtitle: "Monthly scores, trends and habit consistency.",
    analytics_kpi_avg: "Average daily score",
    analytics_kpi_perfect: "Perfect days",
    analytics_kpi_top: "Most consistent",
    analytics_kpi_focus: "Needs attention",
    analytics_chart_title: "Daily score",
    analytics_chart_legend: "Score for each day of the month so far",
    analytics_ranks_title: "Habit consistency",
    analytics_ranks_legend: "How often each routine was completed this month",
    analytics_heatmap_title: "Last 365 days",
    analytics_heatmap_legend: "Select a day to open its checklist.",
    analytics_heatmap_less: "Less",
    analytics_heatmap_more: "More",
    journal_tags_placeholder: "e.g. work, gym, devotion, family",
    journal_no_tags: "No tags",
    finance_desc_placeholder: "Optional",
    calendar_timeline_title: "Schedule",
    calendar_event_placeholder: "Meeting, class, workout...",
    calendar_notes_placeholder: "Enter description or location...",
    habit_fajr_sunnah_title: "Fajr 2 Rakah Sunnah",
    habit_fajr_fard_title: "Fajr 2 Rakah Fard",
    habit_morning_dhikr_title: "Morning Dhikr",
    habit_morning_dhikr_desc: "Morning Remembrance",
    habit_quran_devotion_title: "Quran reading",
    habit_quran_devotion_desc: "Daily wird / recitation",
    habit_intellectual_growth_title: "Intellectual Growth",
    habit_intellectual_growth_desc: "Book Reading",
    habit_physical_training_title: "Physical Training",
    habit_physical_training_desc: "Workout / Sport",
    habit_nutritional_fuel_title: "Breakfast",
    habit_horizon_sync_title: "Horizon Sync",
    habit_horizon_sync_desc: "Daily planning",
    habit_duha_prayer_title: "Duha Prayer",
    habit_evening_dhikr_title: "Evening Dhikr",
    habit_evening_dhikr_desc: "Evening Remembrance",
    habit_maghrib_fard_title: "Maghrib 3 Rakah Fard",
    habit_maghrib_sunnah_title: "Maghrib 2 Rakah Sunnah",
    habit_isha_sunnah1_title: "Isha 4 Rakah Sunnah",
    habit_isha_fard_title: "Isha 4 Rakah Fard",
    habit_isha_sunnah2_title: "Isha 2 Rakah Sunnah",
    habit_witr_prayer_title: "Witr 3 Rakah Prayer",
    habit_dhuhr_sunnah1_title: "Dhuhr 4 Rakah Sunnah",
    habit_dhuhr_fard_title: "Dhuhr 4 Rakah Fard",
    habit_dhuhr_sunnah2_title: "Dhuhr 2 Rakah Sunnah",
    habit_asr_sunnah_title: "Asr 4 Rakah Sunnah",
    habit_asr_fard_title: "Asr 4 Rakah Fard",
    habit_mind_log_title: "Mind Log",
    habit_mind_log_desc: "Daily Journaling Complete",
    habit_fin_flow_title: "FinFlow",
    habit_fin_flow_desc: "Daily Expenses Logged",
    alert_same_accounts: "Source and target accounts cannot be the same!",
    cat_food: "Groceries",
    cat_transport: "Transport",
    cat_tech: "Technology",
    cat_bills: "Bills & subscriptions",
    cat_invest: "Savings & investment",
    cat_edu: "Education",
    cat_income: "Income",
    cat_other: "Other",
    acc_cash: "Cash Wallet",
    acc_bank: "Bank Account",
    acc_credit: "Credit Card",
    acc_business: "Business Card",
    inspire_perfect: "Perfect day. Everything is done.",
    inspire_almost: "Almost there, only a few left.",
    inspire_solid: "Solid progress. Keep going.",
    inspire_small: "Good start. Small steps build momentum.",
    inspire_welcome: "Start the day with your first routine.",
    kpi_top_none: "None yet",
    kpi_focus_none: "None yet",
    fin_subtab_daily: "Daily",
    fin_subtab_calendar: "Calendar",
    fin_subtab_summary: "Summary",
    fin_subtab_accounts: "Accounts",
    fin_net_balance: "Net",
    fin_add_income: "Income",
    fin_add_expense: "Expense",
    fin_add_transfer: "Transfer",
    fin_select_category: "Please select a category.",
    fin_amount_label: "Amount",
    fin_date_label: "Date",
    fin_desc_label: "Note",
    fin_source_account: "From Account",
    fin_target_account: "To Account",
    fin_delete_tx_confirm: "Are you sure you want to delete this transaction?",
    fin_add_account: "Add Account",
    fin_edit_account: "Edit",
    fin_delete_account: "Delete Account",
    fin_account_name: "Account Name",
    fin_initial_balance: "Balance",
    fin_confirm_delete_account: "Are you sure you want to delete this account? This action cannot be undone.",
    auth_error: "Incorrect passcode. Please try again.",
    settings_security_title: "Passcode",
    passcode_current: "Current passcode",
    passcode_new: "New passcode",
    passcode_confirm: "Repeat passcode",
    passcode_change_btn: "Change passcode",
    passcode_changed: "Passcode updated.",
    passcode_wrong_current: "Current passcode is incorrect.",
    passcode_mismatch: "The new passcodes do not match.",
    passcode_too_short: "Use at least 4 characters.",
    backup_title: "Backup & restore",
    backup_desc: "Save all routines, journal, finance and calendar data as a JSON file. Passcode and sync credentials are not included.",
    backup_download: "Download backup",
    backup_copy: "Copy to clipboard",
    backup_restore_file: "Restore from file…",
    backup_paste_toggle: "Or paste backup JSON",
    backup_restore_btn: "Restore",
    backup_undo: "Undo last restore",
    backup_downloaded: "Backup file created.",
    backup_copied: "Backup copied to clipboard.",
    backup_copy_failed: "Could not access the clipboard.",
    backup_invalid: "This is not a valid İstikâmet backup.",
    backup_confirm: "Replace current data with this backup?\n\nDays: {days}\nJournal entries: {journal}\nTransactions: {transactions}\nEvents: {events}\n\nYour current data is kept so you can undo.",
    backup_undo_confirm: "Return to the data you had before the last restore?",
    nav_progress: "Progress",
    nav_journal_short: "Journal",
    nav_finance_short: "Finance",
    auth_toggle: "Show or hide passcode",
    day_prev: "Previous day",
    day_next: "Next day",
    month_prev: "Previous month",
    month_next: "Next month",
    month_select_label: "Select month",
    day_count: "{done} of {total} done",
    section_prayers: "Prayers",
    section_dhikr: "Dhikr",
    section_quran: "The Holy Quran",
    section_close: "Goals & money",
    prayer_fajr: "Fajr",
    prayer_duha: "Duha",
    prayer_dhuhr: "Dhuhr",
    prayer_asr: "Asr",
    prayer_maghrib: "Maghrib",
    prayer_isha: "Isha",
    prayer_witr: "Witr",
    abbr_sunnah: "S",
    abbr_fard: "F",
    abbr_wajib: "W",
    abbr_nafl: "N",
    chip_legend: "S: Sunnah · F: Fard · W: Wajib · N: Nafl. Numbers are rak'ahs.",
    tag_auto: "auto",
    status_done: "done",
    status_left: "{n} left",
    grid_col_dhikr: "Dhikr",
    grid_col_quran: "Quran",
    grid_col_read: "Learning",
    grid_col_sport: "Sport",
    grid_col_fuel: "Meals",
    grid_col_plan: "Plan",
    grid_col_journal: "Journal",
    grid_col_expense: "Expense",
    journal_delete_confirm: "Delete this journal entry? This cannot be undone.",
    cat_cafe: "Café",
    cat_shopping: "Shopping",
    cat_housing: "Housing",
    cat_health: "Health",
    cat_entertainment: "Leisure",
    cat_salary: "Salary",
    cat_freelance: "Side income",
    cat_gift: "Gift",
    calendar_empty: "Nothing planned for this day.",
    calendar_untitled: "Untitled event",
    settings_appearance: "Appearance",
    theme_label: "Theme",
    theme_light: "Light",
    theme_night: "Night",
    cancel: "Cancel",
    sync_title: "Sync across devices",
    sync_desc: "Routines, Mind Log, finance and agenda sync automatically between your devices through one file in your own Google account.",
    sync_connect: "Sign in with Google",
    sync_now: "Sync now",
    sync_disconnect: "Disconnect",
    sync_disconnect_confirm: "Stop syncing this device? Data on this device stays.",
    sync_state_waiting: "Connected, waiting for first sync",
    sync_error_auth: "Google sign-in was cancelled or failed",
    sync_error_scope: "Drive permission was not granted. Connect again and allow Google Drive.",
    sync_error_gis: "Google sign-in could not load. Check your connection and reload.",
    auth_setup_label: "Create a passcode",
    auth_setup_btn: "Save and unlock",
    auth_setup_hint: "No passcode is stored on this device yet. Choose one (at least 4 characters); it stays on this device only.",
    sync_state_off: "Not connected",
    sync_state_syncing: "Syncing…",
    sync_state_ok: "Synced · {time}",
    sync_state_error: "Sync failed: {error}. It will retry on the next change.",
    sync_state_renew: "Google session expired. Tap here to renew.",
    section_week: "This week",
    week_avg: "avg {n}%",
    today_agenda_title: "Agenda",
    today_agenda_open: "Open",
    sync_short_ok: "Synced",
    section_summary: "Summary",
    section_verse: "Verse of the day",
    section_hadith: "Hadith of the day",
    hadith_show_arabic: "Arabic text",
    hadith_source: "Al-Nawawi's Forty Hadith, no. {no} · {source}",
    nav_overview: "Home",
    nav_routines: "Routines",
    section_day: "Day",
    ov_go_routines: "Mark today's routines",
    section_month: "This month",
    section_last_journal: "Latest journal",
    see_all: "See all",
    ov_open_journal: "Write",
    brand_name: "Istiqamah",
    brand_tagline: "So remain on a right course as you have been commanded.",
    brand_tagline_src: "Surah Hud, 11:112",
    fin_nospend_ask: "No spending today?",
    fin_nospend_btn: "I didn't spend today",
    fin_nospend_done: "No spending today",
    fin_nospend_undo: "Undo",
    fin_nospend_yesterday: "Mark yesterday too",
    fin_nospend_count: "{n} no-spend days this month",
    fin_nospend_month: "No-spend days",
    fin_nospend_day: "No spending",
    fin_bank_label: "Bank",
    fin_currency_label: "Currency",
    fin_target_amount: "Amount received",
    bank_cash: "Cash",
    bank_other: "Other bank",
    cur_TRY: "Turkish lira",
    cur_USD: "US dollar",
    cur_SAR: "Saudi riyal",
    cur_SYP: "Syrian pound",
    fin_accounts_one: "1 account",
    fin_accounts_many: "{n} accounts",
    habit_fajr_tasbih_title: "Fajr tasbihat",
    habit_dhuhr_tasbih_title: "Dhuhr tasbihat",
    habit_asr_tasbih_title: "Asr tasbihat",
    habit_maghrib_tasbih_title: "Maghrib tasbihat",
    habit_isha_tasbih_title: "Isha tasbihat",
    chip_legend_tasbih: "Tasbihat after the prayer",
    section_market: "Markets",
    market_usd_try: "Dollar / TL",
    market_usd_syp: "Dollar / Syrian pound",
    market_gold_try: "Gram gold (TL)",
    market_gold_usd: "Gram gold ($)",
    market_note: "Dollar and gold: live, change over 24 hours. Syrian pound: official rate, updated daily.",
    market_official: "official · daily",
    market_live: "Live",
    market_last: "Last update {time}",
    market_loading: "Loading…",
    fard_state_none: "not marked",
    fard_state_jamaat: "with the congregation",
    goal_title: "40-day takbir goal",
    read_today: "Read today",
    read_hifz: "Memorized today",
    read_of_quran: "/ {n} pages",
    read_of_hifz: "/ {n}",
    read_of_book: "/ {n} pages",
    read_khatm: "Khatm: {p} / {t} pages",
    read_khatm_unset: "Khatm: set the page you are on",
    read_eta: "done in ~{d} days at this pace",
    read_khatms: "{n} khatm finished",
    read_edit: "Edit",
    read_page_now: "Page you are on now (0–604)",
    read_target_quran: "Pages a day",
    read_target_hifz: "Memorization a day",
    read_save: "Save",
    read_cancel: "Cancel",
    read_book_add: "Add the book you are reading",
    read_book_title: "Book title",
    read_book_total: "Total pages",
    read_book_page: "Page you are on now",
    read_target_book: "Pages a day",
    read_book_pages: "{p} / {t} pages",
    read_shelf: "Finished this year: {n} · {list}",
    remaining_title: "Still to do",
    remaining_done: "Everything is done today, mashallah",
    goal_cal_label: "40 squares, one per day: a day with all five prayers on the opening takbir fills the next one; a day short of five starts over",
    goal_weak: "Missed most: {p} · {n} of {d} days",
    goal_of: "/ {t} days",
    goal_best: "Best {n}",
    goal_today: "Today {n}/5 with the opening takbir",
    goal_today_done: "Today complete, the streak goes on",
    goal_reached: "40 days reached, mashallah!",
    ov_today_routine: "Today's routine",
    fard_state_tekbir: "with the congregation, caught the opening takbir",
    chip_legend_jamaat: "Fard, 1 tap: with the congregation",
    chip_legend_tekbir: "2 taps: caught the opening takbir",
    section_meals: "Meals",
    section_learning: "Growth",
    section_body: "Sport & plan",
    meal_breakfast: "Breakfast",
    meal_snack: "Snack",
    meal_lunch: "Lunch",
    meal_dinner: "Dinner",
    meal_hint: "Five meals a day for steady weight gain: tap each one when you eat it.",
    habit_snack_morning_title: "Morning snack",
    habit_lunch_title: "Lunch",
    habit_snack_afternoon_title: "Afternoon snack",
    habit_dinner_title: "Dinner",
    habit_tafsir_reading_title: "Tafsir",
    habit_tafsir_reading_desc: "A page of tafsir every day",
    habit_daily_hifz_title: "Memorization",
    habit_daily_hifz_desc: "A verse, hadith or dua",
    habit_arabic_calligraphy_title: "Writing (calligraphy)",
    habit_arabic_calligraphy_desc: "Writing practice (meshq)",
    habit_english_video_title: "English video",
    habit_english_video_desc: "Listening practice",
    section_rewards: "Rewards",
    rewards_sub: "Halal rewards that help you grow. Tap the pencil to change any of them.",
    reward_cond_perfect: "{n} perfect day(s) (100%)",
    reward_cond_strong: "{n} days in a row at 80%+",
    reward_cond_meals: "{n} days in a row with all 5 meals",
    reward_claim: "I got it",
    reward_claimed: "Taken {date}",
    reward_edit: "Edit reward",
    reward_earned_title: "You earned a reward",
    reward_go: "See rewards",
    reward_r1: "Your favourite dessert or a big fruit plate",
    reward_r2: "A new calligraphy pen (qalam) or ink",
    reward_r3: "A hearty meal at a restaurant you love",
    reward_r4: "A new book: tafsir, sira or English",
    reward_r5: "A day out: a historic mosque or museum",
    reward_r6: "Sports gear: new shoes or training equipment",
    reward_r7: "A quality calligraphy set or lessons with a teacher",
    reward_r8: "A contribution to your Umrah fund and a dinner for friends",
    bridge_desc: "A small script in your own Google account keeps your devices in sync. You authorize it once; after that the app never asks you to sign in to Google.",
    bridge_step1: "Copy the setup code.",
    bridge_copy_script: "Copy code",
    bridge_step2: "Open a new project at script.google.com, replace everything in it with the code and save.",
    bridge_open: "Open script.google.com",
    bridge_step3: "Deploy → New deployment → type: Web app. Execute as: Me, Who has access: Anyone. Press Deploy and allow access (only this once).",
    bridge_step4: "Paste the Web app address it gives you below. On your other devices, paste the connection code instead.",
    bridge_input_ph: "istikamet:… or …/exec address",
    bridge_input_label: "Web app address or connection code",
    bridge_connect: "Connect",
    bridge_done_title: "Connected for good",
    bridge_done_desc: "Your other devices connect by themselves: just tap Sign in with Google there once.",
    bridge_copy_code: "Copy connection code",
    bridge_copied: "Copied.",
    bridge_copy_manual: "Copying is not allowed here: select the text below and copy it.",
    bridge_checking: "Checking the connection…",
    bridge_connected: "Connected: {email}. Syncing now.",
    sync_error_bridge: "The sync script did not answer correctly. Check that it is deployed as a Web app.",
    sync_error_bridge_key: "The key does not match. Copy the code again, deploy it as a new version, or paste a fresh connection code.",
    sync_error_bridge_access: "The script is not open to the app. In the deployment, set Who has access: Anyone.",
    sync_error_bridge_input: "Paste the Web app address (…/exec) or a connection code that starts with istikamet:",
    sync_error_offline: "No connection. Changes are saved here and will sync later.",
    cat_meal: "Meals out",
    cat_grocery: "Groceries",
    cat_dorm: "Dorm",
    cat_school: "University (İAÜ)",
    cat_care: "Personal care",
    cat_sport: "Sport",
    cat_books: "Books & courses",
    cat_clothes: "Clothes",
    cat_gift_out: "Gifts & weddings",
    cat_charity: "Charity (sadaqah)",
    cat_allowance: "Allowance (family)",
    cat_scholarship: "Scholarship",
    cat_exchange: "Currency exchange",
    fin_items_label: "Items (optional)",
    fin_items_add: "Add item",
    fin_item_name_ph: "e.g. Water",
    fin_items_total_as_amount: "Total {total}: used as the amount",
    fin_items_left: "{total} itemized · {left} left",
    fin_items_over_short: "Items {total} exceed {amount}",
    fin_items_over: "The items add up to more than the amount. Fix an item or the amount.",
    fin_edit_tx: "Edit transaction",
    bridge_paste_label: "Paste the connection code (or the Web app address):",
    bridge_help: "First time? How to set it up (on a computer)",
    read_more: "Read more",
    read_less: "Show less",
    rewards_show_all: "Show all {n} rewards",
    rewards_show_less: "Show less",
    calendar_pick_day: "Pick a day",
    sum_week: "Weekly",
    sum_month: "Monthly",
    sum_prev: "Previous period",
    sum_next: "Next period",
    sum_routines: "Routines",
    sum_tap_hint: "Tap a row for details",
    sum_vs_week: "{n} points vs last week",
    sum_vs_month: "{n} points vs last month",
    sum_perfect: "Perfect days",
    sum_strong: "Days at 80%+",
    sum_full_meals: "Days with 5 meals",
    sum_best: "Best: {day} ({n}%)",
    sum_worst: "Lowest: {day} ({n}%)",
    sum_tekbir: "takbir {n}",
    sum_group_fard: "Fard prayers",
    sum_group_sunnah: "Sunnah, Duha and Witr",
    sum_group_tasbih: "Tasbihat",
    sum_group_dhikr: "Dhikr & Quran",
    sum_group_meals: "Meals",
    sum_group_learning: "Learning",
    sum_group_body: "Sport & plan",
    sum_group_close: "Day close",
    bridge_advanced: "Advanced: connect with a code",
    welcome_text: "Your routines, journal and finances sync across your devices with your Google account.",
    welcome_google: "Sign in with Google",
    welcome_skip: "Start without Google",
    settings_security_title_optional: "Passcode (optional)",
    passcode_set_btn: "Set passcode",
    passcode_set_done: "Passcode set. The app will ask for it when opened.",
    passcode_optional_hint: "Optional: with a passcode the app asks for it when opened.",
    nav_summary: "Summary",
    summary_subtitle: "Your weeks and months at a glance.",
    sum_avg_short: "average",
    sum_daily_title: "Daily score",
    sum_prev_week: "last week",
    sum_prev_month: "last month",
    sum_tap_ring: "Tap a ring for details",
    section_country: "Country of the day",
    country_read_more: "Read on Wikipedia",
    country_flag_alt: "Flag of {name}",
    country_capital: "Capital",
    country_population: "Population",
    country_area: "Area",
    country_density: "Density",
    country_continent: "Continent",
    country_languages: "Official languages",
    country_currency: "Currency",
    country_coast: "Coastline",
    country_coast_yes: "Yes",
    country_coast_no: "No (landlocked)",
    country_bigger: "{n} times the size of Türkiye",
    country_smaller: "{n} times smaller than Türkiye",
    country_same: "About the size of Türkiye",
    country_fraction: "{n} times the size of Türkiye",
    nav_modules: "Modules",
    modules_subtitle: "Pick a module to open.",
    mod_summary_desc: "Your weekly and monthly report",
    mod_rewards: "Rewards",
    mod_rewards_desc: "Halal rewards you earn with steady days",
    mod_rewards_earned: "{n} of {t} earned",
    mod_rewards_ready: "{n} waiting for you",
    mod_sport: "Sport",
    mod_sport_desc: "Your training plan, weights and body weight",
    sport_peek_today: "Today: {t} · {n}/{m} done",
    sport_peek_rest: "Rest day · next: {d}, {t}",
    sport_rest_day: "Rest day today",
    sport_rest_of: "{d} is a rest day",
    sport_next: "Next workout: {d} · {t}",
    sport_add_day: "Add a workout on this day",
    sport_week: "Training week",
    sport_edit: "Edit plan",
    sport_done_edit: "Done",
    sport_today: "today",
    sport_moves: "exercises",
    sport_min: "min",
    sport_done_word: "done",
    sport_all_done: "Today's workout is done. Well done!",
    sport_view_only: "Sets and weights are logged on the day itself.",
    sport_warmup: "Warm-up",
    sport_set_n: "Set {n}",
    sport_rest_s: "{n} s rest",
    sport_weight_aria: "Weight for {name}, kg",
    sport_last: "Last time: {kg} kg",
    sport_find_images: "Find pictures",
    sport_add_photo: "Add photo",
    sport_change_photo: "Change photo",
    sport_photo_full: "The photo couldn't be saved; storage is full.",
    sport_suggested: "suggestion",
    sport_checklist: "Discipline flow",
    sport_check_hint_today: "Training day: tick the morning steps as you go.",
    sport_check_hint_eve: "Training tomorrow: get the evening steps done tonight.",
    sport_check_hint: "The evening before and the morning of each workout.",
    sport_evening: "Evening before",
    sport_morning: "Training morning",
    sport_add_item: "Add a step",
    sport_delete: "Delete",
    sport_up: "Move up",
    sport_down: "Move down",
    sport_body: "Body weight",
    sport_body_none: "Weigh yourself once a week at the same time and note it here.",
    sport_body_start: "Start",
    sport_body_now: "Now",
    sport_body_change: "Change",
    sport_body_ph: "Today's weight (kg)",
    sport_body_save: "Save",
    sport_tips: "My suggestions",
    sport_tips_note: "General guidance for a healthy adult, not medical advice. Stop any exercise that hurts a joint.",
    sport_tip_1: "To gain weight at 63 kg, eat about 300–500 kcal more than you burn each day and aim for 0.25–0.5 kg a week. Weigh in once a week at the same time.",
    sport_tip_2: "Protein: about 1.6–2 g per kg of body weight, around 100–125 g a day for you (eggs, milk/yoghurt, cheese, chicken, lentils), spread over 3–4 meals.",
    sport_tip_3: "Progressive load: once you finish 3 × 12 with clean form, go up one step (2.5–5 kg) next time. If reps drop to 8–10, build back up to 12.",
    sport_tip_4: "Rest 90 s on big machines (leg press, chest press, pulldown, row, shoulder press) and 60 s on small ones; 60 s on the big ones lowers the weight you can move.",
    sport_tip_5: "Arms only worked indirectly, so I added 2 sets each of biceps curl and triceps pushdown on Tuesday, and calf raises on Thursday. They're marked as suggestions; delete them if you like.",
    sport_tip_6: "Do one light warm-up set on the first machine before the working sets.",
    sport_tip_7: "Sleep 7–9 hours: muscle is built while you recover, not during the session.",
    sport_tip_8: "Every 6–8 weeks, review the weights and swap a machine or two so progress keeps coming.",
    sport_day_title: "Workout name",
    sport_day_note: "Note",
    sport_move_day: "Day",
    sport_warm_detail: "Warm-up details",
    sport_f_name: "Machine / exercise",
    sport_f_tr: "Description",
    sport_f_target: "Target muscles",
    sport_f_sets: "Sets",
    sport_f_reps: "Reps",
    sport_f_rest: "Rest (s)",
    sport_add_ex: "Add exercise",
    sport_del_day: "Delete this workout day",
    sport_del_day_confirm: "Delete this workout day?",
    sport_new_ex: "New exercise",
    sport_new_day: "New workout",
    sport_reset: "Reset to the default plan",
    sport_reset_confirm: "Reset the plan to the default? Your logs and weights stay.",
    sport_timer: "Rest",
    sport_timer_done: "Rest over: next set!",
    rem_title: "Notifications",
    rem_web_note: "Reminders arrive in the Android app. You can set them up here; they start once the app is open on your phone.",
    rem_daily: "Daily check-in reminder",
    rem_daily_time: "Time",
    rem_prayers: "Prayer reminders",
    rem_prayers_desc: "From the Diyanet prayer times of your district: Fajr after imsak, the others after the adhan. The notification asks whether you prayed at the mosque.",
    rem_city: "Province",
    rem_district: "District",
    rem_fajr_after: "Fajr: minutes after imsak",
    rem_other_after: "Dhuhr, asr, isha: minutes after the adhan",
    rem_maghrib_after: "Maghrib: minutes after the adhan",
    rem_test: "Send a test notification",
    rem_exact_btn: "Allow on-time alarms",
    rem_daily_title: "How was your day?",
    rem_daily_body: "Fill in today: mark your routines before you sleep.",
    rem_prayer_title: "{p} prayer",
    rem_prayer_body: "Did you pray {p} at the mosque? Mark it so you don't forget.",
    rem_action_yes: "Yes, at the mosque",
    rem_prayer_q: "Mark what you prayed at {p}",
    rem_prayer_cat: "Prayer",
    rem_adhan_at: "Adhan {t}",
    rem_action_open: "Open",
    rem_pick_city: "Choose a province",
    rem_pick_district: "Choose a district",
    rem_offline: "Prayer times couldn't be loaded; check your connection.",
    rem_need_place: "Choose your province and district to get prayer reminders.",
    rem_col_prayer: "Prayer",
    rem_col_time: "Time",
    rem_col_alert: "Reminder",
    rem_imsak: "imsak",
    rem_source: "Diyanet prayer times for {place}, today.",
    rem_no_permission: "Notifications are off for the app. Allow them in the phone's settings.",
    rem_scheduled: "{n} reminders set for the coming week.",
    rem_scheduled_split: "Set for the coming week: {p} prayer reminders, {z} dhikr reminders, {d} daily check-ins.",
    rem_dhikr: "Dhikr reminders through the day",
    rem_dhikr_desc: "At random moments: some days only a few, some days more, never on a fixed beat.",
    rem_dhikr_from: "From",
    rem_dhikr_to: "Until",
    rem_dhikr_cats: "Which dhikr",
    rem_dhikr_today: "Today: {n} reminders, {left} still to come.",
    rem_dhikr_count: "{n}×",
    rem_overlay_off: "To have a dhikr pop up in the middle of the screen while you're in another app (WhatsApp and so on), allow \"Display over other apps\".",
    rem_overlay_on: "Pops up over other apps: on.",
    rem_overlay_btn: "Allow",
    rem_dhikr_test_pop: "In 5 seconds a dhikr pops up. Switch to another app to see it over it.",
    rem_dhikr_of: "of {n}",
    rem_dhikr_tap: "Tap with each one",
    rem_dhikr_done: "Done, may Allah accept it",
    rem_dhikr_later: "Later",
    rem_dhikr_test: "Try a dhikr reminder",
    rem_dhikr_test_sent: "A dhikr reminder pops up in 5 seconds. Lock the screen or switch apps to see it.",
    rem_dhikr_popup_note: "If it doesn't pop up over the screen: Android Settings → Apps → İstikâmet → Notifications → Dhikr reminders → turn on \"Pop on screen\".",
    rem_cat_salavat: "Salawat",
    rem_cat_tevhid: "Tawhid",
    rem_cat_tesbih: "Tasbih",
    rem_cat_istigfar: "Istighfar",
    rem_cat_tawakkul: "Hawqala & trust",
    rem_cat_dua: "Duas",
    rem_banner_title: "Prayer reminders are not set",
    rem_banner_go: "Set up",
    rem_next: "Next: {t}.",
    rem_not_exact: "On-time alarms are off, so reminders may come a few minutes late.",
    rem_error: "Reminders couldn't be set.",
    rem_web_only: "Test notifications work in the Android app.",
    rem_test_sent: "A test notification arrives in 5 seconds.",
    mod_countries_desc: "A country a day: map, leaders, religion, economy",
    mod_summary: "Summary",
    mod_countries: "Countries",
    mod_atlas: "Islamic Atlas",
    mod_atlas_desc: "Lands of the Muslim states, 632–1914, on an interactive map",
    mod_atlas_chip: "24 snapshots",
    atlas_offline: "The atlas needs an internet connection.",
    country_today: "Today's country",
    country_daily_hint: "A new country every day",
    country_prev: "Previous day",
    country_next: "Next day",
    country_map_title: "Map of {name}",
    country_open_gmaps: "Open in Google Maps",
    country_basics: "At a glance",
    country_people: "People",
    country_median_age: "Median age",
    country_life_exp: "Life expectancy",
    country_marriage_m: "Age at first marriage, men",
    country_marriage_f: "Age at first marriage, women",
    country_years: "{n} years",
    country_economy: "Money",
    country_gdp_pc: "GDP per person",
    country_fx_note: "Daily reference rates",
    country_fx_none: "No exchange rate available",
    country_gov: "Leadership",
    country_hos: "Head of state",
    country_hog: "Head of government",
    country_hos_hog: "Head of state and government",
    country_since: "Since {y}",
    country_prev_hos: "Previous heads of state",
    country_prev_hog: "Previous heads of government",
    country_loading: "Loading…",
    country_offline: "Couldn't load. Check your connection.",
    country_about: "About",
    country_sources: "Sources: Wikidata, World Bank, UN and Pew Research (via Our World in Data), Wikipedia, Natural Earth, OpenStreetMap. Years in brackets are the year of the figure.",
    country_founded: "Founded",
    country_decade: "{y}s",
    country_bc: "{y} BC",
    country_spoken: "Also spoken",
    country_work: "Work",
    country_work_note: "Where people work, by sector (job-level data isn't collected for every country)",
    country_jobs_srv: "Services (trade, health, education, offices…)",
    country_jobs_ind: "Industry (factories, building, mining)",
    country_jobs_agr: "Farming, forestry and fishing",
    country_unemployment: "Unemployment",
    country_year_of: "World Bank figures for {y}",
    country_religion: "Religion",
    country_religion_note: "Share of the population by self-described religion, {y} (Pew Research Center)",
    rel_mus: "Muslim",
    rel_chr: "Christian",
    rel_una: "No religion",
    rel_hin: "Hindu",
    rel_bud: "Buddhist",
    rel_jew: "Jewish",
    rel_oth: "Other religions",
    country_wars: "Major wars it took part in"
  },
  tr: {
    nav_journal: "Günlük",
    nav_finance: "Finans",
    nav_calendar: "Takvim",
    nav_settings: "Ayarlar",
    nav_lock: "Kilitle",
    auth_label: "Erişim Şifresi",
    auth_unlock: "Kilidi aç",
    auth_footer: "© 2026 Firnas Technologies",
    brief_yesterday_score: "Dünkü skor",
    brief_yesterday_spend: "Dünkü harcama",
    brief_today_events: "Bugünkü etkinlik",
    journal_title: "Günlük",
    journal_history: "Geçmiş",
    journal_new: "Yeni",
    journal_date: "Tarih",
    journal_mood: "Ruh hali",
    mood_awesome: "Mükemmel",
    mood_good: "İyi",
    mood_neutral: "Normal",
    mood_tired: "Yorgun",
    mood_bad: "Kötü",
    journal_summary: "Notlar",
    journal_placeholder: "Bugün neler başardın? Karşılaştığın zorluklar nelerdi? Zihnini meşgul eden düşünceler var mı?...",
    journal_tags: "Etiketler (Virgülle ayırın)",
    journal_save: "Kaydet",
    journal_delete: "Sil",
    journal_empty: "Henüz kayıt yok. İlk günlüğünü yaz.",
    finance_total_balance: "Toplam varlık",
    finance_monthly_income: "Gelir",
    finance_monthly_expense: "Gider",
    finance_new_tx: "İşlem ekle",
    finance_tx_income: "Gelir",
    finance_tx_expense: "Gider",
    finance_account: "Hesap",
    finance_category: "Kategori",
    finance_save: "Kaydet",
    finance_category_title: "Kategoriye göre",
    finance_empty: "Bu ay işlem yok.",
    calendar_title: "Takvim",
    calendar_add_title: "Yeni etkinlik",
    calendar_event_title: "Etkinlik Başlığı",
    calendar_start_time: "Başlangıç Saati",
    calendar_end_time: "Bitiş Saati",
    calendar_notes: "Notlar / Konum",
    calendar_add_btn: "Etkinlik ekle",
    settings_title: "Ayarlar",
    settings_subtitle: "Dil, şifre ve yedekleme",
    language_label: "Dil",
    

    focus_current_streak: "Mevcut Seri",
    focus_personal_best: "En İyi Seri",
    focus_today: "Bugün",
    grid_title: "Aylık döküm",
    grid_subtitle: "Bir güne dokunarak o günün listesini açın.",
    grid_col_date: "Tarih",
    grid_col_score: "Skor",
    weekday_mon: "Pzt",
    weekday_tue: "Sal",
    weekday_wed: "Çar",
    weekday_thu: "Per",
    weekday_fri: "Cum",
    weekday_sat: "Cmt",
    weekday_sun: "Paz",
    analytics_title: "İlerleme",
    analytics_subtitle: "Aylık skorlar, eğilim ve alışkanlık istikrarı.",
    analytics_kpi_avg: "Günlük ortalama",
    analytics_kpi_perfect: "Kusursuz gün",
    analytics_kpi_top: "En istikrarlı",
    analytics_kpi_focus: "İlgi bekleyen",
    analytics_chart_title: "Günlük skor",
    analytics_chart_legend: "Ayın bugüne kadarki her günü için skor",
    analytics_ranks_title: "Alışkanlık istikrarı",
    analytics_ranks_legend: "Her rutinin bu ay tamamlanma oranı",
    analytics_heatmap_title: "Son 365 gün",
    analytics_heatmap_legend: "Bir güne dokunarak o günün listesini açın.",
    analytics_heatmap_less: "Az",
    analytics_heatmap_more: "Çok",
    journal_tags_placeholder: "örn: iş, spor, ibadet, aile",
    journal_no_tags: "Etiket yok",
    finance_desc_placeholder: "İsteğe bağlı",
    calendar_timeline_title: "Program",
    calendar_event_placeholder: "Toplantı, ders, buluşma...",
    calendar_notes_placeholder: "Açıklama veya yer girin...",
    habit_fajr_sunnah_title: "Sabah 2 Rekat Sünnet",
    habit_fajr_fard_title: "Sabah 2 Rekat Farz",
    habit_morning_dhikr_title: "Sabah Evradı / Zikir",
    habit_morning_dhikr_desc: "Güne Başlarken Hatırlama",
    habit_quran_devotion_title: "Kur'an okuma",
    habit_quran_devotion_desc: "Günlük vird / tilavet",
    habit_intellectual_growth_title: "Entelektüel Okuma",
    habit_intellectual_growth_desc: "Kitap Okuma",
    habit_physical_training_title: "Spor ve Egzersiz",
    habit_physical_training_desc: "Antrenman / Yürüyüş",
    habit_nutritional_fuel_title: "Kahvaltı",
    habit_horizon_sync_title: "Ufuk Eşitlemesi",
    habit_horizon_sync_desc: "Günlük planlama",
    habit_duha_prayer_title: "Duha / Kuşluk Namazı",
    habit_evening_dhikr_title: "Akşam Evradı / Zikir",
    habit_evening_dhikr_desc: "Günü Kapatırken Hatırlama",
    habit_maghrib_fard_title: "Akşam 3 Rekat Farz",
    habit_maghrib_sunnah_title: "Akşam 2 Rekat Sünnet",
    habit_isha_sunnah1_title: "Yatsı İlk Sünnet",
    habit_isha_fard_title: "Yatsı 4 Rekat Farz",
    habit_isha_sunnah2_title: "Yatsı Son Sünnet",
    habit_witr_prayer_title: "Vitir Namazı",
    habit_dhuhr_sunnah1_title: "Öğle İlk Sünnet",
    habit_dhuhr_fard_title: "Öğle 4 Rekat Farz",
    habit_dhuhr_sunnah2_title: "Öğle Son Sünnet",
    habit_asr_sunnah_title: "İkindi Sünneti",
    habit_asr_fard_title: "İkindi 4 Rekat Farz",
    habit_mind_log_title: "Günlük Yazımı",
    habit_mind_log_desc: "Zihinsel Günlük Tamamlandı",
    habit_fin_flow_title: "FinFlow Eşitlemesi",
    habit_fin_flow_desc: "Günlük Harcamalar Kaydedildi",
    alert_same_accounts: "Kaynak ve hedef hesaplar aynı olamaz!",
    cat_food: "Market",
    cat_transport: "Ulaşım",
    cat_tech: "Teknoloji",
    cat_bills: "Fatura & abonelik",
    cat_invest: "Birikim & yatırım",
    cat_edu: "Eğitim",
    cat_income: "Gelir",
    cat_other: "Diğer",
    acc_cash: "Nakit Cüzdan",
    acc_bank: "Banka Hesabı",
    acc_credit: "Kredi Kartı",
    acc_business: "Şirket Kartı",
    inspire_perfect: "Kusursuz gün. Hepsi tamam.",
    inspire_almost: "Az kaldı, birkaç tane daha.",
    inspire_solid: "İyi gidiyor. Devam et.",
    inspire_small: "Güzel başlangıç. Küçük adımlar birikir.",
    inspire_welcome: "Güne ilk rutinini işaretleyerek başla.",
    kpi_top_none: "Henüz yok",
    kpi_focus_none: "Henüz yok",
    fin_subtab_daily: "Günlük",
    fin_subtab_calendar: "Takvim",
    fin_subtab_summary: "İstatistik",
    fin_subtab_accounts: "Hesaplar",
    fin_net_balance: "Net",
    fin_add_income: "Gelir",
    fin_add_expense: "Gider",
    fin_add_transfer: "Transfer",
    fin_select_category: "Lütfen bir kategori seçin.",
    fin_amount_label: "Tutar",
    fin_date_label: "Tarih",
    fin_desc_label: "Not",
    fin_source_account: "Kaynak Hesap",
    fin_target_account: "Hedef Hesap",
    fin_delete_tx_confirm: "Bu işlemi silmek istediğinize emin misiniz?",
    fin_add_account: "Hesap Ekle",
    fin_edit_account: "Düzenle",
    fin_delete_account: "Hesabı Sil",
    fin_account_name: "Hesap Adı",
    fin_initial_balance: "Bakiye",
    fin_confirm_delete_account: "Bu hesabı silmek istediğinizden emin misiniz? Bu işlem geri alınamaz.",
    auth_error: "Şifre hatalı. Lütfen tekrar deneyin.",
    settings_security_title: "Giriş şifresi",
    passcode_current: "Mevcut şifre",
    passcode_new: "Yeni şifre",
    passcode_confirm: "Şifre (tekrar)",
    passcode_change_btn: "Şifreyi değiştir",
    passcode_changed: "Şifre güncellendi.",
    passcode_wrong_current: "Mevcut şifre yanlış.",
    passcode_mismatch: "Yeni şifreler eşleşmiyor.",
    passcode_too_short: "En az 4 karakter kullanın.",
    backup_title: "Yedekleme ve geri yükleme",
    backup_desc: "Tüm rutin, günlük, finans ve takvim verilerini JSON dosyası olarak kaydedin. Şifre ve senkron bilgileri dahil edilmez.",
    backup_download: "Yedeği indir",
    backup_copy: "Panoya kopyala",
    backup_restore_file: "Dosyadan geri yükle…",
    backup_paste_toggle: "Ya da yedek JSON'unu yapıştırın",
    backup_restore_btn: "Geri yükle",
    backup_undo: "Son geri yüklemeyi geri al",
    backup_downloaded: "Yedek dosyası oluşturuldu.",
    backup_copied: "Yedek panoya kopyalandı.",
    backup_copy_failed: "Panoya erişilemedi.",
    backup_invalid: "Bu geçerli bir İstikâmet yedeği değil.",
    backup_confirm: "Mevcut veriler bu yedekle değiştirilsin mi?\n\nGün: {days}\nGünlük kaydı: {journal}\nİşlem: {transactions}\nEtkinlik: {events}\n\nMevcut verileriniz saklanır, geri alabilirsiniz.",
    backup_undo_confirm: "Son geri yüklemeden önceki verilere dönülsün mü?",
    nav_progress: "İlerleme",
    nav_journal_short: "Günlük",
    nav_finance_short: "Finans",
    auth_toggle: "Şifreyi göster veya gizle",
    day_prev: "Önceki gün",
    day_next: "Sonraki gün",
    month_prev: "Önceki ay",
    month_next: "Sonraki ay",
    month_select_label: "Ay seç",
    day_count: "{done} / {total} tamamlandı",
    section_prayers: "Namaz",
    section_dhikr: "Zikir",
    section_quran: "Kur'an-ı Kerim",
    section_close: "Hedefler ve para",
    prayer_fajr: "Sabah",
    prayer_duha: "Kuşluk",
    prayer_dhuhr: "Öğle",
    prayer_asr: "İkindi",
    prayer_maghrib: "Akşam",
    prayer_isha: "Yatsı",
    prayer_witr: "Vitir",
    abbr_sunnah: "S",
    abbr_fard: "F",
    abbr_wajib: "V",
    abbr_nafl: "N",
    chip_legend: "S: Sünnet · F: Farz · V: Vacip · N: Nafile. Sayılar rekâtı gösterir.",
    tag_auto: "otomatik",
    status_done: "tamam",
    status_left: "{n} eksik",
    grid_col_dhikr: "Zikir",
    grid_col_quran: "Kur'an",
    grid_col_read: "Eğitim",
    grid_col_sport: "Spor",
    grid_col_fuel: "Öğün",
    grid_col_plan: "Plan",
    grid_col_journal: "Günlük",
    grid_col_expense: "Harcama",
    journal_delete_confirm: "Bu günlük kaydı silinsin mi? Geri alınamaz.",
    cat_cafe: "Kafe",
    cat_shopping: "Alışveriş",
    cat_housing: "Konut",
    cat_health: "Sağlık",
    cat_entertainment: "Eğlence",
    cat_salary: "Maaş",
    cat_freelance: "Ek gelir",
    cat_gift: "Hediye",
    calendar_empty: "Bu gün için plan yok.",
    calendar_untitled: "Başlıksız etkinlik",
    settings_appearance: "Görünüm",
    theme_label: "Tema",
    theme_light: "Açık",
    theme_night: "Gece",
    cancel: "Vazgeç",
    sync_title: "Cihazlar arası eşitleme",
    sync_desc: "Rutinler, günlük, finans ve takvim, kendi Google hesabındaki tek bir dosya üzerinden cihazların arasında otomatik eşitlenir.",
    sync_connect: "Google ile bağlan",
    sync_now: "Şimdi eşitle",
    sync_disconnect: "Bağlantıyı kes",
    sync_disconnect_confirm: "Bu cihazda eşitleme durdurulsun mu? Bu cihazdaki veriler kalır.",
    sync_state_waiting: "Bağlandı, ilk eşitleme bekleniyor",
    sync_error_auth: "Google girişi iptal edildi ya da başarısız oldu",
    sync_error_scope: "Drive izni verilmedi. Yeniden bağlanıp Google Drive'a izin verin.",
    sync_error_gis: "Google girişi yüklenemedi. Bağlantınızı kontrol edip sayfayı yenileyin.",
    auth_setup_label: "Şifre oluştur",
    auth_setup_btn: "Kaydet ve aç",
    auth_setup_hint: "Bu cihazda henüz kayıtlı şifre yok. En az 4 karakterli bir şifre seçin; yalnızca bu cihazda saklanır.",
    sync_state_off: "Bağlı değil",
    sync_state_syncing: "Eşitleniyor…",
    sync_state_ok: "Eşitlendi · {time}",
    sync_state_error: "Eşitleme başarısız: {error}. Bir sonraki değişiklikte tekrar denenecek.",
    sync_state_renew: "Google oturumu sona erdi. Yenilemek için buraya dokunun.",
    section_week: "Bu hafta",
    week_avg: "ort. %{n}",
    today_agenda_title: "Program",
    today_agenda_open: "Aç",
    sync_short_ok: "Eşitlendi",
    section_summary: "Özet",
    section_verse: "Günün âyeti",
    section_hadith: "Günün hadisi",
    hadith_show_arabic: "Arapça metin",
    hadith_source: "Nevevî, Kırk Hadis, No. {no} · {source}",
    nav_overview: "Ana sayfa",
    nav_routines: "Rutinler",
    section_day: "Gün",
    ov_go_routines: "Rutinleri işaretle",
    section_month: "Bu ay",
    section_last_journal: "Son günlük",
    see_all: "Tümü",
    ov_open_journal: "Yaz",
    brand_name: "İstikâmet",
    brand_tagline: "Emrolunduğun gibi dosdoğru ol.",
    brand_tagline_src: "Hûd Sûresi, 112. âyet",
    fin_nospend_ask: "Bugün hiç para harcamadın mı?",
    fin_nospend_btn: "Bugün harcama yapmadım",
    fin_nospend_done: "Bugün harcama yapılmadı",
    fin_nospend_undo: "Geri al",
    fin_nospend_yesterday: "Dün için de işaretle",
    fin_nospend_count: "Bu ay {n} harcamasız gün",
    fin_nospend_month: "Harcamasız günler",
    fin_nospend_day: "Harcama yapılmadı",
    fin_bank_label: "Banka",
    fin_currency_label: "Para birimi",
    fin_target_amount: "Karşı hesaba geçen tutar",
    bank_cash: "Nakit",
    bank_other: "Diğer banka",
    cur_TRY: "Türk lirası",
    cur_USD: "ABD doları",
    cur_SAR: "Suudi riyali",
    cur_SYP: "Suriye lirası",
    fin_accounts_one: "1 hesap",
    fin_accounts_many: "{n} hesap",
    habit_fajr_tasbih_title: "Sabah tesbihatı",
    habit_dhuhr_tasbih_title: "Öğle tesbihatı",
    habit_asr_tasbih_title: "İkindi tesbihatı",
    habit_maghrib_tasbih_title: "Akşam tesbihatı",
    habit_isha_tasbih_title: "Yatsı tesbihatı",
    chip_legend_tasbih: "Namaz sonrası tesbihat",
    section_market: "Piyasalar",
    market_usd_try: "Dolar / TL",
    market_usd_syp: "Dolar / Suriye lirası",
    market_gold_try: "Gram altın (TL)",
    market_gold_usd: "Gram altın ($)",
    market_note: "Dolar ve altın canlıdır, değişim son 24 saattir. Suriye lirası resmî kurdur, günlük güncellenir.",
    market_official: "resmî · günlük",
    market_live: "Canlı",
    market_last: "Son güncelleme {time}",
    market_loading: "Yükleniyor…",
    fard_state_none: "işaretlenmedi",
    fard_state_jamaat: "cemaatle",
    goal_title: "40 gün iftitah tekbiri hedefi",
    read_today: "Bugün okunan",
    read_hifz: "Bugün ezber",
    read_of_quran: "/ {n} sayfa",
    read_of_hifz: "/ {n}",
    read_of_book: "/ {n} sayfa",
    read_khatm: "Hatim: {p} / {t} sayfa",
    read_khatm_unset: "Hatim: kaçıncı sayfada olduğunu gir",
    read_eta: "bu hızla ~{d} günde biter",
    read_khatms: "{n} hatim bitti",
    read_edit: "Düzenle",
    read_page_now: "Şu an kaçıncı sayfadasın (0–604)",
    read_target_quran: "Günlük sayfa",
    read_target_hifz: "Günlük ezber",
    read_save: "Kaydet",
    read_cancel: "Vazgeç",
    read_book_add: "Okuduğun kitabı ekle",
    read_book_title: "Kitabın adı",
    read_book_total: "Toplam sayfa",
    read_book_page: "Şu an kaçıncı sayfadasın",
    read_target_book: "Günlük sayfa",
    read_book_pages: "{p} / {t} sayfa",
    read_shelf: "Bu yıl biten: {n} · {list}",
    remaining_title: "Kalanlar",
    remaining_done: "Bugün hepsi tamam, mâşallah",
    goal_cal_label: "40 kare, her biri bir gün: beş vaktin hepsi iftitah tekbiriyle kılınırsa sıradaki kare dolar; beşte beş olmayan gün seriyi sıfırlar",
    goal_weak: "En çok kaçan vakit: {p} · son {d} günde {n} kez",
    goal_of: "/ {t} gün",
    goal_best: "En iyi {n}",
    goal_today: "Bugün {n}/5 vakit iftitah tekbiriyle",
    goal_today_done: "Bugün tamam, seri devam ediyor",
    goal_reached: "40 gün tamam, mâşallah!",
    ov_today_routine: "Bugünkü rutin",
    fard_state_tekbir: "cemaatle, iftitah tekbirine yetişildi",
    chip_legend_jamaat: "Farz, 1 dokunuş: cemaatle",
    chip_legend_tekbir: "2 dokunuş: iftitah tekbirine yetiştim",
    section_meals: "Beslenme",
    section_learning: "Gelişim",
    section_body: "Spor ve Plan",
    meal_breakfast: "Kahvaltı",
    meal_snack: "Ara öğün",
    meal_lunch: "Öğle",
    meal_dinner: "Akşam",
    meal_hint: "Kilo almak için günde 5 öğün: yedikçe işaretle.",
    habit_snack_morning_title: "Kuşluk ara öğünü",
    habit_lunch_title: "Öğle yemeği",
    habit_snack_afternoon_title: "İkindi ara öğünü",
    habit_dinner_title: "Akşam yemeği",
    habit_tafsir_reading_title: "Tefsir",
    habit_tafsir_reading_desc: "Her gün bir sayfa tefsir",
    habit_daily_hifz_title: "Ezber",
    habit_daily_hifz_desc: "Âyet, hadis ya da dua",
    habit_arabic_calligraphy_title: "Yazma (hat)",
    habit_arabic_calligraphy_desc: "Meşk / yazı çalışması",
    habit_english_video_title: "İngilizce video",
    habit_english_video_desc: "Dinleme pratiği",
    section_rewards: "Ödüller",
    rewards_sub: "Hem helal hem gelişimine katkı sağlayan ödüller. Kalemle dilediğini değiştirebilirsin.",
    reward_cond_perfect: "{n} tam gün (%100)",
    reward_cond_strong: "{n} gün üst üste %80+",
    reward_cond_meals: "{n} gün üst üste 5 öğün",
    reward_claim: "Aldım",
    reward_claimed: "Alındı · {date}",
    reward_edit: "Ödülü düzenle",
    reward_earned_title: "Bir ödül hak ettin",
    reward_go: "Ödüllere git",
    reward_r1: "Sevdiğin bir tatlı ya da büyük bir meyve tabağı",
    reward_r2: "Yeni bir hat kalemi ya da mürekkep",
    reward_r3: "Sevdiğin bir lokantada doyurucu bir yemek",
    reward_r4: "Yeni bir kitap: tefsir, siyer ya da İngilizce",
    reward_r5: "Bir günlük gezi: tarihî bir cami ya da müze",
    reward_r6: "Spor ekipmanı: yeni ayakkabı ya da antrenman aleti",
    reward_r7: "Kaliteli bir hat seti ya da bir hocadan meşk dersi",
    reward_r8: "Umre kumbarana katkı ve dostlarına bir ziyafet",
    bridge_desc: "Kendi Google hesabındaki küçük bir betik cihazlarını eşitler. Bir kez izin verirsin; sonra uygulama bir daha Google girişi istemez.",
    bridge_step1: "Kurulum kodunu kopyala.",
    bridge_copy_script: "Kodu kopyala",
    bridge_step2: "script.google.com'da yeni proje aç, içindekinin hepsini silip kodu yapıştır ve kaydet.",
    bridge_open: "script.google.com'u aç",
    bridge_step3: "Dağıt → Yeni dağıtım → tür: Web uygulaması. Şu kullanıcı olarak yürüt: Ben, Erişimi olanlar: Herkes. Dağıt'a bas ve izin ver (yalnızca bu bir kez).",
    bridge_step4: "Verdiği Web uygulaması adresini aşağıya yapıştır. Diğer cihazlarında bunun yerine bağlantı kodunu yapıştır.",
    bridge_input_ph: "istikamet:… ya da …/exec adresi",
    bridge_input_label: "Web uygulaması adresi ya da bağlantı kodu",
    bridge_connect: "Bağlan",
    bridge_done_title: "Kalıcı olarak bağlı",
    bridge_done_desc: "Diğer cihazların kendiliğinden bağlanır: orada bir kez Google ile bağlan demen yeterli.",
    bridge_copy_code: "Bağlantı kodunu kopyala",
    bridge_copied: "Kopyalandı.",
    bridge_copy_manual: "Burada kopyalamaya izin yok: aşağıdaki metni seçip kopyala.",
    bridge_checking: "Bağlantı kontrol ediliyor…",
    bridge_connected: "Bağlandı: {email}. Şimdi eşitleniyor.",
    sync_error_bridge: "Eşitleme betiği doğru yanıt vermedi. Web uygulaması olarak dağıtıldığını kontrol et.",
    sync_error_bridge_key: "Anahtar uyuşmuyor. Kodu yeniden kopyalayıp yeni sürüm olarak dağıt ya da yeni bir bağlantı kodu yapıştır.",
    sync_error_bridge_access: "Betik uygulamaya açık değil. Dağıtımda Erişimi olanlar: Herkes seç.",
    sync_error_bridge_input: "Web uygulaması adresini (…/exec) ya da istikamet: ile başlayan bağlantı kodunu yapıştır.",
    sync_error_offline: "Bağlantı yok. Değişiklikler burada kayıtlı, sonra eşitlenecek.",
    cat_meal: "Yemek",
    cat_grocery: "Market",
    cat_dorm: "Yurt",
    cat_school: "Okul (İAÜ)",
    cat_care: "Kişisel bakım",
    cat_sport: "Spor",
    cat_books: "Kitap & kurs",
    cat_clothes: "Giyim",
    cat_gift_out: "Hediye & davet",
    cat_charity: "Sadaka & bağış",
    cat_allowance: "Harçlık (aile)",
    cat_scholarship: "Burs",
    cat_exchange: "Döviz bozdurma",
    fin_items_label: "Kalemler (isteğe bağlı)",
    fin_items_add: "Kalem ekle",
    fin_item_name_ph: "örn. Su",
    fin_items_total_as_amount: "Toplam {total}: tutar olarak kullanılacak",
    fin_items_left: "{total} yazıldı · {left} kaldı",
    fin_items_over_short: "Kalemler {total}, tutar {amount}",
    fin_items_over: "Kalemlerin toplamı tutardan fazla. Bir kalemi ya da tutarı düzelt.",
    fin_edit_tx: "İşlemi düzenle",
    bridge_paste_label: "Bağlantı kodunu (ya da Web uygulaması adresini) yapıştır:",
    bridge_help: "İlk kez mi? Kurulum nasıl yapılır (bilgisayarda)",
    read_more: "Devamını oku",
    read_less: "Daha az göster",
    rewards_show_all: "Tüm {n} ödülü göster",
    rewards_show_less: "Daha az göster",
    calendar_pick_day: "Gün seç",
    sum_week: "Haftalık",
    sum_month: "Aylık",
    sum_prev: "Önceki dönem",
    sum_next: "Sonraki dönem",
    sum_routines: "Rutinler",
    sum_tap_hint: "Ayrıntı için satıra dokun",
    sum_vs_week: "geçen haftaya göre {n} puan",
    sum_vs_month: "geçen aya göre {n} puan",
    sum_perfect: "Tam gün",
    sum_strong: "%80+ gün",
    sum_full_meals: "5 öğünlü gün",
    sum_best: "En iyi: {day} (%{n})",
    sum_worst: "En düşük: {day} (%{n})",
    sum_tekbir: "tekbir {n}",
    sum_group_fard: "Farz namazlar",
    sum_group_sunnah: "Sünnet, Kuşluk ve Vitir",
    sum_group_tasbih: "Tesbihat",
    sum_group_dhikr: "Zikir ve Kur'an",
    sum_group_meals: "Beslenme",
    sum_group_learning: "Eğitim",
    sum_group_body: "Spor ve Plan",
    sum_group_close: "Gün sonu",
    bridge_advanced: "Gelişmiş: kodla bağlan",
    welcome_text: "Rutinlerin, günlüğün ve finansın Google hesabınla tüm cihazlarında eşitlenir.",
    welcome_google: "Google ile giriş yap",
    welcome_skip: "Google olmadan başla",
    settings_security_title_optional: "Giriş şifresi (isteğe bağlı)",
    passcode_set_btn: "Şifre koy",
    passcode_set_done: "Şifre kondu. Uygulama açılışta soracak.",
    passcode_optional_hint: "İsteğe bağlı: şifre koyarsan uygulama açılışta sorar.",
    nav_summary: "Özet",
    summary_subtitle: "Haftan ve ayın bir bakışta.",
    sum_avg_short: "ortalama",
    sum_daily_title: "Günlük skor",
    sum_prev_week: "geçen hafta",
    sum_prev_month: "geçen ay",
    sum_tap_ring: "Ayrıntı için halkaya dokun",
    section_country: "Günün ülkesi",
    country_read_more: "Wikipedia'da oku",
    country_flag_alt: "{name} bayrağı",
    country_capital: "Başkent",
    country_population: "Nüfus",
    country_area: "Yüzölçümü",
    country_density: "Nüfus yoğunluğu",
    country_continent: "Kıta",
    country_languages: "Resmî dil",
    country_currency: "Para birimi",
    country_coast: "Denize kıyısı",
    country_coast_yes: "Var",
    country_coast_no: "Yok (kara ülkesi)",
    country_bigger: "Türkiye'den {n} kat büyük",
    country_smaller: "Türkiye'den {n} kat küçük",
    country_same: "Türkiye ile hemen hemen aynı büyüklükte",
    country_fraction: "Türkiye'nin {n} katı büyüklüğünde",
    nav_modules: "Modüller",
    modules_subtitle: "Açmak istediğin modülü seç.",
    mod_summary_desc: "Haftalık ve aylık raporun",
    mod_rewards: "Ödüller",
    mod_rewards_desc: "İstikrarlı günlerle kazandığın helal ödüller",
    mod_rewards_earned: "{t} ödülden {n} tanesi kazanıldı",
    mod_rewards_ready: "{n} ödül seni bekliyor",
    mod_sport: "Spor",
    mod_sport_desc: "Antrenman programın, ağırlıkların ve kilo takibin",
    sport_peek_today: "Bugün: {t} · {n}/{m} tamam",
    sport_peek_rest: "Dinlenme günü · sıradaki: {d}, {t}",
    sport_rest_day: "Bugün dinlenme günü",
    sport_rest_of: "{d} dinlenme günü",
    sport_next: "Sıradaki antrenman: {d} · {t}",
    sport_add_day: "Bu güne antrenman ekle",
    sport_week: "Antrenman haftası",
    sport_edit: "Programı düzenle",
    sport_done_edit: "Bitti",
    sport_today: "bugün",
    sport_moves: "hareket",
    sport_min: "dk",
    sport_done_word: "tamam",
    sport_all_done: "Bugünkü antrenman tamam, eline sağlık!",
    sport_view_only: "Set ve ağırlıklar antrenman gününün kendisinde işaretlenir.",
    sport_warmup: "Isınma",
    sport_set_n: "{n}. set",
    sport_rest_s: "{n} sn dinlenme",
    sport_weight_aria: "{name} ağırlığı, kg",
    sport_last: "Geçen sefer: {kg} kg",
    sport_find_images: "Görselleri ara",
    sport_add_photo: "Fotoğraf ekle",
    sport_change_photo: "Fotoğrafı değiştir",
    sport_photo_full: "Fotoğraf kaydedilemedi, depolama dolu.",
    sport_suggested: "öneri",
    sport_checklist: "Disiplin akışı",
    sport_check_hint_today: "Antrenman günü: sabah adımlarını yaptıkça işaretle.",
    sport_check_hint_eve: "Yarın antrenman var: akşam hazırlığını bu akşam bitir.",
    sport_check_hint: "Her antrenmandan önceki akşam ve antrenman sabahı.",
    sport_evening: "Akşam hazırlığı",
    sport_morning: "Antrenman sabahı",
    sport_add_item: "Adım ekle",
    sport_delete: "Sil",
    sport_up: "Yukarı taşı",
    sport_down: "Aşağı taşı",
    sport_body: "Kilo takibi",
    sport_body_none: "Haftada bir, aynı saatte tartılıp buraya yaz.",
    sport_body_start: "Başlangıç",
    sport_body_now: "Şimdi",
    sport_body_change: "Değişim",
    sport_body_ph: "Bugünkü kilon (kg)",
    sport_body_save: "Kaydet",
    sport_tips: "Önerilerim",
    sport_tips_note: "Sağlıklı bir yetişkin için genel öneriler, tıbbi tavsiye değildir. Eklemini ağrıtan hareketi bırak.",
    sport_tip_1: "63 kiloda kilo almak için her gün yaktığından yaklaşık 300–500 kcal fazla ye; haftada 0,25–0,5 kg artış hedefle. Haftada bir, aynı saatte tartıl.",
    sport_tip_2: "Protein: kilo başına 1,6–2 g, senin için günde yaklaşık 100–125 g (yumurta, süt/yoğurt, peynir, tavuk, mercimek). 3–4 öğüne böl.",
    sport_tip_3: "Kademeli yüklenme: 3 × 12'yi temiz formla bitirdiğin makinede bir sonraki antrenmanda ağırlığı bir kademe (2,5–5 kg) artır. Tekrar 8–10'a düşerse yeniden 12'ye kadar çık.",
    sport_tip_4: "Büyük makinelerde (leg press, chest press, çekişler, omuz itme) 90 sn, küçüklerde 60 sn dinlen. Büyük hareketlerde 60 sn kaldırabileceğin ağırlığı düşürür.",
    sport_tip_5: "Kolların sadece dolaylı çalışıyordu: Salı'ya pazı ve arka kol için 2'şer set, Perşembe'ye baldır ekledim. \"Öneri\" diye işaretli, istemezsen sil.",
    sport_tip_6: "Asıl setlerden önce ilk makinede hafif bir ısınma seti yap.",
    sport_tip_7: "7–9 saat uyu: kas antrenmanda değil, dinlenirken büyür.",
    sport_tip_8: "6–8 haftada bir ağırlıkları gözden geçir, bir iki makineyi değiştir ki ilerleme sürsün.",
    sport_day_title: "Antrenman adı",
    sport_day_note: "Not",
    sport_move_day: "Gün",
    sport_warm_detail: "Isınma açıklaması",
    sport_f_name: "Makine / hareket",
    sport_f_tr: "Açıklama",
    sport_f_target: "Hedef kaslar",
    sport_f_sets: "Set",
    sport_f_reps: "Tekrar",
    sport_f_rest: "Dinlenme (sn)",
    sport_add_ex: "Hareket ekle",
    sport_del_day: "Bu antrenman gününü sil",
    sport_del_day_confirm: "Bu antrenman günü silinsin mi?",
    sport_new_ex: "Yeni hareket",
    sport_new_day: "Yeni antrenman",
    sport_reset: "Varsayılan programa dön",
    sport_reset_confirm: "Program varsayılana dönsün mü? Kayıtların ve ağırlıkların silinmez.",
    sport_timer: "Dinlenme",
    sport_timer_done: "Dinlenme bitti, sıradaki set!",
    rem_title: "Bildirimler",
    rem_web_note: "Hatırlatmalar Android uygulamasına gelir. Ayarları buradan yapabilirsin; telefonda uygulama açılınca çalışmaya başlar.",
    rem_daily: "Günlük hatırlatma",
    rem_daily_time: "Saat",
    rem_prayers: "Namaz hatırlatmaları",
    rem_prayers_desc: "İlçenin Diyanet namaz vakitlerine göre: sabah imsaktan, diğerleri ezandan sonra. Bildirim namazı camide kılıp kılmadığını sorar.",
    rem_city: "İl",
    rem_district: "İlçe",
    rem_fajr_after: "Sabah: imsaktan kaç dk sonra",
    rem_other_after: "Öğle, ikindi, yatsı: ezandan kaç dk sonra",
    rem_maghrib_after: "Akşam: ezandan kaç dk sonra",
    rem_test: "Deneme bildirimi gönder",
    rem_exact_btn: "Tam zamanlı alarmlara izin ver",
    rem_daily_title: "Bugün nasıl geçti?",
    rem_daily_body: "Günü doldur: yatmadan önce rutinlerini işaretle.",
    rem_prayer_title: "{p} namazı",
    rem_prayer_body: "{p} namazını camide kıldın mı? Unutmadan işaretle.",
    rem_action_yes: "Evet, camide kıldım",
    rem_prayer_q: "{p} namazında kıldıklarını işaretle",
    rem_prayer_cat: "Namaz",
    rem_adhan_at: "Ezan {t}",
    rem_action_open: "Aç",
    rem_pick_city: "İl seç",
    rem_pick_district: "İlçe seç",
    rem_offline: "Namaz vakitleri alınamadı, bağlantını kontrol et.",
    rem_need_place: "Namaz hatırlatmaları için ilini ve ilçeni seç.",
    rem_col_prayer: "Vakit",
    rem_col_time: "Saat",
    rem_col_alert: "Bildirim",
    rem_imsak: "imsak",
    rem_source: "{place} için bugünün Diyanet vakitleri.",
    rem_no_permission: "Uygulamanın bildirimleri kapalı. Telefonun ayarlarından izin ver.",
    rem_scheduled: "Önümüzdeki hafta için {n} hatırlatma kuruldu.",
    rem_scheduled_split: "Önümüzdeki hafta için {p} namaz, {z} zikir ve {d} günlük hatırlatma kuruldu.",
    rem_dhikr: "Gün içinde zikir hatırlatmaları",
    rem_dhikr_desc: "Rastgele anlarda gelir: bazı günler az, bazı günler çok; hiçbir zaman saat başı gibi sabit değil.",
    rem_dhikr_from: "Başlangıç",
    rem_dhikr_to: "Bitiş",
    rem_dhikr_cats: "Hangi zikirler",
    rem_dhikr_today: "Bugün {n} hatırlatma var, {left} tanesi daha gelecek.",
    rem_dhikr_count: "{n} kez",
    rem_overlay_off: "WhatsApp gibi başka bir uygulamadayken zikrin ekranın ortasında açılması için \"Diğer uygulamaların üzerinde göster\" iznini ver.",
    rem_overlay_on: "Diğer uygulamaların üzerinde açılma: açık.",
    rem_overlay_btn: "İzin ver",
    rem_dhikr_test_pop: "5 saniye içinde zikir penceresi açılacak. Başka bir uygulamaya geç, onun üzerinde açılsın.",
    rem_dhikr_of: "/ {n}",
    rem_dhikr_tap: "Her birinde dokun",
    rem_dhikr_done: "Tamam, Allah kabul etsin",
    rem_dhikr_later: "Sonra",
    rem_dhikr_test: "Zikir bildirimini dene",
    rem_dhikr_test_sent: "5 saniye içinde zikir bildirimi açılır. Görmek için ekranı kilitle ya da başka uygulamaya geç.",
    rem_dhikr_popup_note: "Ekranın üstünde açılmazsa: Android Ayarlar → Uygulamalar → İstikâmet → Bildirimler → Gün içinde zikir hatırlatmaları → \"Ekranda açılır pencere\"yi aç.",
    rem_cat_salavat: "Salavat",
    rem_cat_tevhid: "Tevhid",
    rem_cat_tesbih: "Tesbih",
    rem_cat_istigfar: "İstiğfar",
    rem_cat_tawakkul: "Havkale ve tevekkül",
    rem_cat_dua: "Dualar",
    rem_banner_title: "Namaz bildirimleri kurulamadı",
    rem_banner_go: "Ayarla",
    rem_next: "Sıradaki: {t}.",
    rem_not_exact: "Tam zamanlı alarm izni kapalı; bildirimler birkaç dakika gecikebilir.",
    rem_error: "Hatırlatmalar kurulamadı.",
    rem_web_only: "Deneme bildirimi Android uygulamasında çalışır.",
    rem_test_sent: "5 saniye içinde deneme bildirimi gelecek.",
    mod_countries_desc: "Her gün bir ülke: harita, liderler, din, ekonomi",
    mod_summary: "Özet",
    mod_countries: "Ülkeler",
    mod_atlas: "İslam Coğrafyası Atlası",
    mod_atlas_desc: "Müslüman devletlerin 632–1914 arası toprakları, etkileşimli haritada",
    mod_atlas_chip: "24 dönem",
    atlas_offline: "Atlas için internet bağlantısı gerekiyor.",
    country_today: "Bugünün ülkesi",
    country_daily_hint: "Her gün yeni bir ülke",
    country_prev: "Önceki gün",
    country_next: "Sonraki gün",
    country_map_title: "{name} haritası",
    country_open_gmaps: "Google Haritalar'da aç",
    country_basics: "Temel bilgiler",
    country_people: "Halk",
    country_median_age: "Yaş ortalaması (medyan)",
    country_life_exp: "Ortalama yaşam süresi",
    country_marriage_m: "Ortalama ilk evlilik yaşı, erkek",
    country_marriage_f: "Ortalama ilk evlilik yaşı, kadın",
    country_years: "{n} yaş",
    country_economy: "Para ve ekonomi",
    country_gdp_pc: "Kişi başı gelir (GSYH)",
    country_fx_note: "Günlük referans kurlar",
    country_fx_none: "Kur bilgisi yok",
    country_gov: "Yönetim",
    country_hos: "Devlet başkanı",
    country_hog: "Hükümet başkanı",
    country_hos_hog: "Devlet ve hükümet başkanı",
    country_since: "Göreve başlama: {y}",
    country_prev_hos: "Önceki devlet başkanları",
    country_prev_hog: "Önceki hükümet başkanları",
    country_loading: "Yükleniyor…",
    country_offline: "Yüklenemedi. Bağlantını kontrol et.",
    country_about: "Hakkında",
    country_sources: "Kaynaklar: Wikidata, Dünya Bankası, BM ve Pew Research (Our World in Data), Wikipedia, Natural Earth, OpenStreetMap. Parantezdeki yıl, verinin yılıdır.",
    country_founded: "Kuruluş",
    country_decade: "{y}'ler",
    country_bc: "MÖ {y}",
    country_spoken: "Konuşulan diğer diller",
    country_work: "Çalışma hayatı",
    country_work_note: "Çalışanların sektörlere dağılımı (meslek bazında veri her ülke için tutulmuyor)",
    country_jobs_srv: "Hizmet (ticaret, sağlık, eğitim, büro…)",
    country_jobs_ind: "Sanayi (fabrika, inşaat, madencilik)",
    country_jobs_agr: "Tarım, ormancılık ve balıkçılık",
    country_unemployment: "İşsizlik oranı",
    country_year_of: "Dünya Bankası, {y} verisi",
    country_religion: "Din",
    country_religion_note: "Nüfusun kendi beyanına göre dinlere dağılımı, {y} (Pew Research Center)",
    rel_mus: "Müslüman",
    rel_chr: "Hristiyan",
    rel_una: "Herhangi bir dine bağlı değil",
    rel_hin: "Hindu",
    rel_bud: "Budist",
    rel_jew: "Yahudi",
    rel_oth: "Diğer dinler",
    country_wars: "Katıldığı önemli savaşlar"
  },
  ar: {
    nav_journal: "اليوميات",
    nav_finance: "المالية",
    nav_calendar: "التقويم",
    nav_settings: "الإعدادات",
    nav_lock: "قفل",
    auth_label: "رمز الدخول",
    auth_unlock: "فتح القفل",
    auth_footer: "© 2026 Firnas Technologies",
    brief_yesterday_score: "نتيجة أمس",
    brief_yesterday_spend: "مصروف أمس",
    brief_today_events: "أحداث اليوم",
    journal_title: "اليوميات",
    journal_history: "السجل",
    journal_new: "جديد",
    journal_date: "التاريخ",
    journal_mood: "المزاج",
    journal_summary: "الملاحظات",
    journal_placeholder: "ماذا حققت اليوم؟ ما هي التحديات التي واجهتها؟ هل هناك أفكار تشغل بالك؟...",
    journal_tags: "الوسوم (مفصولة بفاصلة)",
    journal_save: "حفظ",
    journal_delete: "حذف",
    journal_empty: "لا توجد مدخلات بعد. اكتب أول يومية.",
    finance_total_balance: "إجمالي الأصول",
    finance_monthly_income: "الدخل",
    finance_monthly_expense: "المصروفات",
    finance_new_tx: "إضافة معاملة",
    finance_tx_income: "دخل",
    finance_tx_expense: "مصروف",
    finance_account: "الحساب",
    finance_category: "الفئة",
    finance_save: "حفظ المعاملة",
    finance_category_title: "حسب الفئة",
    finance_empty: "لا توجد معاملات هذا الشهر.",
    calendar_title: "التقويم",
    calendar_add_title: "حدث جديد",
    calendar_event_title: "عنوان الموعد",
    calendar_start_time: "وقت البدء",
    calendar_end_time: "وقت الانتهاء",
    calendar_notes: "ملاحظات / الموقع",
    calendar_add_btn: "إضافة حدث",
    settings_title: "الإعدادات",
    settings_subtitle: "اللغة ورمز الدخول والنسخ الاحتياطي",
    language_label: "اللغة",
    

    focus_current_streak: "السلسلة الحالية",
    focus_personal_best: "أفضل سلسلة تاريخية",
    focus_today: "اليوم",
    grid_title: "السجل الشهري",
    grid_subtitle: "اختر يوماً لفتح قائمته.",
    grid_col_date: "التاريخ",
    grid_col_score: "الالتزام",
    weekday_mon: "الإثنين",
    weekday_tue: "الثلاثاء",
    weekday_wed: "الأربعاء",
    weekday_thu: "الخميس",
    weekday_fri: "الجمعة",
    weekday_sat: "السبت",
    weekday_sun: "الأحد",
    analytics_title: "التقدّم",
    analytics_subtitle: "النتائج الشهرية والاتجاه وانتظام العادات.",
    analytics_kpi_avg: "المعدل اليومي",
    analytics_kpi_perfect: "الأيام الكاملة",
    analytics_kpi_top: "الأكثر انتظاماً",
    analytics_kpi_focus: "يحتاج اهتماماً",
    analytics_chart_title: "النتيجة اليومية",
    analytics_chart_legend: "نتيجة كل يوم من الشهر حتى الآن",
    analytics_ranks_title: "انتظام العادات",
    analytics_ranks_legend: "نسبة إنجاز كل عادة هذا الشهر",
    analytics_heatmap_title: "آخر 365 يوماً",
    analytics_heatmap_legend: "اختر يوماً لفتح قائمته.",
    analytics_heatmap_less: "أقل",
    analytics_heatmap_more: "أكثر",
    journal_tags_placeholder: "مثال: العمل، النادي، العبادة، العائلة",
    journal_no_tags: "لا توجد وسوم",
    finance_desc_placeholder: "اختياري",
    calendar_timeline_title: "الجدول",
    calendar_event_placeholder: "اجتماع، درس، تمرين رياضي...",
    calendar_notes_placeholder: "أدخل تفاصيل أو موقع الموعد...",
    habit_fajr_sunnah_title: "سنة الفجر ركعتين",
    habit_fajr_fard_title: "فرض الفجر ركعتين",
    habit_morning_dhikr_title: "أذكار الصباح",
    habit_morning_dhikr_desc: "أوراد الصباح والذكر",
    habit_quran_devotion_title: "التلاوة",
    habit_quran_devotion_desc: "الورد اليومي / التلاوة",
    habit_intellectual_growth_title: "القراءة والتعلم",
    habit_intellectual_growth_desc: "قراءة كتاب / نمو معرفي",
    habit_physical_training_title: "الرياضة والنشاط البدني",
    habit_physical_training_desc: "تمارين رياضية / لياقة",
    habit_nutritional_fuel_title: "الفطور",
    habit_horizon_sync_title: "تزامن الأهداف والتخطيط",
    habit_horizon_sync_desc: "التخطيط اليومي",
    habit_duha_prayer_title: "صلاة الضحى",
    habit_evening_dhikr_title: "أذكار المساء",
    habit_evening_dhikr_desc: "أوراد المساء والذكر",
    habit_maghrib_fard_title: "فرض المغرب ٣ ركعات",
    habit_maghrib_sunnah_title: "سنة المغرب ركعتين",
    habit_isha_sunnah1_title: "سنة العشاء القبلية",
    habit_isha_fard_title: "فرض العشاء ٤ ركعات",
    habit_isha_sunnah2_title: "سنة العشاء البعدية",
    habit_witr_prayer_title: "صلاة الوتر",
    habit_dhuhr_sunnah1_title: "سنة الظهر القبلية",
    habit_dhuhr_fard_title: "فرض الظهر ٤ ركعات",
    habit_dhuhr_sunnah2_title: "سنة الظهر البعدية",
    habit_asr_sunnah_title: "سنة العصر",
    habit_asr_fard_title: "فرض العصر ٤ ركعات",
    habit_mind_log_title: "كتابة اليوميات",
    habit_mind_log_desc: "إكمال التدوين اليومي",
    habit_fin_flow_title: "تعقب الميزانية",
    habit_fin_flow_desc: "تسجيل النفقات اليومية كاملة",
    alert_same_accounts: "لا يمكن أن يكون حساب المصدر وحساب الهدف متطابقين!",
    cat_food: "البقالة",
    cat_transport: "مواصلات",
    cat_tech: "تقنية",
    cat_bills: "فواتير واشتراكات",
    cat_invest: "ادخار واستثمار",
    cat_edu: "التعليم",
    cat_income: "الدخل",
    cat_other: "أخرى",
    acc_cash: "المحفظة النقدية",
    acc_bank: "الحساب البنكي",
    acc_credit: "بطاقة الائتمان",
    acc_business: "بطاقة الشركة",
    inspire_perfect: "يوم كامل. أُنجز كل شيء.",
    inspire_almost: "اقتربت، بقي القليل.",
    inspire_solid: "تقدّم جيد. واصل.",
    inspire_small: "بداية طيبة. الخطوات الصغيرة تتراكم.",
    inspire_welcome: "ابدأ يومك بأول عادة.",
    kpi_top_none: "لا يوجد بعد",
    kpi_focus_none: "لا يوجد بعد",
    fin_subtab_daily: "يومي",
    fin_subtab_calendar: "التقويم",
    fin_subtab_summary: "إحصائيات",
    fin_subtab_accounts: "الحسابات",
    fin_net_balance: "الصافي",
    fin_add_income: "دخل",
    fin_add_expense: "مصروف",
    fin_add_transfer: "تحويل",
    fin_select_category: "يرجى اختيار فئة.",
    fin_amount_label: "المبلغ",
    fin_date_label: "التاريخ",
    fin_desc_label: "ملاحظة",
    fin_source_account: "من حساب",
    fin_target_account: "إلى حساب",
    fin_delete_tx_confirm: "هل أنت متأكد من رغبتك في حذف هذه المعاملة؟",
    fin_add_account: "إضافة حساب",
    fin_edit_account: "تعديل",
    fin_delete_account: "حذف الحساب",
    fin_account_name: "اسم الحساب",
    fin_initial_balance: "الرصيد",
    fin_confirm_delete_account: "هل أنت متأكد من رغبتك في حذف هذا الحساب؟ لا يمكن التراجع عن هذا الإجراء.",
    auth_error: "رمز الدخول غير صحيح. حاول مرة أخرى.",
    settings_security_title: "رمز الدخول",
    passcode_current: "الرمز الحالي",
    passcode_new: "الرمز الجديد",
    passcode_confirm: "أعد إدخال الرمز",
    passcode_change_btn: "تغيير الرمز",
    passcode_changed: "تم تحديث رمز الدخول.",
    passcode_wrong_current: "الرمز الحالي غير صحيح.",
    passcode_mismatch: "الرمزان الجديدان غير متطابقين.",
    passcode_too_short: "استخدم ٤ أحرف على الأقل.",
    backup_title: "النسخ الاحتياطي والاستعادة",
    backup_desc: "احفظ جميع بيانات العادات واليوميات والمالية والتقويم في ملف JSON. لا يتضمن رمز الدخول وبيانات المزامنة.",
    backup_download: "تنزيل النسخة الاحتياطية",
    backup_copy: "نسخ إلى الحافظة",
    backup_restore_file: "استعادة من ملف…",
    backup_paste_toggle: "أو الصق نص النسخة الاحتياطية",
    backup_restore_btn: "استعادة",
    backup_undo: "التراجع عن آخر استعادة",
    backup_downloaded: "تم إنشاء ملف النسخة الاحتياطية.",
    backup_copied: "تم نسخ النسخة الاحتياطية إلى الحافظة.",
    backup_copy_failed: "تعذّر الوصول إلى الحافظة.",
    backup_invalid: "هذه ليست نسخة احتياطية صالحة من استقامة.",
    backup_confirm: "هل تريد استبدال البيانات الحالية بهذه النسخة؟\n\nالأيام: {days}\nاليوميات: {journal}\nالمعاملات: {transactions}\nالأحداث: {events}\n\nستُحفظ بياناتك الحالية ويمكنك التراجع.",
    backup_undo_confirm: "هل تريد العودة إلى البيانات السابقة لآخر استعادة؟",
    nav_progress: "التقدّم",
    nav_journal_short: "اليوميات",
    nav_finance_short: "المالية",
    auth_toggle: "إظهار أو إخفاء الرمز",
    day_prev: "اليوم السابق",
    day_next: "اليوم التالي",
    month_prev: "الشهر السابق",
    month_next: "الشهر التالي",
    month_select_label: "اختر الشهر",
    day_count: "أُنجز {done} من {total}",
    section_prayers: "الصلوات",
    section_dhikr: "الأذكار",
    section_quran: "القرآن الكريم",
    section_close: "الأهداف والمال",
    prayer_fajr: "الفجر",
    prayer_duha: "الضحى",
    prayer_dhuhr: "الظهر",
    prayer_asr: "العصر",
    prayer_maghrib: "المغرب",
    prayer_isha: "العشاء",
    prayer_witr: "الوتر",
    abbr_sunnah: "س",
    abbr_fard: "ف",
    abbr_wajib: "و",
    abbr_nafl: "ن",
    chip_legend: "س: سنة · ف: فرض · و: واجب · ن: نافلة. الأرقام عدد الركعات.",
    tag_auto: "تلقائي",
    status_done: "تمّ",
    status_left: "بقي {n}",
    grid_col_dhikr: "الأذكار",
    grid_col_quran: "القرآن",
    grid_col_read: "التعلّم",
    grid_col_sport: "الرياضة",
    grid_col_fuel: "الوجبات",
    grid_col_plan: "الخطة",
    grid_col_journal: "اليوميات",
    grid_col_expense: "المصروف",
    journal_delete_confirm: "هل تريد حذف هذه اليومية؟ لا يمكن التراجع.",
    mood_awesome: "ممتاز",
    mood_good: "جيد",
    mood_neutral: "عادي",
    mood_tired: "متعب",
    mood_bad: "سيئ",
    cat_cafe: "مقهى",
    cat_shopping: "التسوق",
    cat_housing: "السكن",
    cat_health: "صحة",
    cat_entertainment: "ترفيه",
    cat_salary: "راتب",
    cat_freelance: "دخل إضافي",
    cat_gift: "هدية",
    calendar_empty: "لا شيء مخطط لهذا اليوم.",
    calendar_untitled: "حدث بلا عنوان",
    settings_appearance: "المظهر",
    theme_label: "السمة",
    theme_light: "فاتح",
    theme_night: "ليلي",
    cancel: "إلغاء",
    sync_title: "المزامنة بين الأجهزة",
    sync_desc: "تتم مزامنة العادات واليوميات والمالية والتقويم تلقائيًا بين أجهزتك عبر ملف واحد في حسابك على Google.",
    sync_connect: "تسجيل الدخول عبر Google",
    sync_now: "زامِن الآن",
    sync_disconnect: "قطع الاتصال",
    sync_disconnect_confirm: "إيقاف المزامنة على هذا الجهاز؟ تبقى البيانات على هذا الجهاز.",
    sync_state_waiting: "متصل، بانتظار أول مزامنة",
    sync_error_auth: "أُلغي تسجيل الدخول إلى جوجل أو فشل",
    sync_error_scope: "لم يُمنح إذن Drive. اتصل مجدداً واسمح بـ Google Drive.",
    sync_error_gis: "تعذّر تحميل تسجيل دخول جوجل. تحقّق من الاتصال وأعد التحميل.",
    auth_setup_label: "إنشاء رمز دخول",
    auth_setup_btn: "حفظ وفتح",
    auth_setup_hint: "لا يوجد رمز محفوظ على هذا الجهاز بعد. اختر رمزاً من 4 أحرف على الأقل؛ يبقى على هذا الجهاز فقط.",
    sync_state_off: "غير متصل",
    sync_state_syncing: "جارٍ المزامنة…",
    sync_state_ok: "تمت المزامنة · {time}",
    sync_state_error: "فشلت المزامنة: {error}. ستتم إعادة المحاولة عند التغيير التالي.",
    sync_state_renew: "انتهت جلسة جوجل. المس هنا للتجديد.",
    section_week: "هذا الأسبوع",
    week_avg: "المعدل {n}%",
    today_agenda_title: "البرنامج",
    today_agenda_open: "فتح",
    sync_short_ok: "تمت المزامنة",
    section_summary: "الملخص",
    section_verse: "آية اليوم",
    section_hadith: "حديث اليوم",
    hadith_show_arabic: "النص العربي",
    hadith_source: "الأربعون النووية، الحديث {no} · {source}",
    nav_overview: "الرئيسية",
    nav_routines: "العادات",
    section_day: "اليوم",
    ov_go_routines: "سجّل عادات اليوم",
    section_month: "هذا الشهر",
    section_last_journal: "آخر يومية",
    see_all: "عرض الكل",
    ov_open_journal: "اكتب",
    brand_name: "استقامة",
    brand_tagline: "فاستقم كما أمرت",
    brand_tagline_src: "سورة هود، الآية 112",
    fin_nospend_ask: "ألم تنفق شيئًا اليوم؟",
    fin_nospend_btn: "لم أنفق شيئًا اليوم",
    fin_nospend_done: "لا إنفاق اليوم",
    fin_nospend_undo: "تراجع",
    fin_nospend_yesterday: "حدِّد الأمس أيضًا",
    fin_nospend_count: "أيام بلا إنفاق هذا الشهر: {n}",
    fin_nospend_month: "أيام بلا إنفاق",
    fin_nospend_day: "لا إنفاق",
    fin_bank_label: "البنك",
    fin_currency_label: "العملة",
    fin_target_amount: "المبلغ المستلم",
    bank_cash: "نقدًا",
    bank_other: "بنك آخر",
    cur_TRY: "الليرة التركية",
    cur_USD: "الدولار الأمريكي",
    cur_SAR: "الريال السعودي",
    cur_SYP: "الليرة السورية",
    fin_accounts_one: "حساب واحد",
    fin_accounts_many: "{n} حسابات",
    habit_fajr_tasbih_title: "تسبيحات الفجر",
    habit_dhuhr_tasbih_title: "تسبيحات الظهر",
    habit_asr_tasbih_title: "تسبيحات العصر",
    habit_maghrib_tasbih_title: "تسبيحات المغرب",
    habit_isha_tasbih_title: "تسبيحات العشاء",
    chip_legend_tasbih: "التسبيحات بعد الصلاة",
    section_market: "الأسواق",
    market_usd_try: "الدولار / الليرة التركية",
    market_usd_syp: "الدولار / الليرة السورية",
    market_gold_try: "غرام الذهب (ليرة تركية)",
    market_gold_usd: "غرام الذهب ($)",
    market_note: "الدولار والذهب: أسعار مباشرة، والتغير خلال 24 ساعة. الليرة السورية: السعر الرسمي، يُحدَّث يوميًا.",
    market_official: "رسمي · يومي",
    market_live: "مباشر",
    market_last: "آخر تحديث {time}",
    market_loading: "جارٍ التحميل…",
    fard_state_none: "غير محدد",
    fard_state_jamaat: "مع الجماعة",
    goal_title: "هدف الأربعين: تكبيرة الإحرام",
    read_today: "قرأت اليوم",
    read_hifz: "حفظت اليوم",
    read_of_quran: "/ {n} صفحة",
    read_of_hifz: "/ {n}",
    read_of_book: "/ {n} صفحة",
    read_khatm: "الختمة: {p} / {t} صفحة",
    read_khatm_unset: "الختمة: أدخل الصفحة التي وصلت إليها",
    read_eta: "تنتهي بعد ~{d} يومًا بهذا المعدل",
    read_khatms: "ختمات منجزة: {n}",
    read_edit: "تعديل",
    read_page_now: "الصفحة التي وصلت إليها (0–604)",
    read_target_quran: "صفحات يوميًا",
    read_target_hifz: "حفظ يوميًا",
    read_save: "حفظ",
    read_cancel: "إلغاء",
    read_book_add: "أضف الكتاب الذي تقرؤه",
    read_book_title: "عنوان الكتاب",
    read_book_total: "عدد الصفحات",
    read_book_page: "الصفحة التي وصلت إليها",
    read_target_book: "صفحات يوميًا",
    read_book_pages: "{p} / {t} صفحة",
    read_shelf: "كتب أنهيتها هذا العام: {n} · {list}",
    remaining_title: "المتبقي",
    remaining_done: "أنجزت كل شيء اليوم، ما شاء الله",
    goal_cal_label: "40 مربعًا، لكل يوم مربع: يمتلئ التالي إذا أدركت تكبيرة الإحرام في الصلوات الخمس، واليوم الناقص يعيد العدّ",
    goal_weak: "الأكثر فواتًا: {p} · {n} من {d} يومًا",
    goal_of: "/ {t} يومًا",
    goal_best: "الأفضل {n}",
    goal_today: "اليوم {n}/5 مع تكبيرة الإحرام",
    goal_today_done: "اكتمل اليوم، السلسلة مستمرة",
    goal_reached: "اكتملت الأربعون، ما شاء الله!",
    ov_today_routine: "روتين اليوم",
    fard_state_tekbir: "مع الجماعة، مع إدراك تكبيرة الإحرام",
    chip_legend_jamaat: "الفرض، نقرة واحدة: مع الجماعة",
    chip_legend_tekbir: "نقرتان: إدراك تكبيرة الإحرام",
    section_meals: "الوجبات",
    section_learning: "التطوير",
    section_body: "الرياضة والتخطيط",
    meal_breakfast: "الفطور",
    meal_snack: "وجبة خفيفة",
    meal_lunch: "الغداء",
    meal_dinner: "العشاء",
    meal_hint: "خمس وجبات يوميًا لزيادة الوزن بثبات: حدّد كل وجبة عند تناولها.",
    habit_snack_morning_title: "وجبة الضحى الخفيفة",
    habit_lunch_title: "الغداء",
    habit_snack_afternoon_title: "وجبة العصر الخفيفة",
    habit_dinner_title: "العشاء",
    habit_tafsir_reading_title: "التفسير",
    habit_tafsir_reading_desc: "صفحة من التفسير يوميًا",
    habit_daily_hifz_title: "الحفظ",
    habit_daily_hifz_desc: "آية أو حديث أو دعاء",
    habit_arabic_calligraphy_title: "الكتابة (الخط)",
    habit_arabic_calligraphy_desc: "تمرين الكتابة (المشق)",
    habit_english_video_title: "فيديو بالإنجليزية",
    habit_english_video_desc: "تمرين الاستماع",
    section_rewards: "المكافآت",
    rewards_sub: "مكافآت حلال تعينك على النمو. اضغط على القلم لتغيير أيٍّ منها.",
    reward_cond_perfect: "{n} يوم كامل (100%)",
    reward_cond_strong: "{n} أيام متتالية بنسبة 80%+",
    reward_cond_meals: "{n} أيام متتالية بخمس وجبات",
    reward_claim: "استلمتها",
    reward_claimed: "استُلمت · {date}",
    reward_edit: "تعديل المكافأة",
    reward_earned_title: "استحققت مكافأة",
    reward_go: "عرض المكافآت",
    reward_r1: "حلوى تحبها أو طبق فاكهة كبير",
    reward_r2: "قلم خط جديد أو حبر",
    reward_r3: "وجبة دسمة في مطعم تحبه",
    reward_r4: "كتاب جديد: تفسير أو سيرة أو بالإنجليزية",
    reward_r5: "رحلة يوم: مسجد تاريخي أو متحف",
    reward_r6: "معدات رياضية: حذاء جديد أو أدوات تمرين",
    reward_r7: "طقم خط فاخر أو دروس مع أستاذ",
    reward_r8: "مساهمة في صندوق العمرة ووليمة للأصدقاء",
    bridge_desc: "برنامج صغير في حسابك على Google يزامن أجهزتك. تمنحه الإذن مرة واحدة، ثم لا يطلب التطبيق تسجيل الدخول إلى Google مرة أخرى.",
    bridge_step1: "انسخ رمز الإعداد.",
    bridge_copy_script: "نسخ الرمز",
    bridge_step2: "افتح مشروعًا جديدًا في script.google.com، واستبدل كل محتواه بالرمز ثم احفظ.",
    bridge_open: "فتح script.google.com",
    bridge_step3: "نشر ← نشر جديد ← النوع: تطبيق ويب. التنفيذ باسم: أنا، من لديه حق الوصول: أي شخص. اضغط نشر وامنح الإذن (مرة واحدة فقط).",
    bridge_step4: "الصق عنوان تطبيق الويب الذي يظهر لك أدناه. على أجهزتك الأخرى الصق رمز الاتصال بدلًا منه.",
    bridge_input_ph: "istikamet:… أو عنوان …/exec",
    bridge_input_label: "عنوان تطبيق الويب أو رمز الاتصال",
    bridge_connect: "اتصال",
    bridge_done_title: "متصل بشكل دائم",
    bridge_done_desc: "تتصل أجهزتك الأخرى تلقائيًا: يكفي تسجيل الدخول عبر Google هناك مرة واحدة.",
    bridge_copy_code: "نسخ رمز الاتصال",
    bridge_copied: "تم النسخ.",
    bridge_copy_manual: "النسخ غير مسموح هنا: حدّد النص أدناه وانسخه.",
    bridge_checking: "جارٍ التحقق من الاتصال…",
    bridge_connected: "تم الاتصال: {email}. جارٍ المزامنة الآن.",
    sync_error_bridge: "لم يستجب برنامج المزامنة بشكل صحيح. تأكد من نشره كتطبيق ويب.",
    sync_error_bridge_key: "المفتاح غير مطابق. انسخ الرمز مجددًا وانشره كنسخة جديدة، أو الصق رمز اتصال جديدًا.",
    sync_error_bridge_access: "البرنامج غير متاح للتطبيق. في النشر اختر: من لديه حق الوصول: أي شخص.",
    sync_error_bridge_input: "الصق عنوان تطبيق الويب (…/exec) أو رمز اتصال يبدأ بـ istikamet:",
    sync_error_offline: "لا يوجد اتصال. التغييرات محفوظة هنا وستتم مزامنتها لاحقًا.",
    cat_meal: "طعام خارج المنزل",
    cat_grocery: "بقالة",
    cat_dorm: "السكن الجامعي",
    cat_school: "الجامعة (İAÜ)",
    cat_care: "عناية شخصية",
    cat_sport: "رياضة",
    cat_books: "كتب ودورات",
    cat_clothes: "ملابس",
    cat_gift_out: "هدايا ومناسبات",
    cat_charity: "صدقة وتبرع",
    cat_allowance: "مصروف (العائلة)",
    cat_scholarship: "منحة",
    cat_exchange: "صرف عملات",
    fin_items_label: "البنود (اختياري)",
    fin_items_add: "إضافة بند",
    fin_item_name_ph: "مثلًا: ماء",
    fin_items_total_as_amount: "المجموع {total}: يُستخدم كمبلغ",
    fin_items_left: "{total} مفصّل · المتبقي {left}",
    fin_items_over_short: "البنود {total} أكثر من {amount}",
    fin_items_over: "مجموع البنود أكبر من المبلغ. صحّح بندًا أو المبلغ.",
    fin_edit_tx: "تعديل المعاملة",
    bridge_paste_label: "الصق رمز الاتصال (أو عنوان تطبيق الويب):",
    bridge_help: "أول مرة؟ طريقة الإعداد (على الحاسوب)",
    read_more: "اقرأ المزيد",
    read_less: "عرض أقل",
    rewards_show_all: "عرض كل المكافآت ({n})",
    rewards_show_less: "عرض أقل",
    calendar_pick_day: "اختر يومًا",
    sum_week: "أسبوعي",
    sum_month: "شهري",
    sum_prev: "الفترة السابقة",
    sum_next: "الفترة التالية",
    sum_routines: "العادات",
    sum_tap_hint: "المس صفًا لعرض التفاصيل",
    sum_vs_week: "{n} نقطة مقارنة بالأسبوع الماضي",
    sum_vs_month: "{n} نقطة مقارنة بالشهر الماضي",
    sum_perfect: "أيام كاملة",
    sum_strong: "أيام 80%+",
    sum_full_meals: "أيام بخمس وجبات",
    sum_best: "الأفضل: {day} ({n}%)",
    sum_worst: "الأقل: {day} ({n}%)",
    sum_tekbir: "تكبيرة {n}",
    sum_group_fard: "الصلوات المفروضة",
    sum_group_sunnah: "السنن والضحى والوتر",
    sum_group_tasbih: "التسبيحات",
    sum_group_dhikr: "الذكر والقرآن",
    sum_group_meals: "الوجبات",
    sum_group_learning: "التعلّم",
    sum_group_body: "الرياضة والتخطيط",
    sum_group_close: "ختام اليوم",
    bridge_advanced: "متقدم: الاتصال برمز",
    welcome_text: "تتم مزامنة عاداتك ويومياتك وأموالك بين أجهزتك عبر حسابك على Google.",
    welcome_google: "تسجيل الدخول عبر Google",
    welcome_skip: "البدء بدون Google",
    settings_security_title_optional: "رمز الدخول (اختياري)",
    passcode_set_btn: "تعيين رمز",
    passcode_set_done: "تم تعيين الرمز. سيطلبه التطبيق عند الفتح.",
    passcode_optional_hint: "اختياري: مع الرمز يطلبه التطبيق عند الفتح.",
    nav_summary: "الملخص",
    summary_subtitle: "أسابيعك وشهورك في لمحة.",
    sum_avg_short: "المتوسط",
    sum_daily_title: "النتيجة اليومية",
    sum_prev_week: "الأسبوع الماضي",
    sum_prev_month: "الشهر الماضي",
    sum_tap_ring: "المس حلقة لعرض التفاصيل",
    section_country: "دولة اليوم",
    country_read_more: "اقرأ في ويكيبيديا",
    country_flag_alt: "علم {name}",
    country_capital: "العاصمة",
    country_population: "السكان",
    country_area: "المساحة",
    country_density: "الكثافة السكانية",
    country_continent: "القارة",
    country_languages: "اللغة الرسمية",
    country_currency: "العملة",
    country_coast: "ساحل بحري",
    country_coast_yes: "نعم",
    country_coast_no: "لا (دولة حبيسة)",
    country_bigger: "أكبر من تركيا بـ {n} مرة",
    country_smaller: "أصغر من تركيا بـ {n} مرة",
    country_same: "بحجم تركيا تقريبًا",
    country_fraction: "نحو {n} من مساحة تركيا",
    nav_modules: "الوحدات",
    modules_subtitle: "اختر وحدة لفتحها.",
    mod_summary_desc: "تقريرك الأسبوعي والشهري",
    mod_rewards: "المكافآت",
    mod_rewards_desc: "مكافآت حلال تنالها بالأيام الثابتة",
    mod_rewards_earned: "{n} من {t} مكتسبة",
    mod_rewards_ready: "{n} بانتظارك",
    mod_sport: "الرياضة",
    mod_sport_desc: "برنامج تمارينك والأوزان ومتابعة وزنك",
    sport_peek_today: "اليوم: {t} · أنجزت {n}/{m}",
    sport_peek_rest: "يوم راحة · التالي: {d}، {t}",
    sport_rest_day: "اليوم يوم راحة",
    sport_rest_of: "{d} يوم راحة",
    sport_next: "التمرين التالي: {d} · {t}",
    sport_add_day: "أضف تمرينًا في هذا اليوم",
    sport_week: "أسبوع التمارين",
    sport_edit: "تعديل البرنامج",
    sport_done_edit: "تم",
    sport_today: "اليوم",
    sport_moves: "تمارين",
    sport_min: "د",
    sport_done_word: "منجزة",
    sport_all_done: "أنهيت تمرين اليوم، بارك الله فيك!",
    sport_view_only: "تُسجَّل المجموعات والأوزان في يوم التمرين نفسه.",
    sport_warmup: "الإحماء",
    sport_set_n: "المجموعة {n}",
    sport_rest_s: "راحة {n} ث",
    sport_weight_aria: "وزن {name} بالكيلوغرام",
    sport_last: "المرة الماضية: {kg} كغ",
    sport_find_images: "ابحث عن صور",
    sport_add_photo: "أضف صورة",
    sport_change_photo: "غيّر الصورة",
    sport_photo_full: "تعذّر حفظ الصورة، المساحة ممتلئة.",
    sport_suggested: "اقتراح",
    sport_checklist: "خطة الانضباط",
    sport_check_hint_today: "يوم تمرين: علّم خطوات الصباح كلما أنجزتها.",
    sport_check_hint_eve: "غدًا تمرين: أنهِ تحضيرات المساء الليلة.",
    sport_check_hint: "مساء اليوم السابق وصباح كل تمرين.",
    sport_evening: "تحضير المساء",
    sport_morning: "صباح التمرين",
    sport_add_item: "أضف خطوة",
    sport_delete: "حذف",
    sport_up: "إلى الأعلى",
    sport_down: "إلى الأسفل",
    sport_body: "متابعة الوزن",
    sport_body_none: "زن نفسك مرة في الأسبوع في الوقت نفسه وسجّله هنا.",
    sport_body_start: "البداية",
    sport_body_now: "الآن",
    sport_body_change: "التغيّر",
    sport_body_ph: "وزنك اليوم (كغ)",
    sport_body_save: "حفظ",
    sport_tips: "اقتراحاتي",
    sport_tips_note: "إرشادات عامة لشخص بالغ سليم وليست نصيحة طبية. توقّف عن أي تمرين يؤلم المفاصل.",
    sport_tip_1: "لزيادة الوزن وأنت 63 كغ، كُل يوميًا نحو 300–500 سعرة أكثر مما تحرق، واستهدف 0.25–0.5 كغ أسبوعيًا. زن نفسك مرة في الأسبوع في الوقت نفسه.",
    sport_tip_2: "البروتين: 1.6–2 غ لكل كيلوغرام، أي نحو 100–125 غ يوميًا لك (بيض، حليب/لبن، جبن، دجاج، عدس)، موزعة على 3–4 وجبات.",
    sport_tip_3: "زيادة الحمل تدريجيًا: إذا أنهيت 3 × 12 بأداء سليم فزد الوزن درجة (2.5–5 كغ) في المرة التالية، وإن نزلت التكرارات إلى 8–10 فارجع تدريجيًا إلى 12.",
    sport_tip_4: "استرح 90 ثانية على الأجهزة الكبيرة (دفع الأرجل، دفع الصدر، السحب، التجديف، دفع الكتف) و60 ثانية على الصغيرة.",
    sport_tip_5: "الذراعان كانا يعملان بشكل غير مباشر فقط، فأضفت يوم الثلاثاء مجموعتين لكل من العضلة ذات الرأسين والثلاثية، ويوم الخميس تمرين السمانة. عليها علامة «اقتراح» ويمكنك حذفها.",
    sport_tip_6: "قم بمجموعة إحماء خفيفة على الجهاز الأول قبل المجموعات الأساسية.",
    sport_tip_7: "نم 7–9 ساعات: العضلة تنمو أثناء الراحة لا أثناء التمرين.",
    sport_tip_8: "راجع الأوزان كل 6–8 أسابيع وبدّل جهازًا أو اثنين ليستمر التقدّم.",
    sport_day_title: "اسم التمرين",
    sport_day_note: "ملاحظة",
    sport_move_day: "اليوم",
    sport_warm_detail: "تفاصيل الإحماء",
    sport_f_name: "الجهاز / التمرين",
    sport_f_tr: "الوصف",
    sport_f_target: "العضلات المستهدفة",
    sport_f_sets: "المجموعات",
    sport_f_reps: "التكرارات",
    sport_f_rest: "الراحة (ث)",
    sport_add_ex: "أضف تمرينًا",
    sport_del_day: "احذف يوم التمرين هذا",
    sport_del_day_confirm: "هل تريد حذف يوم التمرين هذا؟",
    sport_new_ex: "تمرين جديد",
    sport_new_day: "تمرين جديد",
    sport_reset: "ارجع إلى البرنامج الافتراضي",
    sport_reset_confirm: "إعادة البرنامج إلى الافتراضي؟ سجلاتك وأوزانك تبقى.",
    sport_timer: "راحة",
    sport_timer_done: "انتهت الراحة، المجموعة التالية!",
    rem_title: "الإشعارات",
    rem_web_note: "تصل التذكيرات في تطبيق أندرويد. يمكنك ضبطها هنا، وتبدأ عند فتح التطبيق على هاتفك.",
    rem_daily: "تذكير يومي",
    rem_daily_time: "الوقت",
    rem_prayers: "تذكيرات الصلاة",
    rem_prayers_desc: "حسب مواقيت رئاسة الشؤون الدينية لمنطقتك: الفجر بعد الإمساك، والبقية بعد الأذان. يسألك الإشعار هل صليت في المسجد.",
    rem_city: "الولاية",
    rem_district: "المنطقة",
    rem_fajr_after: "الفجر: دقائق بعد الإمساك",
    rem_other_after: "الظهر والعصر والعشاء: دقائق بعد الأذان",
    rem_maghrib_after: "المغرب: دقائق بعد الأذان",
    rem_test: "أرسل إشعارًا تجريبيًا",
    rem_exact_btn: "اسمح بالمنبهات الدقيقة",
    rem_daily_title: "كيف كان يومك؟",
    rem_daily_body: "أكمل يومك: سجّل عاداتك قبل النوم.",
    rem_prayer_title: "صلاة {p}",
    rem_prayer_body: "هل صليت {p} في المسجد؟ سجّلها حتى لا تنسى.",
    rem_action_yes: "نعم، في المسجد",
    rem_prayer_q: "سجّل ما صليته في {p}",
    rem_prayer_cat: "الصلاة",
    rem_adhan_at: "الأذان {t}",
    rem_action_open: "افتح",
    rem_pick_city: "اختر الولاية",
    rem_pick_district: "اختر المنطقة",
    rem_offline: "تعذّر تحميل مواقيت الصلاة، تحقّق من اتصالك.",
    rem_need_place: "اختر ولايتك ومنطقتك لتصلك تذكيرات الصلاة.",
    rem_col_prayer: "الصلاة",
    rem_col_time: "الوقت",
    rem_col_alert: "التذكير",
    rem_imsak: "الإمساك",
    rem_source: "مواقيت اليوم لـ {place}.",
    rem_no_permission: "إشعارات التطبيق معطّلة. فعّلها من إعدادات الهاتف.",
    rem_scheduled: "ضُبط {n} تذكيرًا للأسبوع القادم.",
    rem_scheduled_split: "للأسبوع القادم: {p} تذكير صلاة و{z} تذكير ذكر و{d} تذكير يومي.",
    rem_dhikr: "تذكير بالذكر خلال اليوم",
    rem_dhikr_desc: "في أوقات عشوائية: أيام قليلة وأيام أكثر، ولا يأتي بإيقاع ثابت.",
    rem_dhikr_from: "من",
    rem_dhikr_to: "إلى",
    rem_dhikr_cats: "أي الأذكار",
    rem_dhikr_today: "اليوم {n} تذكيرات، بقي منها {left}.",
    rem_dhikr_count: "{n} مرة",
    rem_overlay_off: "ليظهر الذكر وسط الشاشة وأنت في تطبيق آخر (واتساب وغيره)، فعّل إذن «الظهور فوق التطبيقات الأخرى».",
    rem_overlay_on: "الظهور فوق التطبيقات الأخرى: مفعّل.",
    rem_overlay_btn: "اسمح",
    rem_dhikr_test_pop: "بعد 5 ثوانٍ تظهر نافذة الذكر. انتقل إلى تطبيق آخر لتراها فوقه.",
    rem_dhikr_of: "من {n}",
    rem_dhikr_tap: "اضغط مع كل ذكر",
    rem_dhikr_done: "تم، تقبّل الله",
    rem_dhikr_later: "لاحقًا",
    rem_dhikr_test: "جرّب تذكير الذكر",
    rem_dhikr_test_sent: "سيظهر تذكير الذكر خلال 5 ثوانٍ. أقفل الشاشة أو انتقل إلى تطبيق آخر لتراه.",
    rem_dhikr_popup_note: "إن لم يظهر فوق الشاشة: إعدادات أندرويد ← التطبيقات ← İstikâmet ← الإشعارات ← تذكير بالذكر ← فعّل «الظهور على الشاشة».",
    rem_cat_salavat: "الصلاة على النبي",
    rem_cat_tevhid: "التوحيد",
    rem_cat_tesbih: "التسبيح",
    rem_cat_istigfar: "الاستغفار",
    rem_cat_tawakkul: "الحوقلة والتوكل",
    rem_cat_dua: "الأدعية",
    rem_banner_title: "لم تُضبط تذكيرات الصلاة",
    rem_banner_go: "اضبط",
    rem_next: "التالي: {t}.",
    rem_not_exact: "المنبهات الدقيقة معطّلة، فقد تتأخر التذكيرات بضع دقائق.",
    rem_error: "تعذّر ضبط التذكيرات.",
    rem_web_only: "الإشعار التجريبي يعمل في تطبيق أندرويد.",
    rem_test_sent: "سيصل إشعار تجريبي خلال 5 ثوانٍ.",
    mod_countries_desc: "دولة كل يوم: الخريطة والقادة والدين والاقتصاد",
    mod_summary: "الملخص",
    mod_countries: "الدول",
    mod_atlas: "أطلس الجغرافيا الإسلامية",
    mod_atlas_desc: "أراضي الدول الإسلامية بين ٦٣٢ و١٩١٤م على خريطة تفاعلية",
    mod_atlas_chip: "٢٤ لقطة زمنية",
    atlas_offline: "يحتاج الأطلس إلى اتصال بالإنترنت.",
    country_today: "دولة اليوم",
    country_daily_hint: "دولة جديدة كل يوم",
    country_prev: "اليوم السابق",
    country_next: "اليوم التالي",
    country_map_title: "خريطة {name}",
    country_open_gmaps: "افتح في خرائط Google",
    country_basics: "لمحة سريعة",
    country_people: "السكان",
    country_median_age: "العمر الوسيط",
    country_life_exp: "متوسط العمر المتوقع",
    country_marriage_m: "متوسط سن الزواج الأول، الرجال",
    country_marriage_f: "متوسط سن الزواج الأول، النساء",
    country_years: "{n} سنة",
    country_economy: "المال والاقتصاد",
    country_gdp_pc: "نصيب الفرد من الناتج المحلي",
    country_fx_note: "أسعار صرف مرجعية يومية",
    country_fx_none: "سعر الصرف غير متاح",
    country_gov: "القيادة",
    country_hos: "رئيس الدولة",
    country_hog: "رئيس الحكومة",
    country_hos_hog: "رئيس الدولة والحكومة",
    country_since: "منذ {y}",
    country_prev_hos: "رؤساء الدولة السابقون",
    country_prev_hog: "رؤساء الحكومة السابقون",
    country_loading: "جارٍ التحميل…",
    country_offline: "تعذّر التحميل. تحقّق من اتصالك.",
    country_about: "نبذة",
    country_sources: "المصادر: ويكي بيانات، البنك الدولي، الأمم المتحدة وبيو للأبحاث (Our World in Data)، ويكيبيديا، Natural Earth، OpenStreetMap. السنة بين القوسين هي سنة الرقم.",
    country_founded: "التأسيس",
    country_decade: "حوالي {y}",
    country_bc: "{y} ق.م",
    country_spoken: "لغات أخرى متداولة",
    country_work: "العمل",
    country_work_note: "توزّع العاملين حسب القطاع (لا تتوفر بيانات المهن لكل الدول)",
    country_jobs_srv: "الخدمات (التجارة، الصحة، التعليم، المكاتب…)",
    country_jobs_ind: "الصناعة (المصانع، البناء، التعدين)",
    country_jobs_agr: "الزراعة والغابات وصيد الأسماك",
    country_unemployment: "معدل البطالة",
    country_year_of: "بيانات البنك الدولي لعام {y}",
    country_religion: "الدين",
    country_religion_note: "توزّع السكان حسب الدين الذي يصرّحون به، {y} (مركز بيو للأبحاث)",
    rel_mus: "مسلمون",
    rel_chr: "مسيحيون",
    rel_una: "بلا انتماء ديني",
    rel_hin: "هندوس",
    rel_bud: "بوذيون",
    rel_jew: "يهود",
    rel_oth: "أديان أخرى",
    country_wars: "أبرز الحروب التي شاركت فيها"
  }
};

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

const APP_LOCALES = { en: 'en-US', tr: 'tr-TR', ar: 'ar-u-nu-latn' };
function appLocale() {
  return APP_LOCALES[STATE.language] || 'en-US';
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function formatMoney(amount, fractionDigits = 2, currency = 'TRY') {
  const c = CURRENCIES[currency] || CURRENCIES.TRY;
  const n = Math.abs(amount).toLocaleString(appLocale(), { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits });
  return `${amount < 0 ? '-' : ''}${c.prefix}${n}${c.suffix}`;
}

function scoreClass(pct) {
  if (pct === 100) return 'score-100';
  if (pct >= 50) return 'score-med';
  return pct > 0 ? 'score-low' : 'score-0';
}

// Earliest day that has at least one completed routine, or null.
function getEarliestActiveDate() {
  let earliest = null;
  Object.keys(STATE.db).forEach(key => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
    const day = STATE.db[key];
    if (!day || !Object.values(day).some(v => v === true)) return;
    if (earliest === null || key < earliest) earliest = key;
  });
  return earliest ? parseDateKey(earliest) : null;
}

// Setup virtual keypad handler with desktop physical keyboard filtering
function setupKeypad(inputEl, keypadEl, onOkCallback) {
  if (!inputEl || !keypadEl) return;

  const buttons = keypadEl.querySelectorAll('.key-btn');
  buttons.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const val = btn.getAttribute('data-val');
      let currentVal = inputEl.value;

      if (val === 'clear') {
        inputEl.value = '';
      } else if (val === 'backspace') {
        inputEl.value = currentVal.slice(0, -1);
      } else if (val === '00') {
        if (currentVal !== '' && currentVal !== '-') {
          inputEl.value = currentVal + '00';
        }
      } else if (val === '.') {
        if (currentVal === '' || currentVal === '-') {
          inputEl.value = currentVal + '0.';
        } else if (!currentVal.includes('.')) {
          inputEl.value = currentVal + '.';
        }
      } else if (val === '-') {
        if (currentVal.startsWith('-')) {
          inputEl.value = currentVal.slice(1);
        } else {
          inputEl.value = '-' + currentVal;
        }
      } else if (val === 'ok') {
        if (onOkCallback) onOkCallback();
      } else {
        if (currentVal === '0') {
          inputEl.value = val;
        } else if (currentVal === '-0') {
          inputEl.value = '-' + val;
        } else {
          inputEl.value = currentVal + val;
        }
      }
      
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      inputEl.focus();
    });
  });

  inputEl.addEventListener('keydown', (e) => {
    const allowedKeys = ['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Escape', 'Enter'];
    if (allowedKeys.includes(e.key) || e.ctrlKey || e.metaKey) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (onOkCallback) onOkCallback();
      }
      return;
    }

    if (/^[0-9]$/.test(e.key)) {
      return;
    }

    if (e.key === '-') {
      e.preventDefault();
      let currentVal = inputEl.value;
      if (currentVal.startsWith('-')) {
        inputEl.value = currentVal.slice(1);
      } else {
        inputEl.value = '-' + currentVal;
      }
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }

    if (e.key === '.') {
      if (inputEl.value.includes('.')) {
        e.preventDefault();
      }
      return;
    }

    e.preventDefault();
  });
}

// Categories follow how the money is actually spent (student life: dorm, university, meals out vs.
// groceries). `val` is what a transaction stores, so it never changes; labels come from `id`.
const FINANCE_CATEGORIES = {
  expense: [
    { id: "cat_meal", val: "Yemek", icon: "food", color: "#f59e0b" },
    { id: "cat_grocery", val: "Market", icon: "grocery", color: "#16a34a" },
    { id: "cat_cafe", val: "Kafe", icon: "cafe", color: "#b45309" },
    { id: "cat_dorm", val: "Yurt", icon: "housing", color: "#0d9488" },
    { id: "cat_school", val: "Okul", icon: "school", color: "#2563eb" },
    { id: "cat_care", val: "Kişisel bakım", icon: "care", color: "#db2777" },
    { id: "cat_sport", val: "Spor", icon: "sport", color: "#ea580c" },
    { id: "cat_books", val: "Kitap & kurs", icon: "edu", color: "#7c3aed" },
    { id: "cat_clothes", val: "Giyim", icon: "clothes", color: "#9333ea" },
    { id: "cat_transport", val: "Ulaşım", icon: "transport", color: "#3b82f6" },
    { id: "cat_bills", val: "Faturalar", icon: "bills", color: "#ef4444" },
    { id: "cat_health", val: "Sağlık", icon: "health", color: "#06b6d4" },
    { id: "cat_tech", val: "Teknoloji", icon: "tech", color: "#0891b2" },
    { id: "cat_gift_out", val: "Hediye & davet", icon: "gift", color: "#e11d48" },
    { id: "cat_charity", val: "Sadaka & bağış", icon: "charity", color: "#15803d" },
    { id: "cat_entertainment", val: "Eğlence", icon: "entertainment", color: "#8b5cf6" },
    { id: "cat_invest", val: "Yatırım", icon: "invest", color: "#eab308" },
    { id: "cat_other", val: "Diğer", icon: "other", color: "#6b7280" }
  ],
  income: [
    { id: "cat_allowance", val: "Harçlık", icon: "income", color: "#10b981" },
    { id: "cat_scholarship", val: "Burs", icon: "school", color: "#2563eb" },
    { id: "cat_salary", val: "Maaş", icon: "salary", color: "#059669" },
    { id: "cat_exchange", val: "Döviz bozdurma", icon: "transfer", color: "#0e7490" },
    { id: "cat_freelance", val: "Ek Gelir", icon: "tech", color: "#06b6d4" },
    { id: "cat_gift", val: "Hediye", icon: "gift", color: "#ec4899" },
    { id: "cat_invest", val: "Yatırım", icon: "invest", color: "#eab308" },
    { id: "cat_other", val: "Diğer", icon: "income", color: "#6b7280" }
  ]
};

// One-time move of transactions from the old categories, by what their notes say.
const CATEGORY_RULES = [
  ['Sadaka & bağış', /sadaka|zekat|zekât|bağış|infak|fitre/],
  ['Hediye & davet', /takı|nikah|nikâh|düğün|hediye|doğum günü/],
  ['Okul', /fotokopi|çıktı|harç|iaü|aydın|okul|kırtasiye|ders kitabı/],
  ['Yurt', /çamaşır|kirli sepet|galoş|yurt|kira/],
  ['Spor', /spor|gym|fitness|salon üyelik/],
  ['Kişisel bakım', /şampuan|diş macun|diş fırç|tıraş|sabun|deodorant|berber|kuaför|krem|parfüm/],
  ['Yemek', /tost|pide|yemek|döner|kebap|lokanta|restoran|burger|pizza|çorba|lahmacun|dürüm/],
  ['Market', /(^|[\s,+])su($|[\s,+])|mandalina|şok|bim|a101|migros|market|groceries|çikolata|kuruyemiş|yoğurt|ekmek|meyve|beypazarı|içecek|süt|peynir/]
];
const LEGACY_CATEGORY = { 'Gıda': 'Market', 'Konut': 'Yurt', 'Eğitim': 'Kitap & kurs', 'Alışveriş': 'Diğer', 'Gelir': 'Diğer' };

function recategorize(tx) {
  if (tx.type === 'transfer') return tx.category;
  const text = `${tx.description || ''} ${(tx.items || []).map(i => i.name).join(' ')}`.toLocaleLowerCase('tr');
  if (tx.type === 'income') {
    if (/usd|dolar|döviz|euro|bozdur/.test(text)) return 'Döviz bozdurma';
    if (/burs/.test(text)) return 'Burs';
    if (/harçlık|babam|annem|aile/.test(text)) return 'Harçlık';
    return LEGACY_CATEGORY[tx.category] || tx.category;
  }
  const rule = CATEGORY_RULES.find(([, re]) => re.test(text));
  if (rule) return rule[0];
  return LEGACY_CATEGORY[tx.category] || tx.category;
}

const catInfo = (category, type) => {
  const list = FINANCE_CATEGORIES[type === 'income' ? 'income' : 'expense'] || [];
  const found = list.find(c => c.val === category);
  if (found) return found;
  const fallback = [...FINANCE_CATEGORIES.expense, ...FINANCE_CATEGORIES.income].find(c => c.val === category);
  return fallback || { val: category, icon: category === 'Transfer' ? 'transfer' : 'other', color: category === 'Transfer' ? '#0e7490' : '#6b7280' };
};

// Currencies an account can hold. Amounts are never converted: totals are kept per currency.
const CURRENCIES = {
  TRY: { label: 'TL', prefix: '', suffix: ' TL', short: '₺' },
  USD: { label: 'USD', prefix: '$', suffix: '', short: '$' },
  SAR: { label: 'SAR', prefix: '', suffix: ' SAR', short: 'SR' },
  SYP: { label: 'SYP', prefix: '', suffix: ' SYP', short: 'LS' }
};
const CURRENCY_ORDER = ['TRY', 'USD', 'SAR', 'SYP'];

// Banks show their own logo (rutin/banks, taken from each bank's website; `zoom` trims the
// logo's built-in margin); cash and other banks use a line icon.
const BANKS = {
  ziraat:   { name: 'Ziraat Bankası', mark: 'Z', color: '#e30613', logo: 'banks/ziraat.jpg', zoom: 1.45 },
  albaraka: { name: 'Albaraka Türk', mark: 'AT', color: '#008d5b', logo: 'banks/albaraka.svg', zoom: 1.05 },
  kuveyt:   { name: 'Kuveyt Türk', mark: 'KT', color: '#0b4d3a', ink: '#f2c94c', logo: 'banks/kuveyt.png', zoom: 1.28 },
  papara:   { name: 'Papara', mark: 'P', color: '#16161d', logo: 'banks/papara.png', zoom: 1.35 },
  cash:     { icon: 'wallet', color: '#0b2236' },
  other:    { icon: 'bank', color: '#5b7489' }
};
const BANK_ORDER = ['ziraat', 'albaraka', 'kuveyt', 'papara', 'cash', 'other'];

// The user's accounts, added once by StorageManager.migrateAccounts (balance 0 until edited).
const ACCOUNT_SEED = {
  ziraat_fatih: ['ziraat', 'Fatih', 'TRY'],
  ziraat_mine: ['ziraat', 'Mine', 'TRY'],
  ziraat_cumhuriyet: ['ziraat', 'Cumhuriyet', 'TRY'],
  ziraat_other: ['ziraat', 'Diğer', 'TRY'],
  albaraka_try: ['albaraka', 'TL hesabı', 'TRY'],
  albaraka_usd: ['albaraka', 'Dolar hesabı', 'USD'],
  kuveyt_main: ['kuveyt', 'Ana hesap', 'TRY'],
  papara_main: ['papara', 'Ana hesap', 'TRY'],
  cash: ['cash', 'Nakit', 'TRY']
};

function bankName(id) {
  if (BANKS[id] && BANKS[id].name) return BANKS[id].name;
  const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
  return id === 'cash' ? dict.bank_cash : dict.bank_other;
}

function bankMark(id, extraClass = '') {
  const b = BANKS[id] || BANKS.other;
  if (b.logo) {
    return `<span class="bank-mark bank-mark--logo ${extraClass}" aria-hidden="true"><img src="${b.logo}?v=3" alt="" decoding="async" style="--zoom:${b.zoom || 1}"></span>`;
  }
  const inner = b.icon ? `<svg class="icon"><use href="#i-${b.icon}"/></svg>` : escapeHTML(b.mark);
  return `<span class="bank-mark ${extraClass}" style="--bank:${b.color};--bank-ink:${b.ink || '#fff'}" aria-hidden="true">${inner}</span>`;
}

function accountBank(key) {
  const acc = STATE.finance.accounts[key];
  return acc && BANKS[acc.bank] ? acc.bank : 'other';
}

function accCurrency(key) {
  const acc = STATE.finance.accounts[key];
  return acc && CURRENCIES[acc.currency] ? acc.currency : 'TRY';
}

function txCurrency(tx) {
  return CURRENCIES[tx.currency] ? tx.currency : accCurrency(tx.account);
}

// "Ziraat Bankası · Fatih"; a bank with a single account is shown by its name alone.
function accountLabel(key) {
  const acc = STATE.finance.accounts[key];
  if (!acc) return key;
  const bank = accountBank(key);
  if (bank === 'cash' || bank === 'other') return acc.name;
  const siblings = Object.keys(STATE.finance.accounts).filter(k => accountBank(k) === bank).length;
  return siblings > 1 ? `${bankName(bank)} · ${acc.name}` : bankName(bank);
}

function sumByCurrency(txs) {
  const totals = {};
  txs.forEach(tx => {
    const c = txCurrency(tx);
    totals[c] = (totals[c] || 0) + tx.amount;
  });
  return totals;
}

function formatTotals(totals, fractionDigits = 2) {
  const keys = CURRENCY_ORDER.filter(c => totals[c]);
  return keys.length ? keys.map(c => formatMoney(totals[c], fractionDigits, c)).join(' · ') : formatMoney(0, fractionDigits);
}

// One line per currency, for the totals boxes.
function moneyLinesHTML(totals, fractionDigits = 2) {
  const keys = CURRENCY_ORDER.filter(c => totals[c]);
  if (!keys.length) return `<span class="money-line" dir="ltr">${formatMoney(0, fractionDigits)}</span>`;
  return keys.map(c => `<span class="money-line${totals[c] < 0 ? ' is-neg' : ''}" dir="ltr">${formatMoney(totals[c], fractionDigits, c)}</span>`).join('');
}

// Account dropdown for the transaction form: bank marks, balances and keyboard support. The native
// <select> stays in the form as the value, so the rest of the form logic is unchanged.
const AccountPicker = {
  pickers: [],

  enhance(select) {
    if (!select || select.dataset.enhanced) return;
    select.dataset.enhanced = '1';
    select.classList.add('sr-only');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = `${select.id}-btn`;
    btn.className = 'acc-picker-btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    const label = document.querySelector(`label[for="${select.id}"]`);
    if (label) label.setAttribute('for', btn.id);
    select.insertAdjacentElement('afterend', btn);
    const picker = { select, btn, panel: null };
    btn.addEventListener('click', () => (picker.panel ? this.close(picker) : this.open(picker)));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        this.open(picker);
      }
    });
    select.addEventListener('change', () => this.render(picker));
    this.pickers.push(picker);
    this.render(picker);
  },

  refresh() {
    this.pickers.forEach(p => this.render(p));
  },

  closeAll() {
    this.pickers.forEach(p => this.close(p));
  },

  balanceHTML(key) {
    const acc = STATE.finance.accounts[key];
    const balance = Number(acc.balance) || 0;
    return `<span class="acc-picker-bal${balance < 0 ? ' is-neg' : ''}" dir="ltr">${formatMoney(balance, 2, accCurrency(key))}</span>`;
  },

  render(p) {
    const key = p.select.value;
    const acc = STATE.finance.accounts[key];
    if (!acc) {
      p.btn.innerHTML = '<span class="acc-picker-text"><b>–</b></span>';
      return;
    }
    const bank = accountBank(key);
    p.btn.innerHTML = `${bankMark(bank, 'bank-mark--sm')}
      <span class="acc-picker-text"><b>${escapeHTML(acc.name)}</b><small>${escapeHTML(bankName(bank))}</small></span>
      ${this.balanceHTML(key)}
      <svg class="icon acc-picker-chev" aria-hidden="true"><use href="#i-chevron-down"/></svg>`;
  },

  open(p) {
    this.pickers.forEach(o => { if (o !== p) this.close(o); });
    const keys = [...p.select.options].map(o => o.value).filter(k => STATE.finance.accounts[k]);
    const panel = document.createElement('div');
    panel.className = 'acc-picker-panel';
    panel.setAttribute('role', 'listbox');
    const label = document.querySelector(`label[for="${p.btn.id}"]`);
    if (label) panel.setAttribute('aria-label', label.textContent);
    panel.innerHTML = BANK_ORDER.map(b => {
      const inBank = keys.filter(k => accountBank(k) === b);
      if (!inBank.length) return '';
      const options = inBank.map(k => {
        const selected = k === p.select.value;
        return `<button type="button" class="acc-picker-opt${selected ? ' is-selected' : ''}" role="option" aria-selected="${selected}" data-value="${escapeHTML(k)}">
          <span class="acc-picker-opt-name">${escapeHTML(STATE.finance.accounts[k].name)}</span>
          ${this.balanceHTML(k)}
          <svg class="icon acc-picker-check" aria-hidden="true"><use href="#i-check-mark"/></svg>
        </button>`;
      }).join('');
      return `<div class="acc-picker-group" role="group" aria-label="${escapeHTML(bankName(b))}">
        <div class="acc-picker-group-head">${bankMark(b, 'bank-mark--xs')}<span>${escapeHTML(bankName(b))}</span></div>
        ${options}
      </div>`;
    }).join('');
    document.body.appendChild(panel);
    p.panel = panel;
    p.btn.setAttribute('aria-expanded', 'true');
    this.position(p);
    panel.addEventListener('click', (e) => {
      const opt = e.target.closest('[data-value]');
      if (opt) this.choose(p, opt.dataset.value);
    });
    panel.addEventListener('keydown', (e) => this.onKey(p, e));
    const current = panel.querySelector('.is-selected') || panel.querySelector('[data-value]');
    if (current) {
      current.focus({ preventScroll: true });
      current.scrollIntoView({ block: 'nearest' });
    }
    p.onOutside = (e) => {
      if (!panel.contains(e.target) && !p.btn.contains(e.target)) this.close(p);
    };
    p.onMove = (e) => {
      if (e && e.target && panel.contains(e.target)) return;
      this.position(p);
    };
    document.addEventListener('pointerdown', p.onOutside, true);
    window.addEventListener('resize', p.onMove);
    document.addEventListener('scroll', p.onMove, true);
  },

  // Fixed to the viewport so the modal never clips it; opens upwards when there is more room above.
  position(p) {
    const panel = p.panel;
    if (!panel) return;
    const r = p.btn.getBoundingClientRect();
    const gap = 6;
    const edge = 8;
    const width = Math.min(Math.max(r.width, 280), innerWidth - edge * 2);
    const below = innerHeight - r.bottom - edge - gap;
    const above = r.top - edge - gap;
    const natural = Math.min(panel.scrollHeight, 380);
    const up = below < natural && above > below;
    panel.style.width = `${width}px`;
    panel.style.maxHeight = `${Math.max(160, Math.min(380, up ? above : below))}px`;
    const start = document.documentElement.dir === 'rtl' ? r.right - width : r.left;
    panel.style.left = `${Math.max(edge, Math.min(start, innerWidth - width - edge))}px`;
    panel.style.top = up ? '' : `${r.bottom + gap}px`;
    panel.style.bottom = up ? `${innerHeight - r.top + gap}px` : '';
    panel.classList.toggle('is-up', up);
  },

  close(p) {
    if (!p.panel) return;
    p.panel.remove();
    p.panel = null;
    p.btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', p.onOutside, true);
    window.removeEventListener('resize', p.onMove);
    document.removeEventListener('scroll', p.onMove, true);
  },

  choose(p, value) {
    p.select.value = value;
    p.select.dispatchEvent(new Event('change'));
    this.close(p);
    p.btn.focus();
  },

  onKey(p, e) {
    const opts = [...p.panel.querySelectorAll('[data-value]')];
    const i = opts.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      (opts[i + 1] || opts[0]).focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      (opts[i - 1] || opts[opts.length - 1]).focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      opts[e.key === 'Home' ? 0 : opts.length - 1].focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.close(p);
      p.btn.focus();
    } else if (e.key === 'Tab') {
      this.close(p);
    }
  }
};

// Live market rates on the overview. Dollar/TL and gold come from Binance (USDT/TRY and PAXG, one
// troy ounce of gold each) every 30 seconds while the overview is on screen; the daily open rates
// give the 24-hour change. The Syrian pound has no live market feed: the official rate is read from
// ExchangeRate-API a few times a day. The last values are kept on this device for offline use.
const MarketRates = {
  CACHE_KEY: 'hrt_market_cache',
  LIVE_MS: 30000,
  STALE_MS: 5 * 60 * 1000,
  SYP_MS: 6 * 60 * 60 * 1000,
  OUNCE_G: 31.1034768,
  data: null,
  _timer: null,
  _busy: false,

  start() {
    if (!this.data) {
      try { this.data = JSON.parse(localStorage.getItem(this.CACHE_KEY)) || null; } catch (e) { this.data = null; }
    }
    this.render();
    if (!this.data || !this.data.at || Date.now() - this.data.at > this.LIVE_MS) this.refresh();
    if (!this._timer) {
      this._timer = setInterval(() => this.refreshIfDue(), this.LIVE_MS);
      document.addEventListener('visibilitychange', () => this.refreshIfDue());
    }
  },

  isVisible() {
    const pane = document.getElementById('overview-tab');
    return document.visibilityState === 'visible' && !!pane && pane.classList.contains('active-pane');
  },

  refreshIfDue() {
    if (!this.isVisible()) return;
    if (this.data && this.data.at && Date.now() - this.data.at < this.LIVE_MS - 2000) return;
    this.refresh();
  },

  async fetchJSON(url) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    try {
      const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  },

  async refresh() {
    if (this._busy) return;
    this._busy = true;
    const d = Object.assign({}, this.data);
    let got = false;
    try {
      const list = await this.fetchJSON('https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22USDTTRY%22,%22PAXGUSDT%22%5D');
      const by = Object.fromEntries(list.map(x => [x.symbol, x]));
      const usd = Number(by.USDTTRY.lastPrice);
      const oz = Number(by.PAXGUSDT.lastPrice);
      if (!(usd > 0 && oz > 0)) throw new Error('bad price');
      Object.assign(d, {
        usdTry: usd, usdTry0: Number(by.USDTTRY.openPrice) || null,
        goldUsd: oz / this.OUNCE_G, goldUsd0: (Number(by.PAXGUSDT.openPrice) || 0) / this.OUNCE_G || null,
        live: true
      });
      got = true;
    } catch (e) {
      // Fallback: daily reference rates, without a change figure
      try {
        const j = await this.fetchJSON('https://latest.currency-api.pages.dev/v1/currencies/usd.min.json');
        if (j.usd && j.usd.try > 0 && j.usd.xau > 0) {
          Object.assign(d, { usdTry: j.usd.try, usdTry0: null, goldUsd: 1 / j.usd.xau / this.OUNCE_G, goldUsd0: null, live: false });
          got = true;
        }
      } catch (e2) { /* keep the cached values */ }
    }
    if (!d.sypAt || Date.now() - d.sypAt > this.SYP_MS) {
      try {
        const j = await this.fetchJSON('https://open.er-api.com/v6/latest/USD');
        if (j.rates && j.rates.SYP > 0) Object.assign(d, { usdSyp: j.rates.SYP, sypAt: Date.now() });
      } catch (e) { /* keep the cached value */ }
    }
    if (got) d.at = Date.now();
    this._busy = false;
    if (got || d.sypAt) {
      this.data = d;
      try { localStorage.setItem(this.CACHE_KEY, JSON.stringify(d)); } catch (e) {}
    }
    this.render();
  },

  render() {
    const status = document.getElementById('market-status');
    if (!status) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const d = this.data || {};
    const tile = (id, value, now, open, sub) => {
      const el = document.getElementById(id);
      el.querySelector('.market-value').textContent = value;
      const change = el.querySelector('.market-change');
      change.className = 'market-change';
      if (sub) {
        change.textContent = sub;
      } else if (now && open) {
        const pct = ((now - open) / open) * 100;
        const flat = Math.abs(pct) < 0.005;
        change.classList.add(flat ? 'is-flat' : pct > 0 ? 'is-up' : 'is-down');
        const pctText = Math.abs(pct).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        change.textContent = `${flat ? '•' : pct > 0 ? '▲' : '▼'} ${STATE.language === 'tr' ? `%${pctText}` : `${pctText}%`}`;
      } else {
        change.textContent = '';
      }
    };
    const money = (n, cur, digits = 2) => (n > 0 ? formatMoney(n, digits, cur) : '–');
    const goldTry = d.goldUsd && d.usdTry ? d.goldUsd * d.usdTry : 0;
    const goldTry0 = d.goldUsd0 && d.usdTry0 ? d.goldUsd0 * d.usdTry0 : 0;
    tile('market-usd-try', money(d.usdTry, 'TRY', 4), d.usdTry, d.usdTry0);
    tile('market-usd-syp', money(d.usdSyp, 'SYP'), 0, 0, d.usdSyp ? dict.market_official : '');
    tile('market-gold-try', money(goldTry, 'TRY'), goldTry, goldTry0);
    tile('market-gold-usd', money(d.goldUsd, 'USD'), d.goldUsd, d.goldUsd0);

    const fresh = d.at && d.live && Date.now() - d.at < this.STALE_MS;
    status.classList.toggle('is-live', !!fresh);
    const time = d.at ? new Date(d.at).toLocaleTimeString(appLocale(), { hour: '2-digit', minute: '2-digit' }) : '';
    document.getElementById('market-updated').textContent = !d.at ? dict.market_loading
      : fresh ? `${dict.market_live} · ${time}` : dict.market_last.replace('{time}', time);
  }
};

// ================= REMINDERS =================
// Local notifications in the Android app: a daily check-in (default 21:45) and, from the Diyanet
// prayer times of the chosen district, a reminder after each prayer to mark it (Fajr 45 minutes
// after imsak, the others 15 minutes after the adhan). Times come from ezanvakti.emushaf.net, which
// serves the Diyanet monthly calendar; a month is cached and refreshed before it runs out.
const PRAYER_SLOTS = [
  { slot: 1, key: 'fajr_fard', time: 'imsak', name: 'prayer_fajr', fajr: true, ar: 'صَلَاةُ الفَجْر',
    chips: [{ key: 'fajr_sunnah', n: 2, t: 's' }, { key: 'fajr_fard', n: 2, t: 'f' }, { key: 'fajr_tasbih', t: 't' }] },
  { slot: 2, key: 'dhuhr_fard', time: 'ogle', name: 'prayer_dhuhr', ar: 'صَلَاةُ الظُّهْر',
    chips: [{ key: 'dhuhr_sunnah1', n: 4, t: 's' }, { key: 'dhuhr_fard', n: 4, t: 'f' }, { key: 'dhuhr_sunnah2', n: 2, t: 's' }, { key: 'dhuhr_tasbih', t: 't' }] },
  { slot: 3, key: 'asr_fard', time: 'ikindi', name: 'prayer_asr', ar: 'صَلَاةُ العَصْر',
    chips: [{ key: 'asr_sunnah', n: 4, t: 's' }, { key: 'asr_fard', n: 4, t: 'f' }, { key: 'asr_tasbih', t: 't' }] },
  { slot: 4, key: 'maghrib_fard', time: 'aksam', name: 'prayer_maghrib', ar: 'صَلَاةُ المَغْرِب',
    chips: [{ key: 'maghrib_fard', n: 3, t: 'f' }, { key: 'maghrib_sunnah', n: 2, t: 's' }, { key: 'maghrib_tasbih', t: 't' }] },
  { slot: 5, key: 'isha_fard', time: 'yatsi', name: 'prayer_isha', ar: 'صَلَاةُ العِشَاء',
    chips: [{ key: 'isha_sunnah1', n: 4, t: 's' }, { key: 'isha_fard', n: 4, t: 'f' }, { key: 'isha_sunnah2', n: 2, t: 's' }, { key: 'isha_tasbih', t: 't' }] }
];

// Dhikr sent at random moments of the day; `n` is how many times to repeat it
const DHIKR_CATS = ['salavat', 'tevhid', 'tesbih', 'istigfar', 'tawakkul', 'dua'];
const DHIKRS = [
  { cat: 'salavat', ar: 'صَلُّوا عَلَى النَّبِيِّ ﷺ', tl: "Sallû ale'n-Nebî", tr: "Peygamberimize salavat getir.", en: "Send blessings upon the Prophet ﷺ.", n: 10 },
  { cat: 'salavat', ar: 'اللَّهُمَّ صَلِّ عَلَى سَيِّدِنَا مُحَمَّدٍ وَعَلَى آلِ سَيِّدِنَا مُحَمَّدٍ', tl: "Allâhümme salli alâ seyyidinâ Muhammedin ve alâ âli seyyidinâ Muhammed", tr: "Allah'ım, efendimiz Muhammed'e ve ailesine salât eyle.", en: "O Allah, bless our master Muhammad and his family.", n: 10 },
  { cat: 'salavat', ar: 'صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ', tl: "Sallallâhu aleyhi ve sellem", tr: "Allah'ın salât ve selamı onun üzerine olsun.", en: "May Allah bless him and grant him peace.", n: 10 },
  { cat: 'tevhid', ar: 'لَا إِلَٰهَ إِلَّا اللَّهُ', tl: "Lâ ilâhe illallah", tr: "Allah'tan başka ilah yoktur.", en: "There is no god but Allah.", n: 33 },
  { cat: 'tevhid', ar: 'لَا إِلَٰهَ إِلَّا اللَّهُ مُحَمَّدٌ رَسُولُ اللَّهِ', tl: "Lâ ilâhe illallah Muhammedün Resûlullah", tr: "Allah'tan başka ilah yoktur, Muhammed O'nun elçisidir.", en: "There is no god but Allah, Muhammad is His Messenger.", n: 10 },
  { cat: 'tevhid', ar: 'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ', tl: "Lâ ilâhe illallâhu vahdehû lâ şerîke leh, lehü'l-mülkü ve lehü'l-hamdü ve hüve alâ külli şey'in kadîr", tr: "Allah'tan başka ilah yoktur, O tektir, ortağı yoktur. Mülk de hamd de O'nundur, O her şeye kadirdir.", en: "None is worthy of worship but Allah alone, without partner; His is the dominion and the praise, and He has power over all things.", n: 10 },
  { cat: 'tesbih', ar: 'سُبْحَانَ اللَّهِ', tl: "Sübhânallah", tr: "Allah her türlü eksiklikten uzaktır.", en: "Glory be to Allah.", n: 33 },
  { cat: 'tesbih', ar: 'الْحَمْدُ لِلَّهِ', tl: "Elhamdülillah", tr: "Hamd Allah'a mahsustur.", en: "All praise is for Allah.", n: 33 },
  { cat: 'tesbih', ar: 'اللَّهُ أَكْبَرُ', tl: "Allâhu ekber", tr: "Allah en büyüktür.", en: "Allah is the Greatest.", n: 33 },
  { cat: 'tesbih', ar: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ', tl: "Sübhânallâhi ve bi-hamdihî, sübhânallâhi'l-azîm", tr: "Allah'ı hamd ile tesbih ederim; yüce Allah'ı tesbih ederim.", en: "Glory and praise be to Allah; glory be to Allah, the Almighty.", n: 10 },
  { cat: 'tesbih', ar: 'سُبْحَانَ اللَّهِ وَالْحَمْدُ لِلَّهِ وَلَا إِلَٰهَ إِلَّا اللَّهُ وَاللَّهُ أَكْبَرُ', tl: "Sübhânallâhi ve'l-hamdü lillâhi ve lâ ilâhe illallâhu vallâhu ekber", tr: "Allah'ı tesbih ederim, hamd Allah'adır, Allah'tan başka ilah yoktur, Allah en büyüktür.", en: "Glory be to Allah, praise be to Allah, there is no god but Allah, and Allah is the Greatest.", n: 10 },
  { cat: 'istigfar', ar: 'أَسْتَغْفِرُ اللَّهَ', tl: "Estağfirullah", tr: "Allah'tan bağışlanma dilerim.", en: "I seek Allah's forgiveness.", n: 33 },
  { cat: 'istigfar', ar: 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ الَّذِي لَا إِلَٰهَ إِلَّا هُوَ الْحَيَّ الْقَيُّومَ وَأَتُوبُ إِلَيْهِ', tl: "Estağfirullâhe'l-azîm ellezî lâ ilâhe illâ hüve'l-hayye'l-kayyûme ve etûbü ileyh", tr: "Kendisinden başka ilah olmayan, Hayy ve Kayyûm olan yüce Allah'tan bağışlanma diler, O'na tövbe ederim.", en: "I seek forgiveness from Allah the Almighty, besides whom there is no god, the Ever-Living, the Sustainer, and I repent to Him.", n: 3 },
  { cat: 'istigfar', ar: 'رَبِّ اغْفِرْ لِي وَتُبْ عَلَيَّ إِنَّكَ أَنْتَ التَّوَّابُ الرَّحِيمُ', tl: "Rabbiğfir lî ve tüb aleyye inneke ente't-tevvâbü'r-rahîm", tr: "Rabbim, beni bağışla, tövbemi kabul et; Sen tövbeleri çok kabul eden, çok merhametli olansın.", en: "My Lord, forgive me and accept my repentance; You are the Accepter of repentance, the Merciful.", n: 10 },
  { cat: 'istigfar', ar: 'لَا إِلَٰهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ', tl: "Lâ ilâhe illâ ente sübhâneke innî küntü mine'z-zâlimîn", tr: "Senden başka ilah yoktur, Seni tesbih ederim; ben gerçekten zalimlerden oldum.", en: "There is no god but You, glory be to You; I have been among the wrongdoers.", n: 3 },
  { cat: 'tawakkul', ar: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', tl: "Lâ havle ve lâ kuvvete illâ billâh", tr: "Güç ve kuvvet ancak Allah'ın yardımıyladır.", en: "There is no might nor power except with Allah.", n: 10 },
  { cat: 'tawakkul', ar: 'حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ', tl: "Hasbünallâhu ve ni'me'l-vekîl", tr: "Allah bize yeter, O ne güzel vekildir.", en: "Allah is sufficient for us, and He is the best Disposer of affairs.", n: 7 },
  { cat: 'tawakkul', ar: 'يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ', tl: "Yâ Hayyu yâ Kayyûm, bi-rahmetike esteğîs", tr: "Ey Hayy, ey Kayyûm! Rahmetinle yardım dilerim.", en: "O Ever-Living, O Sustainer, by Your mercy I seek help.", n: 3 },
  { cat: 'dua', ar: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ', tl: "Rabbenâ âtinâ fi'd-dünyâ haseneten ve fi'l-âhirati haseneten ve kınâ azâbe'n-nâr", tr: "Rabbimiz, bize dünyada da ahirette de iyilik ver, bizi ateş azabından koru.", en: "Our Lord, give us good in this world and in the Hereafter, and protect us from the punishment of the Fire.", n: 3 },
  { cat: 'dua', ar: 'يَا مُقَلِّبَ الْقُلُوبِ ثَبِّتْ قَلْبِي عَلَىٰ دِينِكَ', tl: "Yâ mukallibe'l-kulûb, sebbit kalbî alâ dînik", tr: "Ey kalpleri evirip çeviren, kalbimi dinin üzere sabit kıl.", en: "O Turner of hearts, keep my heart firm upon Your religion.", n: 3 },
  { cat: 'dua', ar: 'رَبِّ زِدْنِي عِلْمًا', tl: "Rabbi zidnî ilmâ", tr: "Rabbim, ilmimi artır.", en: "My Lord, increase me in knowledge.", n: 3 },
  { cat: 'dua', ar: 'اللَّهُمَّ أَعِنِّي عَلَىٰ ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ', tl: "Allâhümme e'innî alâ zikrike ve şükrike ve husni ibâdetik", tr: "Allah'ım, Seni anmak, Sana şükretmek ve Sana güzelce ibadet etmek için bana yardım et.", en: "O Allah, help me to remember You, to thank You and to worship You well.", n: 3 }
];

const Reminders = {
  KEY: 'hrt_reminders',
  TIMES_KEY: 'hrt_prayer_times',
  API: 'https://ezanvakti.emushaf.net',
  ID_BASE: 700000,
  DHIKR_CHANNEL: 'istikamet-dhikr-pop',
  DAYS_AHEAD: 7,

  // The APK's own pop-up over other apps (newer APKs only)
  overlay() {
    const P = window.Capacitor && Capacitor.Plugins;
    if (!this.plugin() || !P || !P.DhikrOverlay) return null;
    if (Capacitor.isPluginAvailable && !Capacitor.isPluginAvailable('DhikrOverlay')) return null;
    return P.DhikrOverlay;
  },

  overlayLabels(dict) {
    return { tap: dict.rem_dhikr_tap, done: dict.rem_dhikr_done, later: dict.rem_dhikr_later, of: dict.rem_dhikr_of, channel: dict.rem_dhikr,
      yes: dict.rem_action_yes, prayerChannel: dict.rem_title, save: dict.journal_save, abbrS: dict.abbr_sunnah, abbrF: dict.abbr_fard,
      jamaat: dict.chip_legend_jamaat, tekbir: dict.chip_legend_tekbir, fardHint: `${dict.chip_legend_jamaat} · ${dict.chip_legend_tekbir}`,
      lang: STATE.language, page: new URL('dhikr-popup.html', location.href).href };
  },

  overlayItem(idx, dict, id, at, extra) {
    const d = DHIKRS[idx];
    const lang = STATE.language;
    const text = this.dhikrText(idx, dict);
    return Object.assign({
      id, at, idx, ar: d.ar, n: d.n, cat: dict['rem_cat_' + d.cat],
      tl: lang === 'ar' ? '' : d.tl, mean: lang === 'ar' ? '' : (lang === 'tr' ? d.tr : d.en),
      title: text.title, body: text.body
    }, extra || {});
  },

  // A prayer reminder for the pop-up: "did you pray {p} at the mosque?"
  prayerItem(extra, dict, id, at) {
    const p = PRAYER_SLOTS.find(x => x.key === extra.key) || PRAYER_SLOTS[1];
    const name = dict[p.name];
    return { id, at, kind: 'prayer', date: extra.date || '', key: extra.key || '', ar: p.ar,
      tl: dict.rem_prayer_title.replace('{p}', name), mean: dict.rem_prayer_q.replace('{p}', name), cat: dict.rem_prayer_cat,
      adhan: extra.adhan ? dict.rem_adhan_at.replace('{t}', extra.adhan) : '',
      chips: p.chips.map(c => Object.assign({ label: dict[`habit_${c.key}_title`] || c.key }, c)),
      title: dict.rem_prayer_title.replace('{p}', name), body: dict.rem_prayer_body.replace('{p}', name) };
  },

  // Marks what the pop-up or the notification said was prayed: only a prayer's own boxes, only ever on
  markKeys(date, keys) {
    const allowed = new Set(PRAYER_SLOTS.flatMap(p => p.chips.map(c => c.key).concat(`${p.key}_tekbir`)));
    keys = (Array.isArray(keys) ? keys : []).filter(k => allowed.has(k));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !keys.length) return false;
    StorageManager.loadDatabase(); // the app may still be locked: never save over unloaded data
    const dayData = StorageManager.getDayState(date);
    keys.forEach(k => { dayData[k] = true; });
    StorageManager.saveDayState(date, dayData);
    if (STATE.authenticated && formatDateKey(STATE.activeDate) === date) UIController.loadDateData();
    return true;
  },

  // Marks made on the pop-up over other apps, kept by Android until the app opens
  async applyMarks() {
    const OV = this.overlay();
    if (!OV || !OV.takeMarks) return;
    try {
      const { marks = [] } = await OV.takeMarks();
      marks.forEach(m => this.markKeys(m.date, m.keys || [m.key]));
    } catch (e) { /* older APK */ }
  },

  async takeOpened() {
    const OV = this.overlay();
    if (!OV) return;
    try {
      const { item } = await OV.takeOpened();
      if (item && item.kind === 'prayer') {
        const day = item.date && StorageManager.getDayState(item.date);
        if (item.key && !(day && day[item.key])) this.showPopup({ item, labels: this.overlayLabels(TRANSLATIONS[STATE.language] || TRANSLATIONS.en) });
      } else if (item && Number.isInteger(item.idx) && DHIKRS[item.idx]) this.showDhikr(item.idx);
    } catch (e) { /* older APK */ }
  },

  plugin() {
    return window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() && Capacitor.Plugins && Capacitor.Plugins.LocalNotifications
      ? Capacitor.Plugins.LocalNotifications : null;
  },

  settings() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { s = null; }
    s = Object.assign({ daily: true, dailyTime: '21:45', prayers: true, fajrAfter: 45, otherAfter: 20, maghribAfter: 15, cityId: '', cityName: '', districtId: '', districtName: '',
      dhikr: true, dhikrFrom: '06:00', dhikrTo: '22:00', dhikrCats: DHIKR_CATS.slice() }, s || {});
    // v2 offsets: the old shared 15 min becomes 20 for dhuhr/asr/isha, maghrib keeps its own 15
    if (!s.offV2) { if (Number(s.otherAfter) === 15) s.otherAfter = 20; s.offV2 = true; }
    return s;
  },

  // Minutes after the prayer's time: fajr after imsak, maghrib its own, the rest after the adhan
  offset(p, s) {
    const v = Number(p.fajr ? s.fajrAfter : p.key === 'maghrib_fard' ? s.maghribAfter : s.otherAfter);
    return Number.isFinite(v) ? v : 20;
  },

  // Seeded per device and day, so rescheduling during the day keeps the same moments
  rng(seedText) {
    let h = 1779033703 ^ seedText.length;
    for (let i = 0; i < seedText.length; i++) { h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    return () => {
      h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16;
      return (h >>> 0) / 4294967296;
    };
  },

  deviceSeed() {
    let seed = localStorage.getItem('hrt_rem_seed');
    if (!seed) { seed = Math.random().toString(36).slice(2); try { localStorage.setItem('hrt_rem_seed', seed); } catch (e) { /* full */ } }
    return seed;
  },

  // A day's dhikr moments: some days light, some busy, never on a fixed beat
  dhikrMoments(s, key, avoid) {
    const toMin = (t, d) => { const m = String(t || d).match(/^(\d{1,2}):(\d{2})$/); return m ? Number(m[1]) * 60 + Number(m[2]) : toMin(d, d); };
    const from = toMin(s.dhikrFrom, '06:00');
    const to = toMin(s.dhikrTo, '22:00');
    if (to - from < 30) return [];
    const rand = this.rng(this.deviceSeed() + '|' + key);
    const r = rand();
    const range = r < 0.25 ? [2, 4] : r < 0.75 ? [5, 8] : [9, 12];
    const count = Math.min(range[0] + Math.floor(rand() * (range[1] - range[0] + 1)), Math.floor((to - from) / 20));
    const picked = [];
    for (let tries = 0; picked.length < count && tries < 400; tries++) {
      const m = from + Math.floor(rand() * (to - from));
      if (picked.some(p => Math.abs(p - m) < 20)) continue;
      if (avoid.some(a => Math.abs(a - m) < 10)) continue;
      picked.push(m);
    }
    picked.sort((a, b) => a - b);
    const cats = (s.dhikrCats || []).filter(c => DHIKR_CATS.includes(c));
    const pool = DHIKRS.map((d, i) => i).filter(i => cats.includes(DHIKRS[i].cat));
    if (!pool.length) return [];
    let prev = -1;
    return picked.map(m => {
      let idx = pool[Math.floor(rand() * pool.length)];
      if (idx === prev && pool.length > 1) idx = pool[(pool.indexOf(idx) + 1) % pool.length];
      prev = idx;
      return { minute: m, dhikr: idx };
    });
  },

  dhikrText(idx, dict) {
    const d = DHIKRS[idx];
    const lang = STATE.language;
    const count = dict.rem_dhikr_count.replace('{n}', d.n);
    if (lang === 'ar') return { title: d.ar, body: `${dict['rem_cat_' + d.cat]} · ${count}` };
    return { title: d.ar, body: `${d.tl} — ${lang === 'tr' ? d.tr : d.en} (${count})` };
  },

  save(s) {
    localStorage.setItem(this.KEY, JSON.stringify(s));
    if (typeof SyncEngine !== 'undefined' && SyncEngine.markChanged) SyncEngine.markChanged();
  },

  // Sync: the settings (district, times, offsets) follow the account to every device
  toRecords() {
    const raw = localStorage.getItem(this.KEY);
    if (raw === null) return {};
    try { return { reminders: JSON.parse(raw) }; } catch (e) { return {}; }
  },

  fromRecords(values) {
    if (!values || !values.reminders) return;
    const before = localStorage.getItem(this.KEY);
    const next = JSON.stringify(values.reminders);
    if (before === next) return;
    localStorage.setItem(this.KEY, next);
    this._ranAt = 0;
    setTimeout(() => { this.reschedule(false).then(r => this.afterSchedule(r)).catch(() => {}); }, 0);
  },

  // What the last scheduling did, kept so the app can say why prayer reminders are missing
  afterSchedule(r) {
    if (r && r.native) {
      try { localStorage.setItem('hrt_rem_last', JSON.stringify({ at: Date.now(), permission: r.permission !== false, daily: r.daily || 0, prayers: r.prayers || 0, problem: r.problem || null })); } catch (e) { /* full */ }
    }
    this.renderNotice();
    return r;
  },

  // Home: a short notice when prayer reminders are on but can't be set
  renderNotice() {
    const box = document.getElementById('rem-banner');
    if (!box) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const s = this.settings();
    let last = null;
    try { last = JSON.parse(localStorage.getItem('hrt_rem_last')); } catch (e) { last = null; }
    let text = '';
    if (this.plugin()) {
      if (last && last.permission === false) text = dict.rem_no_permission;
      else if (s.prayers && !s.districtId) text = dict.rem_need_place;
      else if (s.prayers && last && last.problem === 'times') text = dict.rem_offline;
    }
    box.hidden = !text;
    if (text) document.getElementById('rem-banner-text').textContent = text;
  },

  times() {
    try { return JSON.parse(localStorage.getItem(this.TIMES_KEY)) || null; } catch (e) { return null; }
  },

  async fetchJSON(path) {
    const res = await fetch(this.API + path, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },

  // Keep at least DAYS_AHEAD days of Diyanet times for the chosen district
  async ensureTimes() {
    const s = this.settings();
    if (!s.districtId) return null;
    const cached = this.times();
    const lastNeeded = new Date();
    lastNeeded.setDate(lastNeeded.getDate() + this.DAYS_AHEAD);
    if (cached && cached.districtId === s.districtId && cached.days && cached.days[formatDateKey(lastNeeded)]) return cached;
    const rows = await this.fetchJSON(`/vakitler/${encodeURIComponent(s.districtId)}`);
    const days = {};
    (rows || []).forEach(r => {
      const m = String(r.MiladiTarihKisa || '').match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
      if (!m) return;
      const key = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      days[key] = { imsak: r.Imsak, gunes: r.Gunes, ogle: r.Ogle, ikindi: r.Ikindi, aksam: r.Aksam, yatsi: r.Yatsi };
    });
    if (!Object.keys(days).length) throw new Error('no times');
    const data = { districtId: s.districtId, fetchedAt: Date.now(), days };
    localStorage.setItem(this.TIMES_KEY, JSON.stringify(data));
    return data;
  },

  at(dateKey, hhmm, plusMinutes) {
    const [h, m] = String(hhmm || '').split(':').map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    const [y, mo, d] = dateKey.split('-').map(Number);
    return new Date(y, mo - 1, d, h, m + (plusMinutes || 0), 0, 0);
  },

  // Everything to schedule for the coming days, soonest first
  plan(s, times) {
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const now = Date.now();
    const out = [];
    for (let i = 0; i <= this.DAYS_AHEAD; i++) {
      const day = new Date();
      day.setDate(day.getDate() + i);
      const key = formatDateKey(day);
      if (s.daily) {
        const at = this.at(key, s.dailyTime || '21:45', 0);
        if (at && at.getTime() > now + 5000) {
          out.push({ id: this.ID_BASE + i * 10, at, title: dict.rem_daily_title, body: dict.rem_daily_body, extra: { kind: 'daily', date: key } });
        }
      }
      const t = s.prayers && times && times.days ? times.days[key] : null;
      if (s.dhikr) {
        const avoid = [];
        if (t) PRAYER_SLOTS.forEach(p => {
          const at = this.at(key, t[p.time], this.offset(p, s));
          if (at) avoid.push(at.getHours() * 60 + at.getMinutes());
        });
        if (s.daily) { const at = this.at(key, s.dailyTime || '21:45', 0); if (at) avoid.push(at.getHours() * 60 + at.getMinutes()); }
        this.dhikrMoments(s, key, avoid).forEach((z, n) => {
          const at = this.at(key, '00:00', z.minute);
          if (!at || at.getTime() <= now + 5000) return;
          const text = this.dhikrText(z.dhikr, dict);
          out.push({ id: this.ID_BASE + 100 + i * 20 + n, at, title: text.title, body: text.body, channelId: this.DHIKR_CHANNEL, extra: { kind: 'dhikr', date: key, idx: z.dhikr } });
        });
      }
      if (!t) continue;
      PRAYER_SLOTS.forEach(p => {
        const at = this.at(key, t[p.time], this.offset(p, s));
        if (!at || at.getTime() <= now + 5000) return;
        const name = dict[p.name];
        out.push({
          id: this.ID_BASE + i * 10 + p.slot, at,
          title: dict.rem_prayer_title.replace('{p}', name),
          body: dict.rem_prayer_body.replace('{p}', name),
          actionTypeId: 'istikamet-prayer',
          extra: { kind: 'prayer', date: key, key: p.key, adhan: t[p.time] }
        });
      });
    }
    return out.sort((a, b) => a.at - b.at);
  },

  async ensurePermission(LN, ask) {
    let perm = await LN.checkPermissions();
    if (perm.display !== 'granted' && ask) perm = await LN.requestPermissions();
    return perm.display === 'granted';
  },

  // Replace every pending reminder of ours with a fresh plan
  async reschedule(ask = false) {
    const LN = this.plugin();
    if (!LN) return { native: false };
    const s = this.settings();
    if (!(await this.ensurePermission(LN, ask))) return this.afterSchedule({ native: true, permission: false });
    await this.setupNative(LN);
    let times = null;
    let timesError = false;
    if (s.prayers && s.districtId) {
      try { times = await this.ensureTimes(); } catch (e) { times = this.times(); timesError = true; }
    }
    const pending = await LN.getPending();
    const ours = (pending.notifications || []).filter(n => n.id >= this.ID_BASE && n.id < this.ID_BASE + 1000);
    if (ours.length) await LN.cancel({ notifications: ours.map(n => ({ id: n.id })) });
    const all = this.plan(s, times);
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    // With the pop-up plugin, dhikr go through it: over other apps when the phone is in use, a notification otherwise
    // and so do prayers on APKs that can mark them (status.prayer)
    const OV = this.overlay();
    let st = null;
    if (OV) { try { st = await OV.status(); } catch (e) { st = null; } }
    const popKinds = !st ? [] : st.prayer ? ['dhikr', 'prayer'] : ['dhikr'];
    const list = all.filter(n => !popKinds.includes(n.extra.kind));
    let overlay = null;
    if (st) {
      try {
        await OV.schedule({
          items: all.filter(n => popKinds.includes(n.extra.kind)).map(n => n.extra.kind === 'prayer'
            ? this.prayerItem(n.extra, dict, n.id, n.at.getTime())
            : this.overlayItem(n.extra.idx, dict, n.id, n.at.getTime())),
          labels: this.overlayLabels(dict)
        });
        overlay = !!st.overlay;
      } catch (e) { overlay = null; }
    }
    if (list.length) {
      await LN.schedule({
        notifications: list.map(n => ({
          id: n.id, title: n.title, body: n.body, extra: n.extra,
          actionTypeId: n.actionTypeId, channelId: n.channelId || 'istikamet-reminders',
          smallIcon: 'ic_stat_istikamet', iconColor: '#0891a8',
          schedule: { at: n.at, allowWhileIdle: true }
        }))
      });
    }
    let exact = true;
    try { if (LN.checkExactNotificationSetting) exact = (await LN.checkExactNotificationSetting()).exact_alarm === 'granted'; } catch (e) { /* older Android */ }
    const kinds = k => all.filter(n => n.extra.kind === k).length;
    const prayers = kinds('prayer');
    const problem = !s.prayers ? null : !s.districtId ? 'no_place' : !prayers ? 'times' : null;
    this._last = { native: true, permission: true, count: all.length, daily: kinds('daily'), dhikr: kinds('dhikr'), prayers, problem, next: all[0] || null, timesError, exact, overlay };
    this.afterSchedule(this._last);
    return this._last;
  },

  async setupNative(LN) {
    if (this._native) return;
    this._native = true;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    try {
      await LN.createChannel({ id: 'istikamet-reminders', name: dict.rem_title, importance: 4, visibility: 1, vibration: true });
      // Importance 5 makes Android pop the notification over the screen. A channel's importance
      // can't change after creation, so the old quiet channel is replaced by a new id.
      await LN.createChannel({ id: this.DHIKR_CHANNEL, name: dict.rem_dhikr, importance: 5, visibility: 1, vibration: true });
      if (LN.deleteChannel) await LN.deleteChannel({ id: 'istikamet-dhikr' }).catch(() => {});
    } catch (e) { /* channels need Android 8+ */ }
    await LN.registerActionTypes({ types: [{ id: 'istikamet-prayer', actions: [
      { id: 'mosque', title: dict.rem_action_yes },
      { id: 'open', title: dict.rem_action_open }
    ] }] });
  },

  // Tapping a reminder opens the day; "Prayed with the congregation" marks the fard right away
  // ---------- Dhikr pop-up: big text and a tap counter ----------
  dhikrIndex(notification) {
    const extra = (notification && notification.extra) || {};
    if (Number.isInteger(extra.idx) && DHIKRS[extra.idx]) return extra.idx;
    const byTitle = DHIKRS.findIndex(d => d.ar === (notification && notification.title));
    return byTitle >= 0 ? byTitle : null;
  },

  // Payload for dhikr-popup.html (same page in the app and over other apps on Android)
  popupPayload(idx, dict) {
    const item = this.overlayItem(idx, dict, 0, 0);
    return { item: { ar: item.ar, tl: item.tl, mean: item.mean, cat: item.cat, n: item.n, idx }, labels: this.overlayLabels(dict) };
  },

  showDhikr(idx) {
    if (!DHIKRS[idx]) return;
    this.showPopup(this.popupPayload(idx, TRANSLATIONS[STATE.language] || TRANSLATIONS.en));
  },

  showPopup(payload) {
    const host = document.getElementById('dhikr-modal');
    if (!host) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    payload.scheme = getComputedStyle(document.documentElement).colorScheme || 'normal';
    const frame = document.createElement('iframe');
    frame.title = dict.rem_dhikr;
    frame.src = 'dhikr-popup.html#' + encodeURIComponent(JSON.stringify(payload));
    host.replaceChildren(frame);
    host.hidden = false;
    frame.addEventListener('load', () => { try { frame.contentWindow.focus(); } catch (e) { /* not ready */ } });
  },

  closeDhikr() {
    const host = document.getElementById('dhikr-modal');
    if (!host) return;
    host.hidden = true;
    host.replaceChildren();
  },

  setupDhikrModal() {
    if (this._dhikrSetup) return;
    this._dhikrSetup = true;
    window.addEventListener('message', e => {
      if (e.origin !== location.origin || !e.data) return;
      if (e.data.type === 'istikamet-dhikr-close') this.closeDhikr();
      if (e.data.type === 'istikamet-prayer-mark') this.markKeys(e.data.date, e.data.keys);
    });
  },

  // Opening the app: a dhikr that arrived while it was closed and wasn't tapped is shown big
  async showMissedDhikr() {
    const LN = this.plugin();
    if (!LN || !LN.getDeliveredNotifications) return;
    try {
      const { notifications = [] } = await LN.getDeliveredNotifications();
      const dhikrs = notifications.filter(n => this.dhikrIndex(n) !== null);
      if (!dhikrs.length) return;
      const latest = dhikrs.reduce((a, b) => (b.id > a.id ? b : a));
      this.showDhikr(this.dhikrIndex(latest));
      if (LN.removeDeliveredNotifications) await LN.removeDeliveredNotifications({ notifications: dhikrs });
    } catch (e) { /* not supported on this device */ }
  },

  listen() {
    this.setupDhikrModal();
    const LN = this.plugin();
    if (!LN || this._listening) return;
    this._listening = true;
    const OV = this.overlay();
    if (OV && OV.addListener) Promise.resolve(OV.addListener('marked', () => this.applyMarks())).catch(() => {});
    // Arrives while the app is open: show it right away
    LN.addListener('localNotificationReceived', notification => {
      const idx = this.dhikrIndex(notification);
      if (idx !== null && (notification.extra || {}).kind !== 'prayer') this.showDhikr(idx);
    });
    LN.addListener('localNotificationActionPerformed', ({ actionId, notification }) => {
      const extra = (notification && notification.extra) || {};
      if (extra.kind === 'dhikr' || extra.kind === 'dhikr-test') {
        const idx = this.dhikrIndex(notification);
        if (idx !== null) this.showDhikr(idx);
        return;
      }
      if (!extra.date) return;
      if (actionId === 'mosque' && extra.key) this.markKeys(extra.date, [extra.key]);
      const [y, m, d] = extra.date.split('-').map(Number);
      STATE.activeDate = new Date(y, m - 1, d);
      if (STATE.authenticated) {
        UIController.loadDateData();
        UIController.showTab('today-tab');
      }
    });
  },

  // ---------- Settings card ----------
  async renderSettings() {
    const box = document.getElementById('reminder-section');
    if (!box) return;
    const s = this.settings();
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    document.getElementById('rem-daily-on').checked = s.daily;
    document.getElementById('rem-daily-time').value = s.dailyTime;
    document.getElementById('rem-prayer-on').checked = s.prayers;
    document.getElementById('rem-fajr-off').value = s.fajrAfter;
    document.getElementById('rem-other-off').value = s.otherAfter;
    document.getElementById('rem-maghrib-off').value = s.maghribAfter;
    document.getElementById('rem-dhikr-on').checked = s.dhikr;
    document.getElementById('rem-dhikr-from').value = s.dhikrFrom;
    document.getElementById('rem-dhikr-to').value = s.dhikrTo;
    document.getElementById('rem-dhikr-cats').innerHTML = DHIKR_CATS.map(c => `<label class="rem-chip"><input type="checkbox" value="${c}"${(s.dhikrCats || []).includes(c) ? ' checked' : ''}><span>${escapeHTML(dict['rem_cat_' + c])}</span></label>`).join('');
    const todayKey = formatDateKey(new Date());
    const moments = s.dhikr ? this.dhikrMoments(s, todayKey, []) : [];
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    document.getElementById('rem-dhikr-today').textContent = s.dhikr
      ? dict.rem_dhikr_today.replace('{n}', moments.length).replace('{left}', moments.filter(z => z.minute > nowMin).length) : '';
    this.renderOverlayRow();
    document.getElementById('rem-web-note').hidden = !!this.plugin();
    await this.fillCities(s);
    this.renderToday();
    if (this._last && this._last.native) this.showStatus(this._last, dict);
  },

  async fillCities(s) {
    const city = document.getElementById('rem-city');
    const district = document.getElementById('rem-district');
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const opt = (v, t, sel) => `<option value="${escapeHTML(v)}"${sel ? ' selected' : ''}>${escapeHTML(t)}</option>`;
    try {
      if (!this._cities) this._cities = await this.fetchJSON('/sehirler/2');
      city.innerHTML = opt('', dict.rem_pick_city, !s.cityId) + this._cities.map(c => opt(c.SehirID, c.SehirAdi, c.SehirID === s.cityId)).join('');
      if (s.cityId) {
        this._districts = this._districts || {};
        if (!this._districts[s.cityId]) this._districts[s.cityId] = await this.fetchJSON(`/ilceler/${encodeURIComponent(s.cityId)}`);
        district.innerHTML = opt('', dict.rem_pick_district, !s.districtId) + this._districts[s.cityId].map(d => opt(d.IlceID, d.IlceAdi, d.IlceID === s.districtId)).join('');
        district.disabled = false;
      } else {
        district.innerHTML = opt('', dict.rem_pick_district, true);
        district.disabled = true;
      }
    } catch (e) {
      document.getElementById('rem-status').textContent = dict.rem_offline;
    }
  },

  // Today's Diyanet times next to when each reminder goes off
  async renderToday() {
    const box = document.getElementById('rem-today');
    const s = this.settings();
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    if (!s.districtId) { box.innerHTML = `<p class="muted">${escapeHTML(dict.rem_need_place)}</p>`; return; }
    let times = this.times();
    try { times = await this.ensureTimes(); } catch (e) { /* use the cache */ }
    const t = times && times.days && times.days[formatDateKey(new Date())];
    if (!t) { box.innerHTML = `<p class="muted">${escapeHTML(dict.rem_offline)}</p>`; return; }
    const fmt = (d) => d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '–';
    const key = formatDateKey(new Date());
    box.innerHTML = `<table class="rem-table">
      <thead><tr><th>${escapeHTML(dict.rem_col_prayer)}</th><th>${escapeHTML(dict.rem_col_time)}</th><th>${escapeHTML(dict.rem_col_alert)}</th></tr></thead>
      <tbody>${PRAYER_SLOTS.map(p => {
        const after = this.offset(p, s);
        return `<tr><td>${escapeHTML(dict[p.name])}${p.fajr ? ` <small>(${escapeHTML(dict.rem_imsak)})</small>` : ''}</td>
          <td dir="ltr">${escapeHTML(t[p.time] || '–')}</td><td dir="ltr">${s.prayers ? fmt(this.at(key, t[p.time], after)) : '–'}</td></tr>`;
      }).join('')}</tbody></table>
      <p class="muted rem-source">${escapeHTML(dict.rem_source.replace('{place}', `${s.districtName}, ${s.cityName}`))}</p>`;
  },

  // Settings: the "display over other apps" permission the pop-up needs
  async renderOverlayRow() {
    const OV = this.overlay();
    const row = document.getElementById('rem-overlay-row');
    const note = document.getElementById('rem-dhikr-popup-note');
    if (!row) return;
    row.hidden = !OV;
    if (note) note.hidden = !!OV;
    if (!OV) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    let granted = false;
    try { granted = !!(await OV.status()).overlay; } catch (e) { granted = false; }
    document.getElementById('rem-overlay-text').textContent = granted ? dict.rem_overlay_on : dict.rem_overlay_off;
    document.getElementById('rem-overlay-btn').hidden = granted;
    row.classList.toggle('is-on', granted);
  },

  showStatus(r, dict) {
    const el = document.getElementById('rem-status');
    if (!r.native) { el.textContent = ''; return; }
    if (!r.permission) { el.textContent = dict.rem_no_permission; return; }
    let text = dict.rem_scheduled_split.replace('{p}', r.prayers || 0).replace('{d}', r.daily || 0).replace('{z}', r.dhikr || 0);
    if (r.problem === 'no_place') text += ' ' + dict.rem_need_place;
    else if (r.problem === 'times') text += ' ' + dict.rem_offline;
    if (r.next) text += ' ' + dict.rem_next.replace('{t}', r.next.at.toLocaleString(appLocale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' }));
    if (r.timesError && r.problem !== 'times') text += ' ' + dict.rem_offline;
    if (!r.exact) text += ' ' + dict.rem_not_exact;
    el.textContent = text;
    document.getElementById('rem-exact-btn').hidden = r.exact !== false;
  },

  async apply(ask) {
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    try {
      const r = await this.reschedule(ask);
      this.showStatus(r, dict);
    } catch (e) {
      document.getElementById('rem-status').textContent = dict.rem_error;
    }
    this.renderToday();
  },

  setupSettings() {
    const box = document.getElementById('reminder-section');
    if (!box || this._setup) return;
    this._setup = true;
    const update = (patch, ask) => { this.save(Object.assign(this.settings(), patch)); this.apply(ask); };
    document.getElementById('rem-daily-on').addEventListener('change', e => update({ daily: e.target.checked }, true));
    document.getElementById('rem-daily-time').addEventListener('change', e => { if (/^\d{2}:\d{2}$/.test(e.target.value)) update({ dailyTime: e.target.value }); });
    document.getElementById('rem-prayer-on').addEventListener('change', e => update({ prayers: e.target.checked }, true));
    const minutes = (v) => Math.min(Math.max(parseInt(v, 10) || 0, 0), 180);
    document.getElementById('rem-fajr-off').addEventListener('change', e => update({ fajrAfter: minutes(e.target.value) }));
    document.getElementById('rem-other-off').addEventListener('change', e => update({ otherAfter: minutes(e.target.value) }));
    document.getElementById('rem-maghrib-off').addEventListener('change', e => update({ maghribAfter: minutes(e.target.value) }));
    document.getElementById('rem-dhikr-on').addEventListener('change', e => { update({ dhikr: e.target.checked }, true); this.renderSettings(); });
    const hhmm = v => /^\d{2}:\d{2}$/.test(v);
    document.getElementById('rem-dhikr-from').addEventListener('change', e => { if (hhmm(e.target.value)) { update({ dhikrFrom: e.target.value }); this.renderSettings(); } });
    document.getElementById('rem-dhikr-to').addEventListener('change', e => { if (hhmm(e.target.value)) { update({ dhikrTo: e.target.value }); this.renderSettings(); } });
    document.getElementById('rem-dhikr-cats').addEventListener('change', () => {
      const cats = [...document.querySelectorAll('#rem-dhikr-cats input:checked')].map(i => i.value);
      update({ dhikrCats: cats });
      this.renderSettings();
    });
    document.getElementById('rem-city').addEventListener('change', async e => {
      const c = (this._cities || []).find(x => x.SehirID === e.target.value);
      this.save(Object.assign(this.settings(), { cityId: c ? c.SehirID : '', cityName: c ? c.SehirAdi : '', districtId: '', districtName: '' }));
      await this.fillCities(this.settings());
      this.renderToday();
    });
    document.getElementById('rem-district').addEventListener('change', e => {
      const s = this.settings();
      const d = ((this._districts || {})[s.cityId] || []).find(x => x.IlceID === e.target.value);
      localStorage.removeItem(this.TIMES_KEY);
      update({ districtId: d ? d.IlceID : '', districtName: d ? d.IlceAdi : '' }, true);
    });
    document.getElementById('rem-test').addEventListener('click', async () => {
      const LN = this.plugin();
      const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
      const status = document.getElementById('rem-status');
      if (!LN) { status.textContent = dict.rem_web_only; return; }
      if (!(await this.ensurePermission(LN, true))) { status.textContent = dict.rem_no_permission; return; }
      await this.setupNative(LN);
      const p = PRAYER_SLOTS[1];
      const OV = this.overlay();
      try {
        const st = OV ? await OV.status() : null;
        if (st && st.prayer) {
          // no date: trying it out never marks a real prayer
          const item = this.prayerItem({ key: p.key, adhan: '12:00' }, dict, this.ID_BASE + 999, Date.now() + 5000);
          item.date = '';
          await OV.test({ item, labels: this.overlayLabels(dict), delayMs: 5000 });
          status.textContent = st.overlay ? dict.rem_dhikr_test_pop : dict.rem_test_sent;
          return;
        }
      } catch (e) { /* fall back to a plain notification */ }
      await LN.schedule({ notifications: [{
        id: this.ID_BASE + 999, title: dict.rem_prayer_title.replace('{p}', dict[p.name]), body: dict.rem_prayer_body.replace('{p}', dict[p.name]),
        actionTypeId: 'istikamet-prayer', channelId: 'istikamet-reminders', smallIcon: 'ic_stat_istikamet', iconColor: '#0891a8',
        extra: { kind: 'test', date: formatDateKey(new Date()) }, schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true }
      }] });
      status.textContent = dict.rem_test_sent;
    });
    document.getElementById('rem-overlay-btn').addEventListener('click', async () => {
      const OV = this.overlay();
      if (!OV) return;
      try { await OV.openOverlaySettings(); } catch (e) { /* settings screen missing */ }
      this._ranAt = 0; // reschedule when the user comes back
    });
    document.getElementById('rem-dhikr-test').addEventListener('click', async () => {
      const LN = this.plugin();
      const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
      const status = document.getElementById('rem-status');
      const idx = Math.floor(Math.random() * DHIKRS.length);
      if (!LN) { this.showDhikr(idx); return; }
      const OV = this.overlay();
      if (OV) {
        try {
          await OV.test({ item: this.overlayItem(idx, dict, 700998, Date.now() + 5000, { kind: 'dhikr-test' }), labels: this.overlayLabels(dict), delayMs: 5000 });
          const granted = !!(await OV.status()).overlay;
          status.textContent = granted ? dict.rem_dhikr_test_pop : dict.rem_dhikr_test_sent;
          return;
        } catch (e) { /* fall back to a plain notification */ }
      }
      if (!(await this.ensurePermission(LN, true))) { status.textContent = dict.rem_no_permission; return; }
      await this.setupNative(LN);
      const text = this.dhikrText(idx, dict);
      await LN.schedule({ notifications: [{
        id: this.ID_BASE + 998, title: text.title, body: text.body, channelId: this.DHIKR_CHANNEL,
        smallIcon: 'ic_stat_istikamet', iconColor: '#0891a8',
        extra: { kind: 'dhikr-test', idx }, schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true }
      }] });
      status.textContent = dict.rem_dhikr_test_sent;
    });
    document.getElementById('rem-exact-btn').addEventListener('click', async () => {
      const LN = this.plugin();
      try { if (LN && LN.changeExactNotificationSetting) await LN.changeExactNotificationSetting(); } catch (e) { /* not available */ }
      this.apply(false);
    });
  },

  // On start and whenever the app comes back to the front (at most every few hours)
  start() {
    this.listen();
    this.setupSettings();
    const run = () => {
      if (!this.plugin()) return;
      if (this._ranAt && Date.now() - this._ranAt < 3 * 3600 * 1000) return;
      this._ranAt = Date.now();
      // The first run in the app asks for notification permission once
      const ask = !localStorage.getItem('hrt_rem_asked');
      if (ask) localStorage.setItem('hrt_rem_asked', '1');
      this.reschedule(ask).catch(() => {});
    };
    this.renderNotice();
    const banner = document.getElementById('rem-banner-go');
    if (banner) banner.addEventListener('click', () => setTimeout(() => {
      const card = document.getElementById('reminder-section');
      if (card) card.scrollIntoView({ block: 'start' });
    }, 300));
    run();
    this.applyMarks();
    this.takeOpened();
    this.showMissedDhikr();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      run();
      this.applyMarks();
      this.takeOpened();
      this.showMissedDhikr();
      if (document.getElementById('settings-tab') && document.getElementById('settings-tab').classList.contains('active')) this.renderOverlayRow();
    });
  }
};

// ================= SPORT MODULE =================
// The training program (editable), each session's sets and weights, the evening/morning checklists
// and body weight. Stored in hrt_sport and synced; machine photos stay on this device (hrt_sport_photos).
const SPORT_SEED_VERSION = 1;
function sportSeed() {
  const ex = (id, ex, name, tr, target, sets, reps, rest, search, suggested) => ({ id, ex, name, tr, target, sets, reps, rest, search, suggested: !!suggested });
  return {
    v: SPORT_SEED_VERSION,
    warmup: { name: 'Koşu bandı (Treadmill)', detail: '10 dk, 5.0–6.0 hızında tempolu yürüyüş' },
    days: [
      { id: 'tue', wd: 2, title: 'Üst Vücut', note: 'Göğüs, sırt ve omuzları uyararak haftalık güç döngüsünü başlatır.', items: [
        ex('tue1', 'chest_press', 'Chest Press', 'Düz Göğüs İtme Makinesi', 'Göğüs ve ön omuz', 3, '12', 90, 'Hoist chest press machine'),
        ex('tue2', 'front_pulldown', 'Hammer Strength Front Pulldown', 'Öne Kanat Çekiş Makinesi', 'Sırt (kanat) ve pazı', 3, '12', 90, 'Hammer Strength front pulldown machine'),
        ex('tue3', 'seated_row', 'Precor Seated Row', 'Oturarak Kürek Çekme Makinesi', 'Orta sırt, kürek kemikleri çevresi', 3, '12', 90, 'Precor seated row machine'),
        ex('tue4', 'shoulder_press', 'Hoist Shoulder Press', 'Omuz İtme Makinesi', 'Omuz (deltoid)', 3, '12', 90, 'Hoist shoulder press machine'),
        ex('tue5', 'rear_delt', 'Hoist Rear Delt / Pec Fly', 'Arka Omuz / Göğüs Açma Makinesi', 'Arka omuz ve göğüs', 3, '12', 60, 'Hoist rear delt pec fly machine'),
        ex('tue6', 'biceps_curl', 'Biceps Curl', 'Pazı Bükme (makine veya kablo)', 'Pazı (biceps)', 2, '12', 60, 'Hoist biceps curl machine', true),
        ex('tue7', 'triceps_pushdown', 'Triceps Pushdown', 'Kablo ile Arka Kol İtme', 'Arka kol (triceps)', 2, '12', 60, 'cable triceps pushdown', true)
      ] },
      { id: 'thu', wd: 4, title: 'Alt Vücut ve Karın', note: 'Tüm bacak kaslarını ve merkez bölgeyi çalıştırarak güç altyapısını artırır.', items: [
        ex('thu1', 'leg_press', 'Hoist Leg Press', 'Bacak İtme Makinesi', 'Ön bacak ve kalça', 3, '12', 90, 'Hoist leg press machine'),
        ex('thu2', 'leg_ext', 'Hoist Leg Extension', 'Ön Bacak Uzatma Makinesi', 'Ön bacak (quadriceps)', 3, '12', 60, 'Hoist leg extension machine'),
        ex('thu3', 'leg_curl', 'Hoist Prone Leg Curl', 'Yüzüstü Arka Bacak Bükme Makinesi', 'Arka bacak (hamstring)', 3, '12', 60, 'Hoist prone leg curl machine'),
        ex('thu4', 'calf_raise', 'Calf Raise', 'Leg press makinesinde baldır itme', 'Baldır', 3, '15', 60, 'leg press calf raise', true),
        ex('thu5', 'plank', 'Plank / Mekik', 'Mat üzerinde, vücut ağırlığı', 'Karın', 3, '30–45 sn / 15', 60, 'plank exercise')
      ] },
      { id: 'sat', wd: 6, title: 'Tüm Vücut Güç', note: 'Temel bileşik makinelerle haftalık kas uyarımı tamamlanır.', items: [
        ex('sat1', 'leg_press', 'Hoist Leg Press', 'Bacak İtme Makinesi', 'Tüm bacak', 3, '12', 90, 'Hoist leg press machine'),
        ex('sat2', 'chest_press', 'Chest Press', 'Göğüs İtme Makinesi', 'Göğüs', 3, '12', 90, 'Hoist chest press machine'),
        ex('sat3', 'front_pulldown', 'Hammer Strength Front Pulldown', 'Öne Kanat Çekiş Makinesi', 'Sırt (kanat)', 3, '12', 90, 'Hammer Strength front pulldown machine'),
        ex('sat4', 'shoulder_press', 'Hoist Shoulder Press', 'Omuz İtme Makinesi', 'Omuz', 3, '12', 90, 'Hoist shoulder press machine'),
        ex('sat5', 'seated_row', 'Precor Seated Row', 'Oturarak Kürek Çekme Makinesi', 'Sırt', 3, '12', 90, 'Precor seated row machine')
      ] }
    ],
    evening: [
      { id: 'e1', text: 'Spor çantası kapının yanında: ayakkabı, temiz çorap, havlu, su matarası' },
      { id: 'e2', text: 'Atıştırmalık tezgahta: 1 muz, 2–3 hurma, fıstık ezmesi veya ceviz' },
      { id: 'e3', text: 'En geç 23:00\'te yatakta' }
    ],
    morning: [
      { id: 'm1', text: '06:30 · 1 büyük bardak su, 1 muz + 2 hurma + biraz fıstık ezmesi (ağır yemek yok)' },
      { id: 'm2', text: '07:00 · Salonda: 10 dk ısınma + 35–40 dk makine antrenmanı' },
      { id: 'm3', text: '08:00 · 1 bardak su + bir tutam tuz + limon' },
      { id: 'm4', text: '08:30 · Proteinli kahvaltı: yumurta, peynir, ekmek/yulaf (yanına süt veya ayran)' }
    ]
  };
}

const Sport = {
  KEY: 'hrt_sport',
  PHOTO_KEY: 'hrt_sport_photos',
  selectedWd: null,
  editing: false,
  _timer: null,

  read() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { s = null; }
    if (!s || typeof s !== 'object') s = {};
    if (!s.program || !Array.isArray(s.program.days)) s.program = sportSeed();
    if (!s.log || typeof s.log !== 'object') s.log = {};
    if (!s.body || typeof s.body !== 'object') s.body = {};
    return s;
  },

  write(s) {
    localStorage.setItem(this.KEY, JSON.stringify(s));
    if (typeof SyncEngine !== 'undefined' && SyncEngine.markChanged) SyncEngine.markChanged();
  },

  photos() {
    try { return JSON.parse(localStorage.getItem(this.PHOTO_KEY)) || {}; } catch (e) { return {}; }
  },

  dict() { return TRANSLATIONS[STATE.language] || TRANSLATIONS.en; },
  todayKey() { return formatDateKey(new Date()); },
  dayFor(program, wd) { return program.days.find(d => d.wd === wd) || null; },
  weekdayName(wd, style = 'long') {
    const ref = new Date(2024, 0, 7 + wd); // 7 Jan 2024 was a Sunday
    return ref.toLocaleDateString(appLocale(), { weekday: style });
  },
  newId(prefix) { return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); },

  nextTraining(program, fromWd) {
    for (let i = 1; i <= 7; i++) {
      const wd = (fromWd + i) % 7;
      const d = this.dayFor(program, wd);
      if (d) return { day: d, inDays: i };
    }
    return null;
  },

  // Weight used last time on this machine, before today
  lastKg(s, ex) {
    const today = this.todayKey();
    const dates = Object.keys(s.log).filter(d => d < today).sort().reverse();
    for (const d of dates) {
      const kg = s.log[d] && s.log[d].kg && s.log[d].kg[ex];
      if (kg) return { kg, date: d };
    }
    return null;
  },

  todayProgress(s) {
    const day = this.dayFor(s.program, new Date().getDay());
    if (!day) return null;
    const log = s.log[this.todayKey()] || {};
    const done = day.items.filter(it => {
      const sets = (log.sets || {})[it.id] || [];
      return sets.filter(Boolean).length >= Number(it.sets || 0) && Number(it.sets || 0) > 0;
    }).length;
    return { day, done, total: day.items.length };
  },

  // Line on the Modules card
  peek() {
    const s = this.read();
    const dict = this.dict();
    const p = this.todayProgress(s);
    if (p) return dict.sport_peek_today.replace('{t}', p.day.title).replace('{n}', p.done).replace('{m}', p.total);
    const next = this.nextTraining(s.program, new Date().getDay());
    return next ? dict.sport_peek_rest.replace('{d}', this.weekdayName(next.day.wd)).replace('{t}', next.day.title) : dict.sport_rest_day;
  },

  render() {
    const root = document.getElementById('sport-root');
    if (!root) return;
    if (!this._bound) this.bind(root);
    const s = this.read();
    const dict = this.dict();
    const todayWd = new Date().getDay();
    if (this.selectedWd === null) this.selectedWd = todayWd;
    const wd = this.selectedWd;
    const day = this.dayFor(s.program, wd);
    const isToday = wd === todayWd;
    const log = s.log[this.todayKey()] || {};
    const photos = this.photos();
    const e = escapeHTML;

    // Week strip, Monday first
    const order = [1, 2, 3, 4, 5, 6, 0];
    const strip = order.map(w => {
      const d = this.dayFor(s.program, w);
      const cls = ['sport-wd', d ? 'has-workout' : '', w === wd ? 'is-selected' : '', w === todayWd ? 'is-today' : ''].join(' ');
      return `<button type="button" class="${cls}" data-act="pick-day" data-wd="${w}" aria-pressed="${w === wd}">
        <span>${e(this.weekdayName(w, 'short'))}</span><i aria-hidden="true"></i></button>`;
    }).join('');

    let body = '';
    if (!day) {
      const next = this.nextTraining(s.program, wd);
      body = `<div class="card sport-rest">
        <h2>${e(isToday ? dict.sport_rest_day : dict.sport_rest_of.replace('{d}', this.weekdayName(wd)))}</h2>
        ${next ? `<p>${e(dict.sport_next.replace('{d}', this.weekdayName(next.day.wd)).replace('{t}', next.day.title))}</p>` : ''}
        ${this.editing ? `<button type="button" class="btn btn-primary btn-sm" data-act="add-day">${e(dict.sport_add_day)}</button>` : ''}
      </div>`;
    } else {
      body = this.editing ? this.editDayHTML(s, day, dict) : this.dayHTML(s, day, dict, isToday, log, photos);
    }

    // Checklists, ticked for today
    const chk = log.chk || {};
    const list = (kind, title) => `<div class="sport-check">
      <h3>${e(title)}</h3>
      <ul>${s.program[kind].map(it => this.editing
        ? `<li class="sport-check-edit"><input type="text" value="${e(it.text)}" data-edit="check-text" data-kind="${kind}" data-id="${it.id}" aria-label="${e(title)}">
           <button type="button" class="icon-btn" data-act="del-check" data-kind="${kind}" data-id="${it.id}" aria-label="${e(dict.sport_delete)}"><svg class="icon"><use href="#i-close"/></svg></button></li>`
        : `<li><label><input type="checkbox" data-act="tick" data-id="${it.id}" ${chk[it.id] ? 'checked' : ''}><span>${e(it.text)}</span></label></li>`).join('')}</ul>
      ${this.editing ? `<button type="button" class="link-btn" data-act="add-check" data-kind="${kind}">+ ${e(dict.sport_add_item)}</button>` : ''}
    </div>`;
    const tomorrowTraining = !!this.dayFor(s.program, (todayWd + 1) % 7);
    const todayTraining = !!this.dayFor(s.program, todayWd);
    const checklists = `<section class="card sport-block">
      <h2>${e(dict.sport_checklist)}</h2>
      <p class="country-muted">${e(todayTraining ? dict.sport_check_hint_today : tomorrowTraining ? dict.sport_check_hint_eve : dict.sport_check_hint)}</p>
      ${list('evening', dict.sport_evening)}${list('morning', dict.sport_morning)}
    </section>`;

    root.innerHTML = `
      <div class="sport-top">
        <div class="sport-week" role="group" aria-label="${e(dict.sport_week)}">${strip}</div>
        <button type="button" class="btn ${this.editing ? 'btn-primary' : 'btn-secondary'} btn-sm sport-edit-btn" data-act="toggle-edit">
          <svg class="icon"><use href="#${this.editing ? 'i-check-mark' : 'i-edit'}"/></svg><span>${e(this.editing ? dict.sport_done_edit : dict.sport_edit)}</span></button>
      </div>
      ${body}
      ${checklists}
      ${this.bodyHTML(s, dict)}
      ${this.tipsHTML(dict)}
      ${this.editing ? `<button type="button" class="link-btn sport-reset" data-act="reset">${e(dict.sport_reset)}</button>` : ''}
      <input type="file" accept="image/*" id="sport-photo-input" hidden>`;
  },

  dayHTML(s, day, dict, isToday, log, photos) {
    const e = escapeHTML;
    const sets = log.sets || {};
    const kg = log.kg || {};
    const minutes = 10 + day.items.reduce((m, it) => m + Number(it.sets || 0) * (0.75 + Number(it.rest || 60) / 60), 0);
    const progress = isToday ? this.todayProgress(s) : null;
    const items = day.items.map((it, i) => {
      const photo = photos[it.ex];
      const done = (sets[it.id] || []);
      const n = Number(it.sets || 0);
      const last = this.lastKg(s, it.ex);
      const complete = isToday && n > 0 && done.filter(Boolean).length >= n;
      const bubbles = isToday ? Array.from({ length: n }, (_, k) =>
        `<button type="button" class="sport-set ${done[k] ? 'is-done' : ''}" data-act="set" data-id="${it.id}" data-k="${k}" data-rest="${Number(it.rest || 60)}" aria-pressed="${!!done[k]}" aria-label="${e(dict.sport_set_n.replace('{n}', k + 1))}">${k + 1}</button>`).join('') : '';
      return `<article class="card sport-ex ${complete ? 'is-complete' : ''}">
        <div class="sport-ex-media">
          ${photo ? `<img src="${photo}" alt="${e(it.name)}">` : `<span class="sport-ex-num" aria-hidden="true">${i + 1}</span>`}
        </div>
        <div class="sport-ex-main">
          <div class="sport-ex-head">
            <h3>${e(it.name)}${it.suggested ? ` <em class="sport-badge">${e(dict.sport_suggested)}</em>` : ''}</h3>
            ${it.tr ? `<p>${e(it.tr)}</p>` : ''}
          </div>
          <div class="sport-ex-meta">
            <span class="sport-chip sport-chip--strong" dir="ltr">${e(`${it.sets} × ${it.reps}`)}</span>
            <span class="sport-chip">${e(dict.sport_rest_s.replace('{n}', it.rest))}</span>
            ${it.target ? `<span class="sport-chip">${e(it.target)}</span>` : ''}
          </div>
          ${isToday ? `<div class="sport-log">
            <div class="sport-sets">${bubbles}</div>
            <label class="sport-kg"><input type="number" inputmode="decimal" min="0" step="0.5" value="${kg[it.ex] || ''}" placeholder="${last ? last.kg : '–'}" data-edit="kg" data-ex="${it.ex}" aria-label="${e(dict.sport_weight_aria.replace('{name}', it.name))}"><span>kg</span></label>
          </div>` : ''}
          <div class="sport-ex-foot">
            ${last ? `<small>${e(dict.sport_last.replace('{kg}', last.kg))}</small>` : '<small></small>'}
            <span class="sport-ex-links">
              <a href="https://www.google.com/search?tbm=isch&q=${encodeURIComponent(it.search || it.name)}" target="_blank" rel="noopener">${e(dict.sport_find_images)}</a>
              <button type="button" class="link-btn" data-act="photo" data-ex="${it.ex}">${e(photo ? dict.sport_change_photo : dict.sport_add_photo)}</button>
            </span>
          </div>
        </div>
      </article>`;
    }).join('');
    const warmDone = !!log.warm;
    return `<section class="sport-day">
      <div class="card sport-day-head">
        <div>
          <small>${e(this.weekdayName(day.wd))}${isToday ? ` · ${e(dict.sport_today)}` : ''}</small>
          <h2>${e(day.title)}</h2>
          ${day.note ? `<p>${e(day.note)}</p>` : ''}
        </div>
        <div class="sport-day-stats">
          <span><b>${day.items.length}</b> ${e(dict.sport_moves)}</span>
          <span><b>~${Math.round(minutes / 5) * 5}</b> ${e(dict.sport_min)}</span>
          ${progress ? `<span><b>${progress.done}/${progress.total}</b> ${e(dict.sport_done_word)}</span>` : ''}
        </div>
        ${progress && progress.done === progress.total && progress.total ? `<p class="sport-cheer">${e(dict.sport_all_done)}</p>` : ''}
        ${!isToday ? `<p class="country-muted">${e(dict.sport_view_only)}</p>` : ''}
      </div>
      <div class="card sport-warm ${isToday && warmDone ? 'is-complete' : ''}">
        ${isToday ? `<label><input type="checkbox" data-act="warm" ${warmDone ? 'checked' : ''}>` : '<div>'}
          <span><b>${e(dict.sport_warmup)}:</b> ${e(s.program.warmup.name)} · ${e(s.program.warmup.detail)}</span>
        ${isToday ? '</label>' : '</div>'}
      </div>
      <div class="sport-ex-list">${items}</div>
    </section>`;
  },

  editDayHTML(s, day, dict) {
    const e = escapeHTML;
    const options = [1, 2, 3, 4, 5, 6, 0].map(w => {
      const taken = w !== day.wd && this.dayFor(s.program, w);
      return `<option value="${w}" ${w === day.wd ? 'selected' : ''} ${taken ? 'disabled' : ''}>${e(this.weekdayName(w))}</option>`;
    }).join('');
    const f = (label, attr, value, type = 'text', extra = '') =>
      `<label class="sport-field"><span>${e(label)}</span><input type="${type}" value="${e(String(value ?? ''))}" ${attr} ${extra}></label>`;
    const items = day.items.map((it, i) => `<div class="card sport-ex-edit">
      <div class="sport-ex-edit-head">
        <b>${i + 1}.</b>
        <span class="sport-ex-edit-tools">
          <button type="button" class="icon-btn" data-act="move" data-dir="-1" data-id="${it.id}" ${i === 0 ? 'disabled' : ''} aria-label="${e(dict.sport_up)}"><svg class="icon sport-up"><use href="#i-chevron-down"/></svg></button>
          <button type="button" class="icon-btn" data-act="move" data-dir="1" data-id="${it.id}" ${i === day.items.length - 1 ? 'disabled' : ''} aria-label="${e(dict.sport_down)}"><svg class="icon"><use href="#i-chevron-down"/></svg></button>
          <button type="button" class="icon-btn" data-act="del-ex" data-id="${it.id}" aria-label="${e(dict.sport_delete)}"><svg class="icon"><use href="#i-close"/></svg></button>
        </span>
      </div>
      <div class="sport-fields">
        ${f(dict.sport_f_name, `data-edit="ex" data-field="name" data-id="${it.id}"`, it.name)}
        ${f(dict.sport_f_tr, `data-edit="ex" data-field="tr" data-id="${it.id}"`, it.tr)}
        ${f(dict.sport_f_target, `data-edit="ex" data-field="target" data-id="${it.id}"`, it.target)}
        <div class="sport-fields-row">
          ${f(dict.sport_f_sets, `data-edit="ex" data-field="sets" data-id="${it.id}"`, it.sets, 'number', 'min="1" max="10" inputmode="numeric"')}
          ${f(dict.sport_f_reps, `data-edit="ex" data-field="reps" data-id="${it.id}"`, it.reps)}
          ${f(dict.sport_f_rest, `data-edit="ex" data-field="rest" data-id="${it.id}"`, it.rest, 'number', 'min="0" max="600" step="15" inputmode="numeric"')}
        </div>
      </div>
    </div>`).join('');
    return `<section class="sport-day">
      <div class="card sport-day-edit">
        ${f(dict.sport_day_title, 'data-edit="day" data-field="title"', day.title)}
        ${f(dict.sport_day_note, 'data-edit="day" data-field="note"', day.note)}
        <label class="sport-field"><span>${e(dict.sport_move_day)}</span><select data-edit="day" data-field="wd">${options}</select></label>
        ${f(dict.sport_warmup, 'data-edit="warm" data-field="name"', s.program.warmup.name)}
        ${f(dict.sport_warm_detail, 'data-edit="warm" data-field="detail"', s.program.warmup.detail)}
      </div>
      <div class="sport-ex-list">${items}</div>
      <div class="sport-edit-actions">
        <button type="button" class="btn btn-primary btn-sm" data-act="add-ex"><svg class="icon"><use href="#i-plus"/></svg><span>${e(dict.sport_add_ex)}</span></button>
        <button type="button" class="btn btn-secondary btn-sm sport-danger" data-act="del-day">${e(dict.sport_del_day)}</button>
      </div>
    </section>`;
  },

  bodyHTML(s, dict) {
    const e = escapeHTML;
    const entries = Object.entries(s.body).filter(([, kg]) => kg > 0).sort(([a], [b]) => a.localeCompare(b));
    const loc = appLocale();
    const fmt = (n) => Number(n).toLocaleString(loc, { maximumFractionDigits: 1 });
    let stats = `<p class="country-muted">${e(dict.sport_body_none)}</p>`;
    let chart = '';
    if (entries.length) {
      const first = entries[0][1];
      const last = entries[entries.length - 1][1];
      const diff = Math.round((last - first) * 10) / 10;
      stats = `<div class="sport-body-stats">
        <span><small>${e(dict.sport_body_start)}</small><b dir="ltr">${fmt(first)} kg</b></span>
        <span><small>${e(dict.sport_body_now)}</small><b dir="ltr">${fmt(last)} kg</b></span>
        <span><small>${e(dict.sport_body_change)}</small><b dir="ltr" class="${diff > 0 ? 'is-up' : diff < 0 ? 'is-down' : ''}">${diff > 0 ? '+' : ''}${fmt(diff)} kg</b></span>
      </div>`;
      if (entries.length > 1) {
        const pts = entries.slice(-16);
        const ys = pts.map(p => p[1]);
        const min = Math.min(...ys) - 0.5, max = Math.max(...ys) + 0.5;
        const xy = pts.map((p, i) => [(i / (pts.length - 1)) * 300, 70 - ((p[1] - min) / (max - min)) * 60]);
        chart = `<svg class="sport-body-chart" viewBox="-6 0 312 80" preserveAspectRatio="none" aria-hidden="true">
          <polyline points="${xy.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ')}" />
          ${xy.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" />`).join('')}</svg>`;
      }
    }
    const today = s.body[this.todayKey()];
    const recent = entries.slice(-4).reverse().map(([d, kg]) =>
      `<li><span>${e(new Date(d + 'T12:00:00').toLocaleDateString(loc, { day: 'numeric', month: 'short' }))}</span><b dir="ltr">${fmt(kg)} kg</b>
       <button type="button" class="icon-btn" data-act="del-body" data-date="${d}" aria-label="${e(dict.sport_delete)}"><svg class="icon"><use href="#i-close"/></svg></button></li>`).join('');
    return `<section class="card sport-block">
      <h2>${e(dict.sport_body)}</h2>
      ${stats}${chart}
      <form class="sport-body-form" data-form="body">
        <input type="number" inputmode="decimal" min="25" max="250" step="0.1" name="kg" value="${today || ''}" placeholder="${e(dict.sport_body_ph)}" aria-label="${e(dict.sport_body_ph)}">
        <button type="submit" class="btn btn-primary btn-sm">${e(dict.sport_body_save)}</button>
      </form>
      ${recent ? `<ul class="sport-body-list">${recent}</ul>` : ''}
    </section>`;
  },

  tipsHTML(dict) {
    const tips = [1, 2, 3, 4, 5, 6, 7, 8].map(n => dict[`sport_tip_${n}`]).filter(Boolean);
    return `<details class="card sport-block sport-tips">
      <summary><h2>${escapeHTML(dict.sport_tips)}</h2></summary>
      <ol>${tips.map(t => `<li>${escapeHTML(t)}</li>`).join('')}</ol>
      <p class="country-muted">${escapeHTML(dict.sport_tips_note)}</p>
    </details>`;
  },

  // ---------- Interaction ----------
  bind(root) {
    this._bound = true;
    root.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-act]');
      if (!btn || !root.contains(btn)) return;
      const act = btn.dataset.act;
      if (act === 'tick' || act === 'warm') return; // handled on change
      const s = this.read();
      const day = this.dayFor(s.program, this.selectedWd);
      const dict = this.dict();
      if (act === 'pick-day') { this.selectedWd = Number(btn.dataset.wd); return this.render(); }
      if (act === 'toggle-edit') { this.editing = !this.editing; return this.render(); }
      if (act === 'set') {
        const key = this.todayKey();
        const log = (s.log[key] = s.log[key] || {});
        log.sets = log.sets || {};
        const arr = (log.sets[btn.dataset.id] = log.sets[btn.dataset.id] || []);
        const k = Number(btn.dataset.k);
        arr[k] = !arr[k];
        this.write(s);
        if (arr[k]) this.startTimer(Number(btn.dataset.rest) || 60);
        return this.render();
      }
      if (act === 'photo') { this._photoEx = btn.dataset.ex; return document.getElementById('sport-photo-input').click(); }
      if (act === 'add-day') {
        s.program.days.push({ id: this.newId('d'), wd: this.selectedWd, title: dict.sport_new_day, note: '', items: [] });
      } else if (act === 'del-day' && day) {
        if (!confirm(dict.sport_del_day_confirm)) return;
        s.program.days = s.program.days.filter(d => d !== day);
      } else if (act === 'add-ex' && day) {
        day.items.push({ id: this.newId('x'), ex: this.newId('c'), name: dict.sport_new_ex, tr: '', target: '', sets: 3, reps: '12', rest: 60, search: '', suggested: false });
      } else if (act === 'del-ex' && day) {
        day.items = day.items.filter(it => it.id !== btn.dataset.id);
      } else if (act === 'move' && day) {
        const i = day.items.findIndex(it => it.id === btn.dataset.id);
        const j = i + Number(btn.dataset.dir);
        if (i < 0 || j < 0 || j >= day.items.length) return;
        [day.items[i], day.items[j]] = [day.items[j], day.items[i]];
      } else if (act === 'add-check') {
        s.program[btn.dataset.kind].push({ id: this.newId('k'), text: '' });
      } else if (act === 'del-check') {
        s.program[btn.dataset.kind] = s.program[btn.dataset.kind].filter(it => it.id !== btn.dataset.id);
      } else if (act === 'del-body') {
        delete s.body[btn.dataset.date];
      } else if (act === 'reset') {
        if (!confirm(dict.sport_reset_confirm)) return;
        s.program = sportSeed();
      } else return;
      this.write(s);
      this.render();
    });

    root.addEventListener('change', (ev) => {
      const t = ev.target;
      const s = this.read();
      const key = this.todayKey();
      if (t.dataset.act === 'tick' || t.dataset.act === 'warm') {
        const log = (s.log[key] = s.log[key] || {});
        if (t.dataset.act === 'warm') log.warm = t.checked;
        else { log.chk = log.chk || {}; log.chk[t.dataset.id] = t.checked; }
        this.write(s);
        return this.render();
      }
      if (t.id === 'sport-photo-input') return this.savePhoto(t);
      const edit = t.dataset.edit;
      if (!edit) return;
      const day = this.dayFor(s.program, this.selectedWd);
      if (edit === 'kg') {
        const log = (s.log[key] = s.log[key] || {});
        log.kg = log.kg || {};
        const v = parseFloat(String(t.value).replace(',', '.'));
        if (v > 0) log.kg[t.dataset.ex] = Math.round(v * 2) / 2; else delete log.kg[t.dataset.ex];
        this.write(s);
        return;
      }
      if (edit === 'ex' && day) {
        const it = day.items.find(x => x.id === t.dataset.id);
        if (!it) return;
        const f = t.dataset.field;
        it[f] = f === 'sets' ? Math.min(Math.max(parseInt(t.value, 10) || 1, 1), 10)
          : f === 'rest' ? Math.min(Math.max(parseInt(t.value, 10) || 0, 0), 600) : t.value.trim();
        if (f === 'name' && !it.search) it.search = it.name;
        it.suggested = false;
      } else if (edit === 'day' && day) {
        if (t.dataset.field === 'wd') { day.wd = Number(t.value); this.selectedWd = day.wd; } else day[t.dataset.field] = t.value.trim();
      } else if (edit === 'warm') {
        s.program.warmup[t.dataset.field] = t.value.trim();
      } else if (edit === 'check-text') {
        const it = s.program[t.dataset.kind].find(x => x.id === t.dataset.id);
        if (it) it.text = t.value.trim();
      } else return;
      this.write(s);
      if (t.dataset.field === 'wd') this.render();
    });

    root.addEventListener('submit', (ev) => {
      if (ev.target.dataset.form !== 'body') return;
      ev.preventDefault();
      const v = parseFloat(String(ev.target.elements.kg.value).replace(',', '.'));
      if (!(v >= 25 && v <= 250)) return;
      const s = this.read();
      s.body[this.todayKey()] = Math.round(v * 10) / 10;
      this.write(s);
      this.render();
    });
  },

  // Photos of the machines, shrunk to a small JPEG and kept on this device only
  savePhoto(input) {
    const file = input.files && input.files[0];
    input.value = '';
    if (!file || !this._photoEx) return;
    const ex = this._photoEx;
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, 480 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const photos = this.photos();
      photos[ex] = canvas.toDataURL('image/jpeg', 0.72);
      try { localStorage.setItem(this.PHOTO_KEY, JSON.stringify(photos)); } catch (e) { alert(this.dict().sport_photo_full); }
      this.render();
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  },

  // Rest countdown after a set is ticked; tap to stop
  startTimer(seconds) {
    const dict = this.dict();
    let pill = document.getElementById('sport-timer');
    if (!pill) {
      pill = document.createElement('button');
      pill.type = 'button';
      pill.id = 'sport-timer';
      pill.className = 'sport-timer';
      pill.addEventListener('click', () => this.stopTimer());
      document.body.appendChild(pill);
    }
    clearInterval(this._timer);
    const end = Date.now() + seconds * 1000;
    const tick = () => {
      const left = Math.max(0, Math.round((end - Date.now()) / 1000));
      pill.textContent = left
        ? `${dict.sport_timer} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
        : dict.sport_timer_done;
      pill.classList.toggle('is-done', !left);
      if (!left) {
        clearInterval(this._timer);
        if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
        setTimeout(() => this.stopTimer(), 4000);
      }
    };
    pill.hidden = false;
    tick();
    this._timer = setInterval(tick, 500);
  },

  stopTimer() {
    clearInterval(this._timer);
    const pill = document.getElementById('sport-timer');
    if (pill) pill.hidden = true;
  },

  // Sync: the program is one record, each day's log and weigh-in one record each
  toRecords() {
    if (localStorage.getItem(this.KEY) === null) return {}; // never opened: nothing to sync yet
    const s = this.read();
    const out = { program: s.program };
    Object.entries(s.log).forEach(([d, v]) => { out[`log:${d}`] = v; });
    Object.entries(s.body).forEach(([d, v]) => { out[`body:${d}`] = v; });
    return out;
  },

  fromRecords(values) {
    const s = { program: null, log: {}, body: {} };
    Object.entries(values || {}).forEach(([k, v]) => {
      if (k === 'program') s.program = v;
      else if (k.startsWith('log:')) s.log[k.slice(4)] = v;
      else if (k.startsWith('body:')) s.body[k.slice(5)] = v;
    });
    if (!s.program) {
      // Nothing synced yet: keep this device's program
      try { s.program = (JSON.parse(localStorage.getItem(this.KEY)) || {}).program || null; } catch (e) { s.program = null; }
    }
    if (!s.program) delete s.program;
    localStorage.setItem(this.KEY, JSON.stringify(s));
  }
};

// Self-rewards for milestones: halal, useful for growth, and something to look forward to. Each
// reward is earned once its condition has been reached at any time; the user marks it as taken.
// The texts are suggestions the user can rewrite; claims and edits stay on this device (and backups).
const STRONG_DAY = 80;
const REWARD_LADDER = [
  { id: 'r1', kind: 'perfect', n: 1 },
  { id: 'r2', kind: 'strong', n: 3 },
  { id: 'r3', kind: 'meals', n: 7 },
  { id: 'r4', kind: 'strong', n: 7 },
  { id: 'r5', kind: 'perfect', n: 7 },
  { id: 'r6', kind: 'strong', n: 14 },
  { id: 'r7', kind: 'strong', n: 30 },
  { id: 'r8', kind: 'strong', n: 40 }
];

const Rewards = {
  KEY: 'hrt_rewards',

  read() {
    try {
      const v = JSON.parse(localStorage.getItem(this.KEY));
      if (v && typeof v === 'object') return { claimed: v.claimed || {}, custom: v.custom || {} };
    } catch (e) { /* fall through */ }
    return { claimed: {}, custom: {} };
  },

  write(v) {
    localStorage.setItem(this.KEY, JSON.stringify(v));
  },

  // Totals and runs over every recorded day. Today never breaks a run: it is still in progress.
  progress() {
    const todayKey = formatDateKey(STATE.todayDate);
    const start = getEarliestActiveDate() || STATE.todayDate;
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const p = { perfect: 0, strong: 0, strongBest: 0, meals: 0, mealsBest: 0 };
    while (formatDateKey(d) <= todayKey) {
      const key = formatDateKey(d);
      const data = STATE.db[key] || {};
      const pct = StreakEngine.calculateDailyPercentage(data);
      const open = key === todayKey;
      if (pct === 100) p.perfect++;
      if (pct >= STRONG_DAY) p.strongBest = Math.max(p.strongBest, ++p.strong);
      else if (!open) p.strong = 0;
      if (MEAL_KEYS.every(k => data[k] === true)) p.mealsBest = Math.max(p.mealsBest, ++p.meals);
      else if (!open) p.meals = 0;
      d.setDate(d.getDate() + 1);
    }
    return p;
  },

  status(p) {
    return REWARD_LADDER.map(r => {
      const best = r.kind === 'perfect' ? p.perfect : r.kind === 'strong' ? p.strongBest : p.mealsBest;
      const now = r.kind === 'perfect' ? p.perfect : r.kind === 'strong' ? p.strong : p.meals;
      return { ...r, earned: best >= r.n, now: Math.min(now, r.n) };
    });
  },

  text(r, dict, store) {
    return store.custom[r.id] || dict[`reward_${r.id}`] || '';
  },

  render() {
    const list = document.getElementById('rewards-list');
    const banner = document.getElementById('reward-banner');
    if (!list && !banner) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const store = this.read();
    const items = this.status(this.progress());

    const ready = items.find(r => r.earned && !store.claimed[r.id]);
    // Compact by default: rewards to take now and the next two goals; the rest behind a toggle
    const open = items.filter(r => r.earned && !store.claimed[r.id]);
    const next = items.filter(r => !r.earned).slice(0, 2);
    const shown = this.expanded ? items : [...open, ...next];
    if (banner) {
      banner.hidden = !ready;
      if (ready) document.getElementById('reward-banner-text').textContent = this.text(ready, dict, store);
    }
    if (!list) return;

    const cond = r => dict[`reward_cond_${r.kind}`].replace('{n}', r.n);
    list.innerHTML = shown.map(r => {
      const claimedAt = store.claimed[r.id];
      const state = claimedAt ? 'is-claimed' : r.earned ? 'is-earned' : 'is-locked';
      let action = '';
      let done = '';
      if (claimedAt) {
        const date = new Date(claimedAt).toLocaleDateString(appLocale(), { day: 'numeric', month: 'short' });
        done = `<span class="reward-done">✓ ${escapeHTML(dict.reward_claimed.replace('{date}', date))}</span>`;
      } else if (r.earned) {
        action = `<button type="button" class="btn btn-gold btn-sm" data-claim="${r.id}">${escapeHTML(dict.reward_claim)}</button>`;
      }
      const pct = Math.round((r.now / r.n) * 100);
      return `<li class="reward ${state}">
        <span class="reward-icon" aria-hidden="true"><svg class="icon"><use href="#i-cat-gift"/></svg></span>
        <div class="reward-body">
          <span class="reward-cond">${escapeHTML(cond(r))}</span>
          <strong class="reward-text" data-text="${r.id}">${escapeHTML(this.text(r, dict, store))}</strong>
          ${done}
          ${r.earned ? '' : `<div class="reward-progress"><span class="reward-bar"><i style="width:${pct}%"></i></span><small dir="ltr">${r.now} / ${r.n}</small></div>`}
        </div>
        <div class="reward-actions">
          ${action}
          <button type="button" class="icon-btn icon-btn--sm" data-edit="${r.id}" aria-label="${escapeHTML(dict.reward_edit)}"><svg class="icon"><use href="#i-edit"/></svg></button>
        </div>
      </li>`;
    }).join('');

    const toggle = document.getElementById('rewards-toggle');
    if (toggle) {
      toggle.hidden = shown.length === items.length && !this.expanded;
      toggle.textContent = this.expanded ? dict.rewards_show_less : dict.rewards_show_all.replace('{n}', items.length);
      toggle.onclick = () => {
        this.expanded = !this.expanded;
        this.render();
      };
    }

    list.querySelectorAll('[data-claim]').forEach(btn => btn.addEventListener('click', () => {
      const s = this.read();
      s.claimed[btn.dataset.claim] = Date.now();
      this.write(s);
      AudioFeedback.playSuccess();
      this.render();
    }));
    list.querySelectorAll('[data-edit]').forEach(btn => btn.addEventListener('click', () => this.edit(btn.dataset.edit)));
  },

  // Inline edit of a reward text; an empty text brings back the suggestion.
  edit(id) {
    const strong = document.querySelector(`#rewards-list [data-text="${id}"]`);
    if (!strong) return;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'reward-input';
    input.value = strong.textContent;
    input.maxLength = 120;
    strong.replaceWith(input);
    input.focus();
    input.select();
    let done = false;
    const save = (keep) => {
      if (done) return;
      done = true;
      const s = this.read();
      const value = input.value.trim();
      if (keep) {
        if (value) s.custom[id] = value;
        else delete s.custom[id];
        this.write(s);
      }
      this.render();
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') save(true);
      if (e.key === 'Escape') save(false);
    });
    input.addEventListener('blur', () => save(true));
  }
};

function catIcon(cat) {
  return `<svg class="icon"><use href="#i-cat-${cat.icon || 'other'}"/></svg>`;
}

function guessBank(key, name) {
  const s = `${key} ${name || ''}`.toLocaleLowerCase('tr');
  if (s.includes('ziraat')) return 'ziraat';
  if (s.includes('albaraka') || s.includes('al baraka')) return 'albaraka';
  if (s.includes('kuveyt')) return 'kuveyt';
  if (s.includes('papara')) return 'papara';
  if (key === 'cash' || /nakit|cash|cüzdan|wallet/.test(s)) return 'cash';
  return 'other';
}

// ================= STORAGE ADAPTER =================
const StorageManager = {
  loadDatabase() {
    const data = localStorage.getItem('hrt_db');
    STATE.db = data ? JSON.parse(data) : {};
  },

  saveDatabase() {
    localStorage.setItem('hrt_db', JSON.stringify(STATE.db));
    SyncEngine.markChanged();
  },

  loadJournal() {
    const data = localStorage.getItem('hrt_journal');
    STATE.journal = data ? JSON.parse(data) : {};
  },

  saveJournal() {
    localStorage.setItem('hrt_journal', JSON.stringify(STATE.journal));
    SyncEngine.markChanged();
  },

  loadFinance() {
    const data = localStorage.getItem('hrt_finance');
    if (data) {
      STATE.finance = JSON.parse(data);
      // Migrate old hardcoded Turkish default names → English defaults
      const legacyMap = {
        cash:     { old: "Nakit C\u00fczdan", newName: "Cash Wallet"   },
        bank:     { old: "Banka Hesab\u0131", newName: "Bank Account"  },
        credit:   { old: "Kredi Kart\u0131",  newName: "Credit Card"   },
        business: { old: "\u015eirket Kart\u0131", newName: "Business Card" }
      };
      let migrated = false;
      Object.keys(legacyMap).forEach(k => {
        const acc = STATE.finance.accounts && STATE.finance.accounts[k];
        if (acc && acc.name === legacyMap[k].old) {
          acc.name = legacyMap[k].newName;
          migrated = true;
        }
      });
      if (migrated) this.saveFinance();
    } else {
      STATE.finance = {
        accounts: {
          cash: { name: "Cash Wallet", balance: 0 },
          bank: { name: "Bank Account", balance: 0 }
        },
        transactions: []
      };
      this.saveFinance();
    }
    this.migrateAccounts();
    this.fixAccountCurrencies();
    this.migrateCategories();
  },

  // Categories v2: transactions move from the old general categories to the new ones.
  migrateCategories() {
    if (localStorage.getItem('hrt_fin_categories_v2') === '1') return;
    let changed = false;
    (STATE.finance.transactions || []).forEach(tx => {
      const next = recategorize(tx);
      if (next && next !== tx.category) {
        tx.category = next;
        changed = true;
      }
    });
    localStorage.setItem('hrt_fin_categories_v2', '1');
    if (changed) this.saveFinance();
  },

  saveFinance() {
    localStorage.setItem('hrt_finance', JSON.stringify(STATE.finance));
    SyncEngine.markChanged();
  },

  // Accounts v2: every account has a bank and a currency, and the user's bank accounts are added once.
  // Untouched first-run accounts (zero or demo balance, never used) are dropped; everything else is kept.
  migrateAccounts() {
    if (localStorage.getItem('hrt_fin_accounts_v2') === '1') return;
    const accounts = STATE.finance.accounts || (STATE.finance.accounts = {});
    const used = new Set();
    (STATE.finance.transactions || []).forEach(tx => {
      used.add(tx.account);
      if (tx.targetAccount) used.add(tx.targetAccount);
    });
    Object.keys(accounts).forEach(k => {
      const acc = accounts[k];
      const balance = Number(acc.balance) || 0;
      if (!acc.icon && !acc.bank && !used.has(k) && (balance === 0 || DEMO_ACCOUNT_BALANCES.includes(balance))) {
        delete accounts[k];
        return;
      }
      if (!acc.bank) acc.bank = guessBank(k, acc.name);
      if (!acc.currency) acc.currency = 'TRY';
      delete acc.icon;
    });
    const present = new Set(Object.values(accounts).map(a => a.bank));
    Object.keys(ACCOUNT_SEED).forEach(k => {
      const [bank, name, currency] = ACCOUNT_SEED[k];
      if (accounts[k] || present.has(bank)) return;
      accounts[k] = { name, balance: 0, bank, currency, seed: true };
    });
    localStorage.setItem('hrt_fin_accounts_v2', '1');
    this.saveFinance();
  },

  // Accounts v3: accounts named for a foreign currency ("Albaraka USD") were tagged TL by v2.
  // They hold that currency, and so do all their transactions.
  fixAccountCurrencies() {
    if (localStorage.getItem('hrt_fin_accounts_v3') === '1') return;
    const patterns = [['USD', /\b(usd|dolar|dollar)\b|\$/i], ['SAR', /\b(sar|riyal)\b/i], ['SYP', /\b(syp|suriye)\b/i]];
    let changed = false;
    Object.keys(STATE.finance.accounts || {}).forEach(k => {
      const acc = STATE.finance.accounts[k];
      if (acc.seed || (acc.currency && acc.currency !== 'TRY')) return;
      const hit = patterns.find(([, re]) => re.test(acc.name || ''));
      if (!hit) return;
      acc.currency = hit[0];
      STATE.finance.transactions.forEach(tx => {
        if (tx.account === k && (!tx.currency || tx.currency === 'TRY')) tx.currency = hit[0];
      });
      changed = true;
    });
    localStorage.setItem('hrt_fin_accounts_v3', '1');
    if (changed) this.saveFinance();
  },

  loadCalendar() {
    const data = localStorage.getItem('hrt_calendar');
    if (data) {
      try {
        let events = JSON.parse(data);
        if (Array.isArray(events)) {
          // Filter out any legacy events that lack a 'date' property
          const filtered = events.filter(evt => evt && evt.date);
          if (filtered.length !== events.length) {
            STATE.calendar = filtered;
            this.saveCalendar();
          } else {
            STATE.calendar = events;
          }
        } else {
          STATE.calendar = [];
        }
      } catch (e) {
        STATE.calendar = [];
      }
    } else {
      STATE.calendar = [];
    }
  },

  saveCalendar() {
    localStorage.setItem('hrt_calendar', JSON.stringify(STATE.calendar));
    SyncEngine.markChanged();
  },

  getDayState(dateKey) {
    if (!STATE.db[dateKey]) {
      STATE.db[dateKey] = {
        fajr_sunnah: false,
        fajr_fard: false,
        morning_dhikr: false,
        quran_devotion: false,
        intellectual_growth: false,
        physical_training: false,
        nutritional_fuel: false,
        horizon_sync: false,
        duha_prayer: false,
        dhuhr_sunnah1: false,
        dhuhr_fard: false,
        dhuhr_sunnah2: false,
        asr_sunnah: false,
        asr_fard: false,
        evening_dhikr: false,
        maghrib_fard: false,
        maghrib_sunnah: false,
        isha_sunnah1: false,
        isha_fard: false,
        isha_sunnah2: false,
        witr_prayer: false,
        mind_log: false,
        fin_flow: false
      };
    }
    
    // Safety check: ensure all 23 properties exist in loaded object
    const dayData = STATE.db[dateKey];
    ROUTINE_KEYS.forEach(key => {
      if (KEY_SINCE[key] && dateKey < KEY_SINCE[key]) return;
      if (RETIRED_KEYS[key] && dateKey >= RETIRED_KEYS[key]) {
        if (dayData[key] === false) delete dayData[key];
        return;
      }
      if (dayData[key] === undefined) {
        dayData[key] = false;
      }
    });
    
    return dayData;
  },

  saveDayState(dateKey, dayData) {
    STATE.db[dateKey] = dayData;
    this.saveDatabase();
  },

  getPersonalBest() {
    return parseInt(localStorage.getItem('hrt_best_streak') || '0', 10);
  },

  savePersonalBest(val) {
    localStorage.setItem('hrt_best_streak', val.toString());
  }
};

// ================= DUAL CALENDAR ENGINE =================
const CalendarEngine = {
  getGregorianString(date) {
    const options = { weekday: 'long', month: 'long', day: 'numeric' };
    if (date.getFullYear() !== new Date().getFullYear()) options.year = 'numeric';
    return date.toLocaleDateString(appLocale(), options);
  },

  hijriMonths: {
    en: [
      "Muharram", "Safar", "Rabi' al-Awwal", "Rabi' al-Thani",
      "Jumada al-Awwal", "Jumada al-Thani", "Rajab", "Sha'ban",
      "Ramadan", "Shawwal", "Dhu al-Qadah", "Dhu al-Hijjah"
    ],
    tr: [
      "Muharrem", "Safer", "Rebiülevvel", "Rebiülahir",
      "Cemaziyelevvel", "Cemaziyelahir", "Recep", "Şaban",
      "Ramazan", "Şevval", "Zilkade", "Zilhicce"
    ],
    ar: [
      "محرم", "صفر", "ربيع الأول", "ربيع الآخر",
      "جمادى الأولى", "جمادى الآخرة", "رجب", "شعبان",
      "رمضان", "شوال", "ذو القعدة", "ذو الحجة"
    ]
  },

  getHijriParts(date) {
    try {
      const formatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric'
      });
      const parts = formatter.formatToParts(date);
      const day = parseInt(parts.find(p => p.type === 'day').value, 10);
      const month = parseInt(parts.find(p => p.type === 'month').value, 10);
      const year = parseInt(parts.find(p => p.type === 'year').value, 10);
      return { day, month, year };
    } catch (e) {
      return null;
    }
  },

  getHijriString(date) {
    const parts = this.getHijriParts(date);
    if (!parts) return '';
    
    const lang = STATE.language || 'en';
    const monthList = this.hijriMonths[lang] || this.hijriMonths.en;
    const monthName = monthList[parts.month - 1] || monthList[0];
    
    if (lang === 'en') {
      return `${monthName} ${parts.day}, ${parts.year} AH`;
    } else if (lang === 'tr') {
      return `${parts.day} ${monthName} ${parts.year} H`;
    } else if (lang === 'ar') {
      return `${parts.day} ${monthName} ${parts.year} هـ`;
    }
    return `${monthName} ${parts.day}, ${parts.year} AH`;
  },

  getHijriStringShort(date) {
    const parts = this.getHijriParts(date);
    if (!parts) return '';
    
    const lang = STATE.language || 'en';
    const monthList = this.hijriMonths[lang] || this.hijriMonths.en;
    const monthName = monthList[parts.month - 1] || monthList[0];
    
    return `${parts.day} ${monthName}`;
  },

  getDaysInMonth(year, month) {
    const dates = [];
    const date = new Date(year, month, 1);
    while (date.getMonth() === month) {
      dates.push(new Date(date));
      date.setDate(date.getDate() + 1);
    }
    return dates;
  }
};

// ================= STREAK & COMPLETION ENGINE =================
// The 40-day goal: every fard of the day with the congregation, catching the opening takbir.
// A day counts when all five are at level 2; today only adds once it is complete, it never breaks the run.
// Reading: pages a day go into the day's record (quran_pages, hifz_count, book_pages), so they sync with
// the routines. Where the khatm and the book stand is worked out from those days and a start point kept here.
const Reading = {
  KEY: 'hrt_reading',
  MUSHAF: 604,
  DAY_FIELDS: { quran: 'quran_pages', hifz: 'hifz_count', book: 'book_pages' },
  ROUTINE: { quran: 'quran_devotion', hifz: 'daily_hifz', book: 'intellectual_growth' },

  read() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { s = null; }
    s = s && typeof s === 'object' ? s : {};
    s.targets = { quran: 40, hifz: 1, book: 20, ...(s.targets || {}) };
    s.books = Array.isArray(s.books) ? s.books : [];
    return s;
  },
  write(s) { localStorage.setItem(this.KEY, JSON.stringify(s)); },
  toRecords() {
    const raw = localStorage.getItem(this.KEY);
    if (raw === null) return {};
    try { return { reading: JSON.parse(raw) }; } catch (e) { return {}; }
  },
  fromRecords(values) {
    if (values && values.reading) this.write(values.reading);
  },

  // Pages logged in [fromKey, toKey], both "YYYY-MM-DD"
  sum(field, fromKey, toKey) {
    return Object.keys(STATE.db).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k) && k >= fromKey && k <= toKey)
      .reduce((n, k) => n + (Number(STATE.db[k][field]) || 0), 0);
  },
  // Pages a day over the last 14 days that had any reading
  pace(field, todayKey) {
    const from = new Date(todayKey + 'T12:00:00');
    from.setDate(from.getDate() - 13);
    const days = Object.keys(STATE.db).filter(k => k >= formatDateKey(from) && k <= todayKey && Number(STATE.db[k][field]) > 0);
    return days.length ? this.sum(field, formatDateKey(from), todayKey) / days.length : 0;
  },
  // Page of the mushaf reached and khatms finished since the start point
  khatm(s, todayKey) {
    if (!s.quranStart) return null;
    const total = s.quranStart.page - 1 + this.sum('quran_pages', s.quranStart.date, todayKey);
    return { done: Math.floor(total / this.MUSHAF), page: total % this.MUSHAF };
  },
  book(s, todayKey) {
    if (!s.book) return null;
    const read = Math.max(0, Math.min(s.book.total, s.book.offset + this.sum('book_pages', s.book.date, todayKey)));
    return { ...s.book, read };
  },

  // Change a day's count, then tick or untick the routine through its own checkbox (sounds, streak, sync)
  set(kind, value) {
    const key = formatDateKey(STATE.activeDate);
    const day = StorageManager.getDayState(key);
    const n = Math.max(0, Math.min(999, Math.round(Number(value) || 0)));
    if (n) day[this.DAY_FIELDS[kind]] = n; else delete day[this.DAY_FIELDS[kind]];
    StorageManager.saveDayState(key, day);
    const s = this.read();
    if (kind === 'book') this.finishBook(s, key);
    const cb = document.querySelector(`#today-tab .task-checkbox[data-key="${this.ROUTINE[kind]}"]`);
    if (cb && (n >= s.targets[kind]) !== cb.checked) cb.click();
    else UIController.updateProgressRing(day);
  },

  // A book read to its last page moves to the finished list
  finishBook(s, key) {
    const b = this.book(s, key);
    if (!b || b.read < b.total) return;
    s.books.push({ title: b.title, total: b.total, done: key });
    delete s.book;
    this.write(s);
  },

  KINDS: { quran_devotion: 'quran', daily_hifz: 'hifz', intellectual_growth: 'book' },

  open(kind) {
    const modal = document.getElementById('read-modal');
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    modal.querySelectorAll('[data-read-block]').forEach(el => { el.hidden = el.dataset.readBlock !== kind; });
    modal.querySelectorAll('.read-form').forEach(f => { f.hidden = true; });
    document.getElementById('read-modal-title').textContent = dict[`habit_${this.ROUTINE[kind]}_title`];
    this.render();
    modal.classList.add('active');
    this._back = document.activeElement;
    const s = this.read();
    if (kind === 'book' && !this.book(s, formatDateKey(STATE.activeDate))) this.openForm('book');
  },
  close() {
    document.getElementById('read-modal').classList.remove('active');
    if (this._back && this._back.focus) this._back.focus();
  },

  render() {
    const panel = document.getElementById('read-quran');
    if (!panel) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const s = this.read();
    const key = formatDateKey(STATE.activeDate);
    const day = STATE.db[key] || {};
    ['quran', 'hifz', 'book'].forEach(kind => {
      const input = document.getElementById(`read-${kind}-n`);
      if (input && document.activeElement !== input) input.value = Number(day[this.DAY_FIELDS[kind]]) || 0;
      const of = document.getElementById(`read-${kind}-of`);
      if (of) of.textContent = dict[`read_of_${kind}`].replace('{n}', s.targets[kind]);
      const bar = document.getElementById(`read-${kind}-bar`);
      if (bar) bar.style.width = Math.min(100, ((Number(day[this.DAY_FIELDS[kind]]) || 0) / s.targets[kind]) * 100) + '%';
    });

    Object.entries(this.KINDS).forEach(([routine, kind]) => {
      const row = document.querySelector(`#today-tab .task-checkbox[data-key="${routine}"]`)?.closest('.habit-row');
      if (!row) return;
      let sum = row.querySelector('.read-sum');
      if (!sum) { sum = document.createElement('span'); sum.className = 'read-sum'; row.appendChild(sum); }
      const n = Number(day[this.DAY_FIELDS[kind]]) || 0;
      sum.textContent = `${n}/${s.targets[kind]}`;
      sum.classList.toggle('is-done', n >= s.targets[kind]);
    });

    const k = this.khatm(s, key);
    const kt = document.getElementById('read-khatm');
    if (!k) kt.textContent = dict.read_khatm_unset;
    else {
      const left = this.MUSHAF - k.page;
      const pace = this.pace('quran_pages', key);
      let text = dict.read_khatm.replace('{p}', k.page).replace('{t}', this.MUSHAF);
      if (pace > 0) text += ' · ' + dict.read_eta.replace('{d}', Math.ceil(left / pace));
      if (k.done) text += ' · ' + dict.read_khatms.replace('{n}', k.done);
      kt.textContent = text;
    }
    document.getElementById('read-khatm-bar').style.width = k ? (k.page / this.MUSHAF) * 100 + '%' : '0%';

    const b = this.book(s, key);
    document.getElementById('read-book-on').hidden = !b;
    document.getElementById('read-book-none').hidden = !!b;
    if (b) {
      document.getElementById('read-book-title').textContent = b.title;
      const pace = this.pace('book_pages', key);
      let text = dict.read_book_pages.replace('{p}', b.read).replace('{t}', b.total);
      if (pace > 0) text += ' · ' + dict.read_eta.replace('{d}', Math.ceil((b.total - b.read) / pace));
      document.getElementById('read-book-meta').textContent = text;
      document.getElementById('read-book-total').style.width = (b.read / b.total) * 100 + '%';
    }
    const year = key.slice(0, 4);
    const done = s.books.filter(x => (x.done || '').startsWith(year));
    const shelf = document.getElementById('read-shelf');
    shelf.textContent = done.length ? dict.read_shelf.replace('{n}', done.length).replace('{list}', done.map(x => x.title).join(', ')) : '';
  },

  openForm(kind) {
    const s = this.read();
    const key = formatDateKey(STATE.activeDate);
    const form = document.getElementById(`read-${kind}-form`);
    form.hidden = !form.hidden;
    if (kind === 'book') document.getElementById('read-book-none').hidden = !form.hidden || !!this.book(s, key);
    if (form.hidden) return;
    if (kind === 'quran') {
      const k = this.khatm(s, key);
      form.elements.page.value = k ? k.page : '';
      form.elements.target.value = s.targets.quran;
      form.elements.hifz.value = s.targets.hifz;
    } else {
      const b = this.book(s, key);
      form.elements.title.value = b ? b.title : '';
      form.elements.total.value = b ? b.total : '';
      form.elements.page.value = b ? b.read : '';
      form.elements.target.value = s.targets.book;
    }
    form.elements[0].focus();
  },

  saveForm(kind, form) {
    const s = this.read();
    const key = formatDateKey(STATE.activeDate);
    const int = (v, min, max) => Math.max(min, Math.min(max, Math.round(Number(v) || 0)));
    if (kind === 'quran') {
      // "I'm on page p now": the start point is set so that today's pages end exactly there
      const page = int(form.elements.page.value, 0, this.MUSHAF);
      const prior = s.quranStart ? this.khatm(s, key).done : 0;
      s.quranStart = { date: key, page: prior * this.MUSHAF + page + 1 - (Number((STATE.db[key] || {}).quran_pages) || 0) };
      s.targets.quran = int(form.elements.target.value, 1, 604);
      s.targets.hifz = int(form.elements.hifz.value, 1, 50);
    } else {
      const title = form.elements.title.value.trim().slice(0, 120);
      const total = int(form.elements.total.value, 1, 20000);
      if (!title) { form.elements.title.focus(); return; }
      const page = int(form.elements.page.value, 0, total);
      s.book = { title, total, date: key, offset: page - (Number((STATE.db[key] || {}).book_pages) || 0) };
      s.targets.book = int(form.elements.target.value, 1, 999);
    }
    this.write(s);
    form.hidden = true;
    if (kind === 'book') this.finishBook(this.read(), key);
    this.render();
  },

  setup() {
    // A tap on these routines opens the sheet; the check box itself still ticks it by hand
    Object.entries(this.KINDS).forEach(([routine, kind]) => {
      const row = document.querySelector(`#today-tab .task-checkbox[data-key="${routine}"]`)?.closest('.habit-row');
      if (!row) return;
      row.classList.add('has-sheet');
      row.addEventListener('click', e => {
        if (e.target.closest('input, .check')) return;
        e.preventDefault();
        this.open(kind);
      });
    });
    const modal = document.getElementById('read-modal');
    modal.querySelector('[data-read-close]').addEventListener('click', () => this.close());
    modal.addEventListener('click', e => { if (e.target === modal) this.close(); });
    modal.addEventListener('keydown', e => { if (e.key === 'Escape') this.close(); });
    ['quran', 'hifz', 'book'].forEach(kind => {
      const input = document.getElementById(`read-${kind}-n`);
      if (!input) return;
      input.addEventListener('change', () => this.set(kind, input.value));
      document.querySelectorAll(`[data-read-step="${kind}"]`).forEach(btn => btn.addEventListener('click', () => {
        this.set(kind, (Number(input.value) || 0) + Number(btn.dataset.step));
      }));
    });
    ['quran', 'book'].forEach(kind => {
      document.querySelectorAll(`[data-read-edit="${kind}"]`).forEach(btn => btn.addEventListener('click', () => this.openForm(kind)));
      const form = document.getElementById(`read-${kind}-form`);
      form.addEventListener('submit', e => { e.preventDefault(); this.saveForm(kind, form); });
      form.querySelector('[data-read-cancel]').addEventListener('click', () => { form.hidden = true; this.render(); });
    });
  }
};

const TakbirGoal = {
  TARGET: 40,
  full(day) { return PRAYER_SLOTS.every(p => jamaatLevel(day, p.key) === 2); },
  run(endDate) {
    let n = 0;
    const d = new Date(endDate);
    while (STATE.db[formatDateKey(d)] && this.full(STATE.db[formatDateKey(d)])) { n++; d.setDate(d.getDate() - 1); }
    return n;
  },
  best() {
    let best = 0;
    let cur = 0;
    let prev = null;
    Object.keys(STATE.db).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort().forEach(k => {
      if (!this.full(STATE.db[k])) { cur = 0; prev = null; return; }
      const [y, m, d] = k.split('-').map(Number);
      const t = Date.UTC(y, m - 1, d);
      cur = prev !== null && t - prev === 86400000 ? cur + 1 : 1;
      prev = t;
      if (cur > best) best = cur;
    });
    return best;
  },
  render() {
    const box = document.getElementById('ov-goal');
    if (!box) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const today = new Date(STATE.todayDate);
    const todayData = STATE.db[formatDateKey(today)] || {};
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const doneToday = this.full(todayData);
    const days = doneToday ? this.run(today) : this.run(yesterday);
    const best = Math.max(this.best(), days);
    document.getElementById('goal-days').textContent = days;
    document.getElementById('goal-of').textContent = dict.goal_of.replace('{t}', this.TARGET);
    document.getElementById('goal-fill').style.width = `${Math.min(100, (days / this.TARGET) * 100)}%`;
    document.getElementById('goal-best').textContent = best ? dict.goal_best.replace('{n}', best) : '';
    box.classList.toggle('is-reached', days >= this.TARGET);
    const row = document.getElementById('goal-today');
    row.replaceChildren(...PRAYER_SLOTS.map(p => {
      const lv = jamaatLevel(todayData, p.key);
      const el = document.createElement('span');
      el.className = `goal-pr goal-pr--${lv}`;
      el.textContent = dict[p.name];
      el.title = `${dict[p.name]} · ${lv === 2 ? dict.fard_state_tekbir : lv === 1 ? dict.fard_state_jamaat : dict.fard_state_none}`;
      return el;
    }));
    const tekbirs = PRAYER_SLOTS.filter(p => jamaatLevel(todayData, p.key) === 2).length;
    document.getElementById('goal-note').textContent = days >= this.TARGET ? dict.goal_reached
      : doneToday ? dict.goal_today_done : dict.goal_today.replace('{n}', tekbirs);
    this.renderCalendar(today, dict);
  },

  // The last 40 days, one square each (darker = more prayers with the takbir), and the prayer missed most
  renderCalendar(today, dict) {
    const cal = document.getElementById('goal-cal');
    const weak = document.getElementById('goal-weak');
    if (!cal || !weak) return;
    const misses = PRAYER_SLOTS.map(() => 0);
    let tracked = 0;
    for (let i = this.TARGET; i >= 1; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const day = STATE.db[formatDateKey(d)];
      // today is still open, and a day with no fard marked is unknown, not missed
      if (day && PRAYER_SLOTS.some(p => jamaatLevel(day, p.key) > 0)) { tracked++; PRAYER_SLOTS.forEach((p, k) => { if (jamaatLevel(day, p.key) !== 2) misses[k]++; }); }
    }
    const days = Number(document.getElementById('goal-days').textContent) || 0;
    const doneToday = this.full(STATE.db[formatDateKey(today)] || {});
    cal.replaceChildren(...Array.from({ length: this.TARGET }, (_, i) => {
      const el = document.createElement('span');
      el.className = 'goal-cell' + (i < days ? ' is-done' : '') + (i === days - (doneToday ? 1 : 0) ? ' is-today' : '');
      el.title = String(i + 1);
      return el;
    }));
    cal.setAttribute('aria-label', dict.goal_cal_label);
    const worst = misses.indexOf(Math.max(...misses));
    weak.textContent = tracked && misses[worst] > 0
      ? dict.goal_weak.replace('{p}', dict[PRAYER_SLOTS[worst].name]).replace('{n}', misses[worst]).replace('{d}', tracked)
      : '';
  }
};

const StreakEngine = {
  calculateDailyPercentage(dayData) {
    const keys = trackedKeys(dayData);
    const checkedCount = keys.filter(key => dayData[key] === true).length;
    return Math.round((checkedCount / keys.length) * 100);
  },

  isPerfectDay(dayData) {
    return this.calculateDailyPercentage(dayData) === 100;
  },

  computeStreaks() {
    StorageManager.loadDatabase();
    
    const today = new Date(STATE.todayDate.getFullYear(), STATE.todayDate.getMonth(), STATE.todayDate.getDate());
    const startCycle = getEarliestActiveDate() || today;
    
    let tempDate = new Date(startCycle);
    const dayScores = {};
    
    while (tempDate <= today) {
      const key = formatDateKey(tempDate);
      const dayData = STATE.db[key];
      dayScores[key] = dayData ? this.isPerfectDay(dayData) : false;
      tempDate.setDate(tempDate.getDate() + 1);
    }

    // 1. Calculate All-time Personal Best
    let maxStreak = 0;
    let currentRun = 0;
    
    tempDate = new Date(startCycle);
    while (tempDate <= today) {
      const key = formatDateKey(tempDate);
      if (dayScores[key] === true) {
        currentRun++;
        if (currentRun > maxStreak) {
          maxStreak = currentRun;
        }
      } else {
        currentRun = 0;
      }
      tempDate.setDate(tempDate.getDate() + 1);
    }
    
    const savedBest = StorageManager.getPersonalBest();
    if (maxStreak > savedBest) {
      StorageManager.savePersonalBest(maxStreak);
    } else {
      maxStreak = savedBest;
    }

    // 2. Calculate Current Streak
    let currentStreak = 0;
    let checkDate = new Date(today);
    const todayKey = formatDateKey(today);
    
    if (dayScores[todayKey] === true) {
      currentStreak = 0;
      while (checkDate >= startCycle) {
        const key = formatDateKey(checkDate);
        if (dayScores[key] === true) {
          currentStreak++;
        } else {
          break;
        }
        checkDate.setDate(checkDate.getDate() - 1);
      }
    } else {
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayKey = formatDateKey(yesterday);
      
      if (dayScores[yesterdayKey] === true) {
        currentStreak = 0;
        checkDate = yesterday;
        while (checkDate >= startCycle) {
          const key = formatDateKey(checkDate);
          if (dayScores[key] === true) {
            currentStreak++;
          } else {
            break;
          }
          checkDate.setDate(checkDate.getDate() - 1);
        }
      } else {
        currentStreak = 0;
      }
    }

    return {
      current: currentStreak,
      best: maxStreak
    };
  }
};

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
      prefs: { ...Reminders.toRecords(), ...Reading.toRecords() }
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
    if (Object.keys(values.prefs).length) { Reminders.fromRecords(values.prefs); Reading.fromRecords(values.prefs); }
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

// ================= WEB AUDIO API SYNTHESIS =================
const AudioFeedback = {
  ctx: null,
  
  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(e => console.warn("Failed to resume AudioContext:", e));
    }
  },

  playClick(isCheck = true) {
    try {
      this.init();
      if (!this.ctx) return;

      const play = () => {
        const now = this.ctx.currentTime;
        const baseFreq = isCheck ? 1700 : 1300; // 1700Hz for checks, 1300Hz for unchecks
        const stepFreq = isCheck ? 2100 : 1600;

        // Spark Note 1
        const osc1 = this.ctx.createOscillator();
        const gain1 = this.ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(baseFreq, now);
        gain1.gain.setValueAtTime(0.04, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.015);
        osc1.connect(gain1);
        gain1.connect(this.ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.02);

        // Spark Note 2 (spaced by 15ms for a crisp physical double-switch tick)
        const osc2 = this.ctx.createOscillator();
        const gain2 = this.ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(stepFreq, now + 0.015);
        gain2.gain.setValueAtTime(0.03, now + 0.015);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        osc2.connect(gain2);
        gain2.connect(this.ctx.destination);
        osc2.start(now + 0.015);
        osc2.stop(now + 0.035);
      };

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().then(play);
      } else {
        play();
      }
    } catch (e) {
      console.warn("Audio synthesis failed:", e);
    }
  },

  playSuccess() {
    try {
      this.init();
      if (!this.ctx) return;

      // Uplifting arpeggio glissando chime
      const now = this.ctx.currentTime;
      const chords = [523.25, 659.25, 783.99, 1046.50, 1318.51]; // C5, E5, G5, C6, E6
      
      chords.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.07);
        
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2000, now + idx * 0.07);
        
        gain.gain.setValueAtTime(0, now + idx * 0.07);
        // Louder chords: volume increased to 0.22
        gain.gain.linearRampToValueAtTime(0.22, now + idx * 0.07 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.35);
        
        osc.start(now + idx * 0.07);
        osc.stop(now + idx * 0.07 + 0.4);
      });
    } catch (e) {
      console.warn("Audio synthesis failed:", e);
    }
  }
};



// ================= UI CONTROLLER =================
const UIController = {
  dom: {
    authPortal: document.getElementById('auth-portal'),
    authForm: document.getElementById('auth-form'),
    passcode: document.getElementById('passcode'),
    togglePassword: document.getElementById('toggle-password'),
    authError: document.getElementById('auth-error'),
    appContainer: document.getElementById('app-container'),
    
    prevDayBtn: document.getElementById('prev-day-btn'),
    nextDayBtn: document.getElementById('next-day-btn'),
    todayBtn: document.getElementById('today-btn'),
    gregorianDate: document.getElementById('gregorian-date-display'),
    hijriDate: document.getElementById('hijri-date-display'),
    
    progressCircle: document.getElementById('progress-circle'),
    progressPercent: document.getElementById('progress-percent-text'),
    
    tabBtns: document.querySelectorAll('.tab-btn'),
    tabPanes: document.querySelectorAll('.tab-pane'),
    
    taskCheckboxes: document.querySelectorAll('.task-checkbox'),
    
    notionTableBody: document.getElementById('notion-table-body'),
    
    // Performance Analytics DOM nodes
    kpiAvgScore: document.getElementById('kpi-avg-score'),
    kpiPerfectDays: document.getElementById('kpi-perfect-days'),
    kpiTopHabit: document.getElementById('kpi-top-habit'),
    kpiFocusHabit: document.getElementById('kpi-focus-habit'),
    trendChartContainer: document.getElementById('trend-chart-container'),
    analyticsHabitList: document.getElementById('analytics-habit-list'),


    // Journal DOM elements
    journalForm: document.getElementById('journal-form'),
    journalDateInput: document.getElementById('journal-date-input'),
    journalContentInput: document.getElementById('journal-content-input'),
    journalTagsInput: document.getElementById('journal-tags-input'),
    journalHistoryList: document.getElementById('journal-history-list'),
    journalDeleteBtn: document.getElementById('journal-delete-btn'),
    journalNewBtn: document.getElementById('journal-new-btn'),
    journalActiveDateDisplay: document.getElementById('journal-active-date-display'),

    // Finance DOM elements
    financeForm: document.getElementById('finance-transaction-form'),
    finAmountInput: document.getElementById('fin-amount-input'),
    finCategorySelect: document.getElementById('fin-modal-category-grid'),
    finAccountSelect: document.getElementById('fin-account-select'),
    finTargetAccountSelect: document.getElementById('fin-target-account-select'),
    finTransactionsList: document.getElementById('fin-daily-grouped-list'),
    finCategoryBreakdown: document.getElementById('fin-summary-category-list'),
    finTotalBalance: document.getElementById('fin-accounts-total-balance'),
    finMonthlyIncome: document.getElementById('fin-daily-summary-income'),
    finMonthlyExpense: document.getElementById('fin-daily-summary-expense'),

    // Calendar DOM elements
    calendarEventForm: document.getElementById('calendar-event-form'),
    eventTitle: document.getElementById('event-title'),
    eventStartTime: document.getElementById('event-start-time'),
    eventEndTime: document.getElementById('event-end-time'),
    eventDesc: document.getElementById('event-desc'),
    calendarTimelineEvents: document.getElementById('calendar-timeline-events')
  },



  triggerProgressCelebration() {
    const card = document.getElementById('day-card');
    if (!card) return;
    card.classList.add('perfect-pulse');
    setTimeout(() => card.classList.remove('perfect-pulse'), 2600);
  },

  setupLanguage() {
    // First launch follows the phone's language
    const deviceLang = () => {
      const found = (navigator.languages || [navigator.language || 'en']).map(l => String(l).slice(0, 2).toLowerCase()).find(l => ['tr', 'ar', 'en'].includes(l));
      return found || 'en';
    };
    const cachedLang = localStorage.getItem('hrt_lang') || deviceLang();
    STATE.language = cachedLang;
    const langSelect = document.getElementById('language-select');
    if (langSelect) {
      langSelect.value = cachedLang;
      langSelect.addEventListener('change', () => {
        this.setLanguage(langSelect.value);
      });
    }
    this.setLanguage(cachedLang);
  },

  setLanguage(lang) {
    STATE.language = lang;
    localStorage.setItem('hrt_lang', lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = (lang === 'ar') ? 'rtl' : 'ltr';
    const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
    document.title = dict.brand_name;

    const apply = (attr, fn) => {
      document.querySelectorAll(`[${attr}]`).forEach(el => {
        const value = dict[el.getAttribute(attr)];
        if (value) fn(el, value);
      });
    };
    apply('data-i18n', (el, v) => { el.textContent = v; });
    apply('data-i18n-placeholder', (el, v) => el.setAttribute('placeholder', v));
    apply('data-i18n-aria', (el, v) => el.setAttribute('aria-label', v));
    apply('data-i18n-title', (el, v) => el.setAttribute('title', v));
    this.refreshGoogleButton();
    Reading.render();

    if (STATE.authenticated) {
      this.setupMonthSelector();
      this.updateStreakDisplay();
      this.loadDateData();
      this.renderNotionGrid();
      this.renderAnalytics();
      this.renderHeatmap();
      this.renderJournal();
      this.renderFinance();
      if (document.getElementById('modules-tab').classList.contains('active-pane')) this.renderModule();
      this.renderCalendar();
    }
  },

  init() {
    this.setupTheme();
    this.setupLanguage();

    // Sync: baseline for change tracking, re-render when another device's changes arrive,
    // and pull again whenever the app comes back into view.
    SyncEngine.migrateLegacyKeys();
    SyncEngine.primeSnapshot();
    SyncEngine.onApplied = () => this.refreshAfterSync();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') SyncEngine.syncOnReturn();
    });
    window.addEventListener('focus', () => SyncEngine.syncOnReturn());

    this.setupAuthentication();
    this.setupNavigation();
    this.setupDateNavigator();
    this.setupChecklist();
    Reading.setup();
    this.setupMonthSelector();
    this.setupPasscodeSettings();
    this.setupBackupSettings();
    this.setupGoogleSettings();
    this.setupSyncSettings();
    this.setupJournalTab();
    this.setupFinanceTab();
    this.setupCalendarTab();
    this.setupProgressTabs();
    this.setupModules();
    Reminders.start();

    // Unlock Web Audio API on first user gesture (required on iOS / WebKit)
    const unlockAudio = () => {
      AudioFeedback.init();
      document.removeEventListener('click', unlockAudio);
      document.removeEventListener('touchstart', unlockAudio);
    };
    document.addEventListener('click', unlockAudio);
    document.addEventListener('touchstart', unlockAudio);

    setInterval(() => {
      const now = new Date();
      if (formatDateKey(now) !== formatDateKey(STATE.todayDate)) {
        const wasViewingToday = formatDateKey(STATE.activeDate) === formatDateKey(STATE.todayDate);
        const wasViewingThisMonth = STATE.selectedMonth === formatDateKey(STATE.todayDate).slice(0, 7);
        STATE.todayDate = now;
        if (wasViewingToday) STATE.activeDate = new Date(now);
        if (wasViewingThisMonth) STATE.selectedMonth = formatDateKey(now).slice(0, 7);
        this.setupMonthSelector();
        this.loadDateData();
        this.updateStreakDisplay();
        this.renderNotionGrid();
        this.renderAnalytics();
        this.renderHeatmap();
      }
    }, 60000);
  },

  setupTheme() {
    const select = document.getElementById('theme-select');
    const apply = (theme) => {
      document.documentElement.dataset.theme = theme;
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.content = theme === 'night' ? '#071015' : '#0d2830';
    };
    const saved = localStorage.getItem('hrt_theme') === 'night' ? 'night' : 'light';
    apply(saved);
    if (!select) return;
    select.value = saved;
    select.addEventListener('change', () => {
      localStorage.setItem('hrt_theme', select.value);
      apply(select.value);
      SyncEngine.markChanged();
    });
  },

  async setupAuthentication() {
    sessionStorage.removeItem('hrt_session_hash'); // legacy session marker
    const confirmField = document.getElementById('passcode-setup-field');
    const confirmInput = document.getElementById('passcode-setup-confirm');
    const label = document.querySelector('label[for="passcode"]');
    const submit = this.dom.authForm.querySelector('button[type="submit"]');
    const hint = document.getElementById('auth-setup-hint');
    const dict = () => TRANSLATIONS[STATE.language] || TRANSLATIONS.en;

    // No stored passcode on this device: the lock screen becomes "create a passcode".
    const renderMode = () => {
      const setup = !PasscodeManager.hasPasscode();
      confirmField.hidden = !setup;
      confirmInput.required = setup;
      hint.hidden = !setup;
      label.setAttribute('data-i18n', setup ? 'auth_setup_label' : 'auth_label');
      submit.setAttribute('data-i18n', setup ? 'auth_setup_btn' : 'auth_unlock');
      label.textContent = dict()[label.getAttribute('data-i18n')];
      submit.textContent = dict()[submit.getAttribute('data-i18n')];
      this.dom.passcode.setAttribute('autocomplete', setup ? 'new-password' : 'current-password');
    };

    const unlock = () => {
      STATE.authenticated = true;
      this.dom.authError.textContent = "";
      this.dom.authPortal.classList.add('hidden');
      this.dom.appContainer.classList.remove('hidden');
      this.loadDashboard();
    };

    // The passcode is optional. Without one the app opens directly; on a device's very first launch
    // it greets with "Sign in with Google" so the data comes down at once.
    const welcome = document.getElementById('auth-welcome');
    const firstLaunch = !PasscodeManager.hasPasscode() && !localStorage.getItem('hrt_welcomed') && !SyncEngine.isEnabled();
    const enter = () => {
      localStorage.setItem('hrt_welcomed', '1');
      sessionStorage.setItem('hrt_session', 'unlocked');
      welcome.hidden = true;
      this.dom.authForm.hidden = false;
      unlock();
      this.refreshLockUI();
    };
    document.getElementById('welcome-google').addEventListener('click', async () => {
      enter();
      try {
        await this.connectGoogleCalendar();
      } catch (err) {
        SyncEngine.setState('error', err.message);
        this.showTab('settings-tab');
      }
    });
    document.getElementById('welcome-skip').addEventListener('click', enter);

    renderMode();
    this.refreshLockUI();
    if (sessionStorage.getItem('hrt_session') === 'unlocked' || (!PasscodeManager.hasPasscode() && !firstLaunch)) {
      unlock();
    } else {
      this.dom.authPortal.classList.remove('hidden');
      this.dom.appContainer.classList.add('hidden');
      welcome.hidden = !firstLaunch;
      this.dom.authForm.hidden = firstLaunch;
    }

    this.dom.togglePassword.addEventListener('click', () => {
      const show = this.dom.passcode.getAttribute('type') === 'password';
      this.dom.passcode.setAttribute('type', show ? 'text' : 'password');
      this.dom.togglePassword.setAttribute('aria-pressed', String(show));
    });

    this.dom.authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const entered = this.dom.passcode.value;
      let ok = false;
      if (!PasscodeManager.hasPasscode()) {
        if (entered.length < 4) {
          this.dom.authError.textContent = dict().passcode_too_short;
          return;
        }
        if (entered !== confirmInput.value) {
          this.dom.authError.textContent = dict().passcode_mismatch;
          return;
        }
        await PasscodeManager.set(entered);
        ok = true;
      } else {
        ok = await PasscodeManager.verify(entered);
      }
      this.dom.passcode.value = "";
      confirmInput.value = "";
      if (ok) {
        sessionStorage.setItem('hrt_session', 'unlocked');
        renderMode();
        unlock();
      } else {
        this.dom.authError.textContent = dict().auth_error;
        this.dom.passcode.focus();
      }
    });

    document.querySelectorAll('.logout-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        STATE.authenticated = false;
        sessionStorage.removeItem('hrt_session');
        renderMode();
        this.dom.appContainer.classList.add('hidden');
        this.dom.authPortal.classList.remove('hidden');
        this.dom.passcode.focus();
      });
    });
  },

  loadDashboard() {
    StorageManager.loadDatabase();
    StorageManager.loadJournal();
    StorageManager.loadFinance();
    StorageManager.loadCalendar();
    this.setupMonthSelector();
    this.updateStreakDisplay();
    this.loadDateData();
    this.renderNotionGrid();
    this.renderAnalytics();
    this.renderHeatmap();
    SyncEngine.sync();
    SyncEngine.armBridgePublish();
    MarketRates.start();
  },

  // Re-read storage after a sync brought in changes from another device.
  refreshAfterSync() {
    StorageManager.loadDatabase();
    StorageManager.loadJournal();
    StorageManager.loadFinance();
    StorageManager.loadCalendar();
    this.setupMonthSelector();
    this.updateStreakDisplay();
    this.loadDateData();
    this.renderNotionGrid();
    this.renderAnalytics();
    this.renderHeatmap();
    this.renderFinance();
    this.renderCalendar();
    // Do not overwrite a journal entry that is being typed.
    const active = document.activeElement;
    if (!(active && active.closest && active.closest('#journal-form'))) this.renderJournal();
  },

  updateStreakDisplay() {
    const streaks = StreakEngine.computeStreaks();
    
    // Update mobile headers
    const currentStreakEl = document.getElementById('current-streak');
    const bestStreakEl = document.getElementById('best-streak');
    if (currentStreakEl) currentStreakEl.textContent = streaks.current;
    if (bestStreakEl) bestStreakEl.textContent = streaks.best;

    // Update PC Sidebars
    const sideCurrent = document.getElementById('sidebar-current-streak');
    const sideBest = document.getElementById('sidebar-best-streak');
    if (sideCurrent) sideCurrent.textContent = streaks.current;
    if (sideBest) sideBest.textContent = streaks.best;
  },

  showTab(targetTab) {
    document.querySelectorAll('.tab-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-tab') === targetTab);
    });
    this.dom.tabPanes.forEach(pane => pane.classList.toggle('active-pane', pane.id === targetTab));
    window.scrollTo(0, 0);

    if (targetTab === 'overview-tab') setTimeout(() => { MarketRates.render(); MarketRates.refreshIfDue(); });
    if (targetTab === 'overview-tab' || targetTab === 'today-tab') {
      this.renderToday();
    } else if (targetTab === 'modules-tab') {
      this.renderModule();
    } else if (targetTab === 'progress-tab') {
      this.renderNotionGrid();
      this.renderAnalytics();
      this.renderHeatmap();
      // Show the most recent weeks first (scroll offsets are negative in RTL).
      const scroller = document.querySelector('.heatmap-scroll');
      if (scroller) scroller.scrollLeft = document.documentElement.dir === 'rtl' ? -scroller.scrollWidth : scroller.scrollWidth;
    } else if (targetTab === 'journal-tab') {
      this.renderJournal();
    } else if (targetTab === 'finance-tab') {
      this.renderFinance();
    } else if (targetTab === 'calendar-tab') {
      this.renderCalendar();
      const token = this.getGoogleAccessTokenSync();
      if (token && !this._isSyncingCalendar) {
        this._isSyncingCalendar = true;
        this.syncGoogleCalendar(token).finally(() => { this._isSyncingCalendar = false; });
      }
    } else if (targetTab === 'settings-tab') {
      Reminders.renderSettings();
      this.renderSyncStatus();
    }
    this.syncAtlasLayout();
  },

  setupNavigation() {
    this.dom.tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        // The Modules tab always starts at its launcher
        if (btn.getAttribute('data-tab') === 'modules-tab') this.activeModule = null;
        this.showTab(btn.getAttribute('data-tab'));
      });
    });
    document.querySelectorAll('.tab-trigger-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.module) this.activeModule = btn.dataset.module;
        this.showTab(btn.getAttribute('data-target-tab'));
      });
    });
  },

  // --- Date Navigator ---
  setupDateNavigator() {
    this.dom.prevDayBtn.addEventListener('click', () => {
      STATE.activeDate.setDate(STATE.activeDate.getDate() - 1);
      this.loadDateData();
    });

    this.dom.nextDayBtn.addEventListener('click', () => {
      STATE.activeDate.setDate(STATE.activeDate.getDate() + 1);
      this.loadDateData();
    });

    this.dom.todayBtn.addEventListener('click', () => {
      STATE.activeDate = new Date(STATE.todayDate);
      this.loadDateData();
    });
  },

  loadDateData() {
    const key = formatDateKey(STATE.activeDate);

    this.dom.gregorianDate.textContent = CalendarEngine.getGregorianString(STATE.activeDate);
    this.dom.hijriDate.textContent = CalendarEngine.getHijriString(STATE.activeDate);
    this.dom.todayBtn.hidden = key === formatDateKey(STATE.todayDate);

    const dayData = StorageManager.getDayState(key);
    this.dom.taskCheckboxes.forEach(cb => {
      const dbKey = cb.getAttribute('data-key');
      cb.checked = !!dayData[dbKey];
      if (dbKey.endsWith('_fard')) this.paintFardChip(cb, jamaatLevel(dayData, dbKey));
    });

    this.updateProgressRing(dayData);
    this.renderToday();
    this.highlightActiveGridRow(key);
    this.highlightActiveHeatmapCell(key);
  },

  updateProgressRing(dayData) {
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const percentage = StreakEngine.calculateDailyPercentage(dayData);
    const keys = trackedKeys(dayData);
    const done = keys.filter(k => dayData[k] === true).length;

    this.dom.progressPercent.textContent = `${percentage}%`;
    const circle = this.dom.progressCircle;
    const circ = 2 * Math.PI * Number(circle.getAttribute('r'));
    circle.style.strokeDasharray = `${circ} ${circ}`;
    circle.style.strokeDashoffset = circ - (percentage / 100) * circ;
    circle.classList.toggle('is-perfect', percentage === 100);

    let message = dict.inspire_welcome;
    if (percentage === 100) message = dict.inspire_perfect;
    else if (percentage >= 70) message = dict.inspire_almost;
    else if (percentage >= 40) message = dict.inspire_solid;
    else if (percentage > 0) message = dict.inspire_small;
    const countText = dict.day_count.replace('{done}', done).replace('{total}', keys.length);
    document.getElementById('daily-status-inspirational').textContent = message;
    document.getElementById('day-count-text').textContent = countText;

    // The overview page shows the same progress
    if (document.getElementById('ov-percent')) {
      document.getElementById('ov-percent').textContent = `${percentage}%`;
      document.getElementById('ov-count').textContent = `${dict.ov_today_routine} · ${done}/${keys.length}`;
    }
    TakbirGoal.render();

    this.updateSectionCounts(dayData);
    Reading.render();
    this.renderRemaining(dayData);
    Rewards.render();
    this.renderWeek();
  },

  // Monday-to-Sunday strip for the week of the selected day; tapping a day opens it.
  renderWeek() {
    const strip = document.getElementById('week-strip');
    if (!strip) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const monday = new Date(STATE.activeDate.getFullYear(), STATE.activeDate.getMonth(), STATE.activeDate.getDate());
    monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
    const todayKey = formatDateKey(STATE.todayDate);
    const activeKey = formatDateKey(STATE.activeDate);

    strip.innerHTML = '';
    const scores = [];
    for (let i = 0; i < 7; i++) {
      const day = new Date(monday);
      day.setDate(monday.getDate() + i);
      const key = formatDateKey(day);
      const pct = STATE.db[key] ? StreakEngine.calculateDailyPercentage(STATE.db[key]) : 0;
      if (key <= todayKey) scores.push(pct);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'week-day' + (key === activeKey ? ' is-active' : '') + (key === todayKey ? ' is-today' : '') + (key > todayKey ? ' is-future' : '');
      btn.setAttribute('aria-label', `${day.toLocaleDateString(appLocale(), { weekday: 'long', day: 'numeric', month: 'long' })}: ${pct}%`);
      btn.innerHTML = `<span>${day.toLocaleDateString(appLocale(), { weekday: 'narrow' })}</span><span class="week-bar${pct === 100 ? ' is-perfect' : ''}"><i style="height:${pct}%"></i></span><b>${day.getDate()}</b>`;
      btn.addEventListener('click', () => {
        STATE.activeDate = day;
        this.loadDateData();
      });
      strip.appendChild(btn);
    }
    const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    document.getElementById('week-avg').textContent = dict.week_avg.replace('{n}', avg);
  },

  // Current month at a glance on the overview (same figures as Progress, up to today).
  renderMonthSummary() {
    const avgEl = document.getElementById('ov-month-avg');
    if (!avgEl) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const todayKey = formatDateKey(STATE.todayDate);
    const days = CalendarEngine.getDaysInMonth(STATE.todayDate.getFullYear(), STATE.todayDate.getMonth())
      .filter(d => formatDateKey(d) <= todayKey);
    const counts = {};
    const tracked = {};
    ROUTINE_KEYS.forEach(k => { counts[k] = 0; tracked[k] = 0; });
    let total = 0, perfect = 0;
    days.forEach(d => {
      const data = STATE.db[formatDateKey(d)] || {};
      const pct = StreakEngine.calculateDailyPercentage(data);
      total += pct;
      if (pct === 100) perfect++;
      trackedKeys(data).forEach(k => {
        tracked[k]++;
        if (data[k] === true) counts[k]++;
      });
    });
    const n = days.length || 1;
    const ranked = ROUTINE_KEYS.filter(k => tracked[k] > 0 && !RETIRED_KEYS[k])
      .map(k => ({ k, pct: Math.round((counts[k] / tracked[k]) * 100) })).sort((a, b) => b.pct - a.pct);
    const name = k => dict[`habit_${k}_title`] || HABIT_DISPLAY_NAMES[k];
    avgEl.textContent = `${Math.round(total / n)}%`;
    document.getElementById('ov-month-perfect').textContent = `${perfect} / ${days.length}`;
    const any = ranked[0].pct > 0;
    document.getElementById('ov-month-top').textContent = any ? `${name(ranked[0].k)} (${ranked[0].pct}%)` : dict.kpi_top_none;
    const low = ranked[ranked.length - 1];
    document.getElementById('ov-month-focus').textContent = any ? `${name(low.k)} (${low.pct}%)` : dict.kpi_focus_none;
  },

  // Most recent Mind Log entry up to the selected day.
  renderLastJournal() {
    const box = document.getElementById('ov-journal');
    if (!box) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const activeKey = formatDateKey(STATE.activeDate);
    const key = Object.keys(STATE.journal).filter(k => k <= activeKey).sort().pop();
    if (!key) {
      box.innerHTML = `<p class="empty-state">${dict.journal_empty}</p>`;
      return;
    }
    const entry = STATE.journal[key];
    const date = parseDateKey(key).toLocaleDateString(appLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
    box.innerHTML = `<div class="last-journal-head"><span>${escapeHTML(date)}</span><span aria-hidden="true">${escapeHTML(entry.mood || '')}</span></div><p>${escapeHTML(entry.content || '')}</p>`;
  },

  // Events of the selected day, shown on Today.
  renderTodayAgenda() {
    const list = document.getElementById('today-agenda-list');
    if (!list) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const key = formatDateKey(STATE.activeDate);
    const events = STATE.calendar.filter(e => e.date === key).sort((a, b) => a.startTime.localeCompare(b.startTime));
    list.innerHTML = events.length
      ? events.slice(0, 6).map(e => `<li><span class="agenda-time">${escapeHTML(e.startTime)}</span><span class="agenda-title">${escapeHTML(e.title)}</span></li>`).join('')
      : `<li class="agenda-empty">${dict.calendar_empty}</li>`;
  },

  // Section counters ("3 / 14") and per-prayer status ("done" / "1 left").
  // "Still to do": what is not marked yet, grouped like the page. A prayer shows its missing rakats on one
  // line; every tap goes through the item's own checkbox, so the fard levels and meals behave as on the page.
  renderRemaining(dayData) {
    const list = document.getElementById('remaining-list');
    if (!list) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const tracked = trackedKeys(dayData);
    const open = cb => tracked.includes(cb.dataset.key) && dayData[cb.dataset.key] !== true
      && !(cb.closest('[data-feature]') && !FEATURES[cb.closest('[data-feature]').dataset.feature]);
    const button = (cls, cb, html) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.innerHTML = html; // markup cloned from the page's own labels, never user input
      b.setAttribute('aria-label', cb.getAttribute('aria-label') || b.textContent.trim());
      b.addEventListener('click', () => cb.click());
      return b;
    };
    let total = 0;
    const groups = [...document.querySelectorAll('#today-tab .today-section:not(.today-section--summary)')].map(sec => {
      const items = [];
      sec.querySelectorAll('.prayer-row').forEach(row => {
        const cbs = [...row.querySelectorAll('.task-checkbox')].filter(open);
        if (!cbs.length) return;
        const wrap = document.createElement('div');
        wrap.className = 'rem-prayer';
        const name = document.createElement('span');
        name.className = 'rem-prayer-name';
        name.textContent = row.querySelector('.prayer-name strong').textContent;
        wrap.append(name, ...cbs.map(cb => {
          const chip = cb.closest('.chip');
          const kind = ['fard', 'sunnah', 'tasbih'].find(k => chip.classList.contains('chip--' + k)) || 'sunnah';
          return button('rem-chip rem-chip--' + kind, cb, chip.querySelector('span').innerHTML);
        }));
        items.push(wrap);
        total += cbs.length;
      });
      sec.querySelectorAll('.habit-row .task-checkbox, .meal .task-checkbox').forEach(cb => {
        if (!open(cb)) return;
        const own = cb.closest('label');
        const icon = own.querySelector('.habit-icon, .meal-dot');
        const name = (own.querySelector('.habit-text strong') || own.querySelector('.meal-name')).textContent;
        const item = button('rem-item', cb, `<span class="rem-icon" aria-hidden="true">${icon ? icon.innerHTML : ''}</span><span>${escapeHTML(name)}</span>`);
        const kind = Reading.KINDS[cb.dataset.key];
        if (kind) item.addEventListener('click', e => { e.stopImmediatePropagation(); Reading.open(kind); }, { capture: true });
        items.push(item);
        total++;
      });
      if (!items.length) return null;
      const g = document.createElement('div');
      g.className = 'rem-group';
      const label = document.createElement('span');
      label.className = 'rem-label';
      label.textContent = sec.querySelector('.section-head h2').textContent;
      const box = document.createElement('div');
      box.className = 'rem-items';
      box.append(...items);
      g.append(label, box);
      return g;
    }).filter(Boolean);
    list.replaceChildren(...groups);
    document.getElementById('remaining-count').textContent = total ? String(total) : '';
    if (!total) {
      const done = document.createElement('p');
      done.className = 'remaining-done';
      done.textContent = dict.remaining_done;
      list.appendChild(done);
    }
  },

  updateSectionCounts(dayData) {
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    document.querySelectorAll('[data-count-keys]').forEach(el => {
      const tracked = trackedKeys(dayData);
      const keys = el.getAttribute('data-count-keys').split(',').filter(k => tracked.includes(k));
      const done = keys.filter(k => dayData[k] === true).length;
      if (el.classList.contains('prayer-status')) {
        const left = keys.length - done;
        el.classList.toggle('is-done', left === 0);
        if (left === 0) el.textContent = dict.status_done;
        else if (done === 0) el.textContent = '';
        else el.textContent = dict.status_left.replace('{n}', left);
      } else {
        el.textContent = `${done} / ${keys.length}`;
      }
    });
  },

  // --- Checklist ---
  setupChecklist() {
    this.dom.taskCheckboxes.forEach(cb => {
      cb.addEventListener('change', (e) => {
        const key = formatDateKey(STATE.activeDate);
        const dayData = StorageManager.getDayState(key);
        const dbKey = cb.getAttribute('data-key');
        
        let turnedOn = cb.checked;
        if (dbKey.endsWith('_fard')) {
          const next = (jamaatLevel(dayData, dbKey) + 1) % 3;
          turnedOn = next === 1;
          dayData[dbKey] = next > 0;
          if (next === 2) dayData[`${dbKey}_tekbir`] = true;
          else delete dayData[`${dbKey}_tekbir`];
          cb.checked = next > 0;
          this.paintFardChip(cb, next);
        } else {
          dayData[dbKey] = cb.checked;
        }
        StorageManager.saveDayState(key, dayData);
        
        this.updateStreakDisplay();
        this.updateProgressRing(dayData);

        // Tactile audio feedback on checkbox check/uncheck
        AudioFeedback.playClick(cb.checked);

        // Check if day is fully completed to trigger success chime and pulse celebration
        if (turnedOn) {
          const percentage = StreakEngine.calculateDailyPercentage(dayData);
          if (percentage === 100) {
            AudioFeedback.playSuccess();
            this.triggerProgressCelebration();
          }
        }
        
        // Live sync other panels
        this.renderNotionGrid();
        this.renderAnalytics();
        this.renderHeatmap(); // Re-render yearly heatmap grid
      });
    });
  },

  // Fard chip look and accessible state: 0 empty, 1 with the congregation, 2 with the opening takbir.
  paintFardChip(cb, level) {
    const label = cb.closest('label');
    if (!label) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    label.dataset.level = String(level);
    const state = level === 2 ? dict.fard_state_tekbir : level === 1 ? dict.fard_state_jamaat : dict.fard_state_none;
    const name = dict[`habit_${cb.getAttribute('data-key')}_title`] || '';
    label.title = `${name} · ${state}`;
    cb.setAttribute('aria-description', state);
  },

  // --- Synced Month Selectors ---
  setupMonthSelector() {
    const selectors = document.querySelectorAll('.month-sync-select');
    
    // Range: earliest month with data (or the selected month, if earlier) up to the current month.
    const earliest = getEarliestActiveDate() || STATE.todayDate;
    const [selY, selM] = STATE.selectedMonth.split('-').map(Number);
    let rangeStart = new Date(earliest.getFullYear(), earliest.getMonth(), 1);
    const selectedStart = new Date(selY, selM - 1, 1);
    if (selectedStart < rangeStart) rangeStart = selectedStart;
    const currentLimit = new Date(STATE.todayDate.getFullYear(), STATE.todayDate.getMonth(), 1);

    selectors.forEach(select => {
      select.innerHTML = "";
      const temp = new Date(rangeStart);

      const locale = appLocale();
      
      while (temp <= currentLimit) {
        const year = temp.getFullYear();
        const monthNum = temp.getMonth();
        const monthStr = String(monthNum + 1).padStart(2, '0');
        
        const option = document.createElement('option');
        option.value = `${year}-${monthStr}`;
        option.textContent = temp.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
        
        select.appendChild(option);
        temp.setMonth(temp.getMonth() + 1);
      }

      select.value = STATE.selectedMonth;
    });
    
    if (!this._monthSelectorListenerBound) {
      this._monthSelectorListenerBound = true;
      selectors.forEach(select => {
        select.addEventListener('change', (e) => {
          STATE.selectedMonth = e.target.value;
          
          // Sync values across all selectors
          selectors.forEach(other => {
            other.value = STATE.selectedMonth;
          });
          
          this.renderNotionGrid();
          this.renderAnalytics();
        });
      });
    }
  },


  setupSyncSettings() {
    const dict = () => TRANSLATIONS[STATE.language] || TRANSLATIONS.en;

    document.getElementById('sync-connect-btn').addEventListener('click', async () => {
      try {
        await this.connectGoogleCalendar();
      } catch (e) {
        SyncEngine.setState('error', e.message);
      }
    });
    document.getElementById('sync-now-btn').addEventListener('click', () => SyncEngine.sync());
    this.setupBridgeSettings();
    document.getElementById('sync-disconnect-btn').addEventListener('click', () => {
      if (!confirm(dict().sync_disconnect_confirm)) return;
      SyncEngine.disconnect();
      this.renderBridge();
      document.getElementById('bridge-note').hidden = true;
      // Cached Google Calendar events belong to the account; local data stays.
      STATE.calendar = STATE.calendar.filter(evt => evt.isLocal);
      StorageManager.saveCalendar();
      this.refreshGoogleButton();
      this.renderCalendar();
      this.renderToday();
    });

    this.renderSyncStatus();
  },

  // One-time setup: copy the script, deploy it, paste its address (or another device's code).
  setupBridgeSettings() {
    const dict = () => TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const note = document.getElementById('bridge-note');
    const say = (msg, ok) => {
      note.textContent = msg;
      note.className = `bridge-note ${ok ? 'is-ok' : 'is-error'}`;
      note.hidden = !msg;
    };
    const copy = async (text, fallbackId) => {
      const box = document.getElementById(fallbackId);
      try {
        await navigator.clipboard.writeText(text);
        box.hidden = true;
        say(dict().bridge_copied, true);
      } catch (e) {
        // No clipboard access (some WebViews): show the text to copy by hand
        box.hidden = false;
        box.value = text;
        box.focus();
        box.select();
        say(dict().bridge_copy_manual, true);
      }
    };
    document.getElementById('bridge-copy-script').addEventListener('click', () => copy(SyncEngine.bridgeScript(), 'bridge-fallback'));
    document.getElementById('bridge-copy-code').addEventListener('click', () => copy(SyncEngine.connectionCode(), 'bridge-code-fallback'));
    document.getElementById('bridge-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('bridge-input');
      const btn = document.getElementById('bridge-connect-btn');
      btn.disabled = true;
      say(dict().bridge_checking, true);
      try {
        const email = await SyncEngine.connectBridge(input.value);
        input.value = '';
        say(dict().bridge_connected.replace('{email}', email || '—'), true);
        this.refreshGoogleButton();
        this.renderBridge();
        const token = this.getGoogleAccessTokenSync();
        if (token) this.syncGoogleCalendar(token);
      } catch (err) {
        say(dict()[err.message] || err.message, false);
      } finally {
        btn.disabled = false;
      }
    });
    this.renderBridge();

    const more = document.getElementById('tafsir-more');
    if (more) {
      more.addEventListener('click', () => {
        const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
        const tafsir = document.getElementById('ayah-tafsir');
        const open = tafsir.classList.toggle('is-clamped') === false;
        more.textContent = open ? dict.read_less : dict.read_more;
      });
    }
  },

  renderBridge() {
    const b = SyncEngine.bridge();
    const setup = document.getElementById('bridge-setup');
    const done = document.getElementById('bridge-done');
    if (!setup || !done) return;
    setup.hidden = !!b;
    done.hidden = !b;
    if (b) document.getElementById('bridge-email').textContent = b.email || '';

  },

  renderSyncStatus() {
    const text = document.getElementById('sync-status-text');
    if (!text) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const enabled = SyncEngine.isEnabled();
    const last = parseInt(localStorage.getItem(SyncEngine.LAST_KEY) || '0', 10);

    let state = enabled ? SyncEngine.state : 'off';
    if (enabled && state === 'off') state = last ? 'ok' : 'syncing';
    let message = dict[`sync_state_${state}`] || '';
    if (state === 'ok') {
      const time = new Date(last).toLocaleString(appLocale(), { dateStyle: 'medium', timeStyle: 'short' });
      message = last ? message.replace('{time}', time) : dict.sync_state_waiting;
    } else if (state === 'error') {
      message = message.replace('{error}', dict[SyncEngine.message] || SyncEngine.message || '');
    }

    text.textContent = message;
    document.getElementById('sync-status').className = `sync-state sync-state--${state}`;
    const shortTime = last ? new Date(last).toLocaleTimeString(appLocale(), { hour: '2-digit', minute: '2-digit' }) : '';
    ['topbar-sync', 'sidebar-sync'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.hidden = !enabled;
      el.className = `${id === 'topbar-sync' ? 'sync-pill' : 'sidebar-sync'} tab-trigger-btn sync-state--${state}`;
      el.setAttribute('aria-label', message);
      el.title = message;
      const label = el.querySelector('.sidebar-sync-text');
      if (label) label.textContent = state === 'ok' ? `${dict.sync_short_ok} · ${shortTime}` : message;
    });
    document.getElementById('sync-connect-btn').hidden = enabled;
    document.getElementById('sync-controls').hidden = !enabled;
  },

  // Lock buttons only make sense with a passcode; the settings form sets one or changes it.
  refreshLockUI() {
    const has = PasscodeManager.hasPasscode();
    document.querySelectorAll('.logout-btn').forEach(btn => { btn.hidden = !has; });
    const form = document.getElementById('passcode-change-form');
    if (!form) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const current = document.getElementById('passcode-current');
    current.closest('.field').hidden = !has;
    current.required = has;
    const title = form.querySelector('h2');
    title.setAttribute('data-i18n', has ? 'settings_security_title' : 'settings_security_title_optional');
    title.textContent = dict[title.getAttribute('data-i18n')];
    const submit = form.querySelector('button[type="submit"]');
    submit.setAttribute('data-i18n', has ? 'passcode_change_btn' : 'passcode_set_btn');
    submit.textContent = dict[submit.getAttribute('data-i18n')];
    const hint = document.getElementById('passcode-optional-hint');
    if (hint) hint.hidden = has;
  },

  setupPasscodeSettings() {
    const form = document.getElementById('passcode-change-form');
    if (!form) return;
    const current = document.getElementById('passcode-current');
    const next = document.getElementById('passcode-new');
    const confirmInput = document.getElementById('passcode-confirm');
    const status = document.getElementById('passcode-change-status');
    this.refreshLockUI();

    const show = (key, ok) => {
      const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
      status.textContent = dict[key];
      status.className = `sync-status-msg ${ok ? 'status-success' : 'status-error'}`;
    };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (next.value.length < 4) return show('passcode_too_short', false);
      if (next.value !== confirmInput.value) return show('passcode_mismatch', false);
      const had = PasscodeManager.hasPasscode();
      if (had && !(await PasscodeManager.verify(current.value))) return show('passcode_wrong_current', false);
      await PasscodeManager.set(next.value);
      form.reset();
      show(had ? 'passcode_changed' : 'passcode_set_done', true);
      this.refreshLockUI();
    });
  },

  setupBackupSettings() {
    const status = document.getElementById('backup-status');
    const undoBtn = document.getElementById('backup-undo-btn');
    const fileInput = document.getElementById('backup-file-input');
    const pasteInput = document.getElementById('backup-paste-input');
    if (!status) return;
    const t = () => TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const show = (text, ok) => {
      status.textContent = text;
      status.className = `sync-status-msg ${ok ? 'status-success' : 'status-error'}`;
    };
    undoBtn.hidden = !BackupManager.hasUndo();

    document.getElementById('backup-download-btn').addEventListener('click', () => {
      BackupManager.download();
      show(t().backup_downloaded, true);
    });

    document.getElementById('backup-copy-btn').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(BackupManager.toJSON());
        show(t().backup_copied, true);
      } catch (e) {
        show(t().backup_copy_failed, false);
      }
    });

    const restoreFromText = (text) => {
      let parsed;
      try {
        parsed = BackupManager.parse(text);
      } catch (e) {
        return show(t()[e.message] || t().backup_invalid, false);
      }
      const s = parsed.summary;
      const msg = t().backup_confirm
        .replace('{days}', s.days).replace('{journal}', s.journal)
        .replace('{transactions}', s.transactions).replace('{events}', s.events);
      if (!confirm(msg)) return;
      BackupManager.restore(parsed.backup);
      SyncEngine.stampAll();
      location.reload();
    };

    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      file.text().then(restoreFromText);
      fileInput.value = '';
    });

    document.getElementById('backup-paste-btn').addEventListener('click', () => {
      restoreFromText(pasteInput.value.trim());
    });

    undoBtn.addEventListener('click', () => {
      if (!confirm(t().backup_undo_confirm)) return;
      BackupManager.undo();
      SyncEngine.stampAll();
      location.reload();
    });
  },


  renderHeatmap() {
    const container = document.getElementById('heatmap-grid');
    if (!container) return;
    container.innerHTML = "";

    // 365 days ending today, aligned to start on a Monday.
    const endDate = new Date(STATE.todayDate);
    const startDate = new Date(endDate);
    startDate.setDate(startDate.getDate() - 364);
    startDate.setDate(startDate.getDate() - (startDate.getDay() + 6) % 7);

    const activeKey = formatDateKey(STATE.activeDate);
    const dateFormat = { day: 'numeric', month: 'short', year: 'numeric' };

    for (let cursor = new Date(startDate); cursor <= endDate; cursor.setDate(cursor.getDate() + 1)) {
      const day = new Date(cursor);
      const key = formatDateKey(day);
      const pct = STATE.db[key] ? StreakEngine.calculateDailyPercentage(STATE.db[key]) : 0;

      const cell = document.createElement('div');
      cell.className = `heatmap-cell ${scoreClass(pct)}${key === activeKey ? ' is-active' : ''}`;
      cell.setAttribute('data-date-key', key);
      cell.title = `${day.toLocaleDateString(appLocale(), dateFormat)}: ${pct}%`;
      cell.addEventListener('click', () => {
        STATE.activeDate = day;
        this.loadDateData();
        this.showTab('today-tab');
      });
      container.appendChild(cell);
    }
    // Open on the most recent weeks (the end of the strip), in both reading directions
    const scroller = container.parentElement;
    requestAnimationFrame(() => {
      scroller.scrollLeft = document.documentElement.dir === 'rtl' ? -scroller.scrollWidth : scroller.scrollWidth;
    });
  },

  highlightActiveHeatmapCell(activeKey) {
    document.querySelectorAll('.heatmap-cell').forEach(cell => {
      cell.classList.toggle('is-active', cell.getAttribute('data-date-key') === activeKey);
    });
  },

  // --- Notion-style Monthly Grid & Mobile Calendar Grid ---
  renderNotionGrid() {
    if (!this.dom.notionTableBody) return;
    this.dom.notionTableBody.innerHTML = "";
    
    const [year, month] = STATE.selectedMonth.split('-').map(Number);
    const days = CalendarEngine.getDaysInMonth(year, month - 1);
    
    // 1. Render Table Rows (Desktop)
    days.forEach(day => {
      const key = formatDateKey(day);
      const dayData = (STATE.db[key] || {});
      const score = StreakEngine.calculateDailyPercentage(dayData);
      
      // One dot per group: full when every routine of the group that day tracks is done, half when some are.
      // Routines added later (tesbihat, meals, learning) only count on days that track them.
      const tracked = trackedKeys(dayData);
      const group = (keys) => {
        const ks = keys.filter(k => tracked.includes(k));
        const done = ks.filter(k => dayData[k] === true).length;
        return ks.length && done === ks.length ? 'completed' : (done ? 'partial' : '');
      };
      const dot = (keys) => `<td class="col-habit text-center"><span class="cell-dot ${group(keys)}"></span></td>`;
      
      const hijriStr = CalendarEngine.getHijriStringShort(day);
      
      const tr = document.createElement('tr');
      tr.setAttribute('data-date-key', key);
      
      const activeKey = formatDateKey(STATE.activeDate);
      const todayKey = formatDateKey(STATE.todayDate);
      tr.className = `${key === activeKey ? 'active-row' : ''} ${key > todayKey ? 'is-future' : ''}`.trim();
      
      tr.innerHTML = `
        <td class="col-date">
          ${day.toLocaleDateString(appLocale(), { day: '2-digit', month: 'short', weekday: 'short' })}
          <span class="hijri-grid-date">${hijriStr}</span>
        </td>
        ${dot(['fajr_sunnah', 'fajr_fard', 'fajr_tasbih'])}
        ${dot(['dhuhr_sunnah1', 'dhuhr_fard', 'dhuhr_sunnah2', 'dhuhr_tasbih'])}
        ${dot(['asr_sunnah', 'asr_fard', 'asr_tasbih'])}
        ${dot(['maghrib_fard', 'maghrib_sunnah', 'maghrib_tasbih'])}
        ${dot(['isha_sunnah1', 'isha_fard', 'isha_sunnah2', 'isha_tasbih'])}
        ${dot(['witr_prayer'])}
        ${dot(['morning_dhikr', 'evening_dhikr'])}
        ${dot(['quran_devotion'])}
        ${dot(['duha_prayer'])}
        ${dot(['intellectual_growth', 'tafsir_reading', 'daily_hifz', 'arabic_calligraphy', 'english_video'])}
        ${dot(['physical_training'])}
        ${dot(MEAL_KEYS)}
        ${dot(['horizon_sync'])}
        ${FEATURES.journal ? dot(['mind_log']) : ''}
        ${dot(['fin_flow'])}
        
        <td class="col-percent text-center">
          <span class="score-badge ${score === 100 ? 'perfect' : (score > 0 ? 'partial' : '')}">${score}%</span>
        </td>
      `;
      
      tr.addEventListener('click', () => {
        STATE.activeDate = new Date(day);
        this.loadDateData();
        
        this.showTab('today-tab');
      });
      
      this.dom.notionTableBody.appendChild(tr);
    });

    // 2. Render Mobile Calendar Grid (Mobile viewport replacement)
    const mobileGridContainer = document.getElementById('mobile-calendar-days-grid');
    if (mobileGridContainer) {
      mobileGridContainer.innerHTML = "";

      // Offset weekdays to start correct column alignment (Mon-Sun)
      const firstDay = new Date(year, month - 1, 1);
      let startDayOfWeek = firstDay.getDay(); // 0 = Sunday, 1 = Monday...
      startDayOfWeek = (startDayOfWeek + 6) % 7; // Convert to Mon=0, Sun=6

      for (let i = 0; i < startDayOfWeek; i++) {
        const placeholder = document.createElement('div');
        placeholder.className = "calendar-day-placeholder";
        mobileGridContainer.appendChild(placeholder);
      }

      // Append days
      days.forEach(day => {
        const key = formatDateKey(day);
        const dayData = (STATE.db[key] || {});
        const score = StreakEngine.calculateDailyPercentage(dayData);
        
        let scoreClass = "day-score-0";
        if (score === 100) {
          scoreClass = "day-score-100";
        } else if (score >= 50) {
          scoreClass = "day-score-med";
        } else if (score > 0) {
          scoreClass = "day-score-low";
        }

        const cell = document.createElement('div');
        cell.className = `calendar-day-cell ${scoreClass}`;
        cell.setAttribute('data-date-key', key);
        
        const activeKey = formatDateKey(STATE.activeDate);
        if (key === activeKey) cell.classList.add('active-day');
        if (key === formatDateKey(STATE.todayDate)) cell.classList.add('is-today');

        cell.textContent = day.getDate();

        cell.addEventListener('click', () => {
          STATE.activeDate = new Date(day);
          this.loadDateData();
          
          this.showTab('today-tab');
        });

        mobileGridContainer.appendChild(cell);
      });
    }
  },

  highlightActiveGridRow(activeKey) {
    if (this.dom.notionTableBody) {
      const rows = this.dom.notionTableBody.querySelectorAll('tr');
      rows.forEach(tr => {
        if (tr.getAttribute('data-date-key') === activeKey) {
          tr.classList.add('active-row');
        } else {
          tr.classList.remove('active-row');
        }
      });
    }

    // Synchronize highlight on Mobile Calendar cells
    const mobileCells = document.querySelectorAll('.calendar-day-cell');
    mobileCells.forEach(cell => {
      if (cell.getAttribute('data-date-key') === activeKey) {
        cell.classList.add('active-day');
      } else {
        cell.classList.remove('active-day');
      }
    });
  },

  // ================= MONTHLY PERFORMANCE ANALYTICS ENGINE =================
  // ---------- Progress tab: Summary / Rewards / Details ----------
  summaryKind: 'week',
  summaryOffset: 0,
  summaryOpen: new Set(),
  summaryGroup: null,

  setupProgressTabs() {
    if (!document.getElementById('sum-kind')) return;
    document.getElementById('sum-kind').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-kind]');
      if (!btn) return;
      this.summaryKind = btn.dataset.kind;
      this.summaryOffset = 0;
      document.querySelectorAll('#sum-kind [data-kind]').forEach(b => b.classList.toggle('active', b === btn));
      this.renderPeriodSummary();
    });
    document.getElementById('sum-prev').addEventListener('click', () => { this.summaryOffset--; this.renderPeriodSummary(); });
    document.getElementById('sum-next').addEventListener('click', () => {
      if (this.summaryOffset < 0) this.summaryOffset++;
      this.renderPeriodSummary();
    });
    // Rows stay open across re-renders ("toggle" does not bubble, so listen while capturing)
    ['sum-groups', 'sum-finance'].forEach(id => {
      document.getElementById(id).addEventListener('toggle', (e) => {
        const key = e.target.dataset && e.target.dataset.open;
        if (!key) return;
        if (e.target.open) this.summaryOpen.add(key);
        else this.summaryOpen.delete(key);
      }, true);
    });

  },

  // Monday to Sunday, or the calendar month; offset 0 is the current one.
  summaryRange(offset = this.summaryOffset) {
    const t = STATE.todayDate;
    if (this.summaryKind === 'month') {
      return { start: new Date(t.getFullYear(), t.getMonth() + offset, 1), end: new Date(t.getFullYear(), t.getMonth() + offset + 1, 0) };
    }
    const start = new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((t.getDay() + 6) % 7) + offset * 7);
    return { start, end: new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6) };
  },

  // Scores and routine counts for the days of a range, up to today.
  computePeriod({ start, end }) {
    const todayKey = formatDateKey(STATE.todayDate);
    const days = [];
    const items = {};
    ROUTINE_KEYS.forEach(k => { items[k] = { done: 0, total: 0, tekbir: 0 }; });
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const key = formatDateKey(d);
      if (key > todayKey) break;
      const data = STATE.db[key] || {};
      days.push({ key, date: new Date(d), pct: StreakEngine.calculateDailyPercentage(data), recorded: !!STATE.db[key] });
      ROUTINE_KEYS.forEach(k => {
        if (KEY_SINCE[k] && !(k in data) && key < KEY_SINCE[k]) return;
        if (RETIRED_KEYS[k] && !(k in data)) return;
        items[k].total++;
        if (data[k] === true) items[k].done++;
        if (data[`${k}_tekbir`] === true) items[k].tekbir++;
      });
    }
    const n = days.length || 1;
    return {
      days,
      items,
      avg: Math.round(days.reduce((sum, d) => sum + d.pct, 0) / n),
      perfect: days.filter(d => d.pct === 100).length,
      strong: days.filter(d => d.pct >= STRONG_DAY).length,
      fullMeals: days.filter(d => MEAL_KEYS.every(k => (STATE.db[d.key] || {})[k] === true)).length,
      recorded: days.some(d => d.recorded)
    };
  },

  // Transactions of a category: newest first, with their sub-items; tap to edit.
  catTxRowsHTML(txs) {
    return [...txs].sort((a, b) => b.date.localeCompare(a.date)).map(tx => {
      const date = parseDateKey(tx.date).toLocaleDateString(appLocale(), { day: 'numeric', month: 'short' });
      const cur = txCurrency(tx);
      const items = (tx.items || []).map(it => `<span class="cat-tx-item"><span>${escapeHTML(it.name || '–')}</span>${it.amount ? `<b dir="ltr">${formatMoney(it.amount, 2, cur)}</b>` : ''}</span>`).join('');
      return `<button type="button" class="cat-tx" data-tx="${escapeHTML(tx.id)}">
        <span class="cat-tx-date">${escapeHTML(date)}</span>
        <span class="cat-tx-main"><span class="cat-tx-desc">${escapeHTML(tx.description || '')}</span><small>${escapeHTML(accountLabel(tx.account))}</small>${items}</span>
        <b class="cat-tx-amount" dir="ltr">${formatMoney(tx.amount, 2, cur)}</b>
      </button>`;
    }).join('');
  },

  bindCatTxRows(container) {
    container.querySelectorAll('[data-tx]').forEach(btn => btn.addEventListener('click', () => {
      const tx = STATE.finance.transactions.find(t => t.id === btn.dataset.tx);
      if (tx) this.openTxEditor(tx);
    }));
  },

  // Weekly / monthly summary tab: score ring, daily bars against the previous period, one ring per
  // routine group (tap for its items), spending donut with tappable categories, and the rewards.
  renderPeriodSummary() {
    const hero = document.getElementById('sum-hero');
    if (!hero) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const range = this.summaryRange();
    const p = this.computePeriod(range);
    const prevRange = this.summaryRange(this.summaryOffset - 1);
    const prev = this.computePeriod(prevRange);
    const isWeek = this.summaryKind === 'week';
    const short = { day: 'numeric', month: 'short' };
    const ring = (pct, size, stroke, color) => {
      const r = (size - stroke) / 2;
      const c = 2 * Math.PI * r;
      return `<svg class="ring-svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="${stroke}"/>
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round"
          stroke-dasharray="${(pct / 100) * c} ${c}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
      </svg>`;
    };

    document.getElementById('sum-label').textContent = isWeek
      ? `${range.start.toLocaleDateString(appLocale(), short)} – ${range.end.toLocaleDateString(appLocale(), short)}`
      : range.start.toLocaleDateString(appLocale(), { month: 'long', year: 'numeric' });
    document.getElementById('sum-next').disabled = this.summaryOffset >= 0;

    // Score ring and counts
    let delta = '';
    if (prev.recorded) {
      const diff = p.avg - prev.avg;
      const text = dict[isWeek ? 'sum_vs_week' : 'sum_vs_month'].replace('{n}', Math.abs(diff));
      delta = `<small class="sum-delta ${diff > 0 ? 'is-up' : diff < 0 ? 'is-down' : ''}">${diff > 0 ? '▲' : diff < 0 ? '▼' : '•'} ${escapeHTML(text)}</small>`;
    }
    hero.innerHTML = `
      <div class="sum-hero-top">
        <div class="sum-ring">${ring(p.avg, 132, 12, p.avg === 100 ? 'var(--success)' : 'var(--accent)')}
          <div class="sum-ring-center"><b dir="ltr">${p.avg}%</b><span>${escapeHTML(dict.sum_avg_short)}</span></div>
        </div>
        <div class="sum-stats">
          <div class="sum-stat"><b dir="ltr">${p.perfect}</b><span>${escapeHTML(dict.sum_perfect)}</span></div>
          <div class="sum-stat"><b dir="ltr">${p.strong}</b><span>${escapeHTML(dict.sum_strong)}</span></div>
          <div class="sum-stat"><b dir="ltr">${p.fullMeals}</b><span>${escapeHTML(dict.sum_full_meals)}</span></div>
        </div>
      </div>
      ${delta}`;

    // Daily bars, with the previous period as a dashed line
    const chart = document.getElementById('sum-chart');
    const slots = isWeek ? 7 : new Date(range.end).getDate();
    const prevScores = prev.days.map(d => d.pct);
    const bars = Array.from({ length: slots }, (_, i) => {
      const d = p.days[i];
      const date = new Date(range.start.getFullYear(), range.start.getMonth(), range.start.getDate() + i);
      const label = date.toLocaleDateString(appLocale(), isWeek ? { weekday: 'narrow' } : { day: 'numeric' });
      const showLabel = isWeek || i === 0 || (i + 1) % 5 === 0;
      if (!d) return `<span class="sum-day is-future"><span class="sum-day-track"></span>${showLabel ? `<small>${escapeHTML(label)}</small>` : '<small>&nbsp;</small>'}</span>`;
      const full = d.date.toLocaleDateString(appLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
      return `<button type="button" class="sum-day${d.pct === 100 ? ' is-full' : ''}" data-day="${d.key}" aria-label="${escapeHTML(full)}: ${d.pct}%" title="${escapeHTML(full)}: ${d.pct}%"><span class="sum-day-track"><i style="height:${Math.max(d.pct, d.pct ? 4 : 0)}%"></i></span><small>${showLabel ? escapeHTML(label) : '&nbsp;'}</small></button>`;
    }).join('');
    const pts = prevScores.slice(0, slots).map((v, i) => `${((i + 0.5) / slots) * 100},${100 - v}`).join(' ');
    const ranked = [...p.days].filter(d => d.recorded).sort((a, b) => b.pct - a.pct);
    const dayName = d => d.date.toLocaleDateString(appLocale(), short);
    const best = ranked.length > 1 && ranked[0].pct !== ranked[ranked.length - 1].pct
      ? `<p class="sum-best">${escapeHTML(dict.sum_best.replace('{day}', dayName(ranked[0])).replace('{n}', ranked[0].pct))} · ${escapeHTML(dict.sum_worst.replace('{day}', dayName(ranked[ranked.length - 1])).replace('{n}', ranked[ranked.length - 1].pct))}</p>`
      : '';
    chart.innerHTML = `
      <div class="card-head card-head--row"><h2>${escapeHTML(dict.sum_daily_title)}</h2>${prev.recorded ? `<span class="sum-legend"><i></i>${escapeHTML(dict[isWeek ? 'sum_prev_week' : 'sum_prev_month'])}</span>` : ''}</div>
      <div class="sum-plot">
        <div class="sum-days${isWeek ? '' : ' sum-days--month'}">${bars}</div>
        ${prev.recorded && pts ? `<svg class="sum-prev-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}"/></svg>` : ''}
      </div>
      ${best}`;
    chart.querySelectorAll('[data-day]').forEach(btn => btn.addEventListener('click', () => {
      STATE.activeDate = parseDateKey(btn.dataset.day);
      this.loadDateData();
      this.showTab('today-tab');
    }));

    // One ring per routine group; the selected one lists its items below
    const COLORS = { fard: '#0e7490', sunnah: '#06b6d4', tasbih: '#ca8a04', dhikr: '#16a34a', meals: '#f59e0b', learning: '#7c3aed', body: '#ea580c', close: '#64748b' };
    const groupData = SUMMARY_GROUPS.map(g => {
      const rows = g.keys.filter(k => !RETIRED_KEYS[k]).map(k => ({ k, ...p.items[k] })).filter(r => r.total > 0);
      const done = rows.reduce((s, r) => s + r.done, 0);
      const total = rows.reduce((s, r) => s + r.total, 0);
      return { ...g, rows, pct: total ? Math.round((done / total) * 100) : 0, tekbir: rows.reduce((s, r) => s + r.tekbir, 0) };
    }).filter(g => g.rows.length);
    if (!groupData.find(g => g.id === this.summaryGroup)) this.summaryGroup = groupData.length ? groupData[0].id : null;
    const sel = groupData.find(g => g.id === this.summaryGroup);
    const groups = document.getElementById('sum-groups');
    groups.innerHTML = `
      <div class="sum-rings">${groupData.map(g => `
        <button type="button" class="sum-ring-tile${g.id === this.summaryGroup ? ' is-active' : ''}" data-group="${g.id}" aria-pressed="${g.id === this.summaryGroup}">
          <span class="sum-ring-mini">${ring(g.pct, 58, 7, COLORS[g.id])}<b dir="ltr">${g.pct}%</b></span>
          <span class="sum-ring-name">${escapeHTML(dict[`sum_group_${g.id}`])}</span>
        </button>`).join('')}
      </div>
      ${sel ? `<div class="sum-group-detail" style="--group:${COLORS[sel.id]}">
        <h3>${escapeHTML(dict[`sum_group_${sel.id}`])}${sel.tekbir ? ` <em>${escapeHTML(dict.sum_tekbir.replace('{n}', sel.tekbir))}</em>` : ''}</h3>
        ${sel.rows.map(r => {
          const name = dict[`habit_${r.k}_title`] || HABIT_DISPLAY_NAMES[r.k];
          const rowPct = Math.round((r.done / r.total) * 100);
          return `<div class="sum-item"><span class="sum-item-name">${escapeHTML(name)}${r.tekbir ? ` <em>${escapeHTML(dict.sum_tekbir.replace('{n}', r.tekbir))}</em>` : ''}</span><span class="sum-item-count" dir="ltr">${r.done} / ${r.total}</span><span class="sum-bar"><i style="width:${rowPct}%"></i></span></div>`;
        }).join('')}
      </div>` : ''}`;
    groups.querySelectorAll('[data-group]').forEach(btn => btn.addEventListener('click', () => {
      this.summaryGroup = btn.dataset.group;
      this.renderPeriodSummary();
    }));

    // Money: donut of the main currency's spending, every category tappable
    const startKey = formatDateKey(range.start);
    const endKey = formatDateKey(range.end);
    const txs = STATE.finance.transactions.filter(tx => tx.date >= startKey && tx.date <= endKey);
    const expenses = txs.filter(tx => tx.type === 'expense');
    const noSpend = p.days.filter(d => this.isNoSpendDay(d.key) && !this.hasExpense(d.key)).length;
    const totals = sumByCurrency(expenses);
    const byCat = {};
    expenses.forEach(tx => {
      const k = `${tx.category}|${txCurrency(tx)}`;
      (byCat[k] = byCat[k] || []).push(tx);
    });
    const cats = Object.keys(byCat).map(k => {
      const [val, cur] = k.split('|');
      return { k, val, cur, info: catInfo(val, 'expense'), txs: byCat[k], total: byCat[k].reduce((s, t) => s + t.amount, 0) };
    }).sort((a, b) => CURRENCY_ORDER.indexOf(a.cur) - CURRENCY_ORDER.indexOf(b.cur) || b.total - a.total);
    const mainCur = CURRENCY_ORDER.find(c => totals[c]) || 'TRY';
    const mainCats = cats.filter(c => c.cur === mainCur);
    const circ = 2 * Math.PI * 40;
    let acc = 0;
    const segs = mainCats.map(c => {
      const frac = c.total / totals[mainCur];
      const seg = `<circle cx="50" cy="50" r="40" fill="none" stroke="${c.info.color}" stroke-width="14" stroke-dasharray="${frac * circ} ${circ}" stroke-dashoffset="${-acc * circ}" transform="rotate(-90 50 50)"/>`;
      acc += frac;
      return seg;
    }).join('');
    const finance = document.getElementById('sum-finance');
    finance.innerHTML = `
      <div class="sum-fin-top">
        <div class="sum-donut">
          <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="40" fill="none" stroke="var(--surface-2)" stroke-width="14"/>${segs}</svg>
          <div class="sum-ring-center"><b dir="ltr">${formatMoney(totals[mainCur] || 0, 0, mainCur)}</b><span>${escapeHTML(dict.finance_tx_expense)}</span></div>
        </div>
        <div class="sum-stats">
          <div class="sum-stat"><b>${moneyLinesHTML(sumByCurrency(txs.filter(tx => tx.type === 'income')), 0)}</b><span>${escapeHTML(dict.finance_tx_income)}</span></div>
          <div class="sum-stat"><b dir="ltr">${noSpend}</b><span>${escapeHTML(dict.fin_nospend_month)}</span></div>
          ${Object.keys(totals).length > 1 ? `<div class="sum-stat"><b>${moneyLinesHTML(totals, 0)}</b><span>${escapeHTML(dict.finance_tx_expense)}</span></div>` : ''}
        </div>
      </div>
      ${cats.length ? '' : `<p class="empty-state">${escapeHTML(dict.finance_empty)}</p>`}
      ${cats.map(c => {
        const pct = Math.round((c.total / totals[c.cur]) * 100);
        const key = `c:${c.k}`;
        return `<details class="sum-group" data-open="${escapeHTML(key)}"${this.summaryOpen.has(key) ? ' open' : ''}>
          <summary><span class="sum-group-name"><i class="sum-swatch" style="background:${c.info.color}"></i>${escapeHTML(dict[c.info.id] || c.val)} <em>${pct}%</em></span><b dir="ltr">${formatMoney(c.total, 0, c.cur)}</b><svg class="icon sum-chev" aria-hidden="true"><use href="#i-chevron-down"/></svg></summary>
          <div class="cat-tx-list">${this.catTxRowsHTML(c.txs)}</div>
        </details>`;
      }).join('')}`;
    this.bindCatTxRows(finance);
  },

  renderAnalytics() {
    if (!this.dom.kpiAvgScore) return; // Guard if not authenticated or DOM not ready
    this.renderPeriodSummary();

    const [year, month] = STATE.selectedMonth.split('-').map(Number);
    const todayKey = formatDateKey(STATE.todayDate);
    const days = CalendarEngine.getDaysInMonth(year, month - 1).filter(d => formatDateKey(d) <= todayKey);
    const N = days.length;

    let totalScoreSum = 0;
    let perfectDaysCount = 0;
    
    // Accumulate individual habit success rates
    const habitSuccessCounts = {};
    const habitTrackedDays = {};
    ROUTINE_KEYS.forEach(key => { habitSuccessCounts[key] = 0; habitTrackedDays[key] = 0; });

    const scoresList = [];

    days.forEach(day => {
      const key = formatDateKey(day);
      const dayData = (STATE.db[key] || {});
      const score = StreakEngine.calculateDailyPercentage(dayData);
      
      totalScoreSum += score;
      scoresList.push(score);

      if (score === 100) {
        perfectDaysCount++;
      }

      trackedKeys(dayData).forEach(key => {
        habitTrackedDays[key]++;
        if (dayData[key] === true) {
          habitSuccessCounts[key]++;
        }
      });
    });

    const averageScore = N > 0 ? Math.round(totalScoreSum / N) : 0;

    // Determine Top Habit and Focus Habit
    let maxPct = -1;
    let minPct = 101;
    let topHabitKey = null;
    let focusHabitKey = null;

    ROUTINE_KEYS.filter(key => habitTrackedDays[key] > 0 && !RETIRED_KEYS[key]).forEach(key => {
      const pct = Math.round((habitSuccessCounts[key] / habitTrackedDays[key]) * 100);
      
      if (pct > maxPct) {
        maxPct = pct;
        topHabitKey = key;
      }
      
      if (pct < minPct) {
        minPct = pct;
        focusHabitKey = key;
      }
    });

    // Populate KPIs
    this.dom.kpiAvgScore.textContent = `${averageScore}%`;
    this.dom.kpiPerfectDays.textContent = `${perfectDaysCount} / ${N}`;
    
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    if (topHabitKey && maxPct > 0) {
      const localizedName = dict[`habit_${topHabitKey}_title`] || HABIT_DISPLAY_NAMES[topHabitKey];
      this.dom.kpiTopHabit.textContent = `${localizedName} (${maxPct}%)`;
    } else {
      this.dom.kpiTopHabit.textContent = dict.kpi_top_none || "None yet";
    }

    if (focusHabitKey && maxPct > 0) {
      const localizedName = dict[`habit_${focusHabitKey}_title`] || HABIT_DISPLAY_NAMES[focusHabitKey];
      this.dom.kpiFocusHabit.textContent = `${localizedName} (${minPct}%)`;
    } else {
      this.dom.kpiFocusHabit.textContent = dict.kpi_focus_none || "None yet";
    }

    // Draw SVG Score Line Chart
    this.renderTrendChart(days, scoresList);

    // Render Habit ranks list (sorted by completion)
    this.renderHabitsRanking(habitSuccessCounts, habitTrackedDays);
  },

  renderTrendChart(days, scores) {
    const container = this.dom.trendChartContainer;
    container.innerHTML = "";

    // Draw at the real container width so text stays readable on phones.
    const W = Math.max(280, container.clientWidth || 600);
    const H = 200;
    const paddingLeft = 40;
    const paddingRight = 20;
    const paddingTop = 20;
    const paddingBottom = 30;

    const graphWidth = W - paddingLeft - paddingRight;
    const graphHeight = H - paddingTop - paddingBottom;
    const N = days.length;

    // Build points coordinates
    const points = [];
    for (let i = 0; i < N; i++) {
      const score = scores[i] || 0;
      const x = paddingLeft + (N > 1 ? i / (N - 1) : 0.5) * graphWidth;
      const y = paddingTop + graphHeight - (score / 100) * graphHeight;
      points.push({ x, y, score, dayNum: i + 1, key: formatDateKey(days[i]) });
    }

    // Start drawing SVG
    let svgContent = `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" width="100%" height="100%">

        <!-- Horizontal Grid Lines (100%, 50%, 0%) -->
        <!-- 100% line -->
        <line x1="${paddingLeft}" y1="${paddingTop}" x2="${W - paddingRight}" y2="${paddingTop}" class="chart-grid-line" />
        <text x="${paddingLeft - 10}" y="${paddingTop + 4}" class="chart-axis-text" text-anchor="end">100%</text>

        <!-- 50% line -->
        <line x1="${paddingLeft}" y1="${paddingTop + graphHeight/2}" x2="${W - paddingRight}" y2="${paddingTop + graphHeight/2}" class="chart-grid-line" />
        <text x="${paddingLeft - 10}" y="${paddingTop + graphHeight/2 + 4}" class="chart-axis-text" text-anchor="end">50%</text>

        <!-- 0% line -->
        <line x1="${paddingLeft}" y1="${paddingTop + graphHeight}" x2="${W - paddingRight}" y2="${paddingTop + graphHeight}" class="chart-grid-line" />
        <text x="${paddingLeft - 10}" y="${paddingTop + graphHeight + 4}" class="chart-axis-text" text-anchor="end">0%</text>
    `;

    // Draw area path (shadow)
    if (points.length > 0) {
      let areaD = `M ${points[0].x} ${paddingTop + graphHeight} `;
      points.forEach(p => {
        areaD += `L ${p.x} ${p.y} `;
      });
      areaD += `L ${points[points.length - 1].x} ${paddingTop + graphHeight} Z`;
      svgContent += `<path d="${areaD}" class="chart-path-area" />`;
    }

    // Draw main stroke line path
    if (points.length > 0) {
      let lineD = `M ${points[0].x} ${points[0].y} `;
      for (let i = 1; i < points.length; i++) {
        lineD += `L ${points[i].x} ${points[i].y} `;
      }
      svgContent += `<path d="${lineD}" fill="none" class="chart-path-line" />`;
    }

    // Draw dots for each day
    points.forEach(p => {
      svgContent += `
        <circle cx="${p.x}" cy="${p.y}" r="3.5" class="chart-point" data-date="${p.key}">
          <title>${p.key}: ${p.score}%</title>
        </circle>
      `;
    });

    // Draw X-axis labels (Day 1, Day 10, Day 20, Day 30)
    const step = Math.max(1, Math.ceil(N / 4));
    for (let i = 0; i < N; i += step) {
      const p = points[i];
      if (p) {
        svgContent += `
          <text x="${p.x}" y="${paddingTop + graphHeight + 18}" class="chart-axis-text" text-anchor="middle">${p.dayNum}</text>
        `;
      }
    }
    // Always draw last day if not drawn
    if (N > 1 && (N - 1) % step !== 0) {
      const p = points[N - 1];
      svgContent += `
        <text x="${p.x}" y="${paddingTop + graphHeight + 18}" class="chart-axis-text" text-anchor="middle">${p.dayNum}</text>
      `;
    }

    svgContent += `</svg>`;
    container.innerHTML = svgContent;

    // Attach click triggers to points so clicking a chart dot jumps to that date in the tracker!
    container.querySelectorAll('.chart-point').forEach(dot => {
      dot.addEventListener('click', () => {
        const dateStr = dot.getAttribute('data-date');
        STATE.activeDate = parseDateKey(dateStr);
        this.loadDateData();
        
        this.showTab('today-tab');
      });
    });
  },

  renderHabitsRanking(habitSuccessCounts, trackedDays) {
    const listContainer = this.dom.analyticsHabitList;
    if (!listContainer) return;
    listContainer.innerHTML = "";
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;

    // Convert to sorted array of objects
    const items = ROUTINE_KEYS.filter(key => trackedDays[key] > 0 && !RETIRED_KEYS[key]).map(key => {
      const completed = habitSuccessCounts[key] || 0;
      const pct = Math.round((completed / trackedDays[key]) * 100);
      const localizedName = dict[`habit_${key}_title`] || HABIT_DISPLAY_NAMES[key];
      return {
        key,
        name: localizedName,
        icon: HABIT_ICONS[key],
        pct
      };
    });

    // Sort from highest completion % to lowest
    items.sort((a, b) => b.pct - a.pct);

    items.forEach(item => {
      const row = document.createElement('div');
      row.className = "habit-rank-row animate-fade-in";

      let rankClass = "rank-high";
      if (item.pct < 50) {
        rankClass = "rank-low";
      } else if (item.pct < 80) {
        rankClass = "rank-med";
      }

      row.innerHTML = `
        <div class="habit-rank-details">
          <span class="item-icon" aria-hidden="true"><svg class="icon"><use href="#${item.icon || 'i-check'}"/></svg></span>
          <span class="habit-rank-name truncate-text" title="${item.name}">${item.name}</span>
        </div>
        <div class="progress-bar-container">
          <div class="progress-bar-fill" style="width: 0%"></div>
        </div>
        <span class="habit-percent ${rankClass}">${item.pct}%</span>
      `;

      listContainer.appendChild(row);

      // Trigger width animation on next frame for a smooth layout slide-in!
      requestAnimationFrame(() => {
        const fill = row.querySelector('.progress-bar-fill');
        if (fill) fill.style.width = `${item.pct}%`;
      });
    });
  },

  // ================= MORNING BRIEFING & LIFE OS HANDLERS =================


  // Verse of the day and the three quick stats on the Today screen.
  renderToday() {
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const lang = STATE.language;
    document.getElementById('ov-date').textContent = CalendarEngine.getGregorianString(STATE.activeDate);
    document.getElementById('ov-hijri').textContent = CalendarEngine.getHijriString(STATE.activeDate);
    TakbirGoal.render();
    const verse = dailyItem(typeof DAILY_VERSES !== 'undefined' ? DAILY_VERSES : null, STATE.activeDate);
    if (verse) {
      document.getElementById('ayah-arabic').textContent = verse.arabic;
      const translation = document.getElementById('ayah-translation');
      translation.textContent = lang === 'tr' ? verse.tr : verse.en;
      translation.hidden = lang === 'ar'; // Arabic readers get the tafsir below instead
      document.getElementById('ayah-source').textContent = verse[`source_${lang}`] || verse.source_en;
      const tafsir = document.getElementById('ayah-tafsir');
      tafsir.textContent = verse.tafsir;
      // Long tafsir: a few lines first, the rest on request
      tafsir.classList.add('is-clamped');
      const more = document.getElementById('tafsir-more');
      more.textContent = dict.read_more;
      requestAnimationFrame(() => { more.hidden = tafsir.scrollHeight <= tafsir.clientHeight + 4; });
    }
    const hadith = dailyItem(typeof DAILY_HADITHS !== 'undefined' ? DAILY_HADITHS : null, STATE.activeDate);
    if (hadith) {
      const text = document.getElementById('hadith-text');
      const arabicOnly = lang === 'ar';
      text.textContent = arabicOnly ? hadith.ar : hadith[lang] || hadith.en;
      text.classList.toggle('is-arabic', arabicOnly);
      text.setAttribute('lang', arabicOnly ? 'ar' : lang);
      text.setAttribute('dir', arabicOnly ? 'rtl' : 'auto');
      document.getElementById('hadith-original').hidden = arabicOnly;
      document.getElementById('hadith-arabic').textContent = hadith.ar;
      document.getElementById('hadith-source').textContent = dict.hadith_source
        .replace('{no}', hadith.no).replace('{source}', hadith[`source_${lang}`] || hadith.source_en);
    }

    const yesterday = new Date(STATE.todayDate);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = formatDateKey(yesterday);
    const yesterdayData = STATE.db[yesterdayKey];
    document.getElementById('brief-yesterday-score').textContent =
      yesterdayData ? `${StreakEngine.calculateDailyPercentage(yesterdayData)}%` : '–';

    const spent = sumByCurrency(STATE.finance.transactions.filter(tx => tx.date === yesterdayKey && tx.type === 'expense'));
    document.getElementById('brief-yesterday-spending').textContent = formatTotals(spent, 0);

    const todayKey = formatDateKey(STATE.todayDate);
    document.getElementById('brief-today-events').textContent = STATE.calendar.filter(e => e.date === todayKey).length;
    this.renderTodayAgenda();
    this.renderMonthSummary();
    this.renderLastJournal();
  },

  // Modules tab: a launcher of large cards; a module opens only when picked, with a way back.
  renderModule() {
    const mod = ['sport', 'summary', 'countries', 'rewards', 'atlas'].includes(this.activeModule) ? this.activeModule : null;
    this.syncAtlasLayout();
    if (mod !== 'sport') Sport.stopTimer();
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    document.getElementById('mod-home').hidden = !!mod;
    document.getElementById('mod-bar').hidden = !mod;
    document.querySelectorAll('.mod-pane').forEach(p => { p.hidden = p.dataset.module !== mod; });
    if (!mod) {
      // Today's country on its card, so the launcher already says something
      if (typeof DAILY_COUNTRIES !== 'undefined') {
        const c = dailyItem(DAILY_COUNTRIES, new Date());
        if (c) {
          const flag = document.getElementById('mod-peek-flag');
          flag.src = `https://flagcdn.com/${c.cc.toLowerCase()}.svg`;
          document.getElementById('mod-peek-country').textContent = c.name[STATE.language] || c.name.en;
        }
      }
      document.getElementById('mod-peek-sport').textContent = Sport.peek();
      // Rewards: how many are earned, and whether one is waiting to be taken
      const store = Rewards.read();
      const items = Rewards.status(Rewards.progress());
      const earned = items.filter(r => r.earned).length;
      const ready = items.filter(r => r.earned && !store.claimed[r.id]).length;
      document.getElementById('mod-peek-earned').textContent = dict.mod_rewards_earned.replace('{n}', earned).replace('{t}', items.length);
      const readyEl = document.getElementById('mod-peek-ready');
      readyEl.hidden = !ready;
      readyEl.textContent = dict.mod_rewards_ready.replace('{n}', ready);
      return;
    }
    document.getElementById('mod-title').textContent = dict[`mod_${mod}`];
    if (mod === 'sport') { Sport.selectedWd = null; Sport.render(); } else if (mod === 'summary') this.renderPeriodSummary();
    else if (mod === 'rewards') Rewards.render();
    else if (mod === 'atlas') this.renderAtlas();
    else this.renderCountry();
  },

  // Islamic atlas: the /2050/ page in a frame. It is not part of the offline shell, so without a
  // connection there is only a notice; the "back to the modules" label follows the app's language.
  renderAtlas() {
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const frame = document.getElementById('atlas-frame');
    const loaded = !!frame.getAttribute('src');
    document.getElementById('atlas-offline').hidden = loaded || navigator.onLine;
    if (loaded) frame.contentWindow.postMessage({ type: 'atlas-2050:label', label: dict.nav_modules }, location.origin);
    else if (navigator.onLine) frame.src = '../2050/?embed=1&back=' + encodeURIComponent(dict.nav_modules);
  },

  // The atlas fills everything outside the navigation; every other page keeps the padded layout
  syncAtlasLayout() {
    const open = this.activeModule === 'atlas' && document.getElementById('modules-tab').classList.contains('active-pane');
    document.body.classList.toggle('atlas-open', open);
  },

  openModule(mod) {
    this.activeModule = mod;
    this.renderModule();
    window.scrollTo(0, 0);
  },

  setupModules() {
    document.querySelectorAll('[data-open-module]').forEach(b => b.addEventListener('click', () => this.openModule(b.dataset.openModule)));
    document.getElementById('mod-back').addEventListener('click', () => this.openModule(null));
    // The atlas draws the way back in its own bar and reports the click
    document.getElementById('atlas-offline-back').addEventListener('click', () => this.openModule(null));
    window.addEventListener('message', (e) => {
      const frame = document.getElementById('atlas-frame');
      if (e.origin === location.origin && e.source === frame.contentWindow && e.data && e.data.type === 'atlas-2050:back') this.openModule(null);
    });
    window.addEventListener('online', () => { if (this.activeModule === 'atlas') this.renderAtlas(); });
    this.countryOffset = 0;
    document.getElementById('country-prev').addEventListener('click', () => { this.countryOffset--; this.renderCountry(); });
    document.getElementById('country-next').addEventListener('click', () => {
      if (this.countryOffset < 0) { this.countryOffset++; this.renderCountry(); }
    });
  },

  // Countries: one country a day, browsable backwards. The facts ship in countries.js (Wikidata,
  // World Bank, UN); leaders, exchange rates and the Wikipedia summary are fetched and kept for the day.
  renderCountry() {
    const nameEl = document.getElementById('country-name');
    if (!nameEl || typeof DAILY_COUNTRIES === 'undefined') return;
    const day = new Date();
    day.setDate(day.getDate() + (this.countryOffset || 0));
    const c = dailyItem(DAILY_COUNTRIES, day);
    if (!c) return;
    const lang = STATE.language;
    const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
    const loc = appLocale();
    const pick = (o) => (o && (o[lang] || o.en)) || '';
    const name = pick(c.name);

    document.getElementById('country-day').textContent = this.countryOffset
      ? day.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })
      : dict.country_today;
    document.getElementById('country-next').disabled = (this.countryOffset || 0) >= 0;

    const flag = document.getElementById('country-flag');
    flag.src = `https://flagcdn.com/${c.cc.toLowerCase()}.svg`;
    flag.alt = dict.country_flag_alt.replace('{name}', name);
    nameEl.textContent = name;
    const native = document.getElementById('country-native');
    native.textContent = lang === 'ar' ? '' : c.name.ar;
    native.hidden = lang === 'ar';

    // Size next to Türkiye, the easiest way to picture it
    const compare = document.getElementById('country-compare');
    const TR_AREA = 783562;
    let cmp = '';
    if (c.cc !== 'TR' && c.area) {
      const ratio = c.area / TR_AREA;
      if (ratio >= 1.15) cmp = dict.country_bigger.replace('{n}', ratio >= 10 ? Math.round(ratio) : ratio.toLocaleString(loc, { maximumFractionDigits: 1 }));
      else if (ratio < 0.5) {
        const times = 1 / ratio;
        cmp = dict.country_smaller.replace('{n}', times >= 10 ? Math.round(times).toLocaleString(loc) : times.toLocaleString(loc, { maximumFractionDigits: 1 }));
      } else if (ratio <= 0.87) cmp = dict.country_fraction.replace('{n}', ratio.toLocaleString(loc, { maximumFractionDigits: 1 }));
      else cmp = dict.country_same;
    }
    compare.textContent = cmp;
    compare.hidden = !cmp;

    // Facts: [label, value html, numbers only (kept left to right in Arabic)]
    const num = (n, digits = 0) => n.toLocaleString(loc, { maximumFractionDigits: digits });
    const year = (y) => (y ? ` <small>(${escapeHTML(String(y))})</small>` : '');
    const stat = (s, fmt) => (s ? `${fmt(s.v)}${year(s.y)}` : '–');
    const ageText = (v) => escapeHTML(dict.country_years.replace('{n}', num(v, 1)));
    let currency = c.currencies.join(', ');
    try {
      const names = new Intl.DisplayNames([loc], { type: 'currency' });
      currency = c.currencies.map(code => `${names.of(code)} (${code})`).join(', ');
    } catch (e) { /* codes only */ }
    const dl = (id, rows) => {
      document.getElementById(id).innerHTML = rows.map(([k, v, ltr, wide]) =>
        `<div class="country-fact${wide ? ' country-fact--wide' : ''}"><dt>${escapeHTML(k)}</dt><dd${ltr ? ' dir="ltr"' : ''}>${v}</dd></div>`).join('');
    };
    dl('country-facts', [
      [dict.country_capital, escapeHTML(pick(c.capital))],
      [dict.country_founded, escapeHTML(this.foundedText(c.founded, dict, loc))],
      [dict.country_population, `${num(c.population)}${year(c.popYear)}`, true],
      [dict.country_area, `${num(c.area)} km²`, true],
      [dict.country_density, `${num(Math.round(c.population / Math.max(c.area, 1)))} / km²`, true],
      [dict.country_continent, escapeHTML(c.continents.map(pick).join(', '))],
      [dict.country_languages, escapeHTML(c.languages.map(pick).join(', ') || '–')],
      [dict.country_currency, escapeHTML(currency || '–')],
      [dict.country_coast, escapeHTML(c.landlocked ? dict.country_coast_no : dict.country_coast_yes)],
      [dict.country_spoken, escapeHTML(this.spokenText(c, pick) || '–'), false, true]
    ]);
    const s = c.stats || {};
    dl('country-people', [
      [dict.country_median_age, stat(s.medianAge, ageText)],
      [dict.country_life_exp, stat(s.lifeExp, ageText)],
      [dict.country_marriage_m, stat(s.marriageM, ageText)],
      [dict.country_marriage_f, stat(s.marriageF, ageText)]
    ]);
    document.getElementById('country-gdp').innerHTML = s.gdpPc
      ? `<span dir="ltr">${escapeHTML(s.gdpPc.v.toLocaleString(loc, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }))}</span>${year(s.gdpPc.y)}`
      : '–';

    this.renderCountryBars(c, dict, loc);
    this.renderCountryWars(c, pick, dict);
    this.renderCountryMap(c, name, dict, pick);
    this.loadCountryRates(c, dict, loc);
    this.loadCountryLeaders(c, lang, dict);

    const title = pick(c.wiki);
    document.getElementById('country-wiki').href = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
    this.loadCountrySummary(c.cc, lang, title);
  },

  // "29 October 1923", "1523" or "900", from a Wikidata date and its precision (11 day, 10 month, 9 year)
  foundedText(f, dict, loc) {
    if (!f) return '–';
    const m = f.d.match(/^(-?)(\d+)-(\d\d)-(\d\d)/);
    if (!m) return '–';
    const year = Number(m[2]);
    if (m[1]) return dict.country_bc.replace('{y}', year);
    if (f.p >= 10 && year >= 1000) {
      const date = new Date(Date.UTC(year, Number(m[3]) - 1, Number(m[4]) || 1));
      return date.toLocaleDateString(loc, f.p >= 11 ? { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } : { month: 'long', year: 'numeric', timeZone: 'UTC' });
    }
    return f.p === 8 ? dict.country_decade.replace('{y}', year) : String(year);
  },

  // Languages spoken besides the official ones
  spokenText(c, pick) {
    const official = new Set(c.languages.map(l => l.en));
    return (c.spoken || []).filter(l => !official.has(l.en)).slice(0, 5).map(pick).join(', ');
  },

  // Work by sector (World Bank) and religion (Pew Research) as labelled bars
  renderCountryBars(c, dict, loc) {
    const pct = (v) => `${v < 1 ? '<1' : v.toLocaleString(loc, { maximumFractionDigits: v < 10 ? 1 : 0 })}%`;
    const bars = (rows) => rows.map(([label, v, color]) => `<div class="cbar" style="--bar:${color}">
        <span class="cbar-label">${escapeHTML(label)}</span><span class="cbar-value" dir="ltr">${pct(v)}</span>
        <span class="cbar-track"><i style="width:${Math.max(Math.min(v, 100), 1)}%"></i></span></div>`).join('');
    const s = c.stats || {};
    const work = [['country_jobs_srv', s.jobsSrv, '#0891a8'], ['country_jobs_ind', s.jobsInd, '#6366f1'], ['country_jobs_agr', s.jobsAgr, '#16a34a']]
      .filter(([, v]) => v).map(([k, v, color]) => [dict[k], v.v, color]).sort((a, b) => b[1] - a[1]);
    const workYear = (s.jobsSrv || s.jobsAgr || {}).y;
    document.getElementById('country-work').innerHTML = work.length
      ? `${bars(work)}${s.unemployment ? `<div class="country-fact cbar-extra"><dt>${escapeHTML(dict.country_unemployment)}</dt><dd><span dir="ltr">${pct(s.unemployment.v)}</span> <small>(${escapeHTML(String(s.unemployment.y))})</small></dd></div>` : ''}
         ${workYear ? `<small class="country-muted">${escapeHTML(dict.country_year_of.replace('{y}', workYear))}</small>` : ''}`
      : `<p class="country-muted">–</p>`;

    const r = c.religion;
    const COLORS = { mus: '#0e9f6e', chr: '#6366f1', una: '#94a3b8', hin: '#f59e0b', bud: '#d97706', jew: '#3b82f6', oth: '#a855f7' };
    const rel = r ? Object.keys(COLORS).filter(k => r[k] >= 0.1).map(k => [dict[`rel_${k}`], r[k], COLORS[k]]).sort((a, b) => b[1] - a[1]) : [];
    document.getElementById('country-religion').innerHTML = rel.length ? bars(rel) : `<p class="country-muted">–</p>`;
    document.getElementById('country-religion-note').textContent = r ? dict.country_religion_note.replace('{y}', r.y) : '';
  },

  renderCountryWars(c, pick, dict) {
    const box = document.getElementById('country-wars');
    const wars = (c.wars || []).filter(w => pick(w.n)).sort((a, b) => (a.s || 0) - (b.s || 0));
    box.innerHTML = wars.length ? `<h3>${escapeHTML(dict.country_wars)}</h3><ul>${wars.map(w => {
      const years = w.s ? (w.e && w.e !== w.s ? `${w.s}–${w.e}` : String(w.s)) : '';
      return `<li><span>${escapeHTML(pick(w.n))}</span>${years ? `<span class="leader-years" dir="ltr">${years}</span>` : ''}</li>`;
    }).join('')}</ul>` : '';
  },

  // Leaflet and the border outlines are only downloaded the first time the map is shown
  loadMapKit() {
    if (this._mapKit) return this._mapKit;
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'vendor/leaflet/leaflet.css';
    document.head.appendChild(css);
    const script = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'vendor/leaflet/leaflet.js';
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
    const borders = fetch('borders.json').then(r => (r.ok ? r.json() : {})).catch(() => ({}));
    this._mapKit = Promise.all([script, borders]).then(([, b]) => { this._borders = b; });
    this._mapKit.catch(() => { this._mapKit = null; }); // try again next time
    return this._mapKit;
  },

  // Map: OpenStreetMap tiles, the country's border drawn on top and its capital pinned
  async renderCountryMap(c, name, dict, pick) {
    const el = document.getElementById('country-map');
    el.setAttribute('aria-label', dict.country_map_title.replace('{name}', name));
    document.getElementById('country-gmaps').href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.name.en)}`;
    const key = `${c.cc}:${STATE.language}`;
    this._mapWant = key;
    try { await this.loadMapKit(); } catch (e) { return; }
    if (this._mapWant !== key || typeof L === 'undefined') return;
    if (!this._map) {
      this._map = L.map(el, { scrollWheelZoom: false, dragging: !L.Browser.mobile, zoomSnap: 0.25 });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · Natural Earth'
      }).addTo(this._map);
      this._map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
      this._mapLayer = L.layerGroup().addTo(this._map);
    }
    this._map.invalidateSize();
    if (this._mapShown === key) return;
    this._mapShown = key;
    this._mapLayer.clearLayers();

    const polys = this._borders && this._borders[c.cc];
    // Countries across the 180° line (Russia, Fiji…) are drawn east of it so they stay in one piece
    let shift = false;
    if (polys) {
      const lons = polys.flat(2).map(p => p[0]);
      shift = Math.max(...lons) - Math.min(...lons) > 180;
    }
    const lon = (x) => (shift && x < 0 ? x + 360 : x);
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#0891a8';
    let bounds = null;
    if (polys) {
      const shape = L.polygon(polys.map(poly => poly.map(ring => ring.map(([x, y]) => [y, lon(x)]))),
        { color: accent, weight: 2, fillColor: accent, fillOpacity: 0.14, interactive: false }).addTo(this._mapLayer);
      bounds = shape.getBounds();
    }
    if (c.capLat !== null && c.capLat !== undefined) {
      const capital = L.circleMarker([c.capLat, lon(c.capLon)], { radius: 6, color: '#fff', weight: 2, fillColor: '#e11d48', fillOpacity: 1 })
        .addTo(this._mapLayer);
      capital.bindTooltip(`★ ${pick(c.capital)}`, { permanent: true, direction: 'top', offset: [0, -6], className: 'cap-tip' });
      if (!bounds) bounds = L.latLng(c.capLat, lon(c.capLon)).toBounds(300000);
    }
    if (!bounds && c.lat !== null) bounds = L.latLng(c.lat, c.lon).toBounds(300000);
    if (bounds) this._map.fitBounds(bounds, { padding: [18, 18], maxZoom: 9 });
  },

  todayStamp() {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  },

  // Daily reference rates against the dollar (same open source the market card falls back to)
  async loadCountryRates(c, dict, loc) {
    const box = document.getElementById('country-fx');
    const codes = c.currencies.filter(code => code !== 'USD');
    const fmt = (n) => n.toLocaleString(loc, n >= 100 ? { maximumFractionDigits: 0 } : n >= 1 ? { maximumFractionDigits: 2 } : { maximumSignificantDigits: 3 });
    const show = (rates) => {
      const rows = [];
      const list = codes.length ? codes : ['USD'];
      list.forEach(code => {
        const perUsd = code === 'USD' ? 1 : rates[code.toLowerCase()];
        if (!(perUsd > 0)) return;
        if (code !== 'USD') {
          rows.push(`<div class="fx-row"><span dir="ltr">1 USD = <b>${fmt(perUsd)}</b> ${code}</span></div>`);
          rows.push(`<div class="fx-row"><span dir="ltr">1 ${code} = <b>${fmt(1 / perUsd)}</b> USD</span></div>`);
        }
        if (code !== 'TRY' && rates.try > 0) rows.push(`<div class="fx-row"><span dir="ltr">1 ${code} = <b>${fmt(rates.try / perUsd)}</b> TRY</span></div>`);
      });
      box.innerHTML = rows.length ? rows.join('') : `<p class="country-muted">${escapeHTML(dict.country_fx_none)}</p>`;
    };
    let cache = null;
    try { cache = JSON.parse(localStorage.getItem('hrt_fx_usd')); } catch (e) { cache = null; }
    if (cache && cache.d === this.todayStamp() && cache.rates) return show(cache.rates);
    box.innerHTML = `<p class="country-muted">${escapeHTML(dict.country_loading)}</p>`;
    const key = c.cc;
    this._fxKey = key;
    try {
      const j = await MarketRates.fetchJSON('https://latest.currency-api.pages.dev/v1/currencies/usd.min.json');
      if (!j.usd) throw new Error('no rates');
      try { localStorage.setItem('hrt_fx_usd', JSON.stringify({ d: this.todayStamp(), rates: j.usd })); } catch (e) { /* storage full */ }
      if (this._fxKey === key) show(j.usd);
    } catch (e) {
      if (cache && cache.rates) show(cache.rates); // yesterday's rates beat none
      else if (this._fxKey === key) box.innerHTML = `<p class="country-muted">${escapeHTML(dict.country_offline)}</p>`;
    }
  },

  // Heads of state and government, current and previous, straight from Wikidata
  async loadCountryLeaders(c, lang, dict) {
    const box = document.getElementById('country-leaders');
    const key = c.qid;
    this._leadersKey = key;
    let cache = {};
    try { cache = JSON.parse(localStorage.getItem('hrt_country_leaders')) || {}; } catch (e) { cache = {}; }
    if (cache[key] && cache[key].d === this.todayStamp()) return this.renderLeaders(cache[key].rows, lang, dict);
    box.innerHTML = `<p class="country-muted">${escapeHTML(dict.country_loading)}</p>`;
    const q = `SELECT ?st ?kind ?p ?start ?end ?rank ?img ?tr ?en ?ar WHERE {
      { wd:${key} p:P35 ?st . ?st ps:P35 ?p ; wikibase:rank ?rank . BIND("hos" AS ?kind)
        OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end } }
      UNION { wd:${key} p:P6 ?st . ?st ps:P6 ?p ; wikibase:rank ?rank . BIND("hog" AS ?kind)
        OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end } }
      UNION { wd:${key} wdt:P1906 ?p . BIND("hosOffice" AS ?kind) }
      UNION { wd:${key} wdt:P1313 ?p . BIND("hogOffice" AS ?kind) }
      OPTIONAL { ?p wdt:P18 ?img }
      OPTIONAL { ?p rdfs:label ?tr FILTER(lang(?tr) = "tr") }
      OPTIONAL { ?p rdfs:label ?en FILTER(lang(?en) = "en") }
      OPTIONAL { ?p rdfs:label ?ar FILTER(lang(?ar) = "ar") }
    }`;
    try {
      const j = await MarketRates.fetchJSON('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q));
      const v = (b, k) => (b[k] ? b[k].value : '');
      const seen = new Set();
      const rows = [];
      for (const b of j.results.bindings) {
        const id = (v(b, 'st') || v(b, 'kind')) + v(b, 'p');
        if (seen.has(id) || /DeprecatedRank$/.test(v(b, 'rank'))) continue;
        seen.add(id);
        rows.push({
          k: v(b, 'kind'), p: v(b, 'p').split('/').pop(),
          s: v(b, 'start').slice(0, 10), e: v(b, 'end').slice(0, 10),
          pref: /PreferredRank$/.test(v(b, 'rank')),
          img: v(b, 'img').replace(/^http:/, 'https:'),
          n: { tr: v(b, 'tr'), en: v(b, 'en'), ar: v(b, 'ar') }
        });
      }
      Object.keys(cache).forEach(k => { if (cache[k].d !== this.todayStamp()) delete cache[k]; });
      cache[key] = { d: this.todayStamp(), rows };
      try { localStorage.setItem('hrt_country_leaders', JSON.stringify(cache)); } catch (e) { /* storage full */ }
      if (this._leadersKey === key) this.renderLeaders(rows, lang, dict);
    } catch (e) {
      if (this._leadersKey === key) box.innerHTML = `<p class="country-muted">${escapeHTML(dict.country_offline)}</p>`;
    }
  },

  renderLeaders(rows, lang, dict) {
    const box = document.getElementById('country-leaders');
    const label = (r) => r.n[lang] || r.n.en || r.n.tr || r.n.ar || '';
    const yr = (d) => (d ? String(Number(d.slice(0, 4))) : '');
    const office = (k) => { const r = rows.find(x => x.k === k); return r ? label(r) : ''; };
    const current = (k) => {
      let list = rows.filter(r => r.k === k && !r.e && label(r));
      if (list.some(r => r.pref)) list = list.filter(r => r.pref);
      return list.sort((a, b) => b.s.localeCompare(a.s)).slice(0, 2);
    };
    // Ended terms, most recent first, one line per person
    const previous = (k) => {
      const out = [];
      rows.filter(r => r.k === k && r.e && label(r)).sort((a, b) => b.e.localeCompare(a.e)).forEach(r => {
        if (!out.some(o => o.p === r.p)) out.push(r);
      });
      return out.slice(0, 8);
    };
    const hos = current('hos');
    const hog = current('hog');
    const person = (r, role, off) => {
      const initials = label(r).split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('');
      const photo = r.img
        ? `<img class="leader-photo" src="${escapeHTML(r.img)}?width=120" alt="" loading="lazy" referrerpolicy="no-referrer">`
        : `<span class="leader-photo leader-photo--none" aria-hidden="true">${escapeHTML(initials)}</span>`;
      return `<div class="leader">${photo}<div class="leader-text">
        <small>${escapeHTML(role)}${off ? ` · ${escapeHTML(off)}` : ''}</small>
        <strong>${escapeHTML(label(r))}</strong>
        ${r.s ? `<span>${escapeHTML(dict.country_since.replace('{y}', yr(r.s)))}</span>` : ''}
      </div></div>`;
    };
    let now = '';
    const both = hos.length === 1 && hog.length === 1 && hos[0].p === hog[0].p;
    if (both) now = person(hos[0], dict.country_hos_hog, office('hosOffice'));
    else {
      now = hos.map(r => person(r, dict.country_hos, hos.length === 1 ? office('hosOffice') : '')).join('')
        + hog.map(r => person(r, dict.country_hog, hog.length === 1 ? office('hogOffice') : '')).join('');
    }
    const list = (k, title, open) => {
      const items = previous(k);
      if (!items.length) return '';
      return `<details class="leader-history"${open ? ' open' : ''}><summary>${escapeHTML(title)}</summary><ol>
        ${items.map(r => `<li><span>${escapeHTML(label(r))}</span><span class="leader-years" dir="ltr">${r.s ? yr(r.s) : '…'}–${yr(r.e)}</span></li>`).join('')}
      </ol></details>`;
    };
    const html = `${now ? `<div class="leader-now">${now}</div>` : ''}${list('hos', dict.country_prev_hos, true)}${list('hog', dict.country_prev_hog, false)}`;
    box.innerHTML = html || `<p class="country-muted">–</p>`;
  },

  async loadCountrySummary(cc, lang, title) {
    const box = document.getElementById('country-summary');
    const key = `${cc}:${lang}:lead`;
    let cache = {};
    try { cache = JSON.parse(localStorage.getItem('hrt_country_cache')) || {}; } catch (e) { cache = {}; }
    const show = (text) => {
      box.textContent = text || '';
      box.hidden = !text;
    };
    if (cache[key]) return show(cache[key]);
    show('');
    this._countryKey = key;
    try {
      const res = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`);
      if (!res.ok) return;
      const data = await res.json();
      // The article's lead paragraph, capped at six sentences
      const text = (data.extract || '').split(/(?<=[.!?。])\s+/).slice(0, 6).join(' ');
      if (this._countryKey !== key) return; // moved to another day meanwhile
      show(text);
      Object.keys(cache).slice(0, -6).forEach(k => delete cache[k]); // keep a handful
      cache[key] = text;
      try { localStorage.setItem('hrt_country_cache', JSON.stringify(cache)); } catch (e) { /* storage full */ }
    } catch (e) { /* offline: the facts are enough */ }
  },


  setupJournalTab() {
    const moodMap = {
      "🤩": "awesome",
      "🙂": "good",
      "😐": "neutral",
      "😴": "tired",
      "😔": "bad"
    };

    const updateMoodTheme = (mood) => {
      const editorPanel = document.querySelector('.journal-editor-panel');
      if (editorPanel) {
        editorPanel.setAttribute('data-active-mood', moodMap[mood] || 'neutral');
      }
    };

    // Bind mood buttons
    const moodBtns = document.querySelectorAll('.mood-btn');
    moodBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        moodBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const mood = btn.getAttribute('data-mood');
        updateMoodTheme(mood);
      });
    });

    // Picking another date loads that day's entry
    this.dom.journalDateInput.addEventListener('change', () => {
      if (!this.dom.journalDateInput.value) return;
      STATE.activeDate = parseDateKey(this.dom.journalDateInput.value);
      this.loadDateData();
      this.renderJournal();
    });

    // Handle new button
    if (this.dom.journalNewBtn) {
      this.dom.journalNewBtn.addEventListener('click', () => {
        this.dom.journalForm.reset();
        this.dom.journalDateInput.value = formatDateKey(STATE.todayDate);
        moodBtns.forEach(b => b.classList.remove('active'));
        const defMood = document.querySelector('.mood-btn[data-mood="😐"]');
        if (defMood) defMood.classList.add('active');
        updateMoodTheme("😐");
        this.dom.journalDeleteBtn.hidden = true;
      });
    }

    // Handle delete button
    if (this.dom.journalDeleteBtn) {
      this.dom.journalDeleteBtn.addEventListener('click', () => {
        const dateKey = this.dom.journalDateInput.value;
        const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
        if (STATE.journal[dateKey] && confirm(dict.journal_delete_confirm)) {
          delete STATE.journal[dateKey];
          StorageManager.saveJournal();
          AudioFeedback.playSuccess();
          this.dom.journalNewBtn.click();
          this.renderJournal();
        }
      });
    }

    // Form Submit
    if (this.dom.journalForm) {
      this.dom.journalForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const dateKey = this.dom.journalDateInput.value;
        const content = this.dom.journalContentInput.value;
        const tags = this.dom.journalTagsInput.value;

        const activeBtn = document.querySelector('.mood-btn.active');
        const currentMood = activeBtn ? activeBtn.getAttribute('data-mood') : '😐';

        STATE.journal[dateKey] = {
          mood: currentMood,
          content: content,
          tags: tags,
          updatedAt: new Date().toISOString()
        };

        StorageManager.saveJournal();
        AudioFeedback.playSuccess();
        this.renderJournal();
        
        // Auto check checklist journal task
        const dayData = StorageManager.getDayState(dateKey);
        dayData.mind_log = true;
        StorageManager.saveDayState(dateKey, dayData);
        this.loadDateData();
      });
    }
  },

  renderJournal() {
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const activeDateKey = formatDateKey(STATE.activeDate);
    this.dom.journalActiveDateDisplay.textContent = CalendarEngine.getGregorianString(STATE.activeDate);
    this.dom.journalDateInput.value = activeDateKey;

    const moodMap = { "🤩": "awesome", "🙂": "good", "😐": "neutral", "😴": "tired", "😔": "bad" };
    const entry = STATE.journal[activeDateKey];
    const activeMood = entry ? entry.mood : "😐";

    this.dom.journalContentInput.value = entry ? entry.content : '';
    this.dom.journalTagsInput.value = entry ? (entry.tags || '') : '';
    this.dom.journalDeleteBtn.hidden = !entry;
    document.querySelectorAll('.mood-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-mood') === activeMood);
    });
    document.querySelector('.journal-editor-panel').setAttribute('data-active-mood', moodMap[activeMood] || 'neutral');

    const list = this.dom.journalHistoryList;
    list.innerHTML = '';
    const sortedKeys = Object.keys(STATE.journal).sort().reverse();
    if (sortedKeys.length === 0) {
      list.innerHTML = `<div class="empty-state">${dict.journal_empty}</div>`;
      return;
    }

    sortedKeys.forEach(k => {
      const item = STATE.journal[k];
      const content = item.content || '';
      const tags = (item.tags || '').split(',').map(t => t.trim()).filter(Boolean);
      const tagsHtml = tags.length
        ? tags.map(t => `<span class="journal-item-tag">${escapeHTML(t)}</span>`).join('')
        : `<span class="journal-item-tag">${dict.journal_no_tags}</span>`;

      const row = document.createElement('div');
      row.className = `journal-list-item ${k === activeDateKey ? 'active' : ''}`;
      row.setAttribute('data-mood-type', moodMap[item.mood] || 'neutral');
      row.innerHTML = `
        <div class="item-header">
          <span>${parseDateKey(k).toLocaleDateString(appLocale(), { day: 'numeric', month: 'short', year: 'numeric' })}</span>
          <span class="item-mood">${escapeHTML(item.mood || '')}</span>
        </div>
        <h4>${escapeHTML(content.substring(0, 60))}${content.length > 60 ? '…' : ''}</h4>
        <div class="item-tags-container">${tagsHtml}</div>
      `;
      row.addEventListener('click', () => {
        STATE.activeDate = parseDateKey(k);
        this.loadDateData();
        this.renderJournal();
      });
      list.appendChild(row);
    });
  },

  setupFinanceTab() {
    // 1. Tab switches
    const tabButtons = document.querySelectorAll('.fin-subtab-btn');
    tabButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        tabButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        STATE.financeActiveSubTab = btn.getAttribute('data-subtab');
        
        // Hide/show views
        document.querySelectorAll('.finflow-view-pane').forEach(p => p.classList.remove('active'));
        const activePane = document.getElementById(`fin-view-${STATE.financeActiveSubTab}`);
        if (activePane) activePane.classList.add('active');
        
        this.renderFinance();
      });
    });

    // 2. Month controls
    const prevBtn = document.getElementById('fin-prev-month');
    const nextBtn = document.getElementById('fin-next-month');
    
    if (prevBtn && nextBtn) {
      const shiftMonth = (direction) => {
        if (!STATE.financeActiveMonth) {
          STATE.financeActiveMonth = formatDateKey(STATE.activeDate).substring(0, 7);
        }
        let [year, month] = STATE.financeActiveMonth.split('-').map(Number);
        month += direction;
        if (month === 0) {
          month = 12;
          year -= 1;
        } else if (month === 13) {
          month = 1;
          year += 1;
        }
        STATE.financeActiveMonth = `${year}-${String(month).padStart(2, '0')}`;
        this.renderFinance();
      };
      
      prevBtn.addEventListener('click', () => shiftMonth(-1));
      nextBtn.addEventListener('click', () => shiftMonth(1));
    }

    // 3. Add Transaction Modal Controls
    const addTrigger = document.getElementById('fin-add-tx-trigger');
    const modal = document.getElementById('fin-tx-modal');
    const modalClose = document.getElementById('fin-modal-close');
    const modalCancel = document.getElementById('fin-modal-cancel-btn');
    
    if (addTrigger && modal) {
      addTrigger.addEventListener('click', () => {
        // Reset and prefill modal fields
        const dateInput = document.getElementById('fin-date-input');
        if (dateInput) dateInput.value = formatDateKey(new Date());
        
        // Populate category grid for default type (expense)
        STATE.financeSelectedTxType = 'expense';
        STATE.financeSelectedCategory = '';
        
        const typeBtns = modal.querySelectorAll('.fin-modal-type-switcher .type-btn');
        typeBtns.forEach(b => {
          if (b.getAttribute('data-type') === 'expense') b.classList.add('active');
          else b.classList.remove('active');
        });
        
        document.getElementById('fin-target-account-group').classList.add('hidden');
        document.getElementById('fin-modal-category-group').classList.remove('hidden');
        document.querySelector('#fin-modal-source-account-group label').setAttribute('data-i18n', 'finance_account');
        const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
        document.querySelector('#fin-modal-source-account-group label').textContent = dict.finance_account || 'Account';
        
        this.renderFinanceModalCategories();
        modal.classList.add('active');
      });
    }
    
    const closeModal = () => {
      if (modal) modal.classList.remove('active');
    };
    if (modalClose) modalClose.addEventListener('click', closeModal);
    if (modalCancel) modalCancel.addEventListener('click', closeModal);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
      });
    }

    // 4. Modal Type Switcher
    if (modal) {
      const typeBtns = modal.querySelectorAll('.fin-modal-type-switcher .type-btn');
      typeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          typeBtns.forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          STATE.financeSelectedTxType = btn.getAttribute('data-type');
          STATE.financeSelectedCategory = '';
          
          const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
          
          // Target account vs Category display logic
          const targetGroup = document.getElementById('fin-target-account-group');
          const categoryGroup = document.getElementById('fin-modal-category-group');
          const sourceLabel = document.querySelector('#fin-modal-source-account-group label');
          
          if (STATE.financeSelectedTxType === 'transfer') {
            if (targetGroup) targetGroup.classList.remove('hidden');
            if (categoryGroup) categoryGroup.classList.add('hidden');
            if (sourceLabel) {
              sourceLabel.setAttribute('data-i18n', 'fin_source_account');
              sourceLabel.textContent = dict.fin_source_account || "From Account";
            }
          } else {
            if (targetGroup) targetGroup.classList.add('hidden');
            if (categoryGroup) categoryGroup.classList.remove('hidden');
            if (sourceLabel) {
              if (STATE.financeSelectedTxType === 'income') {
                sourceLabel.setAttribute('data-i18n', 'fin_target_account');
                sourceLabel.textContent = dict.fin_target_account || 'To Account';
              } else {
                sourceLabel.setAttribute('data-i18n', 'fin_source_account');
                sourceLabel.textContent = dict.fin_source_account || 'From Account';
              }
            }
            this.renderFinanceModalCategories();
          }
        });
      });
    }

    // Amount suffix and the "amount received" field follow the chosen accounts
    ['fin-account-select', 'fin-target-account-select'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', () => this.updateTxCurrencyUI());
    });
    document.querySelectorAll('.fin-modal-type-switcher .type-btn').forEach(b => b.addEventListener('click', () => this.updateTxCurrencyUI()));
    AccountPicker.enhance(document.getElementById('fin-account-select'));
    AccountPicker.enhance(document.getElementById('fin-target-account-select'));
    const txModalEl = document.getElementById('fin-tx-modal');
    if (txModalEl) {
      new MutationObserver(() => {
        if (txModalEl.classList.contains('active')) {
          this.updateTxCurrencyUI();
          this.updateTxItemsSum();
          return;
        }
        // Closed: the next opening starts as a new transaction
        AccountPicker.closeAll();
        STATE.financeEditingId = null;
        this.resetTxItems();
        this.renderPeriodSummary();
        document.getElementById('fin-items-group').hidden = false;
        const title = document.getElementById('fin-modal-title');
        title.textContent = (TRANSLATIONS[STATE.language] || TRANSLATIONS.en).finance_new_tx;
      }).observe(txModalEl, { attributes: true, attributeFilter: ['class'] });
    }
    document.getElementById('fin-items-add').addEventListener('click', () => {
      this.addTxItemRow().querySelector('.tx-item-name').focus();
    });
    document.getElementById('fin-amount-input').addEventListener('input', () => this.updateTxItemsSum());
    // Items belong to expenses and income, not transfers
    document.querySelectorAll('.fin-modal-type-switcher .type-btn').forEach(b => b.addEventListener('click', () => {
      document.getElementById('fin-items-group').hidden = b.getAttribute('data-type') === 'transfer';
    }));

    // 5. Submit transaction form
    const form = document.getElementById('finance-transaction-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
        let amount = parseFloat(document.getElementById('fin-amount-input').value);
        const account = document.getElementById('fin-account-select').value;
        const targetAccount = document.getElementById('fin-target-account-select').value;
        const dateVal = document.getElementById('fin-date-input').value;
        const description = document.getElementById('fin-desc-input').value;
        const selectedType = STATE.financeSelectedTxType;
        let category = STATE.financeSelectedCategory;

        // Sub-items ("Su 100, Ekmek 50"): with no amount typed, their total is the amount
        const items = selectedType === 'transfer' ? [] : this.readTxItems();
        const itemsTotal = items.reduce((sum, it) => sum + (it.amount || 0), 0);
        if ((isNaN(amount) || amount <= 0) && itemsTotal > 0) amount = itemsTotal;
        if (isNaN(amount) || amount <= 0) return;
        if (itemsTotal > amount + 0.001) {
          alert(dict.fin_items_over);
          return;
        }
        let targetAmount = amount;

        if (selectedType !== 'transfer' && !category) {
          alert(dict.fin_select_category || "Please select a category!");
          return;
        }
        if (selectedType === 'transfer') {
          category = "Transfer";
          if (account === targetAccount) {
            alert(dict.alert_same_accounts || "Source and target accounts cannot be the same!");
            return;
          }
          if (accCurrency(account) !== accCurrency(targetAccount)) {
            const targetInput = document.getElementById('fin-target-amount-input');
            targetAmount = parseFloat((targetInput.value || '').replace(',', '.'));
            if (isNaN(targetAmount) || targetAmount <= 0) {
              targetInput.focus();
              return;
            }
          }
        }

        // Editing: take the old transaction's effect off the balances first, keep its id and place
        const editing = STATE.financeEditingId
          ? STATE.finance.transactions.find(t => t.id === STATE.financeEditingId)
          : null;
        if (editing) this.reverseTx(editing);

        if (selectedType === 'transfer') {
          STATE.finance.accounts[account].balance -= amount;
          STATE.finance.accounts[targetAccount].balance += targetAmount;
          delete STATE.finance.accounts[targetAccount].seed;
        } else if (selectedType === 'expense') {
          STATE.finance.accounts[account].balance -= amount;
        } else if (selectedType === 'income') {
          STATE.finance.accounts[account].balance += amount;
        }
        delete STATE.finance.accounts[account].seed;

        const newTx = {
          id: editing ? editing.id : 'tx-' + Date.now(),
          date: dateVal,
          type: selectedType,
          amount: amount,
          category: category,
          account: account,
          targetAccount: selectedType === 'transfer' ? targetAccount : '',
          currency: accCurrency(account),
          ...(selectedType === 'transfer' && accCurrency(account) !== accCurrency(targetAccount) ? { targetAmount } : {}),
          ...(items.length ? { items } : {}),
          description: description || (items.length ? items.map(it => it.name).filter(Boolean).join(', ') : '') || dict[catInfo(category, selectedType).id] || category
        };

        if (editing) {
          STATE.finance.transactions[STATE.finance.transactions.indexOf(editing)] = newTx;
        } else {
          STATE.finance.transactions.push(newTx);
        }
        StorageManager.saveFinance();
        AudioFeedback.playSuccess();
        
        // Auto check checklist finance task
        const dayData = StorageManager.getDayState(dateVal);
        dayData.fin_flow = true;
        if (selectedType === 'expense') delete dayData.no_spend;
        StorageManager.saveDayState(dateVal, dayData);
        this.loadDateData();
        
        // Close modal, reset form & re-render
        closeModal();
        form.reset();
        this.renderFinance();
        this.renderToday();
      });
    }

    // 6. Summary Toggle (Expense vs Income chart)
    const toggleExpense = document.getElementById('fin-summary-toggle-expense');
    const toggleIncome = document.getElementById('fin-summary-toggle-income');
    if (toggleExpense && toggleIncome) {
      toggleExpense.addEventListener('click', () => {
        toggleExpense.classList.add('active');
        toggleIncome.classList.remove('active');
        STATE.financeSummaryToggleType = 'expense';
        this.renderFinanceSummary();
      });
      toggleIncome.addEventListener('click', () => {
        toggleIncome.classList.add('active');
        toggleExpense.classList.remove('active');
        STATE.financeSummaryToggleType = 'income';
        this.renderFinanceSummary();
      });
    }

    // 7. Amount keypad
    const txKeypadEl = document.getElementById('fin-tx-keypad');
    if (this.dom.finAmountInput && txKeypadEl) {
      setupKeypad(this.dom.finAmountInput, txKeypadEl, () => {
        if (this.dom.financeForm) this.dom.financeForm.requestSubmit();
      });
    }

    // 8. Add/Edit Account Modal Controls
    const addAccountBtn = document.getElementById('fin-add-account-btn');
    const accountModal = document.getElementById('fin-account-modal');
    const accountForm = document.getElementById('finance-account-form');
    const accountModalClose = document.getElementById('fin-account-modal-close');
    const accountModalCancel = document.getElementById('fin-account-cancel-btn');
    const accountModalDelete = document.getElementById('fin-account-delete-btn');
    const accountKeyInput = document.getElementById('fin-account-key-hidden');
    const accountNameInput = document.getElementById('fin-account-name-input');
    const accountBalanceInput = document.getElementById('fin-account-balance-input');

    const closeAccountModal = () => {
      if (accountModal) accountModal.classList.remove('active');
    };

    if (accountModalClose) accountModalClose.addEventListener('click', closeAccountModal);
    if (accountModalCancel) accountModalCancel.addEventListener('click', closeAccountModal);
    if (accountModal) {
      accountModal.addEventListener('click', (e) => {
        if (e.target === accountModal) closeAccountModal();
      });
    }

    // Bank and currency pickers
    const bankPicker = document.getElementById('fin-bank-picker');
    if (bankPicker) {
      bankPicker.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-bank]');
        if (btn) this.setAccountPickers(btn.dataset.bank, null);
      });
    }
    const currencyPicker = document.getElementById('fin-currency-picker');
    if (currencyPicker) {
      currencyPicker.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-currency]');
        if (btn) this.setAccountPickers(null, btn.dataset.currency);
      });
    }

    // Opening modal for Add Account
    if (addAccountBtn && accountModal) {
      addAccountBtn.addEventListener('click', () => {
        if (accountKeyInput) accountKeyInput.value = ''; // empty means create new
        if (accountNameInput) accountNameInput.value = '';
        if (accountBalanceInput) accountBalanceInput.value = '';
        this.setAccountPickers('other', 'TRY');
        


        // Set title
        const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
        const titleEl = document.getElementById('fin-account-modal-title');
        if (titleEl) titleEl.textContent = dict.fin_add_account || 'Add Account';
        
        if (accountModalDelete) accountModalDelete.hidden = true;
        accountModal.classList.add('active');
        setTimeout(() => { if (accountNameInput) accountNameInput.focus(); }, 150);
      });
    }

    // Form submit handler (Create / Edit)
    if (accountForm) {
      accountForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const key = accountKeyInput.value;
        const name = accountNameInput.value.trim();
        const rawBalance = (accountBalanceInput.value || '').replace(/\s/g, '').replace(',', '.');
        const balance = parseFloat(rawBalance);
        const bank = document.getElementById('fin-account-bank-input').value || 'other';
        const currency = document.getElementById('fin-account-currency-input').value || 'TRY';

        if (!name) {
          accountNameInput.focus();
          accountNameInput.style.borderColor = 'var(--danger)';
          setTimeout(() => { accountNameInput.style.borderColor = ''; }, 1500);
          return;
        }
        if (isNaN(balance)) {
          accountBalanceInput.focus();
          accountBalanceInput.style.borderColor = 'var(--danger)';
          setTimeout(() => { accountBalanceInput.style.borderColor = ''; }, 1500);
          return;
        }

        if (key) {
          const acc = STATE.finance.accounts[key];
          if (acc) {
            // Past transactions keep the currency they were made in
            if (accCurrency(key) !== currency) {
              STATE.finance.transactions.forEach(tx => {
                if (tx.account === key && !tx.currency) tx.currency = accCurrency(key);
              });
            }
            Object.assign(acc, { name, balance, bank, currency });
            delete acc.icon;
            delete acc.seed;
          }
        } else {
          const newKey = 'acc_' + Date.now();
          STATE.finance.accounts[newKey] = { name, balance, bank, currency };
        }

        StorageManager.saveFinance();
        AudioFeedback.playSuccess();
        this.renderFinance();
        this.renderToday();
        closeAccountModal();
      });
    }

    // Delete Button handler
    if (accountModalDelete) {
      accountModalDelete.addEventListener('click', () => {
        const key = accountKeyInput.value;
        if (!key || !STATE.finance.accounts[key]) return;

        const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
        const confirmMsg = dict.fin_confirm_delete_account || 'Are you sure you want to delete this account?';
        if (confirm(confirmMsg)) {
          delete STATE.finance.accounts[key];
          StorageManager.saveFinance();
          AudioFeedback.playSuccess();
          this.renderFinance();
          this.renderToday();
          closeAccountModal();
        }
      });
    }
  },

  renderFinanceModalCategories() {
    const grid = document.getElementById('fin-modal-category-grid');
    if (!grid) return;
    grid.innerHTML = '';
    
    const type = STATE.financeSelectedTxType || 'expense';
    const list = FINANCE_CATEGORIES[type] || [];
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    
    list.forEach(cat => {
      const item = document.createElement('div');
      item.className = 'category-grid-item';
      if (STATE.financeSelectedCategory === cat.val) {
        item.classList.add('selected');
      }
      
      const localizedLabel = dict[cat.id] || cat.val;
      
      item.innerHTML = `
        <div class="badge" style="background:${cat.color}22; color:${cat.color};">${catIcon(cat)}</div>
        <span class="cat-label">${localizedLabel}</span>
      `;
      
      item.addEventListener('click', () => {
        document.querySelectorAll('#fin-modal-category-grid .category-grid-item').forEach(el => el.classList.remove('selected'));
        item.classList.add('selected');
        STATE.financeSelectedCategory = cat.val;
      });
      
      grid.appendChild(item);
    });
  },

  renderFinance() {
    const activeDateKey = formatDateKey(STATE.activeDate);
    if (!STATE.financeActiveMonth) {
      STATE.financeActiveMonth = activeDateKey.substring(0, 7);
    }
    if (!STATE.financeActiveSubTab) {
      STATE.financeActiveSubTab = 'daily';
    }
    if (!STATE.financeSummaryToggleType) {
      STATE.financeSummaryToggleType = 'expense';
    }

    // Set month title
    const monthTitle = document.getElementById('fin-current-month');
    if (monthTitle) {
      const [year, month] = STATE.financeActiveMonth.split('-');
      const monthNames = {
        en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
        tr: ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"],
        ar: ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"]
      };
      const langNames = monthNames[STATE.language] || monthNames.en;
      monthTitle.textContent = `${langNames[Number(month) - 1]} ${year}`;
    }

    // Populate standard select boxes in modal
    const sourceSelect = document.getElementById('fin-account-select');
    const targetSelect = document.getElementById('fin-target-account-select');
    if (sourceSelect && targetSelect) {
      const accounts = STATE.finance.accounts;
      const accountsMarkup = BANK_ORDER.map(b => {
        const keys = Object.keys(accounts).filter(k => accountBank(k) === b);
        if (!keys.length) return '';
        const options = keys.map(k => `<option value="${escapeHTML(k)}">${escapeHTML(accounts[k].name)} · ${escapeHTML(formatMoney(accounts[k].balance, 0, accCurrency(k)))}</option>`).join('');
        return `<optgroup label="${escapeHTML(bankName(b))}">${options}</optgroup>`;
      }).join('');
      [sourceSelect, targetSelect].forEach(sel => {
        const prev = sel.value;
        sel.innerHTML = accountsMarkup;
        if (prev && accounts[prev]) sel.value = prev;
      });
      this.updateTxCurrencyUI();
    }

    // Call sub-view renderer
    if (STATE.financeActiveSubTab === 'daily') {
      this.renderFinanceDaily();
    } else if (STATE.financeActiveSubTab === 'calendar') {
      this.renderFinanceCalendar();
    } else if (STATE.financeActiveSubTab === 'summary') {
      this.renderFinanceSummary();
    } else if (STATE.financeActiveSubTab === 'accounts') {
      this.renderFinanceAccounts();
    }
  },

  // "No spending" marks live on the day record (hrt_db), so they sync and back up with the day.
  isNoSpendDay(dateKey) {
    return !!(STATE.db[dateKey] && STATE.db[dateKey].no_spend === true);
  },

  hasExpense(dateKey) {
    return STATE.finance.transactions.some(tx => tx.date === dateKey && tx.type === 'expense');
  },

  setNoSpendDay(dateKey, on) {
    const dayData = StorageManager.getDayState(dateKey);
    if (on) {
      dayData.no_spend = true;
      dayData.fin_flow = true; // a no-spend day counts as finances logged
    } else {
      delete dayData.no_spend;
      if (!STATE.finance.transactions.some(tx => tx.date === dateKey)) dayData.fin_flow = false;
    }
    StorageManager.saveDayState(dateKey, dayData);
    AudioFeedback.playSuccess();
    this.loadDateData();
    this.renderFinance();
    this.renderToday();
  },

  renderNoSpendCard() {
    const box = document.getElementById('fin-nospend');
    if (!box) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const todayKey = formatDateKey(STATE.todayDate);
    const yesterday = new Date(STATE.todayDate);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = formatDateKey(yesterday);
    const month = STATE.financeActiveMonth;
    const count = Object.keys(STATE.db).filter(k => k.startsWith(month) && this.isNoSpendDay(k) && !this.hasExpense(k)).length;
    const spentToday = this.hasExpense(todayKey);
    const markedToday = this.isNoSpendDay(todayKey) && !spentToday;

    if (spentToday && !count) { box.hidden = true; return; }
    box.hidden = false;
    box.classList.toggle('is-done', markedToday);
    let title;
    let actions = '';
    if (spentToday) {
      title = dict.fin_nospend_month;
    } else if (markedToday) {
      title = `✓ ${dict.fin_nospend_done}`;
      actions = `<button type="button" class="link-btn" data-nospend="${todayKey}" data-on="0">${dict.fin_nospend_undo}</button>`;
    } else {
      title = dict.fin_nospend_ask;
      actions = `<button type="button" class="btn btn-primary" data-nospend="${todayKey}" data-on="1">${dict.fin_nospend_btn}</button>`;
    }
    if (!this.isNoSpendDay(yesterdayKey) && !this.hasExpense(yesterdayKey)) {
      actions += `<button type="button" class="link-btn" data-nospend="${yesterdayKey}" data-on="1">${dict.fin_nospend_yesterday}</button>`;
    }
    const sub = count ? `<small>${dict.fin_nospend_count.replace('{n}', count)}</small>` : '';
    box.innerHTML = `<div class="fin-nospend-text"><strong>${title}</strong>${sub}</div>${actions ? `<div class="fin-nospend-actions">${actions}</div>` : ''}`;
    box.querySelectorAll('[data-nospend]').forEach(btn => {
      btn.addEventListener('click', () => this.setNoSpendDay(btn.dataset.nospend, btn.dataset.on === '1'));
    });
  },

  renderFinanceDaily() {
    const dailyList = document.getElementById('fin-daily-grouped-list');
    if (!dailyList) return;
    dailyList.innerHTML = '';
    this.renderNoSpendCard();

    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const monthlyTxs = STATE.finance.transactions.filter(tx => tx.date.startsWith(STATE.financeActiveMonth));
    
    // Sort transactions descending by date
    const grouped = {};
    monthlyTxs.forEach(tx => {
      if (!grouped[tx.date]) grouped[tx.date] = [];
      grouped[tx.date].push(tx);
    });
    // Days marked "no spending" without transactions still get a row in the list
    Object.keys(STATE.db).forEach(k => {
      if (k.startsWith(STATE.financeActiveMonth) && this.isNoSpendDay(k) && !grouped[k]) grouped[k] = [];
    });

    // Monthly totals
    const totalIncome = sumByCurrency(monthlyTxs.filter(tx => tx.type === 'income'));
    const totalExpense = sumByCurrency(monthlyTxs.filter(tx => tx.type === 'expense'));
    const netTotal = {};
    CURRENCY_ORDER.forEach(c => {
      if (totalIncome[c] || totalExpense[c]) netTotal[c] = (totalIncome[c] || 0) - (totalExpense[c] || 0);
    });

    const localeCode = appLocale();
    document.getElementById('fin-daily-summary-income').innerHTML = moneyLinesHTML(totalIncome);
    document.getElementById('fin-daily-summary-expense').innerHTML = moneyLinesHTML(totalExpense);
    document.getElementById('fin-daily-summary-total').innerHTML = moneyLinesHTML(netTotal);

    const sortedDates = Object.keys(grouped).sort().reverse();
    if (sortedDates.length === 0) {
      dailyList.innerHTML = `<div class="empty-state">${dict.finance_empty || 'No transactions recorded for this month.'}</div>`;
      return;
    }

    sortedDates.forEach(dateStr => {
      const txs = grouped[dateStr];
      const dayIncome = txs.filter(tx => tx.type === 'income').reduce((sum, tx) => sum + tx.amount, 0);
      const dayExpense = txs.filter(tx => tx.type === 'expense').reduce((sum, tx) => sum + tx.amount, 0);

      // Parse date to show day of week
      const dateObj = parseDateKey(dateStr);
      const daysOfWeek = {
        en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
        tr: ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"],
        ar: ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"]
      };
      const dayName = daysOfWeek[STATE.language] ? daysOfWeek[STATE.language][dateObj.getDay()] : daysOfWeek.en[dateObj.getDay()];
      const dayNum = dateStr.substring(8, 10);

      const groupEl = document.createElement('div');
      groupEl.className = 'fin-daily-group';

      let headerSums = '';
      const dayInc = sumByCurrency(txs.filter(tx => tx.type === 'income'));
      const dayExp = sumByCurrency(txs.filter(tx => tx.type === 'expense'));
      CURRENCY_ORDER.forEach(c => {
        if (dayInc[c]) headerSums += `<span class="day-income" dir="ltr">+${formatMoney(dayInc[c], 0, c)}</span>`;
      });
      CURRENCY_ORDER.forEach(c => {
        if (dayExp[c]) headerSums += `<span class="day-expense" dir="ltr">-${formatMoney(dayExp[c], 0, c)}</span>`;
      });

      groupEl.innerHTML = `
        <div class="fin-daily-group-header">
          <div class="fin-daily-group-date">
            <span class="day-num">${dayNum}</span>
            <span class="day-name">${dayName}</span>
          </div>
          <div class="fin-daily-group-sums">
            ${headerSums}
          </div>
        </div>
        <div class="fin-daily-tx-list"></div>
      `;

      const listContainer = groupEl.querySelector('.fin-daily-tx-list');
      if (this.isNoSpendDay(dateStr) && dayExpense === 0) {
        listContainer.insertAdjacentHTML('beforeend', `<div class="fin-nospend-row">✓ ${dict.fin_nospend_day}</div>`);
      }
      txs.forEach(tx => {
        const itemEl = document.createElement('div');
        itemEl.className = 'fin-daily-tx-item';

        const cat = catInfo(tx.category, tx.type);
        const localizedCatLabel = dict[cat.id] || cat.val;
        const localizedAccName = accountLabel(tx.account);
        const localizedTargetName = tx.targetAccount ? accountLabel(tx.targetAccount) : '';

        let amtClass = 'expense';
        let amtPrefix = '-';
        if (tx.type === 'income') {
          amtClass = 'income';
          amtPrefix = '+';
        } else if (tx.type === 'transfer') {
          amtClass = 'transfer';
          amtPrefix = '⇄';
        }

        itemEl.innerHTML = `
          <div class="fin-daily-tx-left">
            <div class="fin-daily-tx-icon-badge" style="background:${cat.color}15; color:${cat.color};">${catIcon(cat)}</div>
            <div class="fin-daily-tx-details">
              <span class="fin-daily-tx-desc">${escapeHTML(tx.description)}</span>
              <div class="fin-daily-tx-sub">
                <span class="acc-tag">${escapeHTML(localizedAccName)}${tx.targetAccount ? ' → ' + escapeHTML(localizedTargetName) : ''}</span>
                <span>${escapeHTML(localizedCatLabel)}</span>
              </div>
              ${tx.items && tx.items.length ? `<ul class="fin-tx-items">${tx.items.map(it => `<li><span>${escapeHTML(it.name || '–')}</span>${it.amount ? `<b dir="ltr">${formatMoney(it.amount, 2, txCurrency(tx))}</b>` : ''}</li>`).join('')}</ul>` : ''}
            </div>
          </div>
          <div class="fin-daily-tx-right">
            <span class="fin-daily-tx-amount ${amtClass}" dir="ltr">${amtPrefix}${formatMoney(tx.amount, 2, txCurrency(tx))}${tx.targetAmount ? ` → ${formatMoney(tx.targetAmount, 2, accCurrency(tx.targetAccount))}` : ''}</span>
            <button type="button" class="fin-daily-tx-delete-btn" aria-label="${dict.journal_delete}">&times;</button>
          </div>
        `;

        // Tap a transaction to edit it (and add its items)
        itemEl.tabIndex = 0;
        itemEl.setAttribute('role', 'button');
        itemEl.setAttribute('aria-label', `${dict.fin_edit_tx}: ${tx.description || localizedCatLabel}`);
        const edit = (e) => {
          if (e.target.closest('.fin-daily-tx-delete-btn')) return;
          this.openTxEditor(tx);
        };
        itemEl.addEventListener('click', edit);
        itemEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && e.target === itemEl) edit(e);
        });

        itemEl.querySelector('.fin-daily-tx-delete-btn').addEventListener('click', () => {
          if (confirm(dict.fin_delete_tx_confirm || 'Are you sure you want to delete this transaction?')) {
            if (tx.type === 'expense') {
              if (STATE.finance.accounts[tx.account]) {
                STATE.finance.accounts[tx.account].balance += tx.amount;
              }
            } else if (tx.type === 'income') {
              if (STATE.finance.accounts[tx.account]) {
                STATE.finance.accounts[tx.account].balance -= tx.amount;
              }
            } else if (tx.type === 'transfer') {
              if (STATE.finance.accounts[tx.account]) {
                STATE.finance.accounts[tx.account].balance += tx.amount;
              }
              if (STATE.finance.accounts[tx.targetAccount]) {
                STATE.finance.accounts[tx.targetAccount].balance -= (tx.targetAmount || tx.amount);
              }
            }

            STATE.finance.transactions = STATE.finance.transactions.filter(x => x.id !== tx.id);
            StorageManager.saveFinance();
            AudioFeedback.playSuccess();
            this.renderFinance();
            this.renderToday();
          }
        });

        listContainer.appendChild(itemEl);
      });

      dailyList.appendChild(groupEl);
    });
  },

  renderFinanceCalendar() {
    const daysGrid = document.getElementById('fin-calendar-days');
    if (!daysGrid) return;
    daysGrid.innerHTML = '';

    const [year, month] = STATE.financeActiveMonth.split('-').map(Number);
    const firstDayDate = new Date(year, month - 1, 1);
    let startDayIdx = firstDayDate.getDay(); 
    startDayIdx = startDayIdx === 0 ? 6 : startDayIdx - 1; // shift Sunday to index 6

    const totalDays = new Date(year, month, 0).getDate();
    
    // Add empty cell offsets for Monday layout
    for (let i = 0; i < startDayIdx; i++) {
      const emptyCell = document.createElement('div');
      emptyCell.className = 'fin-calendar-day-cell other-month';
      daysGrid.appendChild(emptyCell);
    }

    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const modal = document.getElementById('fin-tx-modal');

    // Fill days
    for (let day = 1; day <= totalDays; day++) {
      const dayStr = String(day).padStart(2, '0');
      const dateKey = `${year}-${String(month).padStart(2, '0')}-${dayStr}`;
      
      const dayTxs = STATE.finance.transactions.filter(tx => tx.date === dateKey);
      const dayIncome = dayTxs.filter(tx => tx.type === 'income').reduce((sum, tx) => sum + tx.amount, 0);
      const dayExpense = dayTxs.filter(tx => tx.type === 'expense').reduce((sum, tx) => sum + tx.amount, 0);

      const cell = document.createElement('div');
      cell.className = 'fin-calendar-day-cell';
      
      const todayKey = formatDateKey(new Date());
      if (dateKey === todayKey) cell.classList.add('today');

      let valuesMarkup = '';
      const compact = (map, sign, cls) => CURRENCY_ORDER.filter(c => map[c])
        .map(c => `<span class="${cls}" dir="ltr">${sign}${c === 'TRY' ? '' : CURRENCIES[c].short}${Math.round(map[c])}</span>`).join('');
      valuesMarkup += compact(sumByCurrency(dayTxs.filter(tx => tx.type === 'income')), '+', 'income-val');
      valuesMarkup += compact(sumByCurrency(dayTxs.filter(tx => tx.type === 'expense')), '-', 'expense-val');
      if (dayExpense === 0 && this.isNoSpendDay(dateKey)) valuesMarkup += `<span class="nospend-val" title="${dict.fin_nospend_day}">✓ 0</span>`;

      cell.innerHTML = `
        <span class="fin-calendar-day-num">${day}</span>
        <div class="fin-calendar-day-values">
          ${valuesMarkup}
        </div>
      `;

      cell.addEventListener('click', () => {
        // Prefill modal form with selected date
        const dateInput = document.getElementById('fin-date-input');
        if (dateInput) dateInput.value = dateKey;
        
        STATE.financeSelectedTxType = 'expense';
        STATE.financeSelectedCategory = '';
        
        const typeBtns = document.querySelectorAll('.fin-modal-type-switcher .type-btn');
        typeBtns.forEach(b => {
          if (b.getAttribute('data-type') === 'expense') b.classList.add('active');
          else b.classList.remove('active');
        });
        
        document.getElementById('fin-target-account-group').classList.add('hidden');
        document.getElementById('fin-modal-category-group').classList.remove('hidden');
        document.querySelector('#fin-modal-source-account-group label').textContent = dict.finance_account || 'Account';
        
        this.renderFinanceModalCategories();
        if (modal) modal.classList.add('active');
      });

      daysGrid.appendChild(cell);
    }
  },

  renderFinanceSummary() {
    const categoryList = document.getElementById('fin-summary-category-list');
    const svg = document.getElementById('fin-donut-chart-svg');
    if (!categoryList || !svg) return;

    categoryList.innerHTML = '';
    // Clear segments except background circle
    const circles = svg.querySelectorAll('circle');
    circles.forEach((c, idx) => {
      if (idx > 0) c.remove();
    });

    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const type = STATE.financeSummaryToggleType || 'expense';
    const monthlyTxs = STATE.finance.transactions.filter(tx => tx.date.startsWith(STATE.financeActiveMonth));
    const curs = CURRENCY_ORDER.filter(c => monthlyTxs.some(tx => tx.type === type && txCurrency(tx) === c));
    if (!curs.includes(STATE.financeSummaryCurrency)) STATE.financeSummaryCurrency = curs[0] || 'TRY';
    const summaryCur = STATE.financeSummaryCurrency;
    this.renderSummaryCurrencySwitch(curs);
    const targetTxs = monthlyTxs.filter(tx => tx.type === type && txCurrency(tx) === summaryCur);

    const titleHeader = document.getElementById('fin-summary-category-header');
    if (titleHeader) {
      titleHeader.textContent = type === 'expense' ? (dict.finance_category_title || "Expenses by Category") : (dict.finance_monthly_income || "Inflow by Category");
    }

    const labelCenter = document.getElementById('fin-donut-center-label');
    if (labelCenter) {
      labelCenter.textContent = type === 'expense' ? (dict.finance_tx_expense || "Expense") : (dict.finance_tx_income || "Income");
    }

    const catTotals = {};
    targetTxs.forEach(tx => {
      catTotals[tx.category] = (catTotals[tx.category] || 0) + tx.amount;
    });

    const totalSum = targetTxs.reduce((sum, tx) => sum + tx.amount, 0);
    const centerPercent = document.getElementById('fin-donut-center-percent');
    const localeCode = appLocale();
    if (centerPercent) {
      centerPercent.textContent = formatMoney(totalSum, 0, summaryCur);
    }

    if (totalSum === 0) {
      categoryList.innerHTML = `<div class="empty-state">${dict.finance_empty || 'No transactions recorded.'}</div>`;
      return;
    }

    // Sort categories descending
    const list = FINANCE_CATEGORIES[type] || [];
    const sortedCats = list
      .map(c => ({
        ...c,
        total: catTotals[c.val] || 0,
        percent: totalSum > 0 ? ((catTotals[c.val] || 0) / totalSum) * 100 : 0
      }))
      .filter(c => c.total > 0)
      .sort((a, b) => b.total - a.total);

    const r = 70;
    const circumference = 2 * Math.PI * r; // 439.8
    let accumulatedPercent = 0;

    sortedCats.forEach(cat => {
      // SVG segment
      const segment = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      segment.setAttribute('cx', '100');
      segment.setAttribute('cy', '100');
      segment.setAttribute('r', String(r));
      segment.setAttribute('fill', 'transparent');
      segment.setAttribute('stroke', cat.color);
      segment.setAttribute('stroke-width', '20');
      
      const strokeDasharray = `${(cat.percent / 100) * circumference} ${circumference}`;
      const strokeDashoffset = String(circumference - (accumulatedPercent / 100) * circumference + (circumference / 4));
      
      segment.setAttribute('stroke-dasharray', strokeDasharray);
      segment.setAttribute('stroke-dashoffset', strokeDashoffset);
      svg.appendChild(segment);
      
      accumulatedPercent += cat.percent;

      // Info list item
      // Tap a category (in the list or on the chart) to see what is inside it
      const isOpen = STATE.financeOpenCat === cat.val;
      const toggleCat = () => {
        STATE.financeOpenCat = isOpen ? null : cat.val;
        this.renderFinanceSummary();
      };
      segment.addEventListener('click', () => {
        this._scrollToCat = !isOpen;
        toggleCat();
      });
      const entry = document.createElement('div');
      entry.className = `fin-cat-entry${isOpen ? ' is-open' : ''}`;
      const item = document.createElement('div');
      item.className = 'fin-category-progress-item';
      item.tabIndex = 0;
      item.setAttribute('role', 'button');
      item.setAttribute('aria-expanded', String(isOpen));
      item.addEventListener('click', toggleCat);
      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleCat();
        }
      });
      const catLabel = dict[cat.id] || cat.val;

      item.innerHTML = `
        <div class="badge" style="background:${cat.color}15; color:${cat.color};">${catIcon(cat)}</div>
        <div class="fin-category-progress-details">
          <div class="fin-category-progress-row">
            <span class="cat-name">${catLabel}<span class="cat-percent">${cat.percent.toFixed(1)}%</span></span>
            <span class="cat-amount" dir="ltr">${formatMoney(cat.total, 2, summaryCur)}</span>
          </div>
          <div class="fin-category-progress-track">
            <div class="fin-category-progress-fill" style="width:0%; background:${cat.color};"></div>
          </div>
        </div>
        <svg class="icon fin-cat-chev" aria-hidden="true"><use href="#i-chevron-down"/></svg>
      `;

      entry.appendChild(item);
      if (isOpen) {
        const detail = document.createElement('div');
        detail.className = 'cat-tx-list';
        detail.innerHTML = this.catTxRowsHTML(targetTxs.filter(tx => tx.category === cat.val));
        this.bindCatTxRows(detail);
        entry.appendChild(detail);
      }
      categoryList.appendChild(entry);
      if (isOpen && this._scrollToCat) {
        this._scrollToCat = false;
        entry.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
      requestAnimationFrame(() => {
        const fill = item.querySelector('.fin-category-progress-fill');
        if (fill) fill.style.width = `${cat.percent}%`;
      });
    });
  },

  // Undo a transaction's effect on the account balances (delete, or before saving an edit).
  reverseTx(tx) {
    const accounts = STATE.finance.accounts;
    if (tx.type === 'expense') {
      if (accounts[tx.account]) accounts[tx.account].balance += tx.amount;
    } else if (tx.type === 'income') {
      if (accounts[tx.account]) accounts[tx.account].balance -= tx.amount;
    } else if (tx.type === 'transfer') {
      if (accounts[tx.account]) accounts[tx.account].balance += tx.amount;
      if (accounts[tx.targetAccount]) accounts[tx.targetAccount].balance -= (tx.targetAmount || tx.amount);
    }
  },

  // ---------- Sub-items of a transaction ----------
  addTxItemRow(name = '', amount = '') {
    const list = document.getElementById('fin-items-list');
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const row = document.createElement('div');
    row.className = 'tx-item-row';
    row.innerHTML = `<input type="text" class="tx-item-name" maxlength="60" placeholder="${escapeHTML(dict.fin_item_name_ph)}" aria-label="${escapeHTML(dict.fin_item_name_ph)}">
      <input type="text" class="tx-item-amount" inputmode="decimal" placeholder="0" dir="ltr" aria-label="${escapeHTML(dict.fin_amount_label)}">
      <button type="button" class="icon-btn icon-btn--sm tx-item-del" aria-label="${escapeHTML(dict.journal_delete)}"><svg class="icon"><use href="#i-close"/></svg></button>`;
    row.querySelector('.tx-item-name').value = name;
    row.querySelector('.tx-item-amount').value = amount === '' || amount === null ? '' : String(amount);
    row.querySelector('.tx-item-del').addEventListener('click', () => {
      row.remove();
      this.updateTxItemsSum();
    });
    row.querySelectorAll('input').forEach(input => {
      input.addEventListener('input', () => this.updateTxItemsSum());
      // Enter moves on to a new line instead of saving the whole transaction
      input.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (input.classList.contains('tx-item-name')) row.querySelector('.tx-item-amount').focus();
        else this.addTxItemRow().querySelector('.tx-item-name').focus();
      });
    });
    list.appendChild(row);
    this.updateTxItemsSum();
    return row;
  },

  readTxItems() {
    return [...document.querySelectorAll('#fin-items-list .tx-item-row')].map(row => {
      const name = row.querySelector('.tx-item-name').value.trim();
      const raw = row.querySelector('.tx-item-amount').value.replace(/\s/g, '').replace(',', '.');
      const amount = parseFloat(raw);
      return { name, amount: amount > 0 ? Math.round(amount * 100) / 100 : null };
    }).filter(it => it.name || it.amount);
  },

  updateTxItemsSum() {
    const out = document.getElementById('fin-items-sum');
    if (!out) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const items = this.readTxItems();
    const total = items.reduce((sum, it) => sum + (it.amount || 0), 0);
    const amount = parseFloat(document.getElementById('fin-amount-input').value);
    const cur = accCurrency(document.getElementById('fin-account-select').value);
    out.className = 'tx-items-sum';
    if (!total) {
      out.textContent = '';
    } else if (!(amount > 0)) {
      out.textContent = dict.fin_items_total_as_amount.replace('{total}', formatMoney(total, 2, cur));
    } else if (total > amount + 0.001) {
      out.classList.add('is-over');
      out.textContent = dict.fin_items_over_short.replace('{total}', formatMoney(total, 2, cur)).replace('{amount}', formatMoney(amount, 2, cur));
    } else {
      out.textContent = dict.fin_items_left.replace('{total}', formatMoney(total, 2, cur)).replace('{left}', formatMoney(amount - total, 2, cur));
    }
  },

  resetTxItems() {
    const list = document.getElementById('fin-items-list');
    if (list) list.innerHTML = '';
    this.updateTxItemsSum();
  },

  // Open the transaction form filled with an existing transaction.
  openTxEditor(tx) {
    const modal = document.getElementById('fin-tx-modal');
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    STATE.financeEditingId = tx.id;
    const typeBtn = modal.querySelector(`.fin-modal-type-switcher .type-btn[data-type="${tx.type}"]`);
    if (typeBtn) typeBtn.click();
    STATE.financeSelectedCategory = tx.category;
    this.renderFinanceModalCategories();
    document.getElementById('fin-amount-input').value = String(tx.amount);
    const src = document.getElementById('fin-account-select');
    src.value = tx.account;
    src.dispatchEvent(new Event('change'));
    if (tx.type === 'transfer') {
      const dst = document.getElementById('fin-target-account-select');
      dst.value = tx.targetAccount;
      dst.dispatchEvent(new Event('change'));
      document.getElementById('fin-target-amount-input').value = tx.targetAmount ? String(tx.targetAmount) : '';
    }
    document.getElementById('fin-date-input').value = tx.date;
    document.getElementById('fin-desc-input').value = tx.description || '';
    this.resetTxItems();
    (tx.items || []).forEach(it => this.addTxItemRow(it.name, it.amount ?? ''));
    document.getElementById('fin-modal-title').textContent = dict.fin_edit_tx;
    modal.classList.add('active');
  },

  // Accounts grouped by bank; balances stay in each account's own currency.
  renderFinanceAccounts() {
    const grid = document.getElementById('fin-accounts-grid');
    if (!grid) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const accounts = STATE.finance.accounts;
    const totalsOf = keys => {
      const totals = {};
      keys.forEach(k => {
        const c = accCurrency(k);
        totals[c] = (totals[c] || 0) + (Number(accounts[k].balance) || 0);
      });
      return totals;
    };
    document.getElementById('fin-accounts-total-balance').innerHTML = moneyLinesHTML(totalsOf(Object.keys(accounts)));

    grid.innerHTML = BANK_ORDER.map(b => {
      const keys = Object.keys(accounts).filter(k => accountBank(k) === b);
      if (!keys.length) return '';
      const count = keys.length === 1 ? dict.fin_accounts_one : dict.fin_accounts_many.replace('{n}', keys.length);
      const rows = keys.map(k => {
        const acc = accounts[k];
        const cur = accCurrency(k);
        return `<li class="acc-row">
          <span class="acc-row-name">${escapeHTML(acc.name)}</span>
          <b class="acc-row-balance${acc.balance < 0 ? ' is-neg' : ''}" dir="ltr">${formatMoney(Number(acc.balance) || 0, 2, cur)}</b>
          <button type="button" class="icon-btn icon-btn--sm acc-edit" data-acc="${escapeHTML(k)}" aria-label="${escapeHTML(dict.fin_edit_account)}: ${escapeHTML(acc.name)}"><svg class="icon"><use href="#i-edit"/></svg></button>
        </li>`;
      }).join('');
      return `<section class="bank-card">
        <header class="bank-card-head">
          ${bankMark(b)}
          <div class="bank-card-title"><strong>${escapeHTML(bankName(b))}</strong><small>${count}</small></div>
          <div class="bank-card-total">${moneyLinesHTML(totalsOf(keys))}</div>
        </header>
        <ul class="acc-rows">${rows}</ul>
      </section>`;
    }).join('');
    grid.querySelectorAll('.acc-edit').forEach(btn => {
      btn.addEventListener('click', () => this.openAccountEditor(btn.dataset.acc));
    });
  },

  openAccountEditor(key) {
    const acc = STATE.finance.accounts[key];
    if (!acc) return;
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    document.getElementById('fin-account-modal-title').textContent = dict.fin_edit_account;
    document.getElementById('fin-account-key-hidden').value = key;
    document.getElementById('fin-account-name-input').value = acc.name;
    document.getElementById('fin-account-balance-input').value = acc.balance;
    this.setAccountPickers(accountBank(key), accCurrency(key));
    document.getElementById('fin-account-delete-btn').hidden = false;
    document.getElementById('fin-account-modal').classList.add('active');
  },

  // Account form: bank chips, currency buttons and the balance suffix.
  setAccountPickers(bank, currency) {
    const bankInput = document.getElementById('fin-account-bank-input');
    const curInput = document.getElementById('fin-account-currency-input');
    if (!bankInput || !curInput) return;
    if (bank) bankInput.value = bank;
    if (currency) curInput.value = currency;
    const picker = document.getElementById('fin-bank-picker');
    if (picker) {
      picker.innerHTML = BANK_ORDER.map(b => {
        const on = b === bankInput.value;
        return `<button type="button" class="bank-chip${on ? ' active' : ''}" data-bank="${b}" aria-pressed="${on}">${bankMark(b, 'bank-mark--sm')}<span>${escapeHTML(bankName(b))}</span></button>`;
      }).join('');
    }
    document.querySelectorAll('#fin-currency-picker [data-currency]').forEach(btn => {
      const on = btn.dataset.currency === curInput.value;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    const suffix = document.getElementById('fin-account-currency-suffix');
    if (suffix) suffix.textContent = CURRENCIES[curInput.value].label;
  },

  // Transaction form: currency of the amount, and a second amount for transfers across currencies.
  updateTxCurrencyUI() {
    const src = document.getElementById('fin-account-select');
    const dst = document.getElementById('fin-target-account-select');
    if (!src) return;
    const from = accCurrency(src.value);
    const to = dst ? accCurrency(dst.value) : from;
    const suffix = document.getElementById('fin-amount-currency');
    if (suffix) suffix.textContent = CURRENCIES[from].label;
    const group = document.getElementById('fin-target-amount-group');
    if (group) group.classList.toggle('hidden', !(STATE.financeSelectedTxType === 'transfer' && from !== to));
    const targetSuffix = document.getElementById('fin-target-amount-currency');
    if (targetSuffix) targetSuffix.textContent = CURRENCIES[to].label;
    AccountPicker.refresh();
  },

  renderSummaryCurrencySwitch(curs) {
    const box = document.getElementById('fin-summary-currency');
    if (!box) return;
    box.hidden = curs.length < 2;
    box.innerHTML = curs.map(c => `<button type="button" class="${c === STATE.financeSummaryCurrency ? 'active' : ''}" data-currency="${c}">${CURRENCIES[c].label}</button>`).join('');
    box.querySelectorAll('[data-currency]').forEach(btn => {
      btn.addEventListener('click', () => {
        STATE.financeSummaryCurrency = btn.dataset.currency;
        this.renderFinanceSummary();
      });
    });
  },

  // --- Google account: one sign-in for Drive sync and Google Calendar ---
  setupGoogleSettings() {
    const btn = document.getElementById('google-auth-btn');
    if (!btn) return;
    this.refreshGoogleButton();
    btn.addEventListener('click', async () => {
      try {
        await this.connectGoogleCalendar();
      } catch (e) {
        SyncEngine.setState('error', e.message);
        alert((TRANSLATIONS[STATE.language] || TRANSLATIONS.en)[e.message] || e.message);
      }
    });
  },

  refreshGoogleButton() {
    const btn = document.getElementById('google-auth-btn');
    if (btn) {
      btn.textContent = (TRANSLATIONS[STATE.language] || TRANSLATIONS.en).sync_connect;
      btn.hidden = SyncEngine.isEnabled();
    }
    this.renderSyncStatus();
  },

  getGoogleAccessTokenSync() {
    if (SyncEngine.bridge()) return 'bridge';
    return SyncEngine.hasCalendarScope() ? SyncEngine.cachedToken() : null;
  },

  clearGoogleToken() {
    localStorage.removeItem('google_access_token');
    localStorage.removeItem('google_token_expiry');
    this.refreshGoogleButton();
  },

  // Kept async for existing callers; never talks to the network.
  // With the Apps Script bridge the calendar is read through it: no token needed.
  async getGoogleAccessToken() {
    return this.getGoogleAccessTokenSync();
  },

  // Connect Google once (must be called from a click); enables Drive sync and Calendar.
  async connectGoogleCalendar() {
    // The Android app signs in through the system browser, without Google's web library
    if (!SyncEngine.isNative() && (!window.google || !google.accounts || !google.accounts.oauth2)) {
      throw new Error('sync_error_gis');
    }
    await SyncEngine.connect();
    this.refreshGoogleButton();
    this.renderBridge();
    const token = this.getGoogleAccessTokenSync();
    if (token) this.syncGoogleCalendar(token);
  },


  setupCalendarTab() {
    // Day navigation on the agenda: previous / next day and a date picker
    const goTo = (date) => {
      STATE.activeDate = date;
      this.loadDateData();
      this.renderCalendar();
      const token = this.getGoogleAccessTokenSync();
      if (token && !this._isSyncingCalendar) {
        this._isSyncingCalendar = true;
        this.syncGoogleCalendar(token).finally(() => { this._isSyncingCalendar = false; });
      }
    };
    const shift = (days) => {
      const d = new Date(STATE.activeDate);
      d.setDate(d.getDate() + days);
      goTo(d);
    };
    const prev = document.getElementById('cal-prev-day');
    const next = document.getElementById('cal-next-day');
    const picker = document.getElementById('cal-date-input');
    if (prev) prev.addEventListener('click', () => shift(-1));
    if (next) next.addEventListener('click', () => shift(1));
    if (picker) picker.addEventListener('change', () => { if (picker.value) goTo(parseDateKey(picker.value)); });
    if (this.dom.calendarEventForm) {
      this.dom.calendarEventForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const activeDateKey = formatDateKey(STATE.activeDate);
        const title = this.dom.eventTitle.value;
        const startTime = this.dom.eventStartTime.value;
        const endTime = this.dom.eventEndTime.value;
        const desc = this.dom.eventDesc.value;

        const newEvent = {
          id: 'evt-' + Date.now(),
          title: title,
          startTime: startTime,
          endTime: endTime,
          desc: desc,
          date: activeDateKey,
          isLocal: true
        };

        STATE.calendar.push(newEvent);
        StorageManager.saveCalendar();
        AudioFeedback.playSuccess();

        this.dom.calendarEventForm.reset();
        this.dom.eventStartTime.value = "09:00";
        this.dom.eventEndTime.value = "10:00";

        this.renderCalendar();
        this.renderToday();
      });
    }

    // Automatically trigger calendar sync in the background on load
    if (FEATURES.calendar) this.getGoogleAccessToken().then(token => {
      if (token) {
        this.syncGoogleCalendar(token);
      }
    });
  },

  async syncGoogleCalendar(accessToken) {
    const lang = STATE.language || 'en';
    const statusEl = document.getElementById('calendar-sync-status');
    
    const showStatus = (msg, type) => {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.hidden = false;
      statusEl.className = `status status-${type === 'info' ? 'loading' : type}`;
    };

    const tSyncing = {
      en: "Syncing Google Calendar...",
      tr: "Google Takvim senkronize ediliyor...",
      ar: "جاري مزامنة تقويم جوجل..."
    }[lang] || "Syncing Google Calendar...";

    showStatus(tSyncing, 'info');

    try {
      const activeDateKey = formatDateKey(STATE.activeDate);
      const timeMin = new Date(STATE.activeDate);
      timeMin.setHours(0,0,0,0);
      const timeMax = new Date(STATE.activeDate);
      timeMax.setHours(23,59,59,999);

      let data;
      if (accessToken === 'bridge') {
        const body = await SyncEngine.bridgeCall('events', { from: timeMin.toISOString(), to: timeMax.toISOString() });
        const when = (iso, allDay) => (allDay ? { date: iso.slice(0, 10) } : { dateTime: iso });
        data = {
          items: (body.events || []).map(ev => ({
            id: ev.id, summary: ev.title, description: ev.desc,
            start: when(ev.start, ev.allDay), end: when(ev.end, ev.allDay)
          }))
        };
      } else {
      const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${timeMin.toISOString()}&timeMax=${timeMax.toISOString()}&singleEvents=true&orderBy=startTime&maxResults=50`;
      
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      });

      if (!response.ok) {
        if (response.status === 401) {
          localStorage.removeItem('google_access_token');
          localStorage.removeItem('google_token_expiry');
          this.refreshGoogleButton();
          const tExpired = {
            en: "Google Calendar session expired. Please reconnect.",
            tr: "Google Takvim oturumu sona erdi. Lütfen tekrar bağlanın.",
            ar: "انتهت صلاحية جلسة تقويم جوجل. يرجى إعادة الاتصال."
          }[lang] || "Google Calendar session expired. Please reconnect.";
          showStatus(tExpired, 'error');
          return;
        }
        
        if (response.status === 403) {
          const t403 = {
            en: "Sync Error: Google Calendar API is not enabled in your Google Cloud Project. Please enable the Calendar API.",
            tr: "Senkronizasyon Hatası: Google Cloud Projenizde Google Calendar API etkinleştirilmemiş. Lütfen Calendar API'yi etkinleştirin.",
            ar: "خطأ مزامنة: لم يتم تفعيل Google Calendar API في مشروع Google Cloud. يرجى تفعيلها."
          }[lang] || "Sync Error: Google Calendar API is not enabled in your Google Cloud Project. Please enable the Calendar API.";
          showStatus(t403, 'error');
          throw new Error("Google Calendar API not enabled (403)");
        }

        throw new Error("HTTP error " + response.status);
      }

      data = await response.json();
      }
      
      // Keep local events, replace Google events for this date
      STATE.calendar = STATE.calendar.filter(evt => evt.isLocal || evt.date !== activeDateKey);
      
      const googleEvents = (data.items || []).map(item => {
        let startTime = "09:00";
        let endTime = "10:00";
        if (item.start) {
          const startStr = item.start.dateTime || item.start.date;
          if (item.start.dateTime) {
            const dateObj = new Date(startStr);
            startTime = String(dateObj.getHours()).padStart(2, '0') + ':' + String(dateObj.getMinutes()).padStart(2, '0');
          }
        }
        if (item.end) {
          const endStr = item.end.dateTime || item.end.date;
          if (item.end.dateTime) {
            const dateObj = new Date(endStr);
            endTime = String(dateObj.getHours()).padStart(2, '0') + ':' + String(dateObj.getMinutes()).padStart(2, '0');
          }
        }

        return {
          id: item.id,
          title: item.summary || (TRANSLATIONS[lang] || TRANSLATIONS.en).calendar_untitled,
          startTime: startTime,
          endTime: endTime,
          desc: item.location || item.description || '',
          date: activeDateKey,
          isLocal: false
        };
      });

      STATE.calendar = [...STATE.calendar, ...googleEvents];
      StorageManager.saveCalendar();
      this.renderCalendar();
      this.renderToday();

      const tSuccess = {
        en: `Google Calendar synced successfully! (${googleEvents.length} events loaded)`,
        tr: `Google Takvim başarıyla senkronize edildi! (${googleEvents.length} etkinlik yüklendi)`,
        ar: `تمت مزامنة تقويم جوجل بنجاح! (تم تحميل ${googleEvents.length} من الفعاليات)`
      }[lang] || `Google Calendar synced successfully! (${googleEvents.length} events loaded)`;
      
      showStatus(tSuccess, 'success');
    } catch (err) {
      console.error("Google Calendar Sync Error:", err);
      const tError = {
        en: `Google Calendar Sync Error: ${err.message}`,
        tr: `Google Takvim Senkronizasyon Hatası: ${err.message}`,
        ar: `خطأ في مزامنة تقويم جوجل: ${err.message}`
      }[lang] || `Google Calendar Sync Error: ${err.message}`;
      showStatus(tError, 'error');
    }
  },

  renderCalendar() {
    const dict = TRANSLATIONS[STATE.language] || TRANSLATIONS.en;
    const activeDateKey = formatDateKey(STATE.activeDate);

    const dayLabel = document.getElementById('calendar-active-day');
    if (dayLabel) dayLabel.textContent = CalendarEngine.getGregorianString(STATE.activeDate);
    const dateInput = document.getElementById('cal-date-input');
    if (dateInput) dateInput.value = activeDateKey;

    const container = this.dom.calendarTimelineEvents;
    if (!container) return;
    container.innerHTML = '';

    const events = STATE.calendar
      .filter(e => e.date === activeDateKey)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    if (events.length === 0) {
      container.innerHTML = `<p class="timeline-empty">${dict.calendar_empty}</p>`;
      return;
    }

    // Show the span of hours from the first to the last event, whatever time of day they are.
    const hours = events.map(e => parseInt(e.startTime, 10));
    for (let h = Math.min(...hours); h <= Math.max(...hours); h++) {
      const hourStr = String(h).padStart(2, '0');
      const row = document.createElement('div');
      row.className = 'timeline-hour-row';
      row.innerHTML = `<div class="timeline-hour-label">${hourStr}:00</div><div class="timeline-events-placeholder"></div>`;
      const slot = row.querySelector('.timeline-events-placeholder');

      events.filter(e => e.startTime.startsWith(hourStr)).forEach(e => {
        const card = document.createElement('div');
        card.className = 'timeline-event-card';
        card.innerHTML = `
          <div class="event-info">
            <h4>${escapeHTML(e.title)}</h4>
            ${e.desc ? `<p>${escapeHTML(e.desc)}</p>` : ''}
          </div>
          <div class="event-meta">
            <span class="event-time" dir="ltr">${escapeHTML(e.startTime)} – ${escapeHTML(e.endTime)}</span>
            ${e.isLocal ? `<button type="button" class="delete-event-btn" aria-label="${dict.journal_delete}">×</button>` : ''}
          </div>
        `;
        if (e.isLocal) {
          card.querySelector('.delete-event-btn').addEventListener('click', () => {
            STATE.calendar = STATE.calendar.filter(x => x.id !== e.id);
            StorageManager.saveCalendar();
            this.renderCalendar();
            this.renderToday();
          });
        }
        slot.appendChild(card);
      });
      container.appendChild(row);
    }
  }
};

// Run when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  UIController.init();

  // Offline shell for the web version; the Capacitor app already ships its files locally.
  // Also inside the Android app, which loads the live site: it then opens offline too.
  if ('serviceWorker' in navigator && location.protocol === 'https:' && location.hostname !== 'localhost') {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('Service worker registration failed:', e));
  }

  // The phone app stays in memory for days and never reloads by itself. Coming back after a
  // minute away, it checks whether a newer version is live and reloads into it.
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    if (!hiddenAt || Date.now() - hiddenAt < 60000 || location.protocol !== 'https:') return;
    try {
      const html = await (await fetch('./', { cache: 'no-store' })).text();
      const live = (html.match(/app\.js\?v=([\d.]+)/) || [])[1];
      const mine = ((document.querySelector('script[src*="app.js?v="]') || {}).src || '').split('v=')[1];
      if (live && mine && live !== mine) location.reload();
    } catch (e) { /* offline: keep what is open */ }
  });
});
