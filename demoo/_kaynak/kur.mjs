// Builds the 14 pages of the sample: node demoo/_kaynak/kur.mjs
// Texts: ../dil.js, markup: sayfalar.mjs, frame and menu: here. The index.html files are never edited by hand.
import fs from "node:fs";
import path from "node:path";
import metin from "../dil.js";
import pages, { SCRIPT } from "./sayfalar.mjs";
const OUT = path.dirname(import.meta.dirname);
const used = new Set();
const T = k => { if (!metin[k]) throw new Error("no text: " + k); used.add(k); return metin[k][0]; };
const esc = s => s.replace(/"/g, "&quot;");
const fico = fs.readFileSync(OUT + "/../products/fico/index.html", "utf8");
const icons = ["instagram", "linkedin", "x-twitter", "youtube"].map(n => fico.match(new RegExp(`<symbol id="i-${n}"[\\s\\S]*?</symbol>`))[0]).join("\n        ");
const SOCIAL = [["instagram", "Instagram", "https://www.instagram.com/firnas_technologies/"], ["linkedin", "LinkedIn", "https://www.linkedin.com/company/firnas-technologies/"], ["x-twitter", "X", "https://x.com/FirnasTech"], ["youtube", "YouTube", "https://www.youtube.com/@FirnasTechnologies"]];
const social = cls => `<ul class="${cls}">${SOCIAL.map(([i, n, u]) => `
                    <li><a href="${u}" target="_blank" rel="noopener"><svg aria-hidden="true"><use href="#i-${i}"/></svg>${n}</a></li>`).join("")}
                </ul>`;
// [address, text key or "=Name", small text, picture]
const GROUPS = [
    ["nav_urun", [["urunler", "nav_tum", "m_tum", "zirve"], ["fico", "=FiCo", "m_fico", "k-fico"], ["uska", "=ÜSKA", "uska_ad", "k-uska"], ["muhafiz", "=MUHAFIZ", "muh_ad", "muhafiz"]]],
    ["nav_alan", [["otonom-sistemler", "alan1_h3", "m_oto", "k-otonom"], ["goruntu-isleme", "alan2_h3", "m_gor", "k-goruntu"], ["egitim-teknolojileri", "alan3_h3", "m_egi", "k-egitim"]]],
    ["nav_kur", [["hakkimizda", "nav_hak", "m_hak", "firnas"], ["ekip", "nav_ekip", "m_ekip", "masa"], ["basarilar", "nav_bas", "m_bas", "odul"], ["paydaslar", "nav_pay", "m_pay", "sira"]]]
];
const SINGLE = [["on-siparis", "nav_on"], ["iletisim", "nav_ilet"]];
const word = k => k[0] === "=" ? k.slice(1) : `<span t="${k}"></span>`;
const here = (p, id) => p === id ? ' aria-current="page"' : "";
const page = ({ id, url, title, desc, body }) => `<!DOCTYPE html>
<html lang="tr" class="bekle">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title data-key="${title}">${T(title)}</title>
    <meta name="description" content="${esc(T(desc))}">
    <meta name="robots" content="noindex, nofollow">
    <meta name="theme-color" content="#07151c">
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <link rel="apple-touch-icon" href="/apple-touch-icon-180.png">
    <link rel="canonical" href="https://firnastechnologies.com${url}">
    <meta property="og:type" content="website">
    <meta property="og:url" content="https://firnastechnologies.com${url}">
    <meta property="og:title" content="${esc(T(title))}">
    <meta property="og:description" content="${esc(T(desc))}">
    <meta property="og:image" content="https://firnastechnologies.com/demoo/gorsel/paylas.jpg">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Kufam:wght@400..800&family=Readex+Pro:wght@300..600&display=swap">
    <link rel="stylesheet" href="/demoo/stil.css">
    <noscript><style>.bekle body { visibility: visible } .tuval > .yedek { display: block }</style></noscript>
    <script>document.documentElement.classList.add("js")</script>
    <script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js"}}</script>
    <script type="module" src="/demoo/ortak.js"></script>
</head>
<body>
    <!-- Icons: Font Awesome Free 6.5.1 by @fontawesome - https://fontawesome.com (Icons: CC BY 4.0) -->
    <svg xmlns="http://www.w3.org/2000/svg" hidden>
        ${icons}
    </svg>
    <a class="atla" href="#icerik" t="atla"></a>
    <header class="ust">
        <div class="sar">
            <a class="logo" href="/demoo/" a="aria-label:logo"><img src="/brand/09-yatay-koyu-zemin-seffaf.svg" width="911" height="260" alt=""></a>
            <button class="menu-ac" type="button" aria-expanded="false" aria-controls="menu"><i aria-hidden="true"></i><span t="menu"></span></button>
            <div class="menu" id="menu">
                <nav a="aria-label:menu_ad">
                    <ul>${GROUPS.map(([name, list], n) => `
                        <li>
                            <button type="button" aria-expanded="false" aria-controls="panel-${n}"${list.some(l => l[0] === id) ? ' class="burada"' : ""}><span t="${name}"></span><svg viewBox="0 0 11 7" aria-hidden="true"><path d="M1 1l4.5 4.5L10 1"/></svg></button>
                            <div class="panel" id="panel-${n}">
                                <ul${list.length === 3 ? ' class="uc"' : ""}>${list.map(([p, k, s, g]) => `
                                    <li><a href="/demoo/${p}/"${here(p, id)}><span class="resim"><img src="/demoo/gorsel/${g}.webp" alt="" loading="lazy"></span>${word(k)}<small t="${s}"></small></a></li>`).join("")}
                                </ul>
                            </div>
                        </li>`).join("")}${SINGLE.map(([p, k]) => `
                        <li><a href="/demoo/${p}/"${here(p, id)} t="${k}"></a></li>`).join("")}
                    </ul>
                </nav>
                <div class="diller" role="group" a="aria-label:dil">
                    <button type="button" data-lang="tr" lang="tr" aria-label="Türkçe" aria-pressed="true">TR</button>
                    <button type="button" data-lang="en" lang="en" aria-label="English" aria-pressed="false">EN</button>
                    <button type="button" data-lang="ar" lang="ar" aria-label="العربية" aria-pressed="false">AR</button>
                </div>
            </div>
        </div>
    </header>

    <main id="icerik" tabindex="-1">
${body.trim().replace(/^/gm, "        ")}
    </main>

    <footer class="alt">
        <div class="sar">
            <div class="alt-marka">
                <img src="/brand/09-yatay-koyu-zemin-seffaf.svg" width="911" height="260" alt="Firnas Technologies" loading="lazy">
                <p t="alt_p"></p>
            </div>${GROUPS.map(([name, list]) => `
            <nav a="aria-label:${name}">
                <h2 t="${name}"></h2>
                <ul>${list.map(([p, k]) => `
                    <li><a href="/demoo/${p}/">${word(k)}</a></li>`).join("")}
                </ul>
            </nav>`).join("")}
            <div>
                <h2 t="nav_ilet"></h2>
                <ul>
                    <li><a href="/demoo/iletisim/" t="son_form"></a></li>
                    <li><a href="/demoo/on-siparis/" t="nav_on"></a></li>
                    <li><a href="mailto:firnastechno@gmail.com">firnastechno@<wbr>gmail.com</a></li>
                </ul>
                ${social("sosyal")}
            </div>
            <div class="alt-son">
                <p><span t="haklar"></span> <a href="/gizlilik/" t="gizlilik"></a></p>
                <p t="ornek"></p>
            </div>
        </div>
    </footer>
</body>
</html>
`;
// t="key": text in the element. a="attr:key;attr:key": texts in attributes
const fill = h => h
    .replace(/(<\w+[^>]*?) t="(\w+)"([^>]*)>(?=<\/)/g, (_, a, k, b) => `${a} data-t="${k}"${b}>${T(k)}`)
    .replace(/ a="([^"]+)"/g, (_, list) => " " + list.split(";").map(x => { const [n, k] = x.split(":"); return `${n}="${esc(T(k))}"`; }).join(" ") + ` data-t-attr="${list}"`);
for (const p of pages({ social })) {
    const html = fill(page(p)), left = html.match(/<[^>]* t="\w+"[^>]*>/);
    if (left) throw new Error(p.id + " not filled: " + left[0]);
    const f = OUT + p.url.replace("/demoo", "") + "index.html";
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html);
    used.add(p.title);
}
for (const k of SCRIPT) { T(k); } // texts only the scripts use
console.log("texts:", used.size, " unused:", Object.keys(metin).filter(k => !used.has(k)).join(" ") || "-");
