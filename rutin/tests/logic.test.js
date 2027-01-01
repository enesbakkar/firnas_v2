// Run from rutin/: npm test
const test = require('node:test');
const assert = require('node:assert');
const { loadApp } = require('./load.js');

const app = loadApp();
const STATE = app.get('STATE');
const PRAYER_SLOTS = app.get('PRAYER_SLOTS');
const ROUTINE_KEYS = app.get('ROUTINE_KEYS');
const TakbirGoal = app.get('TakbirGoal');
const StreakEngine = app.get('StreakEngine');
const Reading = app.get('Reading');
const trackedKeys = app.get('trackedKeys');
const formatKey = d => app.get('formatDateKey')(d);

const tekbirDay = (miss) => Object.fromEntries(PRAYER_SLOTS.flatMap(p =>
  p.key === miss ? [[p.key, true]] : [[p.key, true], [`${p.key}_tekbir`, true]]));
const fullDay = () => Object.fromEntries(trackedKeys({}).map(k => [k, true]));
const reset = (db, today = '2026-12-10') => {
  app.store.clear();
  STATE.db = db;
  app.store.set('hrt_db', JSON.stringify(db));
  const [y, m, d] = today.split('-').map(Number);
  STATE.todayDate = new Date(y, m - 1, d);
};

test('takbir goal: only a 5/5 takbir day counts, anything less resets the run', () => {
  reset({ '2026-12-06': tekbirDay(), '2026-12-07': tekbirDay('asr_fard'), '2026-12-08': tekbirDay(), '2026-12-09': tekbirDay(), '2026-12-10': tekbirDay() });
  assert.strictEqual(TakbirGoal.full(tekbirDay()), true);
  assert.strictEqual(TakbirGoal.full(tekbirDay('isha_fard')), false, 'prayed in jamaat without the takbir');
  assert.strictEqual(TakbirGoal.run(new Date(2026, 11, 10)), 3);
  assert.strictEqual(TakbirGoal.run(new Date(2026, 11, 7)), 0);
  assert.strictEqual(TakbirGoal.best(), 3);
});

test('takbir goal: a missing day breaks the best run', () => {
  reset({ '2026-12-01': tekbirDay(), '2026-12-02': tekbirDay(), '2026-12-04': tekbirDay() });
  assert.strictEqual(TakbirGoal.best(), 2);
  assert.strictEqual(TakbirGoal.run(new Date(2026, 11, 4)), 1);
});

test('daily percentage counts tracked routines only', () => {
  const day = fullDay();
  assert.strictEqual(StreakEngine.calculateDailyPercentage(day), 100);
  delete day[trackedKeys(day)[0]];
  assert.ok(StreakEngine.calculateDailyPercentage(day) < 100);
  assert.ok(trackedKeys({}).every(k => ROUTINE_KEYS.includes(k)));
});

test('flame: a routine keeps its own run, today does not break it, and milestones move on', () => {
  const Flame = app.get('Flame');
  reset({ '2026-12-07': { lunch: true }, '2026-12-08': { lunch: true, dinner: true }, '2026-12-09': { lunch: true, dinner: true }, '2026-12-10': { dinner: true } });
  assert.deepStrictEqual({ ...Flame.run(['lunch']) }, { n: 3, today: false });
  assert.deepStrictEqual({ ...Flame.run(['dinner']) }, { n: 3, today: true });
  assert.deepStrictEqual({ ...Flame.run(['lunch', 'dinner']) }, { n: 2, today: false });
  assert.deepStrictEqual([...Flame.runs()].map(r => r.id).sort(), ['dinner', 'lunch']);
  assert.deepStrictEqual([0, 3, 40, 365, 800].map(n => Flame.next(n)), [3, 7, 60, 730, 1095]);
});

