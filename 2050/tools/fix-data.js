// One-time corrections to data/islam-haritasi.json, applied on 2026-11-12.
//
// The polities come from the aourednik/historical-basemaps snapshots, which in places mislabel a
// region, draw it far too large, or keep a state on the map before its rulers were Muslim or after
// it had fallen. This script records every correction made to that data by hand, so the reasons
// stay with the repo. It refuses to run twice, and data/bugun.json has to be rebuilt after it.
// It needs one package for cutting shapes along borders: npm i --no-save polygon-clipping
// Usage: node 2050/tools/fix-data.js [--src=<dir>]
const fs = require('fs');
const path = require('path');
const G = require('./geo');
const polygonClipping = require('polygon-clipping');

const FILE = path.join(__dirname, '..', 'data', 'islam-haritasi.json');
const SNAPSHOT_1783 = 'https://raw.githubusercontent.com/aourednik/historical-basemaps/master/geojson/world_1783.geojson';
const COUNTRIES = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson';

const clone = (o) => JSON.parse(JSON.stringify(o));
const polygon = (points) => ({ type: 'Polygon', coordinates: [[...points, points[0]]] });

// The Tarim basin oases and Turfan, between the Tian Shan and the Kunlun (hand-drawn, approximate)
const TARIM = polygon([
  [73.8, 39.6], [75.5, 40.6], [78.5, 41.4], [80.5, 42.2], [84, 42.3], [87, 43.3], [89.5, 43.6],
  [91.5, 43.3], [93.5, 42.6], [94.5, 41.5], [92, 40], [90, 38.8], [87.5, 37.8], [84.5, 36.6],
  [81.5, 36.2], [79, 36.4], [77, 37], [75.2, 37.6], [74.3, 38.6]
]);
// Eastern Shewa and the road down to Zeila (hand-drawn, approximate)
const IFAT = polygon([
  [39.7, 9], [39.9, 10.5], [40.8, 11.3], [42, 11.3], [42.9, 11.4], [43.45, 11.4], [43.6, 10.9],
  [43.2, 10], [42.4, 9.1], [41.2, 8.6], [40.2, 8.5]
]);

