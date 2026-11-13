// Builds data/bugun.json: today's countries for the atlas. It holds each country's outline (to
// answer "where is this today?"), the land border lines, and — measured against the snapshots in
// data/islam-haritasi.json — how much of each country the Muslim-ruled states of every snapshot
// cover, and which of today's countries each state takes in.
// Sources: Natural Earth 1:50m admin-0 countries and land boundary lines (public domain).
// Usage: node 2050/tools/build-today.js [--src=<dir>]   (run again whenever the snapshots change)
const fs = require('fs');
const path = require('path');
const G = require('./geo');

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
const DATA = path.join(__dirname, '..', 'data');
const REGION = [-30, -40, 160, 75]; // the part of the world the atlas shows
const TOLERANCE = 0.04; // degrees, the same as the land outline
const MIN_PART = 400; // km²; smaller islands are left out
const RAD = Math.PI / 180;

// Dependencies, microstates and far-off territories that only clutter a historical map
const SKIP = new Set(['VAT', 'SMR', 'MCO', 'AND', 'LIE', 'JEY', 'GGY', 'IMN', 'ALD', 'FRO', 'IOT', 'SHN', 'HKG',
  'MAC', 'IOA', 'ATC', 'KAS', 'GUM', 'MNP', 'FSM', 'PLW', 'USA', 'GRL', 'KIR', 'NCL', 'FJI', 'SLB', 'NZL', 'ATF', 'HMD']);
// Drawn as part of the country they belong to under international law
const MERGE = { SOL: 'SOM', CYN: 'CYP' };
const NAMES = {
  ARE: 'الإمارات', OMN: 'عُمان', IRL: 'أيرلندا', COD: 'الكونغو الديمقراطية', COG: 'الكونغو',
  CAF: 'أفريقيا الوسطى', KGZ: 'قرغيزستان', SWZ: 'إسواتيني'
};

const overlaps = (a, b) => a[2] > b[0] && a[0] < b[2] && a[3] > b[1] && a[1] < b[3];