test('learning plan: weeks, subjects, the streak with break and tired days, and Saturday', () => {
  const Edu = app.get('Edu');
  const all = { english_video: true, learn: { done: { arabic: true, talk: true, topic: true } } };
  // 2027-01-04 is a Monday
  const db = { '2027-01-11': all, '2027-01-12': { learn: { type: 'break' } }, '2027-01-13': { learn: { type: 'tired', done: { speak: true } } }, '2027-01-14': { english_video: true, learn: { done: { arabic: true, topic: true } } }, '2027-01-15': all };
  reset(db, '2027-01-16');
  app.store.set('hrt_learn', JSON.stringify({ start: '2027-01-04' }));
  const s = Edu.read();
  const ids = key => [...Edu.tasks(s, key)].map(t => t.topic || t.id);
  assert.deepStrictEqual(ids('2027-01-03'), []);
  assert.deepStrictEqual(ids('2027-01-10'), ['video', 'arabic', 'talk'], 'first week: languages only');
  assert.deepStrictEqual(ids('2027-01-11'), ['video', 'arabic', 'talk', 'siyer']);
  assert.deepStrictEqual(ids('2027-01-17'), ['video', 'arabic', 'talk', 'review']);
  assert.deepStrictEqual([...Edu.tasks(s, '2027-01-11')].map(t => t.at), ['18:15', '20:15', '21:00', '21:15']);
  assert.deepStrictEqual(['2027-01-04', '2027-01-11', '2027-04-04', '2027-04-05'].map(k => Edu.phase(Edu.week(s, k))), [1, 2, 2, 3]);
  assert.strictEqual(Edu.streak(s, '2027-01-16'), 1, 'Thursday is missing a task');
  assert.deepStrictEqual([...Edu.missed(s, '2027-01-16')].map(t => t.key + t.id), ['2027-01-14talk']);
  assert.strictEqual(Edu.missed(s, '2027-01-15').length, 0);
  STATE.db['2027-01-14'].learn.made = { talk: true };
  assert.strictEqual(Edu.streak(s, '2027-01-16'), 4, 'made up on Saturday; the break day is passed over');
});

test('learning notes: reviewed after 1 and 7 days, searched, and synced one by one', () => {
  const Edu = app.get('Edu');
  reset({});
  const notes = [{ id: 'a', date: '2027-01-04', topic: 'siyer', kind: 'day', text: 'İlk vahiy' }, { id: 'b', date: '2027-01-10', topic: 'arabic', kind: 'day', text: 'العقيدة' }];
  app.store.set('hrt_learn', JSON.stringify({ start: '2027-01-04', notes }));
  STATE.language = 'tr';
  const s = Edu.read();
  assert.deepStrictEqual([...Edu.due(s, '2027-01-11')].map(n => n.id), ['a', 'b']);
  assert.strictEqual(Edu.due(s, '2027-01-12').length, 0);
  assert.deepStrictEqual([...Edu.search(s, { q: 'ilk', topic: '' })].map(n => n.id), ['a']);
  assert.deepStrictEqual([...Edu.search(s, { q: '', topic: 'arabic' })].map(n => n.id), ['b']);
  STATE.language = 'en';
  const records = { ...Edu.toRecords() };
  assert.deepStrictEqual(Object.keys(records), ['learn', 'learn_note_a', 'learn_note_b']);
  delete records.learn_note_a;
  Edu.fromRecords(records);
  assert.deepStrictEqual([...Edu.read().notes].map(n => n.id), ['b']);
});

test('books: a second book waits, and switching keeps the page of both', () => {
  reset({ '2026-12-10': { book_pages: 10 } });
  Reading.addBook({ title: 'A', total: 300, read: 50 });
  Reading.addBook({ title: 'B', total: 100, read: 5 });
  STATE.db['2026-12-10'].book_pages = 20;
  assert.strictEqual(Reading.book(Reading.read(), '2026-12-10').read, 60);
  Reading.switchBook(0);
  const s = Reading.read();
  assert.strictEqual(Reading.book(s, '2026-12-10').read, 5, 'pages read before the switch belong to the other book');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.waiting)), [{ title: 'A', total: 300, read: 60 }]);
});

test('general streak: 100% days in a row, still alive until today ends', () => {
  const almost = fullDay();
  delete almost[trackedKeys(almost)[0]];
  reset({ '2026-12-06': fullDay(), '2026-12-07': almost, '2026-12-08': fullDay(), '2026-12-09': fullDay() });
  assert.deepStrictEqual({ ...StreakEngine.computeStreaks() }, { current: 2, best: 2 }, 'today not done yet: yesterday carries the run');
  reset({ '2026-12-08': fullDay(), '2026-12-10': fullDay() });
  assert.strictEqual(StreakEngine.computeStreaks().current, 1);
});

