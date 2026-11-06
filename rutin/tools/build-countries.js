// Builds countries.js for the Countries module, from open data (no keys): Wikidata (names, capital and
// its position, founding date, languages, currencies, wars), World Bank (life expectancy, marriage age,
// income, work by sector), UN median age and Pew Research religion shares (via Our World in Data).
// For the 193 UN members and Palestine. Usage: node tools/build-countries.js, then tools/build-borders.js
const fs = require('fs');
const path = require('path');

const LANGS = ['tr', 'en', 'ar'];
// Current UN members (membership without an end date) + Palestine; Denmark's membership is recorded on
// the Kingdom of Denmark, which has no ISO code, so Denmark itself is added by hand.
const MEMBERS = `SELECT DISTINCT ?c WHERE { ?c p:P463 ?m . ?m ps:P463 wd:Q1065 . FILTER NOT EXISTS { ?m pq:P582 ?end } FILTER NOT EXISTS { ?c wdt:P576 ?gone } }`;
let SET = ''; // filled with the member list, then reused by every query

async function sparql(query) {
  const url = 'https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(query);
  const res = await fetch(url, { headers: { Accept: 'application/sparql-results+json', 'User-Agent': 'istikamet-build/1.0 (country of the day)' } });
  if (!res.ok) throw new Error(`Wikidata ${res.status}`);
  return (await res.json()).results.bindings;
}
const val = (b, k) => (b[k] ? b[k].value : '');
const id = (b, k) => val(b, k).replace('http://www.wikidata.org/entity/', '');

