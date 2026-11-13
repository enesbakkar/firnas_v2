// أطلس الجغرافيا الإسلامية: the Muslim-ruled states in 24 snapshots (data/islam-haritasi.json, one
// entry per state per snapshot year) on a Natural Earth base (data/zemin.json), with today's
// countries (data/bugun.json) for orientation. The written content lives in icerik.js.
(function () {
    'use strict';

    const { GROUPS, ERAS, CAPITALS, HOLY, REGIONS, EVENTS, INFO } = window.ATLAS_ICERIK;

    const DATA = '/2050/data/';
    const FIRST_YEAR = 622; // the state of Medina
    const LAST_YEAR = 1924; // the caliphate abolished
    const SPEEDS = [[1, 2400], [2, 1300], [0.5, 4000]];
    const STORE = 'atlas-2050';
    const ICON_PLAY = '<svg viewBox="0 0 16 16"><path d="M4.5 2.5v11l9-5.5z"/></svg>';
    const ICON_PAUSE = '<svg viewBox="0 0 16 16"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z"/></svg>';
    const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const narrow = () => window.innerWidth <= 900;
    const HOME = window.innerWidth < 600 ? { center: [26, 32], zoom: 2 } : { center: [30, 40], zoom: 3 };
    // Opened as a module inside the İstikamet app (an iframe)
    const EMBED = window.self !== window.top || new URLSearchParams(location.search).has('embed');
    if (EMBED) document.documentElement.classList.add('embed');

    // ───── Formatting ─────
    const AR = new Intl.NumberFormat('ar-EG', { useGrouping: false });
    const AR1 = new Intl.NumberFormat('ar-EG', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const ARG = new Intl.NumberFormat('ar-EG');
    const yr = y => AR.format(y) + 'م';
    const hijri = y => AR.format(Math.max(1, Math.round((y - 622) * 33 / 32))) + 'هـ';
    const mkm = km2 => AR1.format(km2 / 1e6);
    const km = km2 => km2 >= 1e6 ? mkm(km2) + ' مليون كم²' : ARG.format(Math.max(1, Math.round(km2 / 1000))) + ' ألف كم²';
    const spanOf = g => AR.format(g.span[0]) + '–' + AR.format(g.span[1]) + 'م';
    const about = years => 'نحو ' + AR.format(Math.max(10, Math.round(years / 10) * 10)) + ' سنة';
    const point = (lat, lng) => Math.abs(lat).toFixed(2) + '°' + (lat >= 0 ? 'N' : 'S') + ' ' + Math.abs(lng).toFixed(2) + '°' + (lng >= 0 ? 'E' : 'W');
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const baseName = n => n.replace(/\s*\(.*\)$/, '').split(':')[0];
    const dot = color => '<span class="dot" style="background:' + color + '"></span>';

    const $ = id => document.getElementById(id);
    const els = {
        area: $('map-area'), loading: $('loading'), loadingText: $('loading-text'), range: $('range'), ticks: $('ticks'),
        chart: $('chart'), chartLabel: $('chart-label'), chartMax: $('chart-max'),
        play: $('btn-play'), prev: $('btn-prev'), next: $('btn-next'), speed: $('btn-speed'),
        modeEra: $('mode-era'), modeAll: $('mode-all'), back: $('btn-back'), backLabel: $('back-label'),
        full: $('btn-full'), reset: $('btn-reset'), layersBtn: $('btn-layers'), layersMenu: $('layers-menu'), helpBtn: $('btn-help'),
        help: $('help'), helpClose: $('help-close'), coords: $('coords'), peek: $('peek'),
        legend: $('legend'), legendToggle: $('legend-toggle'), legendTitle: $('legend-title'), legendBody: $('legend-body'),
        readout: $('readout'), rk: $('readout-k'), ry: $('ry'), rh: $('rh'), rt: $('rt'),
        side: $('side'), sideBody: $('side-body'),
        tabs: { brief: $('tab-brief'), ent: $('tab-ent'), dyn: $('tab-dyn'), today: $('tab-today') },
        panes: { brief: $('pane-brief'), ent: $('pane-ent'), dyn: $('pane-dyn'), today: $('pane-today') },
        bSub: $('b-sub'), bTitle: $('b-title'), bDesc: $('b-desc'),
        k1: $('k1'), k1l: $('k1-l'), k2: $('k2'), k2l: $('k2-l'), k3: $('k3'), k3l: $('k3-l'), k4: $('k4'), k4l: $('k4-l'),
        card: $('card'), secEvents: $('sec-events'), evRange: $('ev-range'), events: $('events'),
        secShift: $('sec-shift'), shift: $('shift'), topLabel: $('top-label'), topTable: $('top-table').tBodies[0],
        entLabel: $('ent-label'), entTable: $('ent-table').tBodies[0],
        profile: $('profile'), dynList: $('dyn-list'),
        countryCard: $('country-card'), countryList: $('country-list'), sortYears: $('sort-years'), sortName: $('sort-name'),
        search: $('search'), results: $('results'), sSnap: $('s-snap'), sFocus: $('s-focus')
    };
    els.play.innerHTML = ICON_PLAY;

    // ───── State ─────
    const S = {
        years: [], byYear: {}, weights: [], names: new Map(), ents: {},
        idx: 0, mode: 'era', focus: null, tab: 'brief',
        sel: null,      // the selected state (its `n`)
        probe: null,    // the clicked place: { lat, lng, hist }
        event: null,    // the open event (its index in EVENTS)
        country: null,  // the selected country of today
        sort: 'years',
        layers: { labels: true, sites: true, events: true, borders: true, today: false, regions: false, grid: true },
        today: null,    // data/bugun.json, once it has loaded
        timer: null, speed: 0
    };
    const eventIdx = []; // the snapshot each event leads up to

    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { /* private mode */ }
    Object.keys(S.layers).forEach(k => { if (saved.layers && typeof saved.layers[k] === 'boolean') S.layers[k] = saved.layers[k]; });
    function save() {
        try { localStorage.setItem(STORE, JSON.stringify({ idx: S.idx, layers: S.layers })); } catch (e) { /* private mode */ }
    }

    // ───── Map ─────
    const map = L.map('map', {
        center: HOME.center,
        zoom: HOME.zoom,
        minZoom: 2,
        maxZoom: 8,
        zoomSnap: 0.25,
        zoomControl: false,
        attributionControl: false,
        maxBounds: [[-60, -60], [82, 190]],
        maxBoundsViscosity: 0.8
    });
    L.control.zoom({ position: 'bottomleft', zoomInTitle: 'تكبير', zoomOutTitle: 'تصغير' }).addTo(map);
    L.control.scale({ position: 'bottomleft', imperial: false }).addTo(map);

    // Only the states, the event markers and the popups take the pointer; every other pane lets it through
    const pane = (name, z, passive) => {
        const p = map.createPane(name);
        p.style.zIndex = z;
        if (passive) p.style.pointerEvents = 'none';
        return name;
    };
    pane('land', 200, true);
    pane('grid', 230, true);
    pane('water', 250, true);
    pane('states', 400);
    pane('borders', 410, true);
    pane('country', 420, true);
    pane('sites', 620, true);
    pane('events', 630);
    pane('probe', 640, true);
    const landRenderer = L.canvas({ pane: 'land', padding: 0.5 });
    const gridRenderer = L.canvas({ pane: 'grid', padding: 0.5 });
    const waterRenderer = L.canvas({ pane: 'water', padding: 0.5 });
    const stateRenderer = L.svg({ pane: 'states', padding: 0.6 });
    const heatRenderer = L.canvas({ pane: 'states', padding: 0.5 });
    const borderRenderer = L.canvas({ pane: 'borders', padding: 0.5 });
    const countryRenderer = L.svg({ pane: 'country', padding: 0.6 });

    // 10° graticule
    const lines = [];
    for (let lat = -60; lat <= 80; lat += 10) lines.push([[lat, -60], [lat, 190]]);
    for (let lng = -60; lng <= 190; lng += 10) lines.push([[-60, lng], [82, lng]]);
    const graticule = L.polyline(lines, { renderer: gridRenderer, pane: 'grid', color: '#5fd38d', weight: 0.5, opacity: 0.08, interactive: false });

    const M = {
        states: null, borders: null, country: null, probe: null,
        labels: L.layerGroup().addTo(map), regions: L.layerGroup().addTo(map), todayLabels: L.layerGroup().addTo(map),
        sites: L.layerGroup().addTo(map), events: L.layerGroup().addTo(map), eventMarkers: {},
        popup: L.popup({ className: 'ev-pop', maxWidth: 270, offset: [0, -6], autoPanPadding: [30, 30] }),
        hover: L.tooltip({ className: 'tip', direction: 'top', offset: [0, -10], opacity: 1 })
    };

    // ───── Geometry ─────
    function boxOf(geo) {
        const b = [Infinity, Infinity, -Infinity, -Infinity];
        const walk = c => {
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
    const inBox = (x, y, b) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
    function inRing(x, y, ring) {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
            if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
    }
    function inGeo(x, y, geo) {
        const polys = geo.type === 'Polygon' ? [geo.coordinates] : geo.coordinates;
        return polys.some(p => inRing(x, y, p[0]) && !p.slice(1).some(hole => inRing(x, y, hole)));
    }
    const boundsOf = feats => L.geoJSON(feats.map(f => ({ type: 'Feature', geometry: f.geo }))).getBounds();
    const fitOpts = z => ({
        paddingTopLeft: [50, narrow() ? 70 : 110], paddingBottomRight: [narrow() ? 50 : 250, 60],
        maxZoom: z, duration: REDUCED ? 0 : 0.9
    });

    // The state that holds a place in one snapshot: the smallest shape wins an overlap
    function stateAt(yi, lat, lng) {
        let hit = null;
        for (const f of S.byYear[S.years[yi]]) {
            if (inBox(lng, lat, f.box) && (!hit || f.a < hit.a) && inGeo(lng, lat, f.geo)) hit = f;
        }
        return hit;
    }
    const historyAt = (lat, lng) => S.years.map((_, yi) => stateAt(yi, lat, lng));
    // All the land ever held, by one dynasty or by any: measured on a one-degree grid, which is
    // close enough for a headline figure
    const everHeld = {};
    function areaEver(g) {
        const key = g || '*';
        if (everHeld[key] !== undefined) return everHeld[key];
        const feats = S.years.flatMap(y => S.byYear[y].filter(f => !g || f.g === g));
        const west = Math.min(...feats.map(f => f.box[0])), east = Math.max(...feats.map(f => f.box[2]));
        const south = Math.min(...feats.map(f => f.box[1])), north = Math.max(...feats.map(f => f.box[3]));
        let sum = 0;
        for (let lat = Math.floor(south) + 0.5; lat < north; lat++) {
            const cell = 111.32 * 111.32 * Math.cos(lat * Math.PI / 180);
            for (let lng = Math.floor(west) + 0.5; lng < east; lng++) {
                if (feats.some(f => inBox(lng, lat, f.box) && inGeo(lng, lat, f.geo))) sum += cell;
            }
        }
        return (everHeld[key] = sum);
    }
    const countryAt = (lat, lng) => (S.today && S.today.countries.find(c => inBox(lng, lat, c.box) && inGeo(lng, lat, c.geo))) || null;

    // ───── Data helpers ─────
    const groupOf = f => GROUPS[f.g];
    const groupKeys = Object.keys(GROUPS);
    const order = g => groupKeys.indexOf(g);
    const yearNow = () => S.years[S.idx];
    const areaOf = (y, g) => S.byYear[y].reduce((s, f) => s + (!g || f.g === g ? f.a : 0), 0);
    const present = (yi, g) => S.byYear[S.years[yi]].some(f => f.g === g);
    const colorOf = n => (S.names.has(n) ? GROUPS[S.names.get(n).g].color : '#5fd38d');
    const arOf = n => (S.names.has(n) ? S.names.get(n).ar : n);
    function infoOf(n) {
        let e = INFO[n] !== undefined ? INFO[n] : INFO[baseName(n)];
        if (typeof e === 'string') e = INFO[e];
        return e || {};
    }
    // The states of a snapshot; a state drawn in several pieces counts once
    function entities(y) {
        if (S.ents[y]) return S.ents[y];
        const m = new Map();
        S.byYear[y].forEach(f => {
            const e = m.get(f.n) || { n: f.n, ar: f.ar, g: f.g, a: 0, feats: [] };
            e.a += f.a;
            e.feats.push(f);
            m.set(f.n, e);
        });
        return (S.ents[y] = [...m.values()]);
    }
    // Snapshots in a row that share a key become one run
    function runsOf(list, keyOf) {
        const runs = [];
        list.forEach((item, i) => {
            const key = keyOf(item);
            const last = runs[runs.length - 1];
            if (last && last.key === key) last.to = i;
            else runs.push({ key, from: i, to: i, item });
        });
        return runs;
    }
    const runYears = r => (r.from === r.to ? yr(S.years[r.from]) : AR.format(S.years[r.from]) + '–' + yr(S.years[r.to]));
    const yearsIn = test => S.weights.reduce((s, w, i) => s + (test(i) ? w : 0), 0);
    // 24 cells, one per snapshot: [colour, opacity] or nothing
    function strip(cells) {
        return '<div class="strip">' + cells.map((c, i) => '<i title="' + yr(S.years[i]) + '"'
            + (S.mode === 'era' && i === S.idx ? ' class="now"' : '')
            + (c ? ' style="background:' + c[0] + ';opacity:' + c[1] + '"' : '') + '></i>').join('') + '</div>';
    }

    // ───── The states of one snapshot ─────
    function eraStyle(f) {
        const c = groupOf(f).color;
        const dim = S.focus && f.g !== S.focus;
        const sel = f.n === S.sel;
        return {
            color: sel ? '#e3b341' : (dim ? '#3a4a44' : c),
            weight: sel ? 2.2 : (dim ? 0.6 : 1.2),
            opacity: dim ? 0.6 : 0.95,
            fillColor: dim ? '#2a3833' : c,
            fillOpacity: dim ? 0.25 : (sel ? 0.5 : 0.34)
        };
    }
    const scale = (s, k) => ({ opacity: s.opacity * k, fillOpacity: s.fillOpacity * k });
    function fade(layer, from, to, done) {
        const items = [];
        layer.eachLayer(l => items.push(l));
        let finished = false;
        const finish = () => {
            if (finished) return;
            finished = true;
            items.forEach(l => l.setStyle(scale(l._t, to)));
            if (done) done();
        };
        if (REDUCED) return finish();
        const t0 = performance.now(), dur = 420;
        // Frames stop while the page is hidden; the timer still gets the layers to their end state
        setTimeout(finish, dur + 250);
        (function frame(now) {
            if (finished) return;
            const p = Math.min(1, (now - t0) / dur);
            if (p >= 1) return finish();
            const k = from + (to - from) * (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
            items.forEach(l => l.setStyle(scale(l._t, k)));
            requestAnimationFrame(frame);
        })(t0);
    }

    function drawEra(animate) {
        return L.geoJSON(S.byYear[yearNow()].map(f => ({ type: 'Feature', properties: f, geometry: f.geo })), {
            renderer: stateRenderer,
            pane: 'states',
            style: feat => Object.assign({ className: 'polity' }, eraStyle(feat.properties), animate ? { opacity: 0, fillOpacity: 0 } : {}),
            onEachFeature: (feat, l) => {
                const f = feat.properties;
                l._f = f;
                l._t = eraStyle(f);
                l.bindTooltip('<strong>' + esc(f.ar) + '</strong><span>' + esc(groupOf(f).name) + ' · ' + km(f.a) + '</span>',
                    { sticky: true, className: 'tip', direction: 'top', offset: [0, -10], opacity: 1 });
                l.on('mouseover', () => l.setStyle({ weight: l._t.weight + 1, fillOpacity: Math.min(0.65, l._t.fillOpacity + 0.16) }));
                l.on('mouseout', () => l.setStyle({ weight: l._t.weight, fillOpacity: l._t.fillOpacity }));
            }
        });
    }

    // Every snapshot on top of the others in one colour: the longer a place was held, the more opaque
    // it gets. A snapshot's opacity follows the years it stands for, so 1 − e^(−k·years) holds anywhere.
    const HEAT = 0.82;
    const heatK = () => -Math.log(1 - HEAT) / (LAST_YEAR - FIRST_YEAR);
    const heatAlpha = years => 1 - Math.exp(-heatK() * years);
    function drawHeat() {
        const color = S.focus ? GROUPS[S.focus].color : '#5fd38d';
        const feats = [];
        S.years.forEach((y, yi) => S.byYear[y].forEach(f => {
            if (!S.focus || f.g === S.focus) feats.push({ type: 'Feature', properties: { yi }, geometry: f.geo });
        }));
        return L.geoJSON(feats, {
            renderer: heatRenderer,
            pane: 'states',
            interactive: false,
            style: feat => ({ stroke: false, fillColor: color, fillOpacity: heatAlpha(S.weights[feat.properties.yi]) })
        });
    }

    function draw(animate) {
        const old = M.states;
        const era = S.mode === 'era';
        const layer = (era ? drawEra(animate) : drawHeat()).addTo(map);
        M.states = layer;
        if (old) {
            if (animate && old._era && era) fade(old, 1, 0, () => map.removeLayer(old));
            else map.removeLayer(old);
        }
        layer._era = era;
        if (era && animate) fade(layer, 0, 1);
        markSelected();
        drawLabels();
        drawSites();
        drawEvents();
    }

    function restyle() {
        if (!M.states || !M.states._era) return;
        M.states.eachLayer(l => {
            l._t = eraStyle(l._f);
            l.setStyle(l._t);
        });
        markSelected();
    }

    function markSelected() {
        if (!M.states || !M.states._era) return;
        M.states.eachLayer(l => {
            if (l._f.n === S.sel) l.bringToFront();
        });
    }

    // ───── Labels and markers ─────
    const label = (latlng, text, cls) => L.tooltip({ permanent: true, direction: 'center', className: 'lbl ' + cls, interactive: false })
        .setLatLng(latlng).setContent(esc(text));

    function drawLabels() {
        M.labels.clearLayers();
        if (!S.layers.labels || S.mode !== 'era') return;
        const z = map.getZoom();
        const min = 900000 / Math.pow(3.2, z - 3);
        const best = new Map();
        S.byYear[yearNow()].forEach(f => {
            const k = baseName(f.ar);
            if (!best.has(k) || best.get(k).a < f.a) best.set(k, f);
        });
        best.forEach((f, name) => {
            if (f.a < min || (S.focus && f.g !== S.focus)) return;
            label(f.lp, name, f.a > 2500000 && z < 5 ? 'lg' : '').addTo(M.labels);
        });
    }

    function drawRegions() {
        M.regions.clearLayers();
        if (!S.layers.regions) return;
        const z = map.getZoom();
        REGIONS.forEach(([name, lat, lng, major]) => {
            if (z >= 4 || (major && z >= 3)) label([lat, lng], name, 'region').addTo(M.regions);
        });
    }

    function drawTodayLabels() {
        M.todayLabels.clearLayers();
        if (!S.layers.today || !S.today) return;
        const k = Math.pow(2, map.getZoom());
        S.today.countries.forEach(c => {
            const size = Math.hypot(c.box[2] - c.box[0], c.box[3] - c.box[1]);
            if (size * k >= 70) label(c.lp, c.ar, 'today').addTo(M.todayLabels);
        });
    }

    const siteIcon = (name, holy) => L.divIcon({
        className: 'site' + (holy ? ' holy' : ''),
        iconSize: holy ? [10, 10] : [11, 11],
        iconAnchor: holy ? [5, 5] : [5.5, 5.5],
        html: '<b></b><span>' + esc(name) + '</span>'
    });
    function drawSites() {
        M.sites.clearLayers();
        if (!S.layers.sites) return;
        const seen = new Set();
        if (S.mode === 'era') {
            const y = yearNow();
            CAPITALS.forEach(([name, lat, lng, from, to, g]) => {
                if (y < from || y > to || seen.has(name) || (S.focus && g !== S.focus)) return;
                seen.add(name);
                L.marker([lat, lng], { icon: siteIcon(name, false), pane: 'sites', keyboard: false, interactive: false }).addTo(M.sites);
            });
        }
        HOLY.forEach(([name, lat, lng]) => {
            if (!seen.has(name)) L.marker([lat, lng], { icon: siteIcon(name, true), pane: 'sites', keyboard: false, interactive: false }).addTo(M.sites);
        });
    }

    // ───── Events ─────
    const eventsNow = () => EVENTS.map((e, k) => k).filter(k => eventIdx[k] === S.idx);
    const eventYear = e => yr(e[0]) + ' · ' + hijri(e[0]);

    function drawEvents() {
        M.events.clearLayers();
        M.eventMarkers = {};
        if (!S.layers.events || S.mode !== 'era') return;
        eventsNow().forEach(k => {
            const e = EVENTS[k];
            const marker = L.marker([e[1], e[2]], {
                icon: L.divIcon({ className: 'ev ev-' + e[3] + (S.event === k ? ' on' : ''), iconSize: [14, 14], iconAnchor: [7, 7] }),
                pane: 'events', keyboard: false
            });
            marker.bindTooltip('<strong>' + esc(e[4]) + '</strong><span>' + yr(e[0]) + '</span>', { className: 'tip', direction: 'top', offset: [0, -10], opacity: 1 });
            marker.on('click', ev => {
                L.DomEvent.stop(ev);
                openEvent(k, false);
            });
            M.eventMarkers[k] = marker.addTo(M.events);
        });
    }

    function markEvent() {
        els.events.querySelectorAll('.ev-row').forEach(row => row.classList.toggle('open', +row.dataset.k === S.event));
        Object.keys(M.eventMarkers).forEach(k => {
            const icon = M.eventMarkers[k]._icon;
            if (icon) icon.classList.toggle('on', +k === S.event);
        });
    }

    function openEvent(k, fly) {
        const e = EVENTS[k];
        map.closePopup();
        S.event = k;
        const at = L.latLng(e[1], e[2]);
        M.popup.options.autoPan = !fly;
        M.popup.setLatLng(at)
            .setContent('<b>' + esc(e[4]) + '</b><small>' + eventYear(e) + '</small><p>' + esc(e[5]) + '</p>')
            .openOn(map);
        if (fly) map.flyTo(at, Math.max(map.getZoom(), 5), { duration: REDUCED ? 0 : 0.8 });
        markEvent();
        if (S.tab !== 'brief') showTab('brief');
        const row = els.events.querySelector('.ev-row.open');
        if (row && !narrow()) row.scrollIntoView({ block: 'nearest', behavior: REDUCED ? 'auto' : 'smooth' });
    }
    map.on('popupclose', () => {
        S.event = null;
        markEvent();
    });

    // ───── Selecting: a state, a place, a country ─────
    function setProbeMarker() {
        if (M.probe) map.removeLayer(M.probe);
        M.probe = null;
        if (!S.probe) return;
        M.probe = L.marker([S.probe.lat, S.probe.lng], {
            icon: L.divIcon({ className: 'probe', iconSize: [22, 22], iconAnchor: [11, 11] }), pane: 'probe', interactive: false, keyboard: false
        }).addTo(map);
    }

    // A click on the map: who held this place, in this snapshot and in all the others
    function probeAt(latlng) {
        const lat = latlng.lat, lng = L.Util.wrapNum(latlng.lng, [-180, 180], true);
        S.probe = { lat, lng, hist: historyAt(lat, lng) };
        if (S.mode === 'era') S.sel = S.probe.hist[S.idx] ? S.probe.hist[S.idx].n : null;
        setProbeMarker();
        restyle();
        showTab('brief');
        updatePeek();
    }

    // A state picked from a list or the search
    function select(name, fly) {
        S.sel = name;
        S.probe = null;
        setProbeMarker();
        restyle();
        showTab('brief');
        updatePeek();
        if (name && fly) {
            const feats = S.byYear[yearNow()].filter(f => f.n === name);
            if (feats.length) map.flyToBounds(boundsOf(feats), fitOpts(6));
        }
    }

    function clearSelection() {
        S.sel = null;
        S.probe = null;
        setProbeMarker();
        restyle();
        renderTab();
        updatePeek();
    }

    function selectCountry(id, fly) {
        S.country = id;
        if (M.country) map.removeLayer(M.country);
        M.country = null;
        const c = id && S.today && S.today.countries.find(x => x.id === id);
        if (c) {
            M.country = L.geoJSON({ type: 'Feature', geometry: c.geo }, {
                renderer: countryRenderer, pane: 'country', interactive: false,
                style: { color: '#f2f6f3', weight: 1.6, dashArray: '5 4', fillColor: '#f2f6f3', fillOpacity: 0.05 }
            }).addTo(map);
            if (fly) map.flyToBounds(M.country.getBounds(), fitOpts(6));
        }
        if (id) showTab('today');
        else renderTab();
        updatePeek();
    }

    // On a narrow screen the panel sits below the map: say what is selected and lead down to it
    function updatePeek() {
        let text = '';
        if (S.sel) text = arOf(S.sel);
        else if (S.probe) text = 'تاريخ الموقع المحدد';
        else if (S.country && S.today) text = S.today.countries.find(c => c.id === S.country).ar;
        els.peek.hidden = !text;
        els.area.classList.toggle('has-peek', !!text);
        if (text) els.peek.innerHTML = '<b>' + esc(text) + '</b><small>التفاصيل ↓</small>';
    }

    // ───── Readout, status and legend ─────
    function renderReadout() {
        const y = yearNow();
        if (S.mode === 'all') {
            els.rk.textContent = 'الامتداد الكلي';
            els.ry.textContent = AR.format(S.years[0]) + '–' + yr(S.years[S.years.length - 1]);
            els.rh.textContent = '';
            els.rt.textContent = S.focus ? GROUPS[S.focus].name : 'مدة الحكم الإسلامي';
        } else {
            els.rk.textContent = 'اللقطة الزمنية ' + AR.format(S.idx + 1) + ' من ' + AR.format(S.years.length);
            els.ry.textContent = yr(y);
            els.rh.textContent = '≈ ' + hijri(y);
            els.rt.textContent = ERAS[y].t;
        }
        els.readout.classList.remove('flash');
        void els.readout.offsetWidth;
        els.readout.classList.add('flash');
        els.sSnap.textContent = S.mode === 'all' ? 'العرض: الامتداد الكلي' : 'اللقطة: ' + yr(y) + ' / ' + hijri(y);
        els.sFocus.textContent = 'التركيز: ' + (S.focus ? GROUPS[S.focus].name : 'الكل');
    }

    function renderLegend() {
        els.legendBody.innerHTML = '';
        if (S.mode === 'all') {
            const color = S.focus ? GROUPS[S.focus].color : '#5fd38d';
            const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)).join(',');
            const stops = [0, 100, 300, 600, 900, 1300].map(t => 'rgba(' + rgb + ',' + heatAlpha(t).toFixed(2) + ') ' + Math.round(t / 13) + '%');
            els.legendTitle.textContent = S.focus ? 'مدة حكم ' + GROUPS[S.focus].name : 'مدة الحكم الإسلامي';
            els.legendBody.innerHTML = '<div class="ramp"><div class="ramp-bar" style="background:linear-gradient(to left,' + stops.join(',') + '),#16201c"></div>'
                + '<div class="ramp-ticks"><span>أقل من قرن</span><span>٦ قرون</span><span>١٣ قرناً</span></div>'
                + '<p>كلما اشتدّ اللون طالت المدة. انقر أي موقع لمعرفة تاريخه.</p></div>';
            return;
        }
        els.legendTitle.textContent = 'مفتاح الألوان';
        const y = yearNow();
        groupKeys.map(g => [g, areaOf(y, g)]).filter(t => t[1] > 0).sort((a, b) => b[1] - a[1]).forEach(([g]) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'lg-row' + (S.focus === g ? ' on' : (S.focus ? ' off' : ''));
            b.innerHTML = dot(GROUPS[g].color) + esc(GROUPS[g].name);
            b.addEventListener('click', () => setFocus(S.focus === g ? null : g));
            els.legendBody.appendChild(b);
        });
    }

    // ───── Panel: the briefing ─────
    function tableRow(color, title, sub, value, frac) {
        const tr = document.createElement('tr');
        tr.innerHTML = '<td>' + dot(color) + esc(title) + (sub ? '<div class="grp">' + esc(sub) + '</div>' : '')
            + '<div class="meter" style="width:' + Math.max(2, frac * 100).toFixed(1) + '%;background:' + color + '"></div></td>'
            + '<td class="num">' + esc(value) + '</td>';
        return tr;
    }
    function entityRow(en, max, withGroup) {
        const tr = tableRow(GROUPS[en.g].color, en.ar, withGroup ? GROUPS[en.g].name : '', km(en.a), en.a / max);
        if (en.n === S.sel) tr.classList.add('on');
        tr.addEventListener('click', () => select(en.n, true));
        return tr;
    }

    function renderBrief() {
        const all = S.mode === 'all';
        els.secEvents.hidden = all;
        els.topTable.innerHTML = '';
        if (all) {
            const g = S.focus && GROUPS[S.focus];
            const list = S.years.map((y, i) => i).filter(i => !S.focus || present(i, S.focus));
            const peak = list.reduce((b, i) => (areaOf(S.years[i], S.focus) > areaOf(S.years[b], S.focus) ? i : b), list[0]);
            els.bSub.textContent = g ? spanOf(g) : AR.format(FIRST_YEAR) + '–' + yr(LAST_YEAR);
            els.bTitle.textContent = g ? g.name : 'كل أرض حكمها المسلمون';
            els.bDesc.textContent = g
                ? 'مجموع الأراضي التي حكمتها هذه السلالة أو دول هذا الإقليم في اللقطات كلها. كلما اشتدّ اللون طالت مدة حكمها.'
                : 'تراكب اللقطات الأربع والعشرين في صورة واحدة: كلما اشتدّ اللون طالت مدة بقاء الأرض تحت حكم دول إسلامية. مرّر المؤشر لقراءة المدة، وانقر أي موقع لمعرفة من حكمه عبر القرون.';
            els.k1l.textContent = 'عدد اللقطات';
            els.k1.textContent = AR.format(list.length);
            els.k2l.textContent = 'مجموع الأراضي (مليون كم²)';
            els.k2.textContent = mkm(areaEver(S.focus));
            els.k3l.textContent = 'لقطة الذروة';
            els.k3.textContent = yr(S.years[peak]);
            els.k3.className = '';
            els.k4l.textContent = 'المدة';
            els.k4.textContent = g ? spanOf(g) : about(LAST_YEAR - FIRST_YEAR);
            els.secShift.hidden = true;
            els.topLabel.innerHTML = '<span>المساحة حسب اللقطة</span><span class="label-meta">انقر للانتقال</span>';
            const max = areaOf(S.years[peak], S.focus);
            list.forEach(i => {
                const y = S.years[i], a = areaOf(y, S.focus);
                const tr = tableRow(i === peak ? '#e3b341' : (g ? g.color : '#5fd38d'), yr(y) + ' · ' + ERAS[y].t, '', km(a), a / max);
                tr.addEventListener('click', () => { setMode('era'); goTo(i); });
                els.topTable.appendChild(tr);
            });
        } else {
            const y = yearNow(), e = ERAS[y];
            const ents = entities(y).slice().sort((a, b) => b.a - a.a);
            const total = areaOf(y);
            const prev = S.idx > 0 ? areaOf(S.years[S.idx - 1]) : 0;
            els.bSub.textContent = yr(y) + ' · ' + hijri(y) + ' · ' + e.r;
            els.bTitle.textContent = e.t;
            els.bDesc.textContent = e.d;
            els.k1l.textContent = 'عدد الكيانات';
            els.k1.textContent = AR.format(ents.length);
            els.k2l.textContent = 'المساحة (مليون كم²)';
            els.k2.textContent = mkm(total);
            els.k3l.textContent = 'التغيّر عن اللقطة السابقة';
            if (prev) {
                const change = (total - prev) / prev * 100;
                els.k3.textContent = (change >= 0 ? '▲ ' : '▼ ') + AR1.format(Math.abs(change)) + '٪';
                els.k3.className = change >= 0 ? 'up' : 'down';
            } else {
                els.k3.textContent = '—';
                els.k3.className = '';
            }
            els.k4l.textContent = 'الكيان الأكبر';
            els.k4.textContent = ents[0] ? baseName(ents[0].ar) : '—';
            renderEvents();
            renderShift();
            els.topLabel.innerHTML = '<span>أكبر الكيانات في هذه اللقطة</span><span class="label-meta">المساحة</span>';
            ents.slice(0, 8).forEach(en => els.topTable.appendChild(entityRow(en, ents[0].a, false)));
        }
        renderCard();
    }

    function renderEvents() {
        const from = S.idx ? S.years[S.idx - 1] : FIRST_YEAR;
        const to = S.idx === S.years.length - 1 ? LAST_YEAR : yearNow();
        els.evRange.textContent = AR.format(from) + '–' + yr(to);
        els.events.innerHTML = '';
        eventsNow().forEach(k => {
            const e = EVENTS[k];
            const li = document.createElement('li');
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ev-row' + (S.event === k ? ' open' : '');
            b.dataset.k = k;
            b.innerHTML = '<i class="ev ev-' + e[3] + '"></i><span class="mono">' + AR.format(e[0]) + '</span><b>' + esc(e[4]) + '</b><p>' + esc(e[5]) + '</p>';
            b.addEventListener('click', () => (S.event === k ? map.closePopup() : openEvent(k, true)));
            li.appendChild(b);
            els.events.appendChild(li);
        });
    }

    // Which dynasties gained and lost the most land since the snapshot before
    function renderShift() {
        els.secShift.hidden = S.idx === 0;
        els.shift.innerHTML = '';
        if (S.idx === 0) return;
        const y = yearNow(), before = S.years[S.idx - 1];
        const rows = groupKeys.map(g => [g, areaOf(y, g) - areaOf(before, g)])
            .filter(t => Math.abs(t[1]) >= 30000).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 6);
        const max = rows.length ? Math.abs(rows[0][1]) : 1;
        rows.forEach(([g, d]) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'shift-row';
            const tone = d > 0 ? '#5fd38d' : '#e5534b';
            b.innerHTML = '<span>' + dot(GROUPS[g].color) + esc(GROUPS[g].name) + '</span>'
                + '<span class="num ' + (d > 0 ? 'up' : 'down') + '">' + (d > 0 ? '+' : '−') + mkm(Math.abs(d)) + '</span>'
                + '<div class="meter" style="width:' + Math.max(2, Math.abs(d) / max * 100).toFixed(1) + '%;background:' + tone + '"></div>';
            b.addEventListener('click', () => setFocus(g));
            els.shift.appendChild(b);
        });
        if (!rows.length) els.shift.innerHTML = '<p class="muted">لا تغيّر يُذكر في المساحات.</p>';
    }

    // The selected state, the clicked place, or both
    function renderCard() {
        const en = S.mode === 'era' && S.sel ? entities(yearNow()).find(e => e.n === S.sel) : null;
        const p = S.probe;
        if (!en && !p) {
            els.card.hidden = true;
            return;
        }
        let html = '';
        if (en) {
            const g = GROUPS[en.g], info = infoOf(en.n);
            const appears = S.years.map((y, i) => i).filter(i => S.byYear[S.years[i]].some(f => f.n === en.n));
            const cover = S.today && S.today.cover[yearNow()] && S.today.cover[yearNow()][en.n];
            let lands = '';
            if (cover) {
                const name = t => S.today.countries[t[0]].ar;
                const most = cover.filter(t => t[1] >= 50).map(name), part = cover.filter(t => t[1] < 50).map(name);
                lands = '<dt>من بلدان اليوم</dt><dd>' + esc(most.join('، '))
                    + (part.length ? (most.length ? '<br>' : '') + '<span class="muted">وأجزاء من: ' + esc(part.join('، ')) + '</span>' : '') + '</dd>';
            }
            html += '<div class="card-head">' + dot(g.color) + '<h3>' + esc(en.ar) + '</h3><button type="button" data-act="close" aria-label="إغلاق">✕</button></div>'
                + (info.d ? '<p class="card-desc">' + esc(info.d) + '</p>' : '')
                + '<dl><dt>السلالة / الإقليم</dt><dd>' + esc(g.name) + '</dd>'
                + (info.p ? '<dt>المدة</dt><dd>' + esc(info.p) + '</dd>' : '')
                + (info.c ? '<dt>العاصمة</dt><dd>' + esc(info.c) + '</dd>' : '')
                + '<dt>المساحة هنا</dt><dd class="mono">' + km(en.a) + '</dd>' + lands + '</dl>'
                + '<div class="chips">' + appears.map(i => '<button type="button" data-go="' + i + '"' + (i === S.idx ? ' class="now"' : '') + '>' + AR.format(S.years[i]) + '</button>').join('') + '</div>'
                + '<div class="card-actions"><button type="button" data-act="focus">عزل ' + esc(g.name) + ' على الخريطة</button>'
                + '<a target="_blank" rel="noopener noreferrer" href="https://ar.wikipedia.org/w/index.php?search=' + encodeURIComponent(baseName(en.ar)) + '">ويكيبيديا ←</a></div>';
        }
        if (p) {
            const today = countryAt(p.lat, p.lng);
            const held = p.hist.filter(Boolean).length;
            const years = yearsIn(i => p.hist[i]);
            if (!en) {
                const title = S.mode === 'all' ? 'تاريخ الموقع المحدد' : 'خارج حدود الدول الإسلامية في ' + yr(yearNow());
                html += '<div class="card-head">' + dot('#6d8178') + '<h3>' + title + '</h3><button type="button" data-act="close" aria-label="إغلاق">✕</button></div>';
            }
            html += '<div class="card-sub"><span>من حكم هذا الموقع؟</span><small><span class="mono" dir="ltr">' + point(p.lat, p.lng) + '</span>'
                + (today ? ' · اليوم: ' + esc(today.ar) : '') + '</small></div>'
                + strip(p.hist.map(f => (f ? [groupOf(f).color, 1] : null)))
                + '<ol class="place-list">' + runsOf(p.hist, f => (f ? f.n : null)).map(r => '<li><button type="button" class="pl-row'
                    + (r.key ? '' : ' out') + (S.mode === 'era' && S.idx >= r.from && S.idx <= r.to ? ' now' : '') + '" data-go="' + r.from + '">'
                    + '<span class="mono">' + runYears(r) + '</span><span>' + (r.key ? dot(groupOf(r.item).color) + esc(baseName(r.item.ar)) : 'خارج حكم الدول الإسلامية') + '</span></button></li>').join('') + '</ol>'
                + '<p class="card-note">' + (held
                    ? 'تحت حكم دول إسلامية في ' + AR.format(held) + ' من ' + AR.format(S.years.length) + ' لقطة: <b>' + about(years) + '</b>.'
                    : 'لم يدخل هذا الموقع تحت حكم دولة إسلامية في أي لقطة.') + '</p>';
        }
        els.card.innerHTML = html;
        els.card.hidden = false;
        els.card.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
            if (S.mode !== 'era') setMode('era');
            goTo(+b.dataset.go);
        }));
        els.card.querySelector('[data-act="close"]').addEventListener('click', clearSelection);
        const focus = els.card.querySelector('[data-act="focus"]');
        if (focus) focus.addEventListener('click', () => { setFocus(en.g); showTab('dyn'); });
    }

    // ───── Panel: every state of the snapshot ─────
    function renderEntities() {
        els.entTable.innerHTML = '';
        if (S.mode === 'all') {
            els.entLabel.innerHTML = '<span>الكيانات</span>';
            els.entTable.innerHTML = '<tr class="plain"><td class="grp">قائمة الكيانات تخصّ لقطة زمنية بعينها. اختر «لقطة زمنية» من أعلى الصفحة.</td></tr>';
            return;
        }
        const ents = entities(yearNow()).slice().sort((a, b) => order(a.g) - order(b.g) || b.a - a.a);
        const max = Math.max(...ents.map(e => e.a));
        els.entLabel.innerHTML = '<span>كيانات لقطة ' + yr(yearNow()) + '</span><span class="label-meta">' + AR.format(ents.length) + '</span>';
        ents.forEach(en => els.entTable.appendChild(entityRow(en, max, true)));
    }

    // ───── Panel: dynasties ─────
    function spark(vals, color) {
        const max = Math.max(...vals) || 1;
        const pts = vals.map((v, i) => (i / (vals.length - 1) * 86).toFixed(1) + ',' + (26 - v / max * 23).toFixed(1));
        return '<svg viewBox="0 0 86 28" aria-hidden="true"><line x1="0" y1="27" x2="86" y2="27" stroke="#2a3d36"/><polyline points="' + pts.join(' ') + '" fill="none" stroke="' + color + '" stroke-width="1.4"/></svg>';
    }

    function renderDyn() {
        const g = S.focus && GROUPS[S.focus];
        els.profile.hidden = !g;
        if (g) {
            const key = S.focus;
            const appears = S.years.map((y, i) => i).filter(i => present(i, key));
            const row = (k, v) => (v ? '<dt>' + k + '</dt><dd>' + esc(v) + '</dd>' : '');
            els.profile.innerHTML = '<div class="card-head">' + dot(g.color) + '<h3>' + esc(g.name) + '</h3><button type="button" data-act="close" aria-label="إلغاء العزل">✕</button></div>'
                + '<p class="card-desc">' + esc(g.d) + '</p>'
                + '<dl>' + row('المدة', spanOf(g)) + row('المؤسس', g.f) + row('الحواضر', g.c) + row('أبرز الحكام', g.r) + row('النهاية', g.e) + '</dl>'
                + '<div class="chips">' + appears.map(i => '<button type="button" data-go="' + i + '"' + (S.mode === 'era' && i === S.idx ? ' class="now"' : '') + '>' + AR.format(S.years[i]) + '</button>').join('') + '</div>'
                + '<div class="card-actions"><button type="button" data-act="mode">' + (S.mode === 'era' ? 'عرض كل أراضيها في صورة واحدة' : 'العودة إلى اللقطات الزمنية') + '</button></div>';
            els.profile.querySelector('[data-act="close"]').addEventListener('click', () => setFocus(null));
            els.profile.querySelector('[data-act="mode"]').addEventListener('click', () => setMode(S.mode === 'era' ? 'all' : 'era'));
            els.profile.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
                if (S.mode !== 'era') setMode('era');
                goTo(+b.dataset.go);
                fitGroup(key);
            }));
        }
        els.dynList.innerHTML = '';
        groupKeys.forEach(k => {
            const grp = GROUPS[k];
            const vals = S.years.map(y => areaOf(y, k));
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'dyn';
            b.setAttribute('aria-pressed', String(S.focus === k));
            b.innerHTML = '<b>' + dot(grp.color) + esc(grp.name) + '</b><small>' + spanOf(grp) + ' · الذروة ' + mkm(Math.max(...vals)) + ' مليون كم²</small>' + spark(vals, grp.color);
            b.addEventListener('click', () => {
                setFocus(S.focus === k ? null : k);
                els.sideBody.scrollTop = 0;
            });
            els.dynList.appendChild(b);
        });
    }

    // ───── Panel: today's countries ─────
    const countryCells = c => c.s.map(s => (s && s[0] >= 4 ? [s[1] ? colorOf(S.today.names[s[1][0]]) : '#5fd38d', (0.3 + 0.7 * s[0] / 100).toFixed(2)] : null));

    function renderToday() {
        if (!S.today) return;
        const list = S.today.countries.filter(c => c.yrs > 0);
        list.sort(S.sort === 'name' ? (a, b) => a.ar.localeCompare(b.ar, 'ar') : (a, b) => b.yrs - a.yrs || a.ar.localeCompare(b.ar, 'ar'));
        els.countryList.innerHTML = '';
        list.forEach(c => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'cl-row' + (c.id === S.country ? ' on' : '');
            b.innerHTML = '<span>' + esc(c.ar) + '</span><small>' + about(c.yrs) + '</small>' + strip(countryCells(c));
            b.addEventListener('click', () => {
                selectCountry(c.id === S.country ? null : c.id, true);
                els.sideBody.scrollTop = 0;
            });
            els.countryList.appendChild(b);
        });

        const c = S.country && S.today.countries.find(x => x.id === S.country);
        els.countryCard.hidden = !c;
        if (!c) return;
        let body = '<p class="card-note">لم تدخل أراضي هذا البلد تحت حكم دولة إسلامية في أي لقطة.</p>';
        if (c.yrs) {
            const top = s => (s && s[0] >= 4 ? (s[1] ? S.today.names[s[1][0]] : '') : null);
            body = '<p class="card-note"><b>' + about(c.yrs) + '</b> من حكم دول إسلامية لأراضيه أو لجزء منها، في ' + AR.format(c.snaps) + ' من ' + AR.format(S.years.length) + ' لقطة.</p>'
                + strip(countryCells(c))
                + '<ol class="place-list">' + runsOf(c.s, top).map(r => {
                    if (r.key === null) return '<li><div class="pl-row out"><span class="mono">' + runYears(r) + '</span><span>خارج حكم الدول الإسلامية</span></div></li>';
                    const shares = c.s.slice(r.from, r.to + 1).map(s => s[0]);
                    const lo = Math.min(...shares), hi = Math.max(...shares);
                    return '<li><button type="button" class="pl-row" data-go="' + r.from + '" data-n="' + esc(r.key) + '"><span class="mono">' + runYears(r) + '</span><span>'
                        + (r.key ? dot(colorOf(r.key)) + esc(baseName(arOf(r.key))) : 'دول عدة') + ' <small>' + (lo === hi ? AR.format(hi) : AR.format(lo) + '–' + AR.format(hi)) + '٪</small></span></button></li>';
                }).join('') + '</ol>'
                + '<p class="card-note">النسبة هي حصة مساحة البلد داخل حدود الدول الإسلامية في اللقطة، والاسم لأوسعها فيه.</p>';
        }
        els.countryCard.innerHTML = '<div class="card-head">' + dot('#f2f6f3') + '<h3>' + esc(c.ar) + '</h3><button type="button" data-act="close" aria-label="إغلاق">✕</button></div>' + body;
        els.countryCard.querySelector('[data-act="close"]').addEventListener('click', () => selectCountry(null));
        els.countryCard.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
            if (S.mode !== 'era') setMode('era');
            S.probe = null;
            setProbeMarker();
            S.sel = b.dataset.n || null;
            goTo(+b.dataset.go);
            restyle();
        }));
    }

    // ───── Tabs ─────
    function renderTab() {
        if (S.tab === 'brief') renderBrief();
        else if (S.tab === 'ent') renderEntities();
        else if (S.tab === 'dyn') renderDyn();
        else renderToday();
    }
    function showTab(tab) {
        const changed = tab !== S.tab;
        S.tab = tab;
        Object.keys(els.tabs).forEach(k => {
            els.tabs[k].setAttribute('aria-selected', String(k === tab));
            els.panes[k].hidden = k !== tab;
        });
        renderTab();
        if (changed) {
            els.panes[tab].classList.remove('in');
            void els.panes[tab].offsetWidth;
            els.panes[tab].classList.add('in');
            if (!narrow()) els.sideBody.scrollTop = 0;
        }
    }

    // ───── Timeline chart ─────
    function drawChart() {
        const vals = S.years.map(y => areaOf(y, S.focus));
        const max = Math.max(...vals) || 1;
        const color = S.focus ? GROUPS[S.focus].color : '#5fd38d';
        const n = S.years.length - 1;
        const x = i => i / n * 1000;
        const yv = v => 52 - v / max * 46;
        const line = vals.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + yv(v).toFixed(1)).join(' ');
        const cur = S.mode === 'era' ? S.idx : -1;
        let grid = '';
        for (let i = 0; i <= n; i++) grid += '<line x1="' + x(i) + '" x2="' + x(i) + '" y1="4" y2="52" stroke="#1e2c27" vector-effect="non-scaling-stroke"/>';
        [0.5, 1].forEach(f => { grid += '<line x1="0" x2="1000" y1="' + yv(max * f) + '" y2="' + yv(max * f) + '" stroke="#1e2c27" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>'; });
        els.chart.innerHTML =
            '<defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + color + '" stop-opacity="0.35"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>'
            + grid
            + '<path d="' + line + ' L1000 52 L0 52 Z" fill="url(#cg)"/>'
            + '<path d="' + line + '" fill="none" stroke="' + color + '" stroke-width="1.5" vector-effect="non-scaling-stroke"/>'
            + vals.map((v, i) => '<circle cx="' + x(i) + '" cy="' + yv(v) + '" r="' + (i === cur ? 3.5 : 1.6) + '" fill="' + (i === cur ? '#e3b341' : color) + '"/>').join('');
        els.chartLabel.textContent = S.focus ? 'مساحة ' + GROUPS[S.focus].name + ' عبر اللقطات' : 'المساحة الكلية تحت حكم الدول الإسلامية';
        els.chartMax.textContent = 'الذروة ' + mkm(max) + ' مليون كم²';
    }

    function buildTicks() {
        const n = S.years.length - 1;
        els.ticks.innerHTML = '';
        S.years.forEach((y, i) => {
            if (![632, 720, 1000, 1200, 1400, 1530, 1700, 1815, 1914].includes(y)) return;
            const s = document.createElement('span');
            s.style.left = 'calc(8px + (100% - 16px) * ' + (i / n) + ')';
            s.textContent = AR.format(y);
            els.ticks.appendChild(s);
        });
    }

    // ───── Actions ─────
    function refresh() {
        renderReadout();
        drawChart();
        renderLegend();
        renderTab();
    }

    function goTo(i, force) {
        const n = Math.max(0, Math.min(S.years.length - 1, i));
        const changed = n !== S.idx;
        S.idx = n;
        els.range.value = n;
        if (changed) map.closePopup();
        // A clicked place keeps its marker and shows who holds it now; a picked state stays while it exists
        if (S.probe) S.sel = S.probe.hist[n] ? S.probe.hist[n].n : null;
        else if (S.sel && !S.byYear[yearNow()].some(f => f.n === S.sel)) S.sel = null;
        if (changed || force) draw(true);
        else restyle();
        refresh();
        updatePeek();
        save();
    }

    function setFocus(g) {
        stop();
        S.focus = g;
        if (S.mode === 'all') {
            draw(false);
        } else if (g && !present(S.idx, g)) {
            // Not on the map in this snapshot: go to the one where it is largest
            const list = S.years.map((y, i) => i).filter(i => present(i, g));
            S.idx = list.reduce((b, i) => (areaOf(S.years[i], g) > areaOf(S.years[b], g) ? i : b), list[0]);
            els.range.value = S.idx;
            if (S.probe) S.sel = S.probe.hist[S.idx] ? S.probe.hist[S.idx].n : null;
            else S.sel = null;
            draw(true);
        } else {
            restyle();
            drawLabels();
            drawSites();
        }
        refresh();
        updatePeek();
        if (g) fitGroup(g);
    }

    function fitGroup(g) {
        const feats = S.mode === 'all'
            ? S.years.flatMap(y => S.byYear[y].filter(f => f.g === g))
            : S.byYear[yearNow()].filter(f => f.g === g);
        if (feats.length) map.flyToBounds(boundsOf(feats), fitOpts(5));
    }

    function setMode(m) {
        if (m === S.mode) return;
        stop();
        map.closePopup();
        map.removeLayer(M.hover);
        S.mode = m;
        if (m === 'all') S.sel = null;
        else if (S.probe) S.sel = S.probe.hist[S.idx] ? S.probe.hist[S.idx].n : null;
        els.modeEra.setAttribute('aria-pressed', String(m === 'era'));
        els.modeAll.setAttribute('aria-pressed', String(m === 'all'));
        draw(m === 'era');
        refresh();
        updatePeek();
        if (S.focus) fitGroup(S.focus);
    }

    function play() {
        if (S.timer) return stop();
        if (S.mode !== 'era') setMode('era');
        const list = S.years.map((y, i) => i).filter(i => !S.focus || present(i, S.focus));
        let pos = list.indexOf(S.idx);
        if (pos < 0 || pos >= list.length - 1) {
            pos = 0;
            goTo(list[0]);
        }
        els.play.innerHTML = ICON_PAUSE;
        els.play.setAttribute('aria-label', 'إيقاف مؤقت');
        S.timer = setInterval(() => {
            pos += 1;
            if (pos >= list.length) return stop();
            goTo(list[pos]);
            if (S.focus) fitGroup(S.focus);
        }, SPEEDS[S.speed][1]);
    }
    function stop() {
        if (!S.timer) return;
        clearInterval(S.timer);
        S.timer = null;
        els.play.innerHTML = ICON_PLAY;
        els.play.setAttribute('aria-label', 'تشغيل');
    }

    // ───── Layers ─────
    function applyLayer(k) {
        if (k === 'labels') drawLabels();
        else if (k === 'sites') drawSites();
        else if (k === 'events') drawEvents();
        else if (k === 'regions') drawRegions();
        else if (k === 'today') drawTodayLabels();
        else if (k === 'grid') S.layers.grid ? graticule.addTo(map) : map.removeLayer(graticule);
        else if (k === 'borders' && M.borders) S.layers.borders ? M.borders.addTo(map) : map.removeLayer(M.borders);
    }
    els.layersMenu.querySelectorAll('input').forEach(input => {
        input.checked = S.layers[input.dataset.layer];
        input.addEventListener('change', () => {
            S.layers[input.dataset.layer] = input.checked;
            applyLayer(input.dataset.layer);
            save();
        });
    });
    function toggleMenu(open) {
        els.layersMenu.hidden = !open;
        els.layersBtn.setAttribute('aria-expanded', String(open));
    }

    // ───── Search ─────
    const TYPES = { group: 'سلالة', state: 'دولة', city: 'مدينة', event: 'حدث', country: 'بلد', region: 'إقليم' };
    let index = [];
    let active = -1;
    const fold = s => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ًͯ-ْـ]/g, '')
        .replace(/ı/g, 'i').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

    function buildIndex() {
        index = [];
        groupKeys.forEach(k => index.push({ type: 'group', ar: GROUPS[k].name, g: k, color: GROUPS[k].color, meta: spanOf(GROUPS[k]) }));
        const states = new Map();
        S.years.forEach((y, yi) => entities(y).forEach(en => {
            const e = states.get(en.n) || { type: 'state', ar: en.ar, n: en.n, color: GROUPS[en.g].color, alt: en.n, years: [], best: yi, top: 0 };
            e.years.push(yi);
            if (en.a > e.top) { e.top = en.a; e.best = yi; }
            states.set(en.n, e);
        }));
        states.forEach(e => {
            e.meta = AR.format(S.years[e.years[0]]) + (e.years.length > 1 ? '–' + AR.format(S.years[e.years[e.years.length - 1]]) : '') + 'م';
            index.push(e);
        });
        const cities = new Map();
        CAPITALS.forEach(([name, lat, lng, from]) => { if (!cities.has(name)) cities.set(name, { type: 'city', ar: name, lat, lng, from }); });
        HOLY.forEach(([name, lat, lng]) => cities.set(name, { type: 'city', ar: name, lat, lng }));
        cities.forEach(c => index.push(c));
        EVENTS.forEach((e, k) => index.push({ type: 'event', ar: e[4], k, meta: yr(e[0]) }));
        if (S.today) S.today.countries.forEach(c => index.push({ type: 'country', ar: c.ar, id: c.id }));
        REGIONS.forEach(([name, lat, lng]) => index.push({ type: 'region', ar: name, lat, lng }));
        index.forEach(e => { e.key = fold(e.ar + (e.alt ? ' ' + e.alt : '')); });
    }

    function runSearch() {
        const q = fold(els.search.value.trim());
        els.results.innerHTML = '';
        active = -1;
        if (!q) {
            els.results.hidden = true;
            return;
        }
        const rank = e => (e.key.startsWith(q) ? 0 : 1) * 10 + Object.keys(TYPES).indexOf(e.type);
        const hits = index.filter(e => e.key.includes(q)).sort((a, b) => rank(a) - rank(b)).slice(0, 14);
        if (!hits.length) els.results.innerHTML = '<li><button type="button" disabled>لا توجد نتائج</button></li>';
        hits.forEach(e => {
            const li = document.createElement('li');
            const b = document.createElement('button');
            b.type = 'button';
            b.innerHTML = dot(e.color || '#2a3d36') + '<span>' + esc(e.ar) + '</span><small>' + TYPES[e.type] + (e.meta ? ' · ' + e.meta : '') + '</small>';
            b.addEventListener('mousedown', ev => ev.preventDefault());
            b.addEventListener('click', () => pick(e));
            li.appendChild(b);
            els.results.appendChild(li);
        });
        els.results.hidden = false;
    }

    function pick(e) {
        els.results.hidden = true;
        els.search.value = '';
        els.search.blur();
        stop();
        if (e.type === 'group') {
            setFocus(e.g);
            showTab('dyn');
        } else if (e.type === 'state') {
            if (S.mode !== 'era') setMode('era');
            goTo(e.years.includes(S.idx) ? S.idx : e.best);
            select(e.n, true);
        } else if (e.type === 'city') {
            if (S.mode === 'era' && e.from && !CAPITALS.some(c => c[0] === e.ar && yearNow() >= c[3] && yearNow() <= c[4])) goTo(S.years.findIndex(y => y >= e.from));
            map.flyTo([e.lat, e.lng], Math.max(map.getZoom(), 5), { duration: REDUCED ? 0 : 0.9 });
            probeAt(L.latLng(e.lat, e.lng));
        } else if (e.type === 'event') {
            if (S.mode !== 'era') setMode('era');
            goTo(eventIdx[e.k]);
            openEvent(e.k, true);
        } else if (e.type === 'country') {
            selectCountry(e.id, true);
        } else {
            map.flyTo([e.lat, e.lng], Math.max(map.getZoom(), 5), { duration: REDUCED ? 0 : 0.9 });
        }
    }

    // ───── Events ─────
    els.range.addEventListener('input', () => {
        stop();
        if (S.mode !== 'era') setMode('era');
        goTo(+els.range.value);
    });
    els.prev.addEventListener('click', () => { stop(); if (S.mode !== 'era') setMode('era'); goTo(S.idx - 1); });
    els.next.addEventListener('click', () => { stop(); if (S.mode !== 'era') setMode('era'); goTo(S.idx + 1); });
    els.play.addEventListener('click', play);
    els.speed.addEventListener('click', () => {
        S.speed = (S.speed + 1) % SPEEDS.length;
        els.speed.textContent = 'السرعة ' + ARG.format(SPEEDS[S.speed][0]) + '×';
        if (S.timer) { stop(); play(); }
    });
    els.modeEra.addEventListener('click', () => setMode('era'));
    els.modeAll.addEventListener('click', () => setMode('all'));
    Object.keys(els.tabs).forEach(k => els.tabs[k].addEventListener('click', () => showTab(k)));
    els.sortYears.addEventListener('click', () => setSort('years'));
    els.sortName.addEventListener('click', () => setSort('name'));
    function setSort(sort) {
        S.sort = sort;
        els.sortYears.setAttribute('aria-pressed', String(sort === 'years'));
        els.sortName.setAttribute('aria-pressed', String(sort === 'name'));
        renderToday();
    }
    els.reset.addEventListener('click', () => map.flyTo(HOME.center, HOME.zoom, { duration: REDUCED ? 0 : 0.9 }));
    els.layersBtn.addEventListener('click', () => toggleMenu(els.layersMenu.hidden));
    document.addEventListener('click', e => {
        if (!els.layersMenu.hidden && !e.target.closest('.tools')) toggleMenu(false);
    });
    els.legendToggle.addEventListener('click', () => {
        els.legendToggle.setAttribute('aria-expanded', String(els.legendToggle.getAttribute('aria-expanded') !== 'true'));
    });
    // Open only where the map has room to spare
    if (els.area.clientWidth < 1000) els.legendToggle.setAttribute('aria-expanded', 'false');
    els.peek.addEventListener('click', () => els.side.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth' }));
    const setHelp = open => { els.help.hidden = !open; };
    els.helpBtn.addEventListener('click', () => setHelp(true));
    els.helpClose.addEventListener('click', () => setHelp(false));
    els.help.addEventListener('click', e => { if (e.target === els.help) setHelp(false); });

    els.full.addEventListener('click', () => {
        if (EMBED && document.fullscreenEnabled) {
            if (document.fullscreenElement) document.exitFullscreen();
            else document.documentElement.requestFullscreen();
            return;
        }
        const on = !els.area.classList.contains('full');
        els.area.classList.toggle('full', on);
        els.full.setAttribute('aria-label', on ? 'الخروج من ملء الشاشة' : 'ملء الشاشة');
    });

    // Inside the İstikamet app: its "back to the modules" control lives in this page's bar
    if (EMBED) {
        const given = new URLSearchParams(location.search).get('back');
        if (given) els.backLabel.textContent = given.slice(0, 24);
        els.back.hidden = false;
        els.back.addEventListener('click', () => window.parent.postMessage({ type: 'atlas-2050:back' }, location.origin));
        window.addEventListener('message', e => {
            if (e.origin === location.origin && e.data && e.data.type === 'atlas-2050:label' && typeof e.data.label === 'string') {
                els.backLabel.textContent = e.data.label.slice(0, 24);
            }
        });
    }

    // Zoomed far out there is no room for city names
    const zoomClass = () => {
        map.getContainer().classList.toggle('z-low', map.getZoom() < 3.5);
        map.getContainer().classList.toggle('z-min', map.getZoom() < 2.75);
    };
    map.on('zoomend', () => {
        zoomClass();
        drawLabels();
        drawRegions();
        drawTodayLabels();
    });
    zoomClass();
    map.on('click', e => {
        if (!S.years.length) return;
        toggleMenu(false);
        probeAt(e.latlng);
    });
    // Over the "all lands" view the pointer reads how long a place was held
    let hoverAt = 0;
    map.on('mousemove', e => {
        const { lat, lng } = e.latlng;
        els.coords.textContent = point(lat, lng);
        if (S.mode !== 'all' || !S.years.length) return;
        const now = performance.now();
        if (now - hoverAt < 50) return;
        hoverAt = now;
        const hist = historyAt(lat, lng);
        const years = yearsIn(i => hist[i] && (!S.focus || hist[i].g === S.focus));
        if (!years) return map.removeLayer(M.hover);
        M.hover.setLatLng(e.latlng).setContent('<strong>' + about(years) + '</strong><span>' + (S.focus ? 'من حكم ' + esc(GROUPS[S.focus].name) : 'تحت حكم دول إسلامية') + '</span>').addTo(map);
    });
    map.on('mouseout', () => map.removeLayer(M.hover));
    if (window.ResizeObserver) new ResizeObserver(() => map.invalidateSize()).observe(map.getContainer());

    els.search.addEventListener('input', runSearch);
    els.search.addEventListener('focus', runSearch);
    els.search.addEventListener('blur', () => setTimeout(() => { els.results.hidden = true; }, 150));
    els.search.addEventListener('keydown', e => {
        const btns = [...els.results.querySelectorAll('button:not([disabled])')];
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && btns.length) {
            e.preventDefault();
            active = (active + (e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length;
            btns.forEach((b, i) => b.classList.toggle('active', i === active));
            btns[active].scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'Enter' && btns.length) {
            btns[Math.max(0, active)].click();
        } else if (e.key === 'Escape') {
            els.results.hidden = true;
            els.search.blur();
        }
    });
    document.addEventListener('keydown', e => {
        const tag = document.activeElement.tagName;
        if (e.key === 'Escape') {
            if (!els.help.hidden) return setHelp(false);
            if (!els.layersMenu.hidden) return toggleMenu(false);
            if (els.area.classList.contains('full')) return els.full.click();
            if (S.sel || S.probe) return clearSelection();
        }
        if (/INPUT|TEXTAREA|SELECT/.test(tag) || !els.help.hidden || !S.years.length) return;
        if (e.key === '/') { e.preventDefault(); els.search.focus(); return; }
        if (S.mode !== 'era') return;
        if (e.key === 'ArrowRight') { stop(); goTo(S.idx + 1); }
        if (e.key === 'ArrowLeft') { stop(); goTo(S.idx - 1); }
        if (e.key === ' ' && tag !== 'BUTTON') { e.preventDefault(); play(); }
    });

    // ───── Load ─────
    const getJson = file => fetch(DATA + file).then(r => {
        if (!r.ok) throw new Error(file + ': ' + r.status);
        return r.json();
    });
    const collection = list => ({ type: 'FeatureCollection', features: list.map(g => ({ type: 'Feature', geometry: g })) });

    Promise.all([getJson('zemin.json?v=1'), getJson('islam-haritasi.json?v=4')]).then(([base, data]) => {
        L.geoJSON(collection(base.land), { renderer: landRenderer, pane: 'land', interactive: false, style: { color: '#2c3a34', weight: 0.8, fillColor: '#16201c', fillOpacity: 1 } }).addTo(map);
        L.geoJSON(collection(base.lakes), { renderer: waterRenderer, pane: 'water', interactive: false, style: { color: '#22403a', weight: 0.6, fillColor: '#0c1714', fillOpacity: 1 } }).addTo(map);
        L.geoJSON(collection(base.rivers), { renderer: waterRenderer, pane: 'water', interactive: false, style: { color: '#2b5a52', weight: 0.9, opacity: 0.8 } }).addTo(map);
        if (S.layers.grid) graticule.addTo(map);

        data.forEach(f => {
            f.box = boxOf(f.geo);
            (S.byYear[f.y] = S.byYear[f.y] || []).push(f);
            if (!S.names.has(f.n)) S.names.set(f.n, { ar: f.ar, g: f.g });
        });
        S.years = Object.keys(S.byYear).map(Number).sort((a, b) => a - b);
        // The years each snapshot stands for: halfway back to the one before, halfway on to the next
        S.weights = S.years.map((y, i) => (i < S.years.length - 1 ? (y + S.years[i + 1]) / 2 : LAST_YEAR) - (i ? (S.years[i - 1] + y) / 2 : FIRST_YEAR));
        EVENTS.forEach((e, k) => {
            const i = S.years.findIndex(y => e[0] <= y);
            eventIdx[k] = i < 0 ? S.years.length - 1 : i;
        });
        els.range.max = S.years.length - 1;
        buildTicks();
        buildIndex();
        drawRegions();
        S.idx = -1;
        goTo(saved.idx >= 0 && saved.idx < S.years.length ? saved.idx : 0, true);
        els.loading.classList.add('done');
        setTimeout(() => els.loading.remove(), 600);

        // Today's countries come second: the map is already usable without them
        return getJson('bugun.json?v=1').then(today => {
            today.countries.forEach(c => {
                c.box = boxOf(c.geo);
                c.yrs = 0;
                c.snaps = 0;
                (c.s || []).forEach((s, i) => {
                    if (s && s[0] >= 4) { c.yrs += S.weights[i]; c.snaps += 1; }
                });
            });
            S.today = today;
            M.borders = L.geoJSON({ type: 'MultiLineString', coordinates: today.lines }, {
                renderer: borderRenderer, pane: 'borders', interactive: false,
                style: { color: '#c9d6cf', weight: 0.7, opacity: 0.3, dashArray: '3 3' }
            });
            applyLayer('borders');
            drawTodayLabels();
            buildIndex();
            renderTab();
        }).catch(() => {
            els.countryList.innerHTML = '<p class="muted">تعذّر تحميل بيانات بلدان اليوم.</p>';
        });
    }).catch(() => {
        els.loadingText.textContent = 'تعذّر تحميل البيانات. يُرجى تحديث الصفحة.';
    });
})();