test('book: progress is clamped and a finished book moves to the shelf', () => {
  reset({ '2026-12-09': { book_pages: 30 }, '2026-12-10': { book_pages: 20 } });
  const s = { targets: {}, books: [], book: { title: 'Mesnevî', total: 160, date: '2026-12-09', offset: 120 } };
  assert.strictEqual(Reading.book(s, '2026-12-09').read, 150);
  assert.strictEqual(Reading.book(s, '2026-12-10').read, 160, 'never past the last page');
  Reading.finishBook(s, '2026-12-10');
  assert.strictEqual(s.book, undefined);
  assert.deepStrictEqual(s.books.map(b => ({ ...b })), [{ title: 'Mesnevî', total: 160, done: '2026-12-10' }]);
});

test('book notes: kept when the book is finished, and saved on a finished book', () => {
  app.store.clear();
  const s = { targets: {}, books: [], book: { title: 'Mesnevî', total: 10, date: '2026-12-09', offset: 10, note: 'Dinle neyden' } };
  Reading.finishBook(s, '2026-12-10');
  assert.strictEqual(s.books[0].note, 'Dinle neyden');
  Reading.write(s);
  Reading.saveNote(0, 'ikinci okuma');
  assert.strictEqual(Reading.read().books[0].note, 'ikinci okuma');
  Reading.saveNote(0, '   ');
  assert.strictEqual('note' in Reading.read().books[0], false, 'an emptied note is removed');
});

test('finance: the picker lists the most used categories first and "other" last', () => {
  const tx = [['expense', 'Kafe'], ['expense', 'Kafe'], ['expense', 'Diğer'], ['expense', 'Diğer'], ['expense', 'Diğer'], ['expense', 'Spor'], ['income', 'Burs']]
    .map(([type, category]) => ({ type, category }));
  const vals = [...app.get('categoriesByUse')('expense', tx)].map(c => c.val);
  assert.deepStrictEqual(vals.slice(0, 3), ['Kafe', 'Spor', 'Yemek']);
  assert.strictEqual(vals[vals.length - 1], 'Diğer');
  assert.strictEqual(app.get('categoriesByUse')('income', tx)[0].val, 'Burs');
});

test('finance: held money stays out of the totals and has its own balance', () => {
  const tx = [['income', 'Emanet', 500], ['expense', 'Emanet', 120.5], ['expense', 'Borç', 50], ['expense', 'Yemek', 10]]
    .map(([type, category, amount]) => ({ type, category, amount, currency: 'TRY' }));
  assert.deepStrictEqual(tx.filter(app.get('isOwnMoney')).map(t => t.category), ['Yemek']);
  assert.strictEqual(app.get('trustBalance')(tx).TRY, 379.5);
});

test('finance: a transaction without a note shows its category in the current language', () => {
  const title = app.get('txTitle');
  const label = app.get('TRANSLATIONS[STATE.language] || TRANSLATIONS.en').cat_meal;
  assert.strictEqual(title({ type: 'expense', category: 'Yemek', description: 'طعام خارج المنزل' }), label);
  assert.strictEqual(title({ type: 'expense', category: 'Yemek', description: '' }), label);
  assert.strictEqual(title({ type: 'expense', category: 'Yemek', description: 'Döner' }), 'Döner');
});

test('tesbit: the plan goes from adh-Dhariyat down, then juz 26 from its start', () => {
  const Tesbit = app.get('Tesbit');
  reset({}, '2027-01-01');
  STATE.activeDate = new Date(2027, 0, 1);
  const id = (s, a) => Tesbit.ayahId(s, a);
  assert.deepStrictEqual([id(58, 1), id(114, 6)], [...Tesbit.KNOWN]);
  assert.strictEqual(new Set(Tesbit.order()).size, 6236, 'every ayah once');
  assert.deepStrictEqual([...Tesbit.next(Tesbit.known())], [id(51, 1), id(51, 30)]);
  const f = Tesbit.forecast('2027-01-01');
  assert.strictEqual(f.left, 541);
  assert.strictEqual(formatKey(f.plan), '2028-06-24');

  // Every day the given portion: al-Hadid ends juz 27, al-Ahqaf follows, and the whole Quran gets done
  let days = 0;
  const starts = [];
  for (let p = Tesbit.next(Tesbit.known()); p; p = Tesbit.next(Tesbit.known())) {
    starts.push(p[0]);
    const pages = Tesbit.pages([p]);
    assert.ok(pages >= 0.5 && pages < 2, 'a portion is about a page: ' + pages);
    const d = new Date(2027, 0, 1 + days++);
    STATE.db[formatKey(d)] = { hifz: [p] };
  }
  assert.strictEqual(starts[starts.indexOf(id(46, 1)) - 1] < id(58, 1) && starts[starts.indexOf(id(46, 1)) - 1] >= id(57, 1), true);
  assert.ok(Math.abs(days - 541) <= 6, 'days ' + days);
  assert.strictEqual(Tesbit.forecast('2028-12-01').left, 0);
});