async function main() {
  let data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (!data.some((f) => f.y === 1600 && f.n === 'Orta Asya hanlıkları' && f.a > 1e7)) {
    console.log('Corrections are already applied; nothing to do.');
    return;
  }
  const before = data.length;
  const log = [];
  const note = (what, items) => log.push(`${what}: ${items.map((f) => `${f.y} ${f.n}`).join('; ') || '—'}`);

  const drop = (why, test) => {
    note(`drop (${why})`, data.filter(test));
    data = data.filter((f) => !test(f));
  };
  const rename = (test, to) => {
    const hits = data.filter(test);
    note(`rename → ${to.n || to.ar}`, hits);
    hits.forEach((f) => Object.assign(f, to));
  };
  const reshape = (f, geo) => {
    f.geo = geo;
    f.lp = G.labelPoint(geo);
    f.a = Math.round(G.areaOf(geo));
  };
  const add = (f) => {
    const item = { y: f.y, n: f.n, g: f.g, geo: f.geo, lp: f.lp, a: f.a, ar: f.ar };
    if (!item.lp) reshape(item, item.geo);
    data.push(item);
    return item;
  };

  // ───── Shown before the rulers were Muslim, or after the state was gone ─────
  drop('rulers embraced Islam c. 1085', (f) => f.n === 'Kânem' && f.y < 1100);
  drop('embraced Islam in 922', (f) => f.n === 'İdil Bulgarları' && f.y <= 900);
  drop('founded 1504', (f) => f.n === 'Func (Sennâr) Sultanlığı' && f.y <= 1500);
  drop('Muslim sultanates from the 17th century', (f) => /^(Vaday|Dârfûr) Sultanlığı$/.test(f.n) && f.y <= 1600);
  drop('Islamised later in the 16th century', (f) => f.n === 'Bagirmi Sultanlığı' && f.y === 1530);
  drop('under the non-Muslim Denianke dynasty', (f) => f.n === 'Tekrur' && f.y === 1715);
  drop('displaced by the Kalmyks in the 1630s', (f) => f.n === 'Nogay Ordası' && f.y >= 1650);
  drop('conquered before 1900', (f) => f.y === 1900 && [
    'Tukulör Halifeliği', 'Futa Toro İmamlığı', 'Futa Cellon İmamlığı', 'Utetera Sultanlığı', 'Harar (Mısır idaresi)'
  ].includes(f.n));
  drop('broken up by 1500; a sliver without area', (f) => f.n === 'Behmenîler');

  // ───── Land that was never under these rulers ─────
  drop('the Christian Ethiopian highlands, mislabelled', (f) => f.n === 'İfat Sultanlığı' && f.y === 1200);
  drop('Dzungaria, Mongolia or the Arctic, mislabelled', (f) => f.n === 'Orta Asya hanlıkları'
    && (f.a < 5000 || [1530, 1700, 1715].includes(f.y)));

  // ───── Mislabelled regions ─────
  rename((f) => f.y === 1000 && f.n === 'Büveyhîler' && f.lp[1] > 60, { n: 'Sind', ar: 'السند', g: 'india' });
  rename((f) => f.y === 1200 && f.n === 'Harzemşahlar', { n: 'Sûmra Emirliği', ar: 'إمارة السومرة', g: 'india' });
  // The three "Islamic states" of 1500 are Sind, Gujarat and the sultanates of central India
  const islamicStates = (west, east) => (f) => f.y === 1500 && f.n === 'İslam emirlikleri' && f.lp[1] >= west && f.lp[1] < east;
  rename(islamicStates(0, 69), { n: 'Sind', ar: 'السند', g: 'india' });
  rename(islamicStates(69, 75), { n: 'Gucerat Sultanlığı', ar: 'سلطنة الكجرات', g: 'india' });
  rename(islamicStates(75, 180), { n: 'Mâlvâ, Hândeş ve Berar sultanlıkları', ar: 'سلطنات مالوة وخانديش وبرار', g: 'india' });
  rename((f) => f.y === 1100 && f.n === 'Fâtımî Halifeliği',
    { n: 'Fâtımîler ve Kuzey Afrika emirlikleri', ar: 'الخلافة الفاطمية وإمارات شمال أفريقيا' });
  rename((f) => f.y === 1200 && f.n === 'Delhi Sultanlığı',
    { n: 'Gurluların Hindistan fetihleri', ar: 'فتوحات الغوريين في الهند' });
  rename((f) => (f.y === 1300 || f.y === 1400) && f.n === 'Fas Sultanlığı', { n: 'Merînîler', ar: 'الدولة المرينية' });
  rename((f) => f.n === 'Osmanlı Devleti (Bulgar Khanate)', { n: 'Osmanlı Devleti (Bulgaristan)' });
  rename((f) => f.n === 'Çağatay Hanlığı', { ar: 'خانية جغطاي (مغولستان)' });
  rename((f) => f.n === 'Ak Orda' && f.y >= 1492,
    { n: 'Kazak ve Özbek hanlıkları', ar: 'خانات القازاق والأوزبك', g: 'khanate' });
  rename((f) => f.y === 1530 && ['Nogay Ordası', 'Kazan Hanlığı', 'Astrahan Hanlığı'].includes(f.n),
    { n: 'Kazan, Astrahan ve Nogay hanlıkları', ar: 'خانيات قازان وأستراخان والنوغاي' });
  rename((f) => f.n === 'Hive Hanlığı', { n: 'Buhara ve Hive hanlıkları', ar: 'خانيتا بخارى وخيوة' });
  rename((f) => f.n === 'Orta Asya hanlıkları' && (f.y === 1783 || f.y === 1800) && f.lp[1] < 52,
    { n: 'Kafkasya hanlıkları', ar: 'خانيات القوقاز' });
  rename((f) => f.n === 'Songay İmparatorluğu' && f.y === 1600,
    { n: 'Timbuktu Paşalığı ve Dendi', ar: 'باشوية تمبكتو ودندي' });
  rename((f) => f.n === 'Songay İmparatorluğu' && f.y >= 1650,
    { n: 'Dendi (Songay bakiyesi)', ar: 'مملكة دندي (بقايا سنغاي)' });
  rename((f) => f.n === 'Mali İmparatorluğu' && f.y >= 1650, { n: 'Mali (bakiye)', ar: 'مالي (بقايا الإمبراطورية)' });
  rename((f) => f.n === 'Malaka Sultanlığı' && f.y >= 1530, { n: 'Cohor Sultanlığı', ar: 'سلطنة جوهور' });
  rename((f) => f.n === 'Samudra Pasai / Açe' && f.y <= 1500, { n: 'Samudra Pasai', ar: 'سلطنة سامودرا باساي' });
  rename((f) => f.n === 'Samudra Pasai / Açe' && f.y > 1500, { n: 'Açe Sultanlığı', ar: 'سلطنة آتشيه' });
  rename((f) => f.n === 'Harar (Mısır idaresi)',
    { n: 'Harar ve Somali kıyısı (Mısır idaresi)', ar: 'هرر وساحل الصومال (إدارة مصرية)' });
  // Annexed by then: Bengal (1576) and Ahmadnagar (1636) by the Mughals, Bidar (1619) by Bijapur
  const mughal = { n: 'Bâbürlüler (Babür İmparatorluğu)', ar: 'الدولة المغولية الهندية', g: 'mughal' };
  rename((f) => f.n === 'Bengal Sultanlığı' && f.y === 1600, mughal);
  rename((f) => f.n === 'Ahmednagar Sultanlığı' && f.y === 1650, mughal);
  rename((f) => f.n === 'Bîder Sultanlığı' && f.y === 1650, { n: 'Bîcâpur Sultanlığı', ar: 'سلطنة بيجابور' });

  // ───── Shapes drawn far too large ─────
  // The "Chagatai Khanate" of 1492 and 1500 runs across Mongolia to the Pacific; Moghulistan had
  // the extent the 1400 snapshot gives it.
  const moghulistan = data.find((f) => f.y === 1400 && f.n === 'Çağatay Hanlığı');
  data.filter((f) => f.n === 'Çağatay Hanlığı' && f.y > 1400).forEach((f) => {
    f.geo = clone(moghulistan.geo);
    f.lp = moghulistan.lp.slice();
    f.a = moghulistan.a;
  });
  // "Central Asian khanates" of 1600 and 1650 cover Siberia and Mongolia. What was Muslim-ruled
  // there is the Yarkent and Turfan khanates in the Tarim basin; the 1530 shape for the same
  // khanates takes in Ferghana instead.
  drop('replaced by the Tarim basin outline', (f) => (f.n === 'Buhara Hanlığı' && f.y === 1530)
    || (f.n === 'Orta Asya hanlıkları' && (f.y === 1600 || f.y === 1650)));
  [1530, 1600, 1650].forEach((y) => add({
    y, n: 'Yarkent ve Turfan hanlıkları', ar: 'خانيتا ياركند وتورفان', g: 'khanate', geo: clone(TARIM)
  }));
  // 1815: the eastern part reaches into Qing Dzungaria and the Altai; keep the Kazakh steppe
  const steppe = [[50, 35], [80, 42], [85, 46.8], [85, 56], [50, 56]];
  data.filter((f) => f.n === 'Orta Asya hanlıkları' && f.y === 1815 && G.bboxOf(f.geo)[2] > 90)
    .forEach((f) => reshape(f, G.clipGeometry(f.geo, steppe)));
  // Stray fragments of the Khiva shape far to the north-east
  data.filter((f) => f.n === 'Buhara ve Hive hanlıkları').forEach((f) => {
    const parts = G.polygonsOf(f.geo).filter((p) => {
      const b = G.bboxOf({ coordinates: p });
      return G.polygonArea(p) > 5000 && b[0] > 48 && b[2] < 72 && b[1] > 34 && b[3] < 48;
    });
    if (parts.length !== G.polygonsOf(f.geo).length) {
      reshape(f, parts.length === 1 ? { type: 'Polygon', coordinates: parts[0] } : { type: 'MultiPolygon', coordinates: parts });
    }
  });

  // ───── Islands and fragments that do not belong ─────
  const keepParts = (f, test) => {
    const all = G.polygonsOf(f.geo);
    const parts = all.filter((poly) => poly[0] && poly[0].length >= 4 && test(G.bboxOf({ coordinates: poly }), poly));
    if (parts.length === all.length) return;
    reshape(f, parts.length === 1 ? { type: 'Polygon', coordinates: parts[0] } : { type: 'MultiPolygon', coordinates: parts });
  };
  // Empty parts left by an earlier clip, the island of Bioko drawn as part of Kanem-Bornu, and
  // two islets in the Aral Sea
  data.forEach((f) => keepParts(f, () => true));
  data.filter((f) => f.n === 'Kânem-Bornu').forEach((f) => keepParts(f, (b) => b[1] > 8));
  data.filter((f) => f.n === 'Orta Asya hanlıkları' && f.y === 1815).forEach((f) => keepParts(f, (b, poly) => G.polygonArea(poly) > 5000));
  // The "Malaysian Islamic states" of 1492–1600 take in every island of the archipelago. Left out:
  // New Guinea, Bali and the islands east of it, Sulawesi (Gowa embraced Islam in 1605), and Java
  // while Majapahit still stood (until 1527).
  data.filter((f) => f.n === 'Malay sultanlıkları' && f.y <= 1600).forEach((f) => keepParts(f, (b) => {
    const x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2;
    if (x > 131) return false;
    if (y < -7.9 && x > 114.4) return false;
    if (x > 118.5 && x < 125.5 && y > -6.5) return false;
    if (f.y <= 1500 && x > 105 && x < 115 && y < -5.9) return false;
    return true;
  }));

  // ───── Overshoot into lands these rulers never held, cut along today's borders ─────
  const countries = (await G.loadSource(COUNTRIES)).features;
  const outline = (id) => countries.find((c) => c.properties.ADM0_A3 === id).geometry;
  const cutAway = (test, ids) => {
    const hits = [];
    data.filter(test).forEach((f) => {
      const box = G.bboxOf(f.geo);
      const lands = ids.map(outline).flatMap((geo) => G.polygonsOf(geo)).filter((poly) => {
        const b = G.bboxOf({ coordinates: poly });
        return b[2] > box[0] && b[0] < box[2] && b[3] > box[1] && b[1] < box[3];
      });
      if (!lands.length) return;
      const before = f.a;
      const rest = polygonClipping.difference(G.polygonsOf(f.geo), ...lands).filter((poly) => G.polygonArea(poly) > 400);
      const geo = G.simplifyGeometry({ type: 'MultiPolygon', coordinates: rest }, 0.02, 3, 50);
      if (!geo) throw new Error(`Nothing left of ${f.y} ${f.n}`);
      reshape(f, geo);
      if (before - f.a > 2000) hits.push({ y: f.y, n: `${f.n} −${Math.round((before - f.a) / 1000)}k km²` });
    });
    note(`cut away ${ids.join(', ')}`, hits);
  };
  // The Delhi sultans and the Mughals never ruled Nepal, Bhutan or Tibet
  cutAway((f) => f.g === 'india' || f.g === 'mughal', ['NPL', 'BTN', 'CHN']);
  // Ottoman Hungary stopped short of today's Slovakia and Slovenia
  cutAway((f) => f.g === 'ottoman', ['SVK', 'SVN']);
  // The Mossi kingdoms were never part of Mali
  cutAway((f) => f.n === 'Mali İmparatorluğu', ['BFA']);
  // Moghulistan ended at the Altai
  cutAway((f) => f.n === 'Çağatay Hanlığı', ['MNG']);

  // ───── Missing from the source snapshots ─────
  // Aceh kept its independence until the Aceh War (1873–1904)
  const aceh = data.find((f) => f.y === 1600 && f.n === 'Açe Sultanlığı');
  [1650, 1700, 1715, 1783, 1800, 1815, 1880].forEach((y) => add({ ...clone(aceh), y }));
  // The Walashma sultanate of Ifat (1285–1415)
  [1300, 1400].forEach((y) => add({ y, n: 'İfat Sultanlığı', ar: 'سلطنة إيفات', g: 'eastafrica', geo: clone(IFAT) }));
  // Mysore under Hyder Ali and Tipu Sultan (1761–1799)
  const world = await G.loadSource(SNAPSHOT_1783);
  const mysore = world.features.find((f) => f.properties.NAME === 'Mysore');
  add({ y: 1783, n: 'Maysor Sultanlığı', ar: 'سلطنة ميسور', g: 'india', geo: G.simplifyGeometry(mysore.geometry, 0.03, 3) });

  const bad = data.filter((f) => !f.n || !f.ar || !f.g || !f.geo || !f.lp || !(f.a >= 0));
  if (bad.length) throw new Error(`Incomplete entries: ${bad.map((f) => `${f.y} ${f.n}`).join('; ')}`);
  data.sort((a, b) => a.y - b.y);
  fs.writeFileSync(FILE, JSON.stringify(data));

  console.log(log.join('\n'));
  console.log(`\n${before} → ${data.length} entries, ${fs.statSync(FILE).size} bytes`);
  const totals = {};
  data.forEach((f) => { totals[f.y] = (totals[f.y] || 0) + f.a; });
  console.log(Object.entries(totals).map(([y, a]) => `${y}: ${(a / 1e6).toFixed(1)}`).join('  '));
}

main().catch((err) => { console.error(err); process.exit(1); });
