// أطلس الجغرافيا الإسلامية: draws data/islam-haritasi.json (one entry per polity per snapshot year)
// over a Natural Earth base (data/zemin.json). Polity names come from each entry's `ar` field.
(function () {
    'use strict';

    const GROUPS = {
        rasul:      { name: 'عصر النبوة',                  span: [610, 632],  color: '#d4b25b', peak: 632 },
        rashidun:   { name: 'الخلافة الراشدة',             span: [632, 661],  color: '#c98a3a', peak: 655 },
        umayyad:    { name: 'الدولة الأموية',              span: [661, 750],  color: '#6fae5f', peak: 720 },
        abbasid:    { name: 'الدولة العباسية',             span: [750, 1258], color: '#9a8cc4', peak: 800 },
        andalus:    { name: 'الأندلس',                     span: [756, 1492], color: '#4fa3b8', peak: 1000 },
        fatimid:    { name: 'الدولة الفاطمية',             span: [909, 1171], color: '#3fb37a', peak: 1000 },
        seljuk:     { name: 'السلاجقة والإمارات',          span: [1037, 1308], color: '#4f86d6', peak: 1100 },
        mamluk:     { name: 'الأيوبيون والمماليك',         span: [1171, 1517], color: '#d9a441', peak: 1400 },
        mongol:     { name: 'الخانات المغولية المسلمة',    span: [1295, 1500], color: '#8a6fc9', peak: 1300 },
        timurid:    { name: 'الدولة التيمورية',            span: [1370, 1507], color: '#2fa4b8', peak: 1400 },
        ottoman:    { name: 'الدولة العثمانية',            span: [1299, 1922], color: '#d9534f', peak: 1650 },
        iran:       { name: 'دول إيران وخراسان',           span: [819, 1914], color: '#3bb3a3', peak: 1600 },
        mughal:     { name: 'الدولة المغولية الهندية',     span: [1526, 1857], color: '#c75a8c', peak: 1700 },
        india:      { name: 'سلطنات الهند',                span: [711, 1857], color: '#d98aa6', peak: 1492 },
        khanate:    { name: 'الخانات التركية والتترية',    span: [922, 1920], color: '#6aaed6', peak: 1530 },
        maghreb:    { name: 'دول المغرب',                  span: [788, 1914], color: '#d97a4a', peak: 1200 },
        arabia:     { name: 'إمارات الجزيرة العربية',      span: [750, 1914], color: '#b39a6b', peak: 1880 },
        westafrica: { name: 'غرب أفريقيا ووسطها',          span: [1085, 1914], color: '#a07850', peak: 1500 },
        eastafrica: { name: 'شرق أفريقيا',                 span: [900, 1914], color: '#d9917a', peak: 1500 },
        seasia:     { name: 'جنوب شرق آسيا',               span: [1267, 1914], color: '#8fb35a', peak: 1600 }
    };

    const ERAS = {
        632:  { t: 'عصر النبوة', r: 'المدينة المنورة', d: 'عند وفاة النبي ﷺ توحّد معظم شبه الجزيرة العربية تحت سلطة الدولة الإسلامية في المدينة المنورة. الحدود المعروضة تقريبية.' },
        655:  { t: 'الخلافة الراشدة', r: '٦٣٢–٦٦١م · المدينة، الكوفة', d: 'في عهد أبي بكر وعمر وعثمان وعلي رضي الله عنهم فُتحت فارس والعراق والشام والقدس ومصر، وخرج الإسلام من الجزيرة العربية.' },
        720:  { t: 'الدولة الأموية', r: '٦٦١–٧٥٠م · دمشق', d: 'امتدت من الأندلس إلى السند ومن المغرب إلى ما وراء النهر، وفُتحت الأندلس والسند عام ٧١١م.' },
        800:  { t: 'العصر الذهبي العباسي', r: 'بغداد', d: 'عهد هارون الرشيد؛ بغداد حاضرة العلم والثقافة. الأمويون في الأندلس، والأدارسة والأغالبة في المغرب.' },
        900:  { t: 'الدول الإقليمية', r: 'بغداد، بخارى', d: 'حافظت الخلافة العباسية على سلطتها الرمزية، فيما برز السامانيون في خراسان والصفاريون في سجستان والأغالبة في صقلية.' },
        1000: { t: 'عصر الخلافات الثلاث', r: 'بغداد، القاهرة، قرطبة', d: 'العباسيون في بغداد تحت نفوذ البويهيين، والفاطميون في القاهرة، والأمويون في قرطبة؛ والغزنويون يتجهون إلى الهند.' },
        1100: { t: 'السلاجقة', r: 'أصفهان، قونية', d: 'وحّدت الدولة السلجوقية شرق العالم الإسلامي، وبعد ملاذكرد (١٠٧١م) دخل الأتراك الأناضول. والمرابطون يحكمون المغرب والأندلس.' },
        1200: { t: 'الأيوبيون والموحدون', r: 'القاهرة، مراكش', d: 'استعاد صلاح الدين الأيوبي القدس عام ١١٨٧م. الخوارزميون والغوريون شرقاً، والموحدون غرباً، وسلطنة دلهي في الهند.' },
        1279: { t: 'ما بعد الغزو المغولي', r: 'القاهرة، قونية', d: 'سقطت بغداد عام ١٢٥٨م، وأوقف المماليك المغول في عين جالوت (١٢٦٠م)، ودخل سلاجقة الروم في التبعية الإلخانية.' },
        1300: { t: 'الإلخانيون ونشأة العثمانيين', r: 'تبريز', d: 'أسلم الإلخانيون مع غازان خان (١٢٩٥م)، وبدأت الإمارة العثمانية حول سوغوت.' },
        1400: { t: 'تيمور والعثمانيون', r: 'سمرقند، أدرنة', d: 'أقام تيمور إمبراطورية من آسيا الوسطى إلى الأناضول عشية معركة أنقرة (١٤٠٢م)، والعثمانيون يتوسعون في البلقان.' },
        1492: { t: 'نهاية الأندلس', r: 'إسطنبول، القاهرة', d: 'بسقوط غرناطة انتهى الحكم الإسلامي في الأندلس. العثمانيون والمماليك وآق قويونلو، وسلطنات الهند، وصعود الإسلام في ملقا.' },
        1500: { t: 'عتبة العصر الحديث', r: 'إسطنبول', d: 'الدولة الصفوية على وشك القيام (١٥٠١م)؛ سنغاي في غرب أفريقيا، وعدل والمدن السواحيلية في شرقها.' },
        1530: { t: 'الإمبراطوريات الثلاث', r: 'إسطنبول، تبريز، آگرا', d: 'في عهد سليمان القانوني: العثمانيون والصفويون والمغول بعد بانيبات (١٥٢٦م)، والخانات الأوزبكية في آسيا الوسطى.' },
        1600: { t: 'ذروة الإمبراطوريات', r: 'إسطنبول، أصفهان، آگرا', d: 'العثمانيون، وصفويو الشاه عباس، ومغول أكبر شاه؛ وسلطنة آتشيه قوية في جنوب شرق آسيا.' },
        1650: { t: 'نحو أقصى اتساع عثماني', r: 'إسطنبول', d: 'بإيالات الجزائر وتونس وطرابلس الغرب بسط العثمانيون سلطانهم على شمال أفريقيا. وفي الهند عهد شاه جهان.' },
        1700: { t: 'ما بعد كارلوفتس', r: 'إسطنبول، دلهي', d: 'خسر العثمانيون أول أراضٍ كبرى بمعاهدة كارلوفتس (١٦٩٩م)، وبلغت الدولة المغولية أقصى اتساعها في عهد أورنكزيب.' },
        1715: { t: 'أواخر الصفويين', r: 'أصفهان', d: 'الدولة الصفوية على وشك الانهيار (١٧٢٢م)، وبداية تفكك الدولة المغولية، وسلطنات جديدة في غرب أفريقيا.' },
        1783: { t: 'صعود الاستعمار', r: 'إسطنبول، كابل', d: 'ضمّت روسيا القرم، وتوسع الإنجليز في الهند؛ الدرانيون في أفغانستان والزنديون في إيران.' },
        1800: { t: 'قوى جديدة', r: 'الدرعية، طهران', d: 'الاحتلال الفرنسي لمصر (١٧٩٨–١٨٠١م)، وإمارة الدرعية في نجد، والقاجاريون في إيران.' },
        1815: { t: 'الإصلاح والمقاومة', r: 'القاهرة، سوكوتو', d: 'محمد علي باشا في مصر، وقيام خلافة سوكوتو في غرب أفريقيا (١٨٠٤م).' },
        1880: { t: 'عصر الاستعمار', r: 'إسطنبول', d: 'الجزائر تحت الاحتلال الفرنسي منذ ١٨٣٠م، وآسيا الوسطى تحت الحكم الروسي، ومقاومة الحاج عمر وساموري في غرب أفريقيا.' },
        1900: { t: 'مطلع القرن العشرين', r: 'إسطنبول، طهران، كابل', d: 'تقلّصت الدول الإسلامية المستقلة: الدولة العثمانية وإيران وأفغانستان والمغرب وإمارات الجزيرة العربية.' },
        1914: { t: 'عشية الحرب العالمية الأولى', r: 'إسطنبول', d: 'دخلت الدولة العثمانية الحرب بوصفها آخر دولة إسلامية كبرى، وأُلغيت الخلافة عام ١٩٢٤م.' }
    };

    // العواصم: [الاسم، العرض، الطول، من، إلى، المجموعة]
    const CAPITALS = [
        ['المدينة المنورة', 24.47, 39.61, 632, 655, 'rasul'],
        ['الكوفة', 32.03, 44.4, 655, 655, 'rashidun'],
        ['دمشق', 33.51, 36.29, 720, 720, 'umayyad'],
        ['بغداد', 33.31, 44.36, 800, 1200, 'abbasid'],
        ['قرطبة', 37.88, -4.78, 800, 1000, 'andalus'],
        ['القيروان', 35.68, 10.1, 800, 900, 'maghreb'],
        ['فاس', 34.03, -5.0, 800, 900, 'maghreb'],
        ['بخارى', 39.77, 64.42, 900, 900, 'iran'],
        ['القاهرة', 30.04, 31.24, 1000, 1500, 'mamluk'],
        ['غزنة', 33.55, 68.42, 1000, 1100, 'iran'],
        ['أصفهان', 32.65, 51.67, 1100, 1100, 'seljuk'],
        ['مرو', 37.6, 61.83, 1100, 1100, 'seljuk'],
        ['قونية', 37.87, 32.48, 1100, 1300, 'seljuk'],
        ['مراكش', 31.63, -7.99, 1100, 1200, 'maghreb'],
        ['دلهي', 28.61, 77.21, 1200, 1500, 'india'],
        ['غرناطة', 37.18, -3.6, 1279, 1400, 'andalus'],
        ['تونس', 36.8, 10.18, 1279, 1530, 'maghreb'],
        ['فاس', 34.03, -5.0, 1279, 1492, 'maghreb'],
        ['تبريز', 38.08, 46.29, 1300, 1300, 'mongol'],
        ['سمرقند', 39.65, 66.96, 1400, 1500, 'timurid'],
        ['أدرنة', 41.68, 26.56, 1400, 1400, 'ottoman'],
        ['إسطنبول', 41.01, 28.98, 1492, 1914, 'ottoman'],
        ['تبريز', 38.08, 46.29, 1492, 1530, 'iran'],
        ['غاو', 16.27, -0.04, 1492, 1500, 'westafrica'],
        ['ملقا', 2.19, 102.25, 1492, 1500, 'seasia'],
        ['قازان', 55.79, 49.12, 1492, 1530, 'khanate'],
        ['آگرا', 27.18, 78.01, 1530, 1600, 'mughal'],
        ['دلهي', 28.61, 77.21, 1650, 1715, 'mughal'],
        ['أصفهان', 32.65, 51.67, 1600, 1715, 'iran'],
        ['باغجه سراي', 44.75, 33.86, 1530, 1715, 'khanate'],
        ['بخارى', 39.77, 64.42, 1530, 1880, 'khanate'],
        ['خيوة', 41.38, 60.36, 1530, 1880, 'khanate'],
        ['مراكش', 31.63, -7.99, 1600, 1650, 'maghreb'],
        ['فاس', 34.03, -5.0, 1700, 1914, 'maghreb'],
        ['كابل', 34.53, 69.17, 1783, 1914, 'iran'],
        ['طهران', 35.69, 51.39, 1800, 1914, 'iran'],
        ['الدرعية', 24.73, 46.57, 1783, 1815, 'arabia'],
        ['الرياض', 24.71, 46.68, 1914, 1914, 'arabia'],
        ['سوكوتو', 13.06, 5.24, 1815, 1900, 'westafrica'],
        ['زنجبار', 6.16, 39.19, 1880, 1900, 'eastafrica'],
        ['مسقط', 23.59, 58.41, 1783, 1914, 'arabia']
    ];
    const HOLY = [['مكة المكرمة', 21.42, 39.83], ['المدينة المنورة', 24.47, 39.61], ['القدس', 31.78, 35.23]];

    const SPEEDS = [[1, 2400], [2, 1300], [0.5, 4000]];
    const ICON_PLAY = '<svg viewBox="0 0 16 16"><path d="M4.5 2.5v11l9-5.5z"/></svg>';
    const ICON_PAUSE = '<svg viewBox="0 0 16 16"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z"/></svg>';
    const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const MOBILE = window.innerWidth < 640;
    // Opened as a module inside the İstikamet app (an iframe)
    const EMBED = window.self !== window.top || new URLSearchParams(location.search).has('embed');
    if (EMBED) document.documentElement.classList.add('embed');
    const HOME = { center: MOBILE ? [26, 32] : [30, 40], zoom: MOBILE ? 2 : 3 };

    // ───── Formatting ─────
    const AR = new Intl.NumberFormat('ar-EG', { useGrouping: false });
    const AR1 = new Intl.NumberFormat('ar-EG', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const ARG = new Intl.NumberFormat('ar-EG');
    const yr = y => AR.format(y) + 'م';
    const hijri = y => AR.format(Math.max(1, Math.round((y - 622) * 33 / 32))) + 'هـ';
    const mkm = km2 => AR1.format(km2 / 1e6);
    const km = km2 => km2 >= 1e6 ? mkm(km2) + ' مليون كم²' : ARG.format(Math.round(km2 / 1000)) + ' ألف كم²';
    const span = g => AR.format(g.span[0]) + '–' + AR.format(g.span[1]) + 'م';
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const shortAr = n => n.replace(/\s*\(.*\)$/, '').split(':')[0];

    const $ = id => document.getElementById(id);
    const els = {
        area: $('map-area'), loading: $('loading'), range: $('range'), ticks: $('ticks'), chart: $('chart'),
        chartLabel: $('chart-label'), chartMax: $('chart-max'),
        play: $('btn-play'), prev: $('btn-prev'), next: $('btn-next'), speed: $('btn-speed'),
        modeEra: $('mode-era'), modeAll: $('mode-all'), full: $('btn-full'), reset: $('btn-reset'),
        labelsBtn: $('btn-labels'), sitesBtn: $('btn-sites'), coords: $('coords'),
        readout: $('readout'), rk: $('readout-k'), ry: $('ry'), rh: $('rh'), rt: $('rt'),
        tabs: { brief: $('tab-brief'), ent: $('tab-ent'), dyn: $('tab-dyn') },
        panes: { brief: $('pane-brief'), ent: $('pane-ent'), dyn: $('pane-dyn') },
        bSub: $('b-sub'), bTitle: $('b-title'), bDesc: $('b-desc'),
        k1: $('k1'), k1l: $('k1-l'), k2: $('k2'), k3: $('k3'), k4: $('k4'),
        card: $('card'), topLabel: $('top-label'), topTable: $('top-table').tBodies[0], entTable: $('ent-table').tBodies[0],
        dynList: $('dyn-list'), search: $('search'), results: $('results'), sSnap: $('s-snap'), sFocus: $('s-focus')
    };
    els.play.innerHTML = ICON_PLAY;

    // ───── Map ─────
    const map = L.map('map', {
        center: HOME.center,
        zoom: HOME.zoom,
        minZoom: 2,
        maxZoom: 8,
        zoomSnap: 0.25,
        zoomControl: false,
        maxBounds: [[-60, -60], [82, 190]],
        maxBoundsViscosity: 0.8
    });
    L.control.zoom({ position: 'bottomleft', zoomInTitle: 'تكبير', zoomOutTitle: 'تصغير' }).addTo(map);
    L.control.scale({ position: 'bottomleft', imperial: false }).addTo(map);
    map.attributionControl.setPrefix(false).addAttribution('Natural Earth · historical-basemaps');

    map.createPane('land').style.zIndex = 200;
    map.createPane('grid').style.zIndex = 230;
    map.createPane('water').style.zIndex = 250;
    map.createPane('polities').style.zIndex = 400;
    map.createPane('sites').style.zIndex = 620;
    const baseRenderer = L.canvas({ pane: 'land', padding: 0.5 });
    const gridRenderer = L.canvas({ pane: 'grid', padding: 0.5 });
    const waterRenderer = L.canvas({ pane: 'water', padding: 0.5 });
    const polityRenderer = L.svg({ pane: 'polities', padding: 0.6 });

    // 10° graticule
    const grat = [];
    for (let lat = -60; lat <= 80; lat += 10) grat.push([[lat, -60], [lat, 190]]);
    for (let lng = -60; lng <= 190; lng += 10) grat.push([[-60, lng], [82, lng]]);
    L.polyline(grat, { renderer: gridRenderer, pane: 'grid', color: '#5fd38d', weight: 0.5, opacity: 0.08, interactive: false }).addTo(map);

    const S = {
        years: [], byYear: {}, idx: 0, mode: 'era', focus: null, sel: null, layer: null,
        labels: L.layerGroup().addTo(map), sites: L.layerGroup().addTo(map),
        showLabels: true, showSites: true, timer: null, speed: 0
    };

    const groupOf = f => GROUPS[f.g] || { name: f.g, color: '#888', span: [0, 0] };
    const groupKeys = Object.keys(GROUPS);
    const order = g => groupKeys.indexOf(g);
    const yearNow = () => S.years[S.idx];
    const areaOf = (y, g) => S.byYear[y].reduce((s, f) => s + (!g || f.g === g ? f.a : 0), 0);
    const boundsOf = feats => L.geoJSON(feats.map(f => ({ type: 'Feature', geometry: f.geo }))).getBounds();
    const fitOpts = z => ({ paddingTopLeft: [60, MOBILE ? 90 : 120], paddingBottomRight: [60, 50], maxZoom: z, duration: REDUCED ? 0 : 0.9 });

    function entities(y) {
        const m = new Map();
        S.byYear[y].forEach(f => {
            const e = m.get(f.n) || { n: f.n, ar: f.ar, g: f.g, a: 0, feats: [] };
            e.a += f.a;
            e.feats.push(f);
            m.set(f.n, e);
        });
        return [...m.values()];
    }

    // ───── Polity layer ─────
    function targetStyle(f) {
        const c = groupOf(f).color;
        if (S.mode === 'all') {
            return { stroke: false, fillColor: c, fillOpacity: S.focus ? 0.26 : 0.14, opacity: 0, weight: 0 };
        }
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
        if (REDUCED) {
            items.forEach(l => l.setStyle(scale(l._t, to)));
            return done && done();
        }
        const t0 = performance.now(), dur = 420;
        (function frame(now) {
            const p = Math.min(1, (now - t0) / dur);
            const k = from + (to - from) * (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
            items.forEach(l => l.setStyle(scale(l._t, k)));
            if (p < 1) requestAnimationFrame(frame);
            else if (done) done();
        })(t0);
    }

    function itemsNow() {
        if (S.mode === 'all') {
            const out = [];
            S.years.forEach(y => S.byYear[y].forEach(f => { if (!S.focus || f.g === S.focus) out.push(f); }));
            return out;
        }
        return S.byYear[yearNow()];
    }

    function draw(animate) {
        const old = S.layer;
        const layer = L.geoJSON(itemsNow().map(f => ({ type: 'Feature', properties: f, geometry: f.geo })), {
            renderer: polityRenderer,
            pane: 'polities',
            style: feat => {
                const s = targetStyle(feat.properties);
                return Object.assign({ className: 'polity' }, s, animate ? { opacity: 0, fillOpacity: 0 } : {});
            },
            onEachFeature: (feat, l) => {
                const f = feat.properties;
                l._t = targetStyle(f);
                l._f = f;
                const g = groupOf(f);
                const body = S.mode === 'era'
                    ? '<strong>' + esc(f.ar) + '</strong><span>' + esc(g.name) + ' · ' + km(f.a) + '</span>'
                    : '<strong>' + esc(g.name) + '</strong><span>' + esc(f.ar) + ' · ' + yr(f.y) + '</span>';
                l.bindTooltip(body, { sticky: true, className: 'tip', direction: 'top', offset: [0, -10], opacity: 1 });
                l.on('mouseover', () => {
                    if (S.mode !== 'era') return;
                    l.setStyle({ weight: l._t.weight + 1, fillOpacity: Math.min(0.65, l._t.fillOpacity + 0.16) });
                });
                l.on('mouseout', () => {
                    if (S.mode !== 'era') return;
                    l.setStyle({ weight: l._t.weight, fillOpacity: l._t.fillOpacity });
                });
                l.on('click', () => {
                    if (S.mode === 'all') {
                        setMode('era');
                        goTo(S.years.indexOf(f.y));
                        select(f.n, true);
                    } else {
                        select(f.n === S.sel ? null : f.n, false);
                    }
                });
            }
        }).addTo(map);
        S.layer = layer;
        if (old) {
            if (animate) fade(old, 1, 0, () => map.removeLayer(old));
            else map.removeLayer(old);
        }
        if (animate) fade(layer, 0, 1);
        markSel();
        drawLabels();
        drawSites();
    }

    function restyle() {
        if (!S.layer) return;
        S.layer.eachLayer(l => {
            l._t = targetStyle(l._f);
            l.setStyle(l._t);
        });
        markSel();
    }

    function markSel() {
        if (!S.layer) return;
        S.layer.eachLayer(l => {
            const on = S.mode === 'era' && l._f.n === S.sel;
            if (l._path) l._path.classList.toggle('sel', on);
            if (on) l.bringToFront();
        });
    }

    function drawLabels() {
        S.labels.clearLayers();
        if (!S.showLabels || S.mode !== 'era') return;
        const z = map.getZoom();
        const min = 900000 / Math.pow(3.2, z - 3);
        const best = new Map();
        S.byYear[yearNow()].forEach(f => {
            const k = shortAr(f.ar);
            if (!best.has(k) || best.get(k).a < f.a) best.set(k, f);
        });
        best.forEach((f, name) => {
            if (f.a < min || (S.focus && f.g !== S.focus)) return;
            L.tooltip({ permanent: true, direction: 'center', className: 'lbl' + (f.a > 2500000 && z < 5 ? ' lg' : ''), interactive: false })
                .setLatLng(f.lp)
                .setContent(esc(name))
                .addTo(S.labels);
        });
    }

    const siteIcon = (name, holy) => L.divIcon({
        className: 'site' + (holy ? ' holy' : ''),
        iconSize: holy ? [10, 10] : [11, 11],
        iconAnchor: holy ? [5, 5] : [5.5, 5.5],
        html: '<b></b><span>' + esc(name) + '</span>'
    });

    function drawSites() {
        S.sites.clearLayers();
        if (!S.showSites || S.mode !== 'era') return;
        const y = yearNow();
        const seen = new Set();
        CAPITALS.forEach(([name, lat, lng, from, to, g]) => {
            if (y < from || y > to || seen.has(name) || (S.focus && g !== S.focus)) return;
            seen.add(name);
            L.marker([lat, lng], { icon: siteIcon(name, false), pane: 'sites', keyboard: false, interactive: false }).addTo(S.sites);
        });
        HOLY.forEach(([name, lat, lng]) => {
            if (seen.has(name)) return;
            L.marker([lat, lng], { icon: siteIcon(name, true), pane: 'sites', keyboard: false, interactive: false }).addTo(S.sites);
        });
    }

    // ───── Readout & status ─────
    function renderReadout() {
        const y = yearNow();
        if (S.mode === 'all') {
            els.rk.textContent = 'الامتداد الكلي';
            els.ry.textContent = AR.format(632) + '–' + AR.format(1914) + 'م';
            els.rh.textContent = '';
            els.rt.textContent = S.focus ? GROUPS[S.focus].name : 'جميع اللقطات متراكبة';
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

    // ───── Panels ─────
    function renderBrief() {
        const ys = S.years;
        if (S.mode === 'all') {
            const g = S.focus && GROUPS[S.focus];
            const list = ys.filter(y => !S.focus || areaOf(y, S.focus) > 0);
            const peak = list.reduce((b, y) => areaOf(y, S.focus) > areaOf(b, S.focus) ? y : b, list[0]);
            els.bSub.textContent = g ? span(g) : AR.format(632) + '–' + AR.format(1914) + 'م';
            els.bTitle.textContent = g ? g.name : 'الامتداد الكلي للجغرافيا الإسلامية';
            els.bDesc.textContent = g
                ? 'مجموع الأراضي التي حكمتها هذه السلالة أو الإقليم عبر اللقطات الزمنية. كلما اشتدّ اللون طالت مدة الحكم.'
                : 'تراكب جميع اللقطات الأربع والعشرين؛ كلما اشتدّ اللون طالت مدة بقاء المنطقة تحت حكم الدول الإسلامية. انقر على أي منطقة للانتقال إلى لقطتها.';
            els.k1l.textContent = 'عدد اللقطات';
            els.k1.textContent = AR.format(list.length);
            els.k2.textContent = mkm(areaOf(peak, S.focus));
            els.k3.textContent = '—';
            els.k3.className = '';
            els.k4.textContent = 'الذروة: ' + yr(peak);
            els.card.hidden = true;
            els.topLabel.textContent = 'المساحة حسب اللقطة';
            const max = Math.max(...list.map(y => areaOf(y, S.focus)));
            els.topTable.innerHTML = '';
            list.forEach(y => {
                const a = areaOf(y, S.focus);
                const tr = rowEl(y === peak ? '#e3b341' : (g ? g.color : '#5fd38d'), yr(y) + ' · ' + ERAS[y].t, '', km(a), a / max);
                tr.addEventListener('click', () => { setMode('era'); goTo(S.years.indexOf(y)); });
                els.topTable.appendChild(tr);
            });
        } else {
            const y = yearNow();
            const e = ERAS[y];
            const ents = entities(y).sort((a, b) => b.a - a.a);
            const total = areaOf(y);
            const prev = S.idx > 0 ? areaOf(S.years[S.idx - 1]) : null;
            els.bSub.textContent = yr(y) + ' · ' + hijri(y) + ' · ' + e.r;
            els.bTitle.textContent = e.t;
            els.bDesc.textContent = e.d;
            els.k1l.textContent = 'عدد الكيانات';
            els.k1.textContent = AR.format(ents.length);
            els.k2.textContent = mkm(total);
            if (prev) {
                const ch = (total - prev) / prev * 100;
                els.k3.textContent = (ch >= 0 ? '▲ ' : '▼ ') + AR1.format(Math.abs(ch)) + '٪';
                els.k3.className = ch >= 0 ? 'up' : 'down';
            } else {
                els.k3.textContent = '—';
                els.k3.className = '';
            }
            els.k4.textContent = ents[0] ? shortAr(ents[0].ar) : '—';
            renderCard();
            els.topLabel.textContent = 'أكبر الكيانات في هذه اللقطة';
            els.topTable.innerHTML = '';
            ents.slice(0, 8).forEach(en => els.topTable.appendChild(entityRow(en, ents[0].a, true)));
        }
        animatePane(els.panes.brief);
    }

    function renderEntities() {
        els.entTable.innerHTML = '';
        if (S.mode === 'all') {
            const tr = document.createElement('tr');
            tr.innerHTML = '<td colspan="2" class="grp">قائمة الكيانات متاحة في نمط اللقطة الزمنية.</td>';
            els.entTable.appendChild(tr);
            return;
        }
        const ents = entities(yearNow()).sort((a, b) => order(a.g) - order(b.g) || b.a - a.a);
        const max = Math.max(...ents.map(e => e.a));
        ents.forEach(en => els.entTable.appendChild(entityRow(en, max, false)));
    }

    function rowEl(color, title, sub, value, frac) {
        const tr = document.createElement('tr');
        tr.innerHTML = '<td><span class="dot" style="background:' + color + '"></span>' + esc(title) +
            (sub ? '<div class="grp">' + esc(sub) + '</div>' : '') +
            '<div class="meter" style="width:' + Math.max(2, frac * 100).toFixed(1) + '%;background:' + color + '"></div></td>' +
            '<td class="num">' + esc(value) + '</td>';
        return tr;
    }

    function entityRow(en, max, compact) {
        const g = GROUPS[en.g];
        const tr = rowEl(g.color, en.ar, compact ? '' : g.name, km(en.a), en.a / max);
        if (en.n === S.sel) tr.classList.add('on');
        tr.addEventListener('click', () => select(en.n, true));
        return tr;
    }

    function renderCard() {
        const y = yearNow();
        const en = S.sel && entities(y).find(e => e.n === S.sel);
        if (!en) {
            els.card.hidden = true;
            return;
        }
        const g = GROUPS[en.g];
        const appears = S.years.filter(yy => S.byYear[yy].some(f => f.n === en.n));
        const caps = [...new Set(CAPITALS.filter(c => c[5] === en.g && y >= c[3] && y <= c[4]).map(c => c[0]))];
        const b = boundsOf(en.feats);
        const c = b.getCenter();
        els.card.innerHTML =
            '<div class="card-head"><span class="dot" style="background:' + g.color + '"></span><h3>' + esc(en.ar) + '</h3><button type="button" aria-label="إغلاق">✕</button></div>' +
            '<dl><dt>السلالة / الإقليم</dt><dd>' + esc(g.name) + ' (' + span(g) + ')</dd>' +
            '<dt>المساحة التقريبية</dt><dd class="mono">' + km(en.a) + '</dd>' +
            (caps.length ? '<dt>المركز</dt><dd>' + esc(caps.join('، ')) + '</dd>' : '') +
            '<dt>الإحداثيات</dt><dd class="mono" dir="ltr" style="text-align:right">' + Math.abs(c.lat).toFixed(2) + '°' + (c.lat >= 0 ? 'N' : 'S') + ' ' + Math.abs(c.lng).toFixed(2) + '°' + (c.lng >= 0 ? 'E' : 'W') + '</dd>' +
            '<dt>الظهور في اللقطات</dt><dd>' + AR.format(appears.length) + '</dd></dl>' +
            '<div class="card-foot"></div>';
        const foot = els.card.querySelector('.card-foot');
        appears.forEach(yy => {
            const bt = document.createElement('button');
            bt.type = 'button';
            bt.textContent = AR.format(yy);
            if (yy === y) bt.className = 'now';
            bt.addEventListener('click', () => goTo(S.years.indexOf(yy)));
            foot.appendChild(bt);
        });
        const a = document.createElement('a');
        a.href = 'https://ar.wikipedia.org/w/index.php?search=' + encodeURIComponent(shortAr(en.ar));
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = 'المزيد في ويكيبيديا ←';
        foot.appendChild(a);
        els.card.querySelector('.card-head button').addEventListener('click', () => select(null));
        els.card.hidden = false;
    }

    function renderDyn() {
        els.dynList.innerHTML = '';
        groupKeys.forEach(k => {
            const g = GROUPS[k];
            const vals = S.years.map(y => areaOf(y, k));
            const bt = document.createElement('button');
            bt.type = 'button';
            bt.className = 'dyn';
            bt.setAttribute('aria-pressed', String(S.focus === k));
            bt.innerHTML = '<b><span class="dot" style="background:' + g.color + '"></span>' + esc(g.name) + '</b>' +
                '<small>' + span(g) + ' · الذروة ' + mkm(Math.max(...vals)) + ' مليون كم²</small>' + spark(vals, g.color);
            bt.addEventListener('click', () => setFocus(S.focus === k ? null : k, true));
            els.dynList.appendChild(bt);
        });
    }

    function spark(vals, color) {
        const max = Math.max(...vals) || 1;
        const pts = vals.map((v, i) => (i / (vals.length - 1) * 86).toFixed(1) + ',' + (26 - v / max * 23).toFixed(1));
        return '<svg viewBox="0 0 86 28" aria-hidden="true"><line x1="0" y1="27" x2="86" y2="27" stroke="#2a3d36"/><polyline points="' + pts.join(' ') + '" fill="none" stroke="' + color + '" stroke-width="1.4"/></svg>';
    }

    function animatePane(p) {
        p.classList.remove('in');
        void p.offsetWidth;
        p.classList.add('in');
    }

    // ───── Chart ─────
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
            '<defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + color + '" stop-opacity="0.35"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>' +
            grid +
            '<path d="' + line + ' L1000 52 L0 52 Z" fill="url(#cg)"/>' +
            '<path d="' + line + '" fill="none" stroke="' + color + '" stroke-width="1.5" vector-effect="non-scaling-stroke"/>' +
            vals.map((v, i) => '<circle cx="' + x(i) + '" cy="' + yv(v) + '" r="' + (i === cur ? 3.5 : 1.6) + '" fill="' + (i === cur ? '#e3b341' : color) + '" vector-effect="non-scaling-stroke"/>').join('');
        els.chartLabel.textContent = S.focus ? 'منحنى امتداد: ' + GROUPS[S.focus].name : 'المساحة الكلية تحت الحكم الإسلامي';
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
        renderBrief();
        renderEntities();
    }

    function goTo(i, force) {
        const n = Math.max(0, Math.min(S.years.length - 1, i));
        const changed = n !== S.idx;
        S.idx = n;
        els.range.value = n;
        if (S.sel && !S.byYear[yearNow()].some(f => f.n === S.sel)) S.sel = null;
        if (changed || force) draw(true);
        refresh();
    }

    function select(name, fly) {
        S.sel = name;
        restyle();
        renderBrief();
        renderEntities();
        if (name) showTab('brief');
        if (name && fly) {
            const feats = S.byYear[yearNow()].filter(f => f.n === name);
            if (feats.length) map.flyToBounds(boundsOf(feats), fitOpts(6));
        }
    }

    function setFocus(g, jump) {
        stop();
        S.focus = g;
        S.sel = null;
        if (S.mode === 'all') {
            draw(true);
        } else if (g && jump && S.byYear[GROUPS[g].peak] && GROUPS[g].peak !== yearNow()) {
            S.idx = S.years.indexOf(GROUPS[g].peak);
            els.range.value = S.idx;
            draw(true);
        } else {
            restyle();
            drawLabels();
            drawSites();
        }
        refresh();
        renderDyn();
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
        S.mode = m;
        els.modeEra.setAttribute('aria-pressed', String(m === 'era'));
        els.modeAll.setAttribute('aria-pressed', String(m === 'all'));
        draw(true);
        refresh();
        if (S.focus) fitGroup(S.focus);
    }

    function showTab(t) {
        Object.keys(els.tabs).forEach(k => {
            els.tabs[k].setAttribute('aria-selected', String(k === t));
            els.panes[k].hidden = k !== t;
        });
        animatePane(els.panes[t]);
    }

    function play() {
        if (S.timer) return stop();
        if (S.mode !== 'era') setMode('era');
        const list = S.years.map((y, i) => i).filter(i => !S.focus || areaOf(S.years[i], S.focus) > 0);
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

    // ───── Search ─────
    let index = [];
    let active = -1;
    const fold = s => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ًͯ-ْـ]/g, '')
        .replace(/ı/g, 'i').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

    function buildIndex() {
        const m = new Map();
        S.years.forEach(y => S.byYear[y].forEach(f => {
            if (!m.has(f.n)) m.set(f.n, { n: f.n, ar: f.ar, g: f.g, years: [] });
            const e = m.get(f.n);
            if (!e.years.includes(y)) e.years.push(y);
        }));
        index = [...m.values()].map(e => Object.assign(e, { key: fold(e.ar + ' ' + e.n) }));
        groupKeys.forEach(k => index.push({ ar: GROUPS[k].name, g: k, group: true, years: [], key: fold(GROUPS[k].name) }));
    }

    function runSearch() {
        const q = fold(els.search.value.trim());
        els.results.innerHTML = '';
        active = -1;
        if (!q) {
            els.results.hidden = true;
            return;
        }
        const hits = index.filter(e => e.key.includes(q))
            .sort((a, b) => (b.group ? 1 : 0) - (a.group ? 1 : 0) || a.key.indexOf(q) - b.key.indexOf(q))
            .slice(0, 12);
        if (!hits.length) els.results.innerHTML = '<li><button type="button" disabled>لا توجد نتائج</button></li>';
        hits.forEach(e => {
            const li = document.createElement('li');
            const bt = document.createElement('button');
            bt.type = 'button';
            bt.innerHTML = '<span class="dot" style="background:' + GROUPS[e.g].color + '"></span><span>' + esc(e.ar) + '</span><small>' +
                (e.group ? 'سلالة' : AR.format(e.years[0]) + (e.years.length > 1 ? '–' + AR.format(e.years[e.years.length - 1]) : '') + 'م') + '</small>';
            bt.addEventListener('mousedown', ev => ev.preventDefault());
            bt.addEventListener('click', () => pick(e));
            li.appendChild(bt);
            els.results.appendChild(li);
        });
        els.results.hidden = false;
    }

    function pick(e) {
        els.results.hidden = true;
        els.search.value = '';
        els.search.blur();
        if (e.group) {
            if (S.focus !== e.g) setFocus(e.g, true);
            showTab('dyn');
            return;
        }
        if (S.mode !== 'era') setMode('era');
        const y = e.years.includes(yearNow()) ? yearNow() : e.years[0];
        goTo(S.years.indexOf(y));
        select(e.n, true);
    }

    // ───── Events ─────
    els.range.addEventListener('input', () => {
        stop();
        if (S.mode !== 'era') setMode('era');
        goTo(+els.range.value);
    });
    els.prev.addEventListener('click', () => { stop(); goTo(S.idx - 1); });
    els.next.addEventListener('click', () => { stop(); goTo(S.idx + 1); });
    els.play.addEventListener('click', play);
    els.speed.addEventListener('click', () => {
        S.speed = (S.speed + 1) % SPEEDS.length;
        els.speed.textContent = 'السرعة ' + new Intl.NumberFormat('ar-EG').format(SPEEDS[S.speed][0]) + '×';
        if (S.timer) { stop(); play(); }
    });
    els.modeEra.addEventListener('click', () => setMode('era'));
    els.modeAll.addEventListener('click', () => setMode('all'));
    Object.keys(els.tabs).forEach(k => els.tabs[k].addEventListener('click', () => showTab(k)));
    els.reset.addEventListener('click', () => map.flyTo(HOME.center, HOME.zoom, { duration: REDUCED ? 0 : 0.9 }));
    els.labelsBtn.addEventListener('click', () => {
        S.showLabels = !S.showLabels;
        els.labelsBtn.setAttribute('aria-pressed', String(S.showLabels));
        drawLabels();
    });
    els.sitesBtn.addEventListener('click', () => {
        S.showSites = !S.showSites;
        els.sitesBtn.setAttribute('aria-pressed', String(S.showSites));
        drawSites();
    });
    els.full.addEventListener('click', () => {
        if (EMBED && document.fullscreenEnabled) {
            if (document.fullscreenElement) document.exitFullscreen();
            else document.documentElement.requestFullscreen();
            return;
        }
        const on = !els.area.classList.contains('full');
        els.area.classList.toggle('full', on);
        els.full.setAttribute('aria-label', on ? 'الخروج من ملء الشاشة' : 'ملء الشاشة');
        setTimeout(() => map.invalidateSize(), 50);
    });
    const zoomClass = () => map.getContainer().classList.toggle('z-low', map.getZoom() < 3.5);
    map.on('zoomend', () => { zoomClass(); drawLabels(); });
    zoomClass();
    map.on('mousemove', e => {
        const { lat, lng } = e.latlng;
        els.coords.textContent = Math.abs(lat).toFixed(2) + '°' + (lat >= 0 ? 'N' : 'S') + '  ' + Math.abs(lng).toFixed(2) + '°' + (lng >= 0 ? 'E' : 'W');
    });

    els.search.addEventListener('input', runSearch);
    els.search.addEventListener('focus', runSearch);
    els.search.addEventListener('blur', () => setTimeout(() => { els.results.hidden = true; }, 150));
    els.search.addEventListener('keydown', e => {
        const btns = [...els.results.querySelectorAll('button:not([disabled])')];
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && btns.length) {
            e.preventDefault();
            active = (active + (e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length;
            btns.forEach((b, i) => b.classList.toggle('active', i === active));
        } else if (e.key === 'Enter' && btns.length) {
            btns[Math.max(0, active)].click();
        } else if (e.key === 'Escape') {
            els.results.hidden = true;
            els.search.blur();
        }
    });
    document.addEventListener('keydown', e => {
        const tag = document.activeElement.tagName;
        if (e.key === 'Escape' && els.area.classList.contains('full')) els.full.click();
        if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
        if (e.key === '/') { e.preventDefault(); els.search.focus(); return; }
        if (S.mode !== 'era') return;
        if (e.key === 'ArrowRight') { stop(); goTo(S.idx + 1); }
        if (e.key === 'ArrowLeft') { stop(); goTo(S.idx - 1); }
        if (e.key === ' ' && tag !== 'BUTTON') { e.preventDefault(); play(); }
    });

    // ───── Load ─────
    Promise.all([
        fetch('/2050/data/zemin.json?v=1').then(r => r.json()),
        fetch('/2050/data/islam-haritasi.json?v=3').then(r => r.json())
    ]).then(([base, data]) => {
        const fc = arr => ({ type: 'FeatureCollection', features: arr.map(g => ({ type: 'Feature', geometry: g })) });
        L.geoJSON(fc(base.land), { renderer: baseRenderer, pane: 'land', interactive: false, style: { color: '#2c3a34', weight: 0.8, fillColor: '#16201c', fillOpacity: 1 } }).addTo(map);
        L.geoJSON(fc(base.lakes), { renderer: waterRenderer, pane: 'water', interactive: false, style: { color: '#22403a', weight: 0.6, fillColor: '#0c1714', fillOpacity: 1 } }).addTo(map);
        L.geoJSON(fc(base.rivers), { renderer: waterRenderer, pane: 'water', interactive: false, style: { color: '#2b5a52', weight: 0.9, opacity: 0.8 } }).addTo(map);

        data.forEach(f => (S.byYear[f.y] = S.byYear[f.y] || []).push(f));
        S.years = Object.keys(S.byYear).map(Number).sort((a, b) => a - b);
        els.range.max = S.years.length - 1;
        buildTicks();
        buildIndex();
        renderDyn();
        S.idx = -1;
        goTo(0, true);
        els.loading.classList.add('done');
        setTimeout(() => els.loading.remove(), 600);
    }).catch(() => {
        els.loading.firstChild.firstChild.textContent = 'تعذّر تحميل البيانات. يُرجى تحديث الصفحة.';
    });
})();
