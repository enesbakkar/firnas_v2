// İslam Coğrafyası Atlası: draws data/islam-haritasi.json (one entry per polity per snapshot year).
(function () {
    'use strict';

    // Hanedan / bölge grupları: renk, gösterim adı, tarih aralığı ve "zirve" dönemi
    const GROUPS = {
        rasul:      { name: 'Asr-ı Saadet',          span: '610–632',   color: '#f5d36b', peak: 632 },
        rashidun:   { name: 'Hulefâ-i Râşidîn',      span: '632–661',   color: '#e9a23b', peak: 655 },
        umayyad:    { name: 'Emevîler',              span: '661–750',   color: '#8bc34a', peak: 720 },
        abbasid:    { name: 'Abbâsîler',             span: '750–1258',  color: '#b39ddb', peak: 800 },
        andalus:    { name: 'Endülüs',               span: '756–1492',  color: '#4dd0c8', peak: 1000 },
        fatimid:    { name: 'Fâtımîler',             span: '909–1171',  color: '#3ddc84', peak: 1000 },
        seljuk:     { name: 'Selçuklular ve Beylikler', span: '1037–1308', color: '#29b6f6', peak: 1100 },
        mamluk:     { name: 'Eyyûbî ve Memlükler',   span: '1171–1517', color: '#ffca28', peak: 1400 },
        mongol:     { name: 'Müslüman Moğol hanlıkları', span: '1295–1500', color: '#9575cd', peak: 1300 },
        timurid:    { name: 'Timurlular',            span: '1370–1507', color: '#ce93d8', peak: 1400 },
        ottoman:    { name: 'Osmanlı Devleti',       span: '1299–1922', color: '#ef5350', peak: 1650 },
        iran:       { name: 'İran ve Horasan devletleri', span: '819–1914', color: '#26a69a', peak: 1600 },
        mughal:     { name: 'Bâbürlüler',            span: '1526–1857', color: '#ec407a', peak: 1700 },
        india:      { name: 'Hint sultanlıkları',    span: '711–1857',  color: '#f48fb1', peak: 1492 },
        khanate:    { name: 'Türk-Tatar hanlıkları', span: '922–1920',  color: '#80deea', peak: 1530 },
        maghreb:    { name: 'Mağrib devletleri',     span: '788–1914',  color: '#ff8a80', peak: 1200 },
        arabia:     { name: 'Arabistan emirlikleri', span: '750–1914',  color: '#d7ccc8', peak: 1880 },
        westafrica: { name: 'Batı ve Orta Afrika',   span: '1085–1914', color: '#c5a572', peak: 1500 },
        eastafrica: { name: 'Doğu Afrika',           span: '900–1914',  color: '#ffab91', peak: 1500 },
        seasia:     { name: 'Güneydoğu Asya',        span: '1267–1914', color: '#aed581', peak: 1600 }
    };

    const ERAS = {
        632:  { t: 'Asr-ı Saadet', r: '632 · Medine', d: 'Hz. Muhammed (s.a.v.) vefat ettiğinde Arap Yarımadası\'nın büyük kısmı Medine merkezli İslam idaresinde birleşmişti. Sınırlar yaklaşık olarak gösterilmiştir.' },
        655:  { t: 'Hulefâ-i Râşidîn', r: '632–661 · Medine, Kûfe', d: 'Hz. Ebûbekir, Ömer, Osman ve Ali dönemlerinde Sâsânî İran\'ı, Irak, Şam, Kudüs ve Mısır fethedildi; İslam yarımadanın dışına taştı.' },
        720:  { t: 'Emevîler', r: '661–750 · Şam', d: 'Endülüs\'ten Sind\'e, Mağrib\'den Mâverâünnehir\'e uzanan dünyanın en büyük devletlerinden biri. 711\'de Endülüs ve Sind fethedildi.' },
        800:  { t: 'Abbâsîlerin altın çağı', r: '800 · Bağdat', d: 'Hârûnürreşîd dönemi. Bağdat ilim ve kültürün merkezi oldu. Endülüs\'te Emevî emirliği, Mağrib\'de İdrîsî ve Ağlebîler kuruldu.' },
        900:  { t: 'Bölgesel hanedanlar', r: '900', d: 'Abbâsî halifeliği sembolik otoritesini korurken Horasan\'da Sâmânîler, Sîstan\'da Saffârîler, Sicilya\'da Ağlebîler güçlendi.' },
        1000: { t: 'Üç halifelik dönemi', r: '1000 · Bağdat, Kahire, Kurtuba', d: 'Bağdat\'ta Abbâsî (Büveyhî vesayetinde), Kahire\'de Fâtımî ve Kurtuba\'da Endülüs Emevî halifelikleri. Gazneliler Hindistan\'a yöneldi.' },
        1100: { t: 'Selçuklular', r: '1100 · İsfahan, Konya', d: 'Büyük Selçuklu Devleti İslam dünyasının doğusunu birleştirdi; Malazgirt (1071) sonrası Anadolu Türkleşti. Batıda Murâbıtlar, Mağrib ve Endülüs\'e hâkimdi.' },
        1200: { t: 'Eyyûbîler ve Muvahhidler', r: '1200', d: 'Selâhaddîn-i Eyyûbî Kudüs\'ü 1187\'de geri aldı. Doğuda Harzemşahlar ve Gurlular, batıda Muvahhidler, Hindistan\'da Delhi Sultanlığı.' },
        1279: { t: 'Moğol istilası sonrası', r: '1279', d: 'Bağdat 1258\'de düştü. Memlükler Aynicâlût\'ta (1260) Moğolları durdurdu. Anadolu Selçukluları İlhanlı tâbiiyetine girdi.' },
        1300: { t: 'İlhanlılar ve Osmanlı\'nın doğuşu', r: '1300', d: 'İlhanlılar Gazan Han ile Müslüman oldu (1295). Söğüt çevresinde Osmanlı Beyliği filizlendi.' },
        1400: { t: 'Timur ve Osmanlı', r: '1400', d: 'Timur Orta Asya\'dan Anadolu\'ya uzanan bir imparatorluk kurdu; Ankara Savaşı (1402) arifesi. Osmanlı Rumeli\'de genişliyordu.' },
        1492: { t: 'Endülüs\'ün sonu', r: '1492', d: 'Gırnata\'nın düşüşüyle Endülüs\'te İslam idaresi sona erdi. Osmanlı, Memlük ve Akkoyunlu; Hindistan\'da sultanlıklar, Malaka\'da İslam yükseliyordu.' },
        1500: { t: 'Yeni çağın eşiği', r: '1500', d: 'Safevîler kurulmak üzere (1501). Batı Afrika\'da Songay, Doğu Afrika\'da Adal ve Svahili şehirleri.' },
        1530: { t: 'Üç büyük imparatorluk', r: '1530', d: 'Kanûnî döneminde Osmanlı, Safevîler ve Panipat (1526) sonrası Bâbürlüler. Orta Asya\'da Özbek hanlıkları.' },
        1600: { t: 'İmparatorlukların zirvesi', r: '1600', d: 'Osmanlı, Şah Abbas\'ın Safevîleri ve Ekber Şah\'ın Bâbürlüleri. Açe Sultanlığı Güneydoğu Asya\'da güçlü.' },
        1650: { t: 'Osmanlı\'nın en geniş dönemine doğru', r: '1650', d: 'Cezayir, Tunus ve Trablusgarp ocaklarıyla Osmanlı Kuzey Afrika\'ya hâkim. Bâbür\'de Şah Cihan dönemi.' },
        1700: { t: 'Karlofça sonrası', r: '1700', d: 'Osmanlı Karlofça (1699) ile ilk büyük toprak kaybını yaşadı. Bâbürlüler Evrengzîb ile en geniş sınırlarına ulaştı.' },
        1715: { t: 'Safevîlerin son yılları', r: '1715', d: 'Safevî Devleti 1722\'de çökmek üzere. Bâbür\'de parçalanma başlıyor; Batı Afrika\'da yeni sultanlıklar.' },
        1783: { t: 'Sömürgeciliğin yükselişi', r: '1783', d: 'Kırım Rusya\'ya ilhak edildi. Hindistan\'da İngiliz yayılması; Afganistan\'da Dürrânîler, İran\'da Zendler.' },
        1800: { t: 'Yeni güçler', r: '1800', d: 'Mısır\'da Fransız işgali (1798–1801). Necd\'de Dir\'iyye Emirliği, İran\'da Kaçarlar.' },
        1815: { t: 'Reform ve direniş', r: '1815', d: 'Kavalalı Mehmed Ali Mısır\'da; Batı Afrika\'da Sokoto Halifeliği (1804) kuruldu.' },
        1880: { t: 'Sömürge çağı', r: '1880', d: 'Cezayir Fransız (1830), Orta Asya büyük ölçüde Rus idaresinde. Batı Afrika\'da Tukulör ve Samori direnişleri.' },
        1900: { t: 'Yüzyıl dönümü', r: '1900', d: 'Bağımsız Müslüman devletler azaldı: Osmanlı, İran, Afganistan, Fas ve Arabistan emirlikleri.' },
        1914: { t: 'Birinci Dünya Savaşı arifesi', r: '1914', d: 'Osmanlı, son büyük İslam devleti olarak savaşa girdi. Hilafet 1924\'te kaldırıldı.' }
    };

    const els = {
        loading: document.getElementById('atlas-loading'),
        range: document.getElementById('atlas-range'),
        year: document.getElementById('atlas-year'),
        ticks: document.getElementById('atlas-ticks'),
        play: document.getElementById('btn-play'),
        prev: document.getElementById('btn-prev'),
        next: document.getElementById('btn-next'),
        modeEra: document.getElementById('mode-era'),
        modeAll: document.getElementById('mode-all'),
        eraRange: document.getElementById('era-range'),
        eraTitle: document.getElementById('era-title'),
        eraDesc: document.getElementById('era-desc'),
        statesHeading: document.getElementById('states-heading'),
        states: document.getElementById('atlas-states'),
        chips: document.getElementById('atlas-chips'),
        clear: document.getElementById('atlas-clear'),
        timeline: document.getElementById('atlas-timeline')
    };

    const map = L.map('atlas-map', {
        preferCanvas: true,
        center: [30, 40],
        zoom: window.innerWidth < 600 ? 2.25 : 3,
        minZoom: 2,
        maxZoom: 8,
        worldCopyJump: true,
        zoomSnap: 0.25
    });
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Altlık: Esri, HERE, Garmin, &copy; OpenStreetMap · Sınırlar: <a href="https://github.com/aourednik/historical-basemaps">historical-basemaps</a>',
        maxZoom: 16
    }).addTo(map);

    let years = [];
    let byYear = {};
    let idx = 0;
    let mode = 'era';
    let focusGroup = null;
    let layer = null;
    let timer = null;

    const groupOf = f => GROUPS[f.g] || { name: f.g, color: '#cccccc' };

    function styleFor(f) {
        const c = groupOf(f).color;
        if (mode === 'all') {
            return { color: c, weight: 0, fillColor: c, fillOpacity: focusGroup ? 0.22 : 0.12 };
        }
        const dim = focusGroup && f.g !== focusGroup;
        return {
            color: dim ? '#5b6b7b' : c,
            weight: dim ? 0.5 : 1.2,
            opacity: dim ? 0.4 : 0.95,
            fillColor: dim ? '#5b6b7b' : c,
            fillOpacity: dim ? 0.08 : 0.42
        };
    }

    function draw() {
        if (layer) map.removeLayer(layer);
        let items;
        if (mode === 'all') {
            items = [];
            years.forEach(y => byYear[y].forEach(f => { if (!focusGroup || f.g === focusGroup) items.push(f); }));
        } else {
            items = byYear[years[idx]];
        }
        layer = L.geoJSON(items.map(f => ({ type: 'Feature', properties: f, geometry: f.geo })), {
            style: feat => styleFor(feat.properties),
            onEachFeature: (feat, lyr) => {
                const f = feat.properties;
                if (mode === 'era') {
                    lyr.bindTooltip('<strong>' + escapeHtml(f.n) + '</strong><small>' + escapeHtml(groupOf(f).name) + ' · ' + f.y + '</small>', { sticky: true, className: 'atlas-tip', direction: 'top', offset: [0, -8] });
                    lyr.on('mouseover', () => lyr.setStyle({ weight: 2.5, fillOpacity: 0.62 }));
                    lyr.on('mouseout', () => layer.resetStyle(lyr));
                    lyr.on('click', () => setFocus(f.g === focusGroup ? null : f.g, false));
                } else {
                    lyr.bindTooltip('<strong>' + escapeHtml(groupOf(f).name) + '</strong><small>' + escapeHtml(f.n) + ' · ' + f.y + '</small>', { sticky: true, className: 'atlas-tip', direction: 'top', offset: [0, -8] });
                }
            }
        }).addTo(map);
        renderPanel(items);
    }

    function renderPanel(items) {
        if (mode === 'all') {
            const g = focusGroup && GROUPS[focusGroup];
            els.eraRange.textContent = g ? g.span : '632–1914';
            els.eraTitle.textContent = g ? g.name + ': tüm toprakları' : 'İslam idaresinde bulunmuş tüm topraklar';
            els.eraDesc.textContent = g
                ? 'Bu hanedan veya bölgenin farklı dönemlerde hâkim olduğu toprakların toplamı. Koyu alanlar daha uzun süre İslam idaresinde kalmıştır.'
                : 'Haritadaki 24 dönemin hepsi üst üste çizildi. Renk ne kadar koyuysa bölge o kadar uzun süre Müslüman devletlerin idaresinde kalmıştır.';
            els.statesHeading.textContent = 'Dönemler';
            els.states.innerHTML = '';
            years.forEach((y, i) => {
                if (focusGroup && !byYear[y].some(f => f.g === focusGroup)) return;
                const li = document.createElement('li');
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'atlas-state';
                b.innerHTML = '<span class="atlas-swatch" style="background:#00b8d4"></span>' + y + ' · ' + escapeHtml(ERAS[y].t);
                b.addEventListener('click', () => { setMode('era'); goTo(i); });
                li.appendChild(b);
                els.states.appendChild(li);
            });
        } else {
            const y = years[idx];
            const e = ERAS[y];
            els.eraRange.textContent = e.r;
            els.eraTitle.textContent = e.t;
            els.eraDesc.textContent = e.d;
            els.statesHeading.textContent = 'Bu dönemdeki devletler';
            els.states.innerHTML = '';
            const seen = new Map();
            items.forEach(f => {
                if (!seen.has(f.n)) seen.set(f.n, []);
                seen.get(f.n).push(f);
            });
            [...seen.entries()]
                .sort((a, b) => order(a[1][0].g) - order(b[1][0].g) || a[0].localeCompare(b[0], 'tr'))
                .forEach(([name, feats]) => {
                    const li = document.createElement('li');
                    const b = document.createElement('button');
                    b.type = 'button';
                    b.className = 'atlas-state';
                    b.innerHTML = '<span class="atlas-swatch" style="background:' + groupOf(feats[0]).color + '"></span>' + escapeHtml(name);
                    b.addEventListener('click', () => {
                        const bounds = L.geoJSON(feats.map(f => ({ type: 'Feature', geometry: f.geo }))).getBounds();
                        map.flyToBounds(bounds, { paddingTopLeft: [40, 70], paddingBottomRight: [40, 120], maxZoom: 6, duration: 0.8 });
                    });
                    li.appendChild(b);
                    els.states.appendChild(li);
                });
        }
        els.chips.querySelectorAll('.atlas-chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.g === focusGroup)));
        els.clear.hidden = !focusGroup;
    }

    const groupKeys = Object.keys(GROUPS);
    const order = g => groupKeys.indexOf(g);

    function buildChips() {
        groupKeys.forEach(k => {
            const g = GROUPS[k];
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'atlas-chip';
            b.dataset.g = k;
            b.setAttribute('aria-pressed', 'false');
            b.title = g.span;
            b.innerHTML = '<span class="atlas-swatch" style="background:' + g.color + '"></span>' + escapeHtml(g.name);
            b.addEventListener('click', () => setFocus(focusGroup === k ? null : k, true));
            els.chips.appendChild(b);
        });
    }

    function buildTicks() {
        const span = years.length - 1;
        els.ticks.innerHTML = '';
        years.forEach((y, i) => {
            if (![632, 720, 1000, 1200, 1400, 1530, 1700, 1815, 1914].includes(y)) return;
            const s = document.createElement('span');
            s.style.left = (i / span * 100) + '%';
            s.textContent = y;
            els.ticks.appendChild(s);
        });
    }

    function setFocus(g, jump) {
        stop();
        focusGroup = g;
        if (g && jump && mode === 'era') {
            const peak = GROUPS[g].peak;
            const i = years.indexOf(peak);
            if (i >= 0) idx = i;
            syncTimeline();
        }
        draw();
        if (g) fitGroup(g);
    }

    function fitGroup(g) {
        const feats = mode === 'all'
            ? years.flatMap(y => byYear[y].filter(f => f.g === g))
            : byYear[years[idx]].filter(f => f.g === g);
        if (!feats.length) return;
        const bounds = L.geoJSON(feats.map(f => ({ type: 'Feature', geometry: f.geo }))).getBounds();
        map.flyToBounds(bounds, { paddingTopLeft: [40, 70], paddingBottomRight: [40, mode === 'era' ? 120 : 40], maxZoom: 5, duration: 0.8 });
    }

    function syncTimeline() {
        els.range.value = idx;
        els.year.textContent = years[idx];
    }

    function goTo(i) {
        idx = Math.max(0, Math.min(years.length - 1, i));
        syncTimeline();
        draw();
    }

    function setMode(m) {
        stop();
        mode = m;
        els.modeEra.setAttribute('aria-pressed', String(m === 'era'));
        els.modeAll.setAttribute('aria-pressed', String(m === 'all'));
        els.timeline.style.display = m === 'all' ? 'none' : '';
        draw();
        if (focusGroup) fitGroup(focusGroup);
    }

    function play() {
        if (timer) return stop();
        if (mode !== 'era') setMode('era');
        if (idx >= years.length - 1) goTo(0);
        els.play.innerHTML = '<i class="fas fa-pause"></i>';
        els.play.setAttribute('aria-label', 'Duraklat');
        timer = setInterval(() => {
            if (idx >= years.length - 1) return stop();
            goTo(idx + 1);
        }, 1800);
    }

    function stop() {
        if (!timer) return;
        clearInterval(timer);
        timer = null;
        els.play.innerHTML = '<i class="fas fa-play"></i>';
        els.play.setAttribute('aria-label', 'Oynat');
    }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    els.range.addEventListener('input', () => { stop(); goTo(+els.range.value); });
    els.prev.addEventListener('click', () => { stop(); goTo(idx - 1); });
    els.next.addEventListener('click', () => { stop(); goTo(idx + 1); });
    els.play.addEventListener('click', play);
    els.modeEra.addEventListener('click', () => setMode('era'));
    els.modeAll.addEventListener('click', () => setMode('all'));
    els.clear.addEventListener('click', () => setFocus(null, false));
    document.addEventListener('keydown', e => {
        if (mode !== 'era' || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
        if (e.key === 'ArrowRight') { stop(); goTo(idx + 1); }
        if (e.key === 'ArrowLeft') { stop(); goTo(idx - 1); }
    });

    fetch('/2050/data/islam-haritasi.json?v=1')
        .then(r => {
            if (!r.ok) throw new Error(r.status);
            return r.json();
        })
        .then(data => {
            data.forEach(f => (byYear[f.y] = byYear[f.y] || []).push(f));
            years = Object.keys(byYear).map(Number).sort((a, b) => a - b);
            els.range.max = years.length - 1;
            buildTicks();
            buildChips();
            goTo(0);
            els.loading.remove();
        })
        .catch(() => {
            els.loading.textContent = 'Harita verisi yüklenemedi. Lütfen sayfayı yenileyin.';
        });
})();