test('tesbit: nothing before the first day counts, and its surah is not asked for yet', () => {
  const Tesbit = app.get('Tesbit');
  reset({ '2026-12-31': { hifz: [[Tesbit.ayahId(51, 1), Tesbit.ayahId(51, 30)]], rev: { s: 542, r: [0, 0], j: [1, 1] } } }, '2026-12-31');
  assert.strictEqual(Tesbit.next(Tesbit.known())[0], Tesbit.ayahId(51, 1));
  assert.strictEqual(Tesbit.revision('2027-01-01').start, 542);
  assert.strictEqual(formatKey(Tesbit.forecast('2026-12-31').plan), '2028-06-24');
  const t = Tesbit.tafsirPlan('2026-12-31');
  assert.deepStrictEqual([t.current.length, t.all.length], [0, 57]);
});

test('tesbit: revision takes two juz a day and goes on where the last day stopped', () => {
  const Tesbit = app.get('Tesbit');
  const plain = x => JSON.parse(JSON.stringify(x));
  reset({}, '2027-01-02');
  const one = Tesbit.revision('2027-01-01');
  assert.deepStrictEqual(plain(one.juz.map(j => [j[0], j[j.length - 1]])), [[542, 561], [562, 581]]);
  assert.strictEqual(one.recent.length, 0);
  STATE.db['2027-01-01'] = { hifz: [[Tesbit.ayahId(51, 1), Tesbit.ayahId(51, 30)]], rev: { s: 542, r: [0, 0], j: [1, 1] } };
  const two = Tesbit.revision('2027-01-02');
  assert.deepStrictEqual(plain(two.recent), [520, 521]);
  assert.deepStrictEqual(plain(two.juz[0].slice(0, 2)), [582, 583]);
  assert.strictEqual(two.juz[1].includes(604) && two.juz[1].includes(542), true, 'wraps round');
});

test('tesbit: part of a surah counts once and the plan goes on after it', () => {
  const Tesbit = app.get('Tesbit');
  reset({ '2027-01-01': { hifz: [[Tesbit.ayahId(51, 1), Tesbit.ayahId(51, 60)]] } }, '2027-01-02');
  assert.deepStrictEqual([...Tesbit.missing(Tesbit.ayahId(51, 50), Tesbit.ayahId(52, 2), Tesbit.known())].map(r => [...r]), [[Tesbit.ayahId(52, 1), Tesbit.ayahId(52, 2)]]);
  assert.strictEqual(Tesbit.next(Tesbit.known())[0], Tesbit.ayahId(52, 1));
});

test('tesbit: tafsir asks for the surah of the day, then what is waiting, the old ones too', () => {
  const Tesbit = app.get('Tesbit');
  const id = (s, a) => Tesbit.ayahId(s, a);
  reset({}, '2027-01-01');
  let t = Tesbit.tafsirPlan('2027-01-01');
  assert.deepStrictEqual([[...t.current], t.waiting, t.all.length], [[51], 114, 58], '57 old surahs and adh-Dhariyat');
  Tesbit.toggleTafsir(114);
  assert.strictEqual(Tesbit.tafsirPlan('2027-01-01').waiting, 113);
  STATE.db['2027-01-01'] = { hifz: [[id(51, 1), id(51, 60)]] };
  t = Tesbit.tafsirPlan('2027-01-02');
  assert.deepStrictEqual([[...t.current], t.waiting], [[52], 51], 'the surah just finished comes before the old ones');
  assert.deepStrictEqual([...Tesbit.toRecords().tesbit.tafsir], [114]);
});