(async () => {
  const ids = new Set((await sparql(MEMBERS)).map(b => id(b, 'c')));
  ['Q219060', 'Q35'].forEach(q => ids.add(q));
  SET = `VALUES ?c { ${[...ids].map(q => 'wd:' + q).join(' ')} }`;
  console.log(`${ids.size} countries in the set`);

  const countries = {};
  const get = (q) => (countries[q] = countries[q] || { q, name: {}, capital: {}, continents: {}, languages: {}, currencies: new Set(), wiki: {}, pops: [] });

  // ISO code and names
  for (const b of await sparql(`SELECT ?c ?iso ?lang ?label WHERE { ${SET} ?c wdt:P297 ?iso .
      VALUES ?lang { "tr" "en" "ar" } ?c rdfs:label ?label FILTER(lang(?label) = ?lang) }`)) {
    const c = get(id(b, 'c'));
    c.cc = val(b, 'iso').toUpperCase();
    c.name[val(b, 'lang')] = val(b, 'label');
  }
  // Capital
  for (const b of await sparql(`SELECT ?c ?lang ?label WHERE { ${SET} ?c wdt:P36 ?cap .
      VALUES ?lang { "tr" "en" "ar" } ?cap rdfs:label ?label FILTER(lang(?label) = ?lang) }`)) {
    const c = get(id(b, 'c'));
    if (!c.capital[val(b, 'lang')]) c.capital[val(b, 'lang')] = val(b, 'label');
  }
  // Population with its date (the latest one is kept)
  for (const b of await sparql(`SELECT ?c ?pop ?date WHERE { ${SET} ?c p:P1082 ?st . ?st ps:P1082 ?pop .
      OPTIONAL { ?st pq:P585 ?date } }`)) {
    get(id(b, 'c')).pops.push({ n: Number(val(b, 'pop')), d: val(b, 'date') || '0000' });
  }
  // Area in km² (normalised to m² by Wikidata)
  for (const b of await sparql(`SELECT ?c ?m2 WHERE { ${SET} ?c p:P2046/psn:P2046/wikibase:quantityAmount ?m2 }`)) {
    const c = get(id(b, 'c'));
    const km2 = Math.round(Number(val(b, 'm2')) / 1e6);
    if (!c.area || km2 > c.area) c.area = km2;
  }
  // Continents and official languages
  for (const [prop, key] of [['P30', 'continents'], ['P37', 'languages']]) {
    for (const b of await sparql(`SELECT ?c ?x ?lang ?label WHERE { ${SET} ?c wdt:${prop} ?x .
        VALUES ?lang { "tr" "en" "ar" } ?x rdfs:label ?label FILTER(lang(?label) = ?lang) }`)) {
      const c = get(id(b, 'c'));
      const x = id(b, 'x');
      c[key][x] = c[key][x] || {};
      c[key][x][val(b, 'lang')] = val(b, 'label');
    }
  }
  // Currencies (ISO 4217 code of the currency item)
  for (const b of await sparql(`SELECT ?c ?code WHERE { ${SET} ?c wdt:P38 ?cur . ?cur wdt:P498 ?code }`)) {
    get(id(b, 'c')).currencies.add(val(b, 'code'));
  }
  // Landlocked
  const landlocked = new Set((await sparql(`SELECT ?c WHERE { ${SET} ?c wdt:P31 wd:Q123480 }`)).map(b => id(b, 'c')));
  // Wikipedia article titles
  for (const b of await sparql(`SELECT ?c ?lang ?title WHERE { ${SET}
      VALUES (?lang ?site) { ("tr" <https://tr.wikipedia.org/>) ("en" <https://en.wikipedia.org/>) ("ar" <https://ar.wikipedia.org/>) }
      ?art schema:about ?c; schema:isPartOf ?site; schema:name ?title }`)) {
    get(id(b, 'c')).wiki[val(b, 'lang')] = val(b, 'title');
  }

  // ISO alpha-3 code (to join the statistics) and the map position
  for (const b of await sparql(`SELECT ?c ?iso3 WHERE { ${SET} ?c wdt:P298 ?iso3 }`)) get(id(b, 'c')).iso3 = val(b, 'iso3').toUpperCase();
  for (const b of await sparql(`SELECT ?c ?lat ?lon WHERE { ${SET} ?c p:P625/psv:P625 ?v . ?v wikibase:geoLatitude ?lat; wikibase:geoLongitude ?lon }`)) {
    const c = get(id(b, 'c'));
    if (c.lat === undefined) { c.lat = Number(val(b, 'lat')); c.lon = Number(val(b, 'lon')); }
  }

  // Capital's position, for the map marker
  for (const b of await sparql(`SELECT ?c ?lat ?lon WHERE { ${SET} ?c wdt:P36 ?cap . ?cap p:P625/psv:P625 ?v . ?v wikibase:geoLatitude ?lat; wikibase:geoLongitude ?lon }`)) {
    const c = get(id(b, 'c'));
    if (c.capLat === undefined) { c.capLat = Number(val(b, 'lat')); c.capLon = Number(val(b, 'lon')); }
  }
  // Founding date (best-ranked "inception"): the latest one known to the day, otherwise the earliest
  for (const b of await sparql(`SELECT ?c ?d ?p WHERE { ${SET} ?c p:P571 ?s . ?s a wikibase:BestRank ; psv:P571 ?v . ?v wikibase:timeValue ?d ; wikibase:timePrecision ?p }`)) {
    (get(id(b, 'c')).inceptions = get(id(b, 'c')).inceptions || []).push({ d: val(b, 'd').replace(/T.*/, ''), p: Number(val(b, 'p')) });
  }
  // Languages spoken (wider than the official ones)
  for (const b of await sparql(`SELECT ?c ?x ?lang ?label WHERE { ${SET} ?c wdt:P2936 ?x .
      VALUES ?lang { "tr" "en" "ar" } ?x rdfs:label ?label FILTER(lang(?label) = ?lang) }`)) {
    const c = get(id(b, 'c'));
    const x = id(b, 'x');
    c.spoken = c.spoken || {};
    c.spoken[x] = c.spoken[x] || {};
    c.spoken[x][val(b, 'lang')] = val(b, 'label');
  }
  // Wars the country took part in: the eight best known (most Wikipedia editions), one query per country
  for (const q of ids) {
    const query = `SELECT ?w ?sl ?start ?end ?pt ?tr ?en ?ar WHERE {
      ?w wdt:P710 wd:${q} ; wdt:P31/wdt:P279* wd:Q198 ; wikibase:sitelinks ?sl .
      OPTIONAL { ?w wdt:P580 ?start } OPTIONAL { ?w wdt:P582 ?end } OPTIONAL { ?w wdt:P585 ?pt }
      OPTIONAL { ?w rdfs:label ?tr FILTER(lang(?tr) = "tr") } OPTIONAL { ?w rdfs:label ?en FILTER(lang(?en) = "en") }
      OPTIONAL { ?w rdfs:label ?ar FILTER(lang(?ar) = "ar") } } ORDER BY DESC(?sl) LIMIT 40`;
    let rows = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      try { rows = await sparql(query); break; } catch (e) { await new Promise(r => setTimeout(r, 3000)); }
    }
    const wars = [];
    for (const b of rows) {
      const w = id(b, 'w');
      if (wars.some(x => x.q === w) || !val(b, 'en')) continue;
      const y = (k) => (val(b, k) ? Number(val(b, k).slice(0, 4)) || null : null);
      wars.push({ q: w, n: { tr: val(b, 'tr'), en: val(b, 'en'), ar: val(b, 'ar') }, s: y('start') || y('pt'), e: y('end') });
      if (wars.length === 8) break;
    }
    get(q).wars = wars;
  }

  // World Bank: most recent value of each indicator, with its year
  const worldBank = {};
  for (const [ind, key] of [['SP.DYN.LE00.IN', 'lifeExp'], ['SP.DYN.SMAM.MA', 'marriageM'], ['SP.DYN.SMAM.FE', 'marriageF'], ['NY.GDP.PCAP.CD', 'gdpPc'],
    ['SL.AGR.EMPL.ZS', 'jobsAgr'], ['SL.IND.EMPL.ZS', 'jobsInd'], ['SL.SRV.EMPL.ZS', 'jobsSrv'], ['SL.UEM.TOTL.ZS', 'unemployment']]) {
    const res = await fetch(`https://api.worldbank.org/v2/country/all/indicator/${ind}?format=json&mrnev=1&per_page=500`);
    const rows = (await res.json())[1] || [];
    for (const r of rows) {
      if (r.value === null || !r.countryiso3code) continue;
      (worldBank[r.countryiso3code] = worldBank[r.countryiso3code] || {})[key] = { v: Math.round(r.value * 10) / 10, y: r.date };
    }
  }
  // Median age: UN World Population Prospects estimates (via Our World in Data), latest estimate year
  const median = {};
  const csv = await (await fetch('https://ourworldindata.org/grapher/median-age.csv?v=1&csvType=full&useColumnShortNames=true')).text();
  for (const line of csv.split('\n').slice(1)) {
    const cols = line.split(',');
    const [code, year, est] = [cols[cols.length - 4], cols[cols.length - 3], cols[cols.length - 2]];
    if (!code || !est) continue;
    if (!median[code] || Number(year) > median[code].y) median[code] = { v: Math.round(Number(est) * 10) / 10, y: Number(year) };
  }

  // Religious composition, 2020 (Pew Research Center 2025, via Our World in Data)
  const religion = {};
  for (const [slug, key] of [['muslims', 'mus'], ['christians', 'chr'], ['religiously_unaffiliated', 'una'], ['hindus', 'hin'], ['buddhists', 'bud'], ['jews', 'jew'], ['other_religions', 'oth']]) {
    const text = await (await fetch(`https://ourworldindata.org/grapher/religious-composition.csv?v=1&csvType=full&useColumnShortNames=true&indicator=share&religion=${slug}`)).text();
    for (const line of text.split('\n').slice(1)) {
      const cols = line.split(',');
      const [code, yr, share] = [cols[cols.length - 3], Number(cols[cols.length - 2]), Number(cols[cols.length - 1])];
      if (!code || Number.isNaN(share)) continue;
      const r = (religion[code] = religion[code] || { y: 0 });
      if (yr >= r.y) { if (yr > r.y) { Object.keys(r).forEach(k => delete r[k]); r.y = yr; } r[key] = Math.round(share * 10) / 10; }
    }
  }

  const founded = (list) => {
    if (!list || !list.length) return null;
    const days = list.filter(x => x.p >= 11).sort((a, b) => b.d.localeCompare(a.d));
    const f = days[0] || list.sort((a, b) => a.d.localeCompare(b.d))[0];
    return { d: f.d.replace(/^\+/, ''), p: f.p };
  };

  const pick = (o) => LANGS.reduce((acc, l) => { acc[l] = o[l] || o.en || Object.values(o)[0] || ''; return acc; }, {});
  const list = Object.values(countries).filter(c => c.cc && c.name.en).map(c => {
    const pop = c.pops.sort((a, b) => b.d.localeCompare(a.d))[0];
    const wb = worldBank[c.iso3] || {};
    return {
      cc: c.cc,
      qid: c.q,
      lat: c.lat === undefined ? null : Math.round(c.lat * 100) / 100,
      lon: c.lon === undefined ? null : Math.round(c.lon * 100) / 100,
      stats: {
        lifeExp: wb.lifeExp || null,
        marriageM: wb.marriageM || null,
        marriageF: wb.marriageF || null,
        gdpPc: wb.gdpPc || null,
        medianAge: median[c.iso3] || null,
        jobsAgr: wb.jobsAgr || null,
        jobsInd: wb.jobsInd || null,
        jobsSrv: wb.jobsSrv || null,
        unemployment: wb.unemployment || null
      },
      religion: religion[c.iso3] || null,
      capLat: c.capLat === undefined ? null : Math.round(c.capLat * 100) / 100,
      capLon: c.capLon === undefined ? null : Math.round(c.capLon * 100) / 100,
      founded: founded(c.inceptions),
      spoken: Object.values(c.spoken || {}).slice(0, 8).map(pick),
      wars: (c.wars || []).map(w => ({ n: pick(w.n), s: w.s, e: w.e })),
      name: pick(c.name),
      capital: pick(c.capital),
      population: pop ? pop.n : 0,
      popYear: pop && pop.d !== '0000' ? pop.d.slice(0, 4) : '',
      area: c.area || 0,
      continents: Object.values(c.continents).map(pick),
      languages: Object.values(c.languages).slice(0, 4).map(pick),
      currencies: [...c.currencies].slice(0, 2),
      landlocked: landlocked.has(c.q),
      wiki: pick(c.wiki)
    };
  });

  // A fixed shuffle so neighbouring days jump across the world (seeded, stable between builds)
  list.sort((a, b) => a.cc.localeCompare(b.cc));
  let seed = 1447;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }

  const out = `// Generated by tools/build-countries.js from Wikidata (CC0). Do not edit by hand.
// One country per day: DAILY_COUNTRIES is rotated by dailyItem in app.js.
const DAILY_COUNTRIES = ${JSON.stringify(list)};
`;
  fs.writeFileSync(path.join(__dirname, '..', 'countries.js'), out);
  const missing = list.filter(c => !c.population || !c.area || !c.capital.tr).map(c => c.cc);
  console.log(`${list.length} countries written; missing a number or capital: ${missing.join(' ') || 'none'}`);
})().catch(e => { console.error(e); process.exit(1); });
