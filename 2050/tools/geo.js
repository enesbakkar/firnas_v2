// Small dependency-free geometry helpers shared by the atlas data tools.
// Coordinates are GeoJSON order: [longitude, latitude].
const fs = require('fs');
const path = require('path');

const RAD = Math.PI / 180;
const EARTH_R = 6371; // km

const polygonsOf = (geo) => (geo.type === 'Polygon' ? [geo.coordinates] : geo.coordinates);

function bboxOf(geo) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  const walk = (c) => {
    if (typeof c[0] === 'number') {
      if (c[0] < b[0]) b[0] = c[0];
      if (c[1] < b[1]) b[1] = c[1];
      if (c[0] > b[2]) b[2] = c[0];
      if (c[1] > b[3]) b[3] = c[1];
    } else c.forEach(walk);
  };
  walk(geo.coordinates);
  return b;
}

// Area of one ring on the sphere, in km²
function ringArea(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    sum += (x2 - x1) * RAD * (2 + Math.sin(y1 * RAD) + Math.sin(y2 * RAD));
  }
  return Math.abs(sum * EARTH_R * EARTH_R / 2);
}
const polygonArea = (poly) => poly.reduce((a, ring, i) => a + (i ? -ringArea(ring) : ringArea(ring)), 0);
const areaOf = (geo) => polygonsOf(geo).reduce((a, p) => a + polygonArea(p), 0);

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function inPolygon(x, y, poly) {
  if (!inRing(x, y, poly[0])) return false;
  for (let i = 1; i < poly.length; i++) if (inRing(x, y, poly[i])) return false;
  return true;
}
const inGeometry = (x, y, geo) => polygonsOf(geo).some((p) => inPolygon(x, y, p));

// Douglas–Peucker on one ring or line
function simplifyLine(points, tolerance) {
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
      const d = len
        ? Math.abs(dy * points[i][0] - dx * points[i][1] + bx * ay - by * ax) / len
        : Math.hypot(points[i][0] - ax, points[i][1] - ay);
      if (d > max) { max = d; index = i; }
    }
    if (max > tolerance && index > 0) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

const roundTo = (decimals) => {
  const k = 10 ** decimals;
  return (n) => Math.round(n * k) / k;
};

// Rounds a line and drops points that land on the previous one
function tidyLine(points, decimals) {
  const r = roundTo(decimals);
  const out = [];
  for (const [x, y] of points) {
    const p = [r(x), r(y)];
    const last = out[out.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  }
  return out;
}

// Simplified, rounded copy of a (Multi)Polygon; rings that collapse are dropped
function simplifyGeometry(geo, tolerance, decimals, minArea = 0) {
  const polys = [];
  for (const poly of polygonsOf(geo)) {
    const rings = [];
    poly.forEach((ring, i) => {
      const t = tidyLine(simplifyLine(ring, tolerance), decimals);
      if (t.length >= 4 && (i === 0 || ringArea(t) > minArea)) rings.push(t);
      else if (i === 0) rings.length = 0;
    });
    if (rings.length && rings[0].length >= 4 && ringArea(rings[0]) >= minArea) polys.push(rings);
  }
  if (!polys.length) return null;
  return polys.length === 1 ? { type: 'Polygon', coordinates: polys[0] } : { type: 'MultiPolygon', coordinates: polys };
}

// Sutherland–Hodgman clip of one ring against a convex area. The area is a list of corner points
// in counter-clockwise order; two points alone describe a half-plane (what lies left of a → b).
function clipRing(ring, area) {
  let pts = ring.slice(0, -1);
  const edges = area.length === 2 ? 1 : area.length;
  for (let e = 0; e < edges; e++) {
    const a = area[e], b = area[(e + 1) % area.length];
    const side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const cur = pts[i];
      const prev = pts[(i + pts.length - 1) % pts.length];
      const sc = side(cur), sp = side(prev);
      if ((sc >= 0) !== (sp >= 0)) {
        const t = sp / (sp - sc);
        out.push([prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t]);
      }
      if (sc >= 0) out.push(cur);
    }
    pts = out;
    if (pts.length < 3) return null;
  }
  pts.push(pts[0]);
  return pts;
}

const boxArea = ([west, south, east, north]) => [[west, south], [east, south], [east, north], [west, north]];

function clipGeometry(geo, area, decimals = 3) {
  const polys = [];
  for (const poly of polygonsOf(geo)) {
    const outer = clipRing(poly[0], area);
    if (!outer) continue;
    const rings = [tidyLine(outer, decimals)];
    if (rings[0].length < 4) continue;
    for (let i = 1; i < poly.length; i++) {
      const hole = clipRing(poly[i], area);
      if (hole) rings.push(tidyLine(hole, decimals));
    }
    polys.push(rings);
  }
  if (!polys.length) return null;
  return polys.length === 1 ? { type: 'Polygon', coordinates: polys[0] } : { type: 'MultiPolygon', coordinates: polys };
}

// A point well inside the largest part of the shape, for placing its label: [lat, lng]
function labelPoint(geo) {
  let best = null, bestArea = -1;
  for (const poly of polygonsOf(geo)) {
    const a = polygonArea(poly);
    if (a > bestArea) { bestArea = a; best = poly; }
  }
  const b = bboxOf({ coordinates: best[0] });
  const kx = Math.cos((b[1] + b[3]) / 2 * RAD);
  const edgeDistance = (x, y) => {
    let min = Infinity;
    for (const ring of best) {
      for (let i = 0; i < ring.length - 1; i++) {
        const ax = (ring[i][0] - x) * kx, ay = ring[i][1] - y;
        const bx = (ring[i + 1][0] - x) * kx, by = ring[i + 1][1] - y;
        const dx = bx - ax, dy = by - ay;
        const len = dx * dx + dy * dy;
        const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
        const d = Math.hypot(ax + t * dx, ay + t * dy);
        if (d < min) min = d;
      }
    }
    return min;
  };
  let point = null, far = -1;
  const scan = (x0, y0, x1, y1, n) => {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const x = x0 + (x1 - x0) * (i + 0.5) / n;
        const y = y0 + (y1 - y0) * (j + 0.5) / n;
        if (!inPolygon(x, y, best)) continue;
        const d = edgeDistance(x, y);
        if (d > far) { far = d; point = [x, y]; }
      }
    }
  };
  scan(b[0], b[1], b[2], b[3], 48);
  if (!point) point = best[0][0];
  const sx = (b[2] - b[0]) / 48, sy = (b[3] - b[1]) / 48;
  scan(point[0] - sx, point[1] - sy, point[0] + sx, point[1] + sy, 10);
  const r = roundTo(2);
  return [r(point[1]), r(point[0])];
}

// Reads a source file from a local folder (--src=<dir>) or downloads it
async function loadSource(url) {
  const arg = process.argv.find((a) => a.startsWith('--src='));
  if (arg) {
    const file = path.join(arg.slice(6), path.basename(url));
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

module.exports = {
  polygonsOf, bboxOf, ringArea, polygonArea, areaOf, inRing, inPolygon, inGeometry,
  simplifyLine, simplifyGeometry, tidyLine, clipGeometry, boxArea, labelPoint, roundTo, loadSource
};
