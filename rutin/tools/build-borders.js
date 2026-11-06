// Builds borders.json for the Countries map: each country's outline, keyed by ISO alpha-2 code.
// Source: Natural Earth 1:50m admin-0 countries (public domain), simplified so the whole file stays
// small; it is only downloaded when the Countries page is opened. Usage: node tools/build-borders.js
const fs = require('fs');
const path = require('path');

const SRC = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson';
const TOLERANCE = 0.04; // degrees, about 4 km
const round = (n) => Math.round(n * 100) / 100;

// Douglas–Peucker on one ring
function simplify(points) {
  if (points.length < 5) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a];
    const [bx, by] = points[b];
    const dx = bx - ax, dy = by - ay;
    const len = Math.hypot(dx, dy);
    let max = 0, index = -1;
    for (let i = a + 1; i < b; i++) {
      // Distance to the segment's line, or to its start when both ends meet (a closed ring)
      const d = len
        ? Math.abs(dy * points[i][0] - dx * points[i][1] + bx * ay - by * ax) / len
        : Math.hypot(points[i][0] - ax, points[i][1] - ay);
      if (d > max) { max = d; index = i; }
    }
    if (max > TOLERANCE && index > 0) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

function ring(points) {
  const out = [];
  for (const [x, y] of simplify(points)) {
    const p = [round(x), round(y)];
    const last = out[out.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  }
  return out.length >= 4 ? out : null;
}

(async () => {
  const geo = await (await fetch(SRC)).json();
  // Only the countries the app shows (countries.js is built first)
  const listed = new Set((fs.readFileSync(path.join(__dirname, '..', 'countries.js'), 'utf8').match(/"cc":"([A-Z]{2})"/g) || []).map(s => s.slice(6, 8)));
  const out = {};
  for (const f of geo.features) {
    const cc = [f.properties.ISO_A2_EH, f.properties.ISO_A2].find(x => /^[A-Z]{2}$/.test(x || ''));
    if (!cc || !listed.has(cc)) continue;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const simplified = polys.map(p => p.map(ring).filter(Boolean)).filter(p => p.length);
    if (!simplified.length) continue;
    out[cc] = (out[cc] || []).concat(simplified);
  }
  const file = path.join(__dirname, '..', 'borders.json');
  fs.writeFileSync(file, JSON.stringify(out));
  console.log(`${Object.keys(out).length} outlines, ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
})().catch(e => { console.error(e); process.exit(1); });
