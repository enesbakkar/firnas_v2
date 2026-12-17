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

test('general streak: 100% days in a row, still alive until today ends', () => {
  const almost = fullDay();
  delete almost[trackedKeys(almost)[0]];
  reset({ '2026-12-06': fullDay(), '2026-12-07': almost, '2026-12-08': fullDay(), '2026-12-09': fullDay() });
  assert.deepStrictEqual({ ...StreakEngine.computeStreaks() }, { current: 2, best: 2 }, 'today not done yet: yesterday carries the run');
  reset({ '2026-12-08': fullDay(), '2026-12-10': fullDay() });
  assert.strictEqual(StreakEngine.computeStreaks().current, 1);
});

test('khatm: page reached and khatms finished from the start point', () => {
  reset({ '2026-12-01': { quran_pages: 300 }, '2026-12-05': { quran_pages: 40 }, '2026-11-30': { quran_pages: 999 } });
  const s = { quranStart: { date: '2026-12-01', page: 301 } };
  assert.deepStrictEqual({ ...Reading.khatm(s, '2026-12-10') }, { done: 1, page: 36 }, '300 + 300 + 40 = 640 = one khatm + 36');
  assert.strictEqual(Reading.khatm({}, '2026-12-10'), null);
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

test('reading defaults: 40 Quran pages, 1 hifz, 10 book pages', () => {
  app.store.clear();
  assert.deepStrictEqual({ ...Reading.read().targets }, { quran: 40, hifz: 1, book: 10 });
});