test('azkar: a tap counts up to the number asked for, and starting again clears only that list', () => {
  const Azkar = app.get('Azkar');
  app.store.clear();
  const a = { id: 'a', items: [{ ar: 'x', n: 2 }, { ar: 'y' }] };
  const b = { id: 'b', items: [{ ar: 'z' }] };
  [0, 0, 0, 1].forEach(i => Azkar.tap(a, i));
  Azkar.tap(b, 0);
  assert.deepStrictEqual({ ...Azkar.counts() }, { 'a:0': 2, 'a:1': 1, 'b:0': 1 });
  assert.strictEqual(Azkar.done(a), 2);
  Azkar.reset(a);
  assert.deepStrictEqual([Azkar.done(a), Azkar.done(b)], [0, 1]);
  app.store.set('hrt_azkar', JSON.stringify({ date: '2020-01-01', n: { 'b:0': 1 } }));
  assert.strictEqual(Azkar.done(b), 0, 'a new day starts from zero');
});

test('azkar data: ids are unique and every text has its Turkish meaning and source line', () => {
  const list = app.get('AZKAR');
  assert.strictEqual(new Set(list.map(c => c.id)).size, list.length);
  list.forEach(c => c.items.forEach(it => assert.ok(it.ar && it.tr && it.src && it.src.ar && it.src.tr, c.id)));
  assert.strictEqual(list.filter(c => c.kind === 'dua').length, 19);
});

test('azkar shortcut: follows the hour, skips an empty list and one whose routine is ticked', () => {
  const Azkar = app.get('Azkar');
  app.store.clear();
  assert.strictEqual(Azkar.now(7, {}), 'morning');
  assert.strictEqual(Azkar.now(7, { morning_dhikr: true }), null);
  assert.strictEqual(Azkar.now(13, {}), null);
  assert.strictEqual(Azkar.now(17, {}), 'evening');
  const sleep = app.get('AZKAR').find(c => c.id === 'sleep');
  assert.strictEqual(Azkar.now(23, {}), sleep.items.length ? 'sleep' : null);
});

test('mosques: reads what Google Maps shares and refuses other links', () => {
  const M = app.get('Mosques');
  const plain = o => JSON.parse(JSON.stringify(o));
  assert.deepStrictEqual(plain(M.parse('Süleymaniye Camii\nFatih/İstanbul\nhttps://maps.app.goo.gl/AbC1')), { url: 'https://maps.app.goo.gl/AbC1', name: 'Süleymaniye Camii' });
  assert.strictEqual(M.parse('https://www.google.com/maps/place/Kocatepe+Camii/@39.9,32.8,17z').name, 'Kocatepe Camii');
  assert.strictEqual(M.parse('https://maps.app.goo.gl/AbC1').name, '');
  assert.strictEqual(M.parse('https://google.com.evil.example/maps'), null);
  assert.strictEqual(M.parse('javascript:alert(1)'), null);
  app.store.clear();
  assert.strictEqual(M.nowPrayer(new Date(2027, 0, 5, 13, 0)), 'dhuhr_fard');
  assert.strictEqual(M.nowPrayer(new Date(2027, 0, 5, 2, 0)), 'isha_fard');
});

test('countries: start over from the first one, one a day', () => {
  const day = app.get('countryDay');
  assert.strictEqual(day(new Date(2026, 11, 31)), 0);
  assert.strictEqual(day(new Date(2027, 0, 1)), 1);
  assert.strictEqual(day(new Date(2026, 11, 1)), 0);
});

test('dhikr reminders: 1 to 6 a day, at least an hour apart', () => {
  const R = app.get('Reminders');
  let total = 0;
  for (let i = 0; i < 200; i++) {
    const m = R.dhikrMoments(R.settings(), `day-${i}`, []).map(z => z.minute);
    assert.ok(m.length >= 1 && m.length <= 6);
    m.slice(1).forEach((x, k) => assert.ok(x - m[k] >= 60));
    total += m.length;
  }
  assert.ok(total / 200 > 2.5 && total / 200 < 4.5, String(total / 200));
});