async function main() {
  const [world, borders] = await Promise.all([
    G.loadSource(NE + 'ne_50m_admin_0_countries.geojson'),
    G.loadSource(NE + 'ne_50m_admin_0_boundary_lines_land.geojson')
  ]);
  const snapshots = JSON.parse(fs.readFileSync(path.join(DATA, 'islam-haritasi.json'), 'utf8'));

  // ───── Countries ─────
  const byId = new Map();
  for (const f of world.features) {
    const p = f.properties;
    const id = MERGE[p.ADM0_A3] || p.ADM0_A3;
    if (SKIP.has(id) || !f.geometry) continue;
    const parts = G.polygonsOf(f.geometry).filter((poly) => overlaps(G.bboxOf({ coordinates: poly }), REGION));
    if (!parts.length) continue;
    const entry = byId.get(id) || { id, parts: [] };
    if (!MERGE[p.ADM0_A3]) {
      entry.ar = NAMES[id] || p.NAME_AR;
      entry.lp = [Math.round(p.LABEL_Y * 100) / 100, Math.round(p.LABEL_X * 100) / 100];
    }
    entry.parts.push(...parts);
    byId.set(id, entry);
  }
  const countries = [];
  for (const c of byId.values()) {
    // Keep every sizeable part, and always the largest one
    const sized = c.parts.map((poly) => ({ poly, area: G.polygonArea(poly) })).sort((a, b) => b.area - a.area);
    const kept = sized.filter((s, i) => i === 0 || s.area >= MIN_PART).map((s) => s.poly);
    const geo = G.simplifyGeometry({ type: 'MultiPolygon', coordinates: kept }, TOLERANCE, 2)
      || G.simplifyGeometry({ type: 'MultiPolygon', coordinates: [kept[0]] }, 0.005, 2);
    if (!geo || !c.ar) continue;
    if (!G.inGeometry(c.lp[1], c.lp[0], geo)) c.lp = G.labelPoint(geo);
    countries.push({ id: c.id, ar: c.ar, lp: c.lp, geo });
  }
  countries.sort((a, b) => a.id.localeCompare(b.id));

  // ───── Border lines ─────
  const lines = [];
  for (const f of borders.features) {
    const list = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const line of list) {
      if (!overlaps(G.bboxOf({ coordinates: line }), REGION)) continue;
      const tidy = G.tidyLine(G.simplifyLine(line, TOLERANCE), 2);
      if (tidy.length > 1) lines.push(tidy);
    }
  }

  // ───── How much of each country every snapshot covers ─────
  const years = [...new Set(snapshots.map((f) => f.y))].sort((a, b) => a - b);
  const byYear = years.map((y) => snapshots.filter((f) => f.y === y)
    .map((f) => ({ n: f.n, a: f.a, box: G.bboxOf(f.geo), polys: G.polygonsOf(f.geo).map((p) => ({ p, box: G.bboxOf({ coordinates: p }) })) }))
    .sort((a, b) => a.a - b.a)); // smallest first, so the most specific state wins an overlap
  const stateAt = (yi, x, y) => {
    for (const f of byYear[yi]) {
      if (x < f.box[0] || x > f.box[2] || y < f.box[1] || y > f.box[3]) continue;
      for (const { p, box } of f.polys) {
        if (x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3] && G.inPolygon(x, y, p)) return f.n;
      }
    }
    return null;
  };

  const names = [];
  const nameIndex = (n) => {
    let i = names.indexOf(n);
    if (i < 0) i = names.push(n) - 1;
    return i;
  };
  // cover[year][state] = { country index → [area covered, share of the country] }
  const cover = years.map(() => new Map());

  countries.forEach((c, ci) => {
    const box = G.bboxOf(c.geo);
    const step = Math.min(0.5, Math.max(0.04, Math.sqrt((box[2] - box[0]) * (box[3] - box[1]) / 900)));
    const parts = G.polygonsOf(c.geo).map((p) => ({ p, box: G.bboxOf({ coordinates: p }) }));
    const points = [];
    let total = 0;
    for (let x = box[0] + step / 2; x < box[2]; x += step) {
      for (let y = box[1] + step / 2; y < box[3]; y += step) {
        if (!parts.some(({ p, box: b }) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && G.inPolygon(x, y, p))) continue;
        const w = Math.cos(y * RAD) * step * step;
        points.push([x, y, w]);
        total += w;
      }
    }
    if (!points.length) return;
    const stats = years.map((_, yi) => {
      const tally = new Map();
      let covered = 0;
      for (const [x, y, w] of points) {
        const n = stateAt(yi, x, y);
        if (!n) continue;
        covered += w;
        tally.set(n, (tally.get(n) || 0) + w);
      }
      for (const [n, w] of tally) {
        if (!cover[yi].has(n)) cover[yi].set(n, []);
        cover[yi].get(n).push([ci, w, Math.round(100 * w / total)]);
      }
      const share = Math.round(100 * covered / total);
      if (share < 3) return null;
      const top = [...tally].map(([n, w]) => [nameIndex(n), Math.round(100 * w / total)])
        .filter((t) => t[1] >= 4).sort((a, b) => b[1] - a[1]).slice(0, 3);
      return [share, ...top];
    });
    if (stats.some(Boolean)) c.s = stats;
  });

  // Which of today's countries each state takes in: [country index, share of that country]
  const coverOut = {};
  years.forEach((y, yi) => {
    const out = {};
    for (const [n, list] of cover[yi]) {
      const sum = list.reduce((a, t) => a + t[1], 0);
      const picked = list.filter((t) => t[2] >= 10 || t[1] / sum >= 0.06)
        .sort((a, b) => b[1] - a[1]).slice(0, 16).map((t) => [t[0], t[2]]);
      if (picked.length) out[n] = picked;
    }
    coverOut[y] = out;
  });

  const file = path.join(DATA, 'bugun.json');
  fs.writeFileSync(file, JSON.stringify({ years, names, countries, lines, cover: coverOut }));
  const withHistory = countries.filter((c) => c.s).length;
  console.log(`${countries.length} countries (${withHistory} with Muslim rule in some snapshot), ${lines.length} border lines, ${fs.statSync(file).size} bytes`);
}

main().catch((err) => { console.error(err); process.exit(1); });