test('journal: a scored day shows its score, an older one its mood, and it stays out of the streak', () => {
  const mark = app.get('journalMark');
  const d = app.get('TRANSLATIONS').tr;
  const plain = o => JSON.parse(JSON.stringify(o));
  assert.deepStrictEqual(plain(mark({ score: 8 }, d)), { type: 'good', label: '8/10' });
  assert.deepStrictEqual(plain(mark({ score: 4, mood: '🤩' }, d)), { type: 'bad', label: '4/10' });
  assert.deepStrictEqual(plain(mark({ mood: '😴' }, d)), { type: 'tired', label: d.mood_tired });
  assert.deepStrictEqual(plain(mark({ good: 'x' }, d)), { type: 'neutral', label: '' });
  assert.ok(!app.get('trackedKeys')({}).includes('mind_log'));
});

test('reminders: the journal is asked every evening, except on a day already written', () => {
  const Reminders = app.get('Reminders');
  const STATE = app.get('STATE');
  const s = { ...Reminders.settings(), dhikr: false, prayers: false, daily: false };
  const plan = () => Reminders.plan(s, null).filter(n => n.extra.kind === 'journal');
  const before = plan();
  assert.ok(before.length >= 7);
  before.forEach(n => assert.strictEqual(n.at.getHours() * 60 + n.at.getMinutes(), 22 * 60 + 30));
  STATE.journal = { [before[1].extra.date]: { score: 7 } };
  assert.ok(!plan().some(n => n.extra.date === before[1].extra.date));
  STATE.journal = {};
});

test('reading defaults: 40 Quran pages, 1 hifz, 10 book pages', () => {
  app.store.clear();
  assert.deepStrictEqual({ ...Reading.read().targets }, { quran: 40, hifz: 1, book: 10 });
});

test('weekly review: Friday looks at Friday–Thursday and compares with the week before', () => {
  const WeeklyReview = app.get('WeeklyReview');
  assert.strictEqual(WeeklyReview.isDue(new Date(2026, 11, 18)), true, '18 Dec 2026 is a Friday');
  assert.strictEqual(WeeklyReview.isDue(new Date(2026, 11, 17)), false);
  const week = WeeklyReview.range('2026-12-18', 1);
  assert.deepStrictEqual([week[0], week[6]], ['2026-12-11', '2026-12-17']);
  assert.deepStrictEqual([...WeeklyReview.range('2026-12-18', 8)].slice(-1), ['2026-12-10']);

  const db = {};
  // before: book read every day; this week: on 2 days, Fajr sunnah every day, takbir 5/5 on 3 days
  WeeklyReview.range('2026-12-18', 8).forEach(k => { db[k] = { intellectual_growth: true }; });
  week.forEach((k, i) => {
    db[k] = { fajr_sunnah: true, quran_pages: 40, book_pages: 10, ...(i < 3 ? tekbirDay() : {}), ...(i < 2 ? { intellectual_growth: true } : {}) };
  });
  reset(db, '2026-12-18');
  const r = WeeklyReview.summary('2026-12-18');
  assert.strictEqual(r.week.tekbir, 15);
  assert.strictEqual(r.week.quran, 280);
  assert.strictEqual(r.week.book, 70);
  assert.strictEqual(r.week.pct.fajr_sunnah, 100);
  assert.strictEqual(r.best, 'fajr_sunnah');
  assert.strictEqual(r.drop, 'intellectual_growth', '100% → 29%');
  assert.strictEqual(r.week.pct.intellectual_growth, 29);
  assert.strictEqual(r.week.pct[r.focus], 0);
  assert.ok(r.week.avg > r.prev.avg);
});

test('weekly review: an empty week has nothing that dropped', () => {
  reset({}, '2026-12-18');
  const r = app.get('WeeklyReview').summary('2026-12-18');
  assert.strictEqual(r.drop, null);
  assert.strictEqual(r.week.avg, 0);
});

test('reminders: the weekly review goes out on Fridays at 10:00, with the daily check-in', () => {
  const Reminders = app.get('Reminders');
  const s = { ...Reminders.settings(), dhikr: false, prayers: false };
  const reviews = Reminders.plan(s, null).filter(n => n.extra.kind === 'review');
  assert.ok(reviews.length >= 1 && reviews.length <= 2, 'one Friday ahead, two on a Friday morning');
  reviews.forEach(r => { assert.strictEqual(r.at.getDay(), 5); assert.strictEqual(r.at.getHours(), 10); });
  assert.strictEqual(Reminders.plan({ ...s, daily: false, journal: false }, null).length, 0, 'off with the daily check-in');
});
