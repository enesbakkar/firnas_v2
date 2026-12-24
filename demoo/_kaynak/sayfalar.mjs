export const SCRIPT = ["kapat", "hata_bos", "hata_posta", "hata_adet", "hata_onay", "c_top", "c_kutu", "c_dron", "hiz_birim", "k_durdur", "k_d1", "k_d2", "k_d3", "k_d4", "k_d5", "y_avrupa", "y_asya", "y_bogaz"];
export const ORTAK = [
    ["https://iincubation.com/", "International Incubation Center", "o_kulucka", "iic-logo-new-2.webp", 360, 194],
    ["https://t3gm.t3vakfi.org/", "T3 Girişim Merkezi", "o_girisim", "t3_gm_logo.webp", 360, 154],
    ["https://iyiliginmucitleri.com/", "İyiliğin Mucitleri", "o_sosyal", "iyiligin_mucitleri_logo.webp", 160, 160],
    ["https://atolyeuskudar.com/", "Atölye Üsküdar", "o_girisim", "atolye_uskudar_logo.webp", 300, 152],
    ["https://avcim.avcilar.bel.tr/", "AVÇİM", "o_inovasyon", "avcim_logo.png", 130, 61],
    ["https://www.teknofest.org/", "TEKNOFEST", "o_tekno"],
    ["https://www.deneyap.org/", "Deneyap Teknoloji Atölyeleri", "o_egitim"],
    ["https://turkiyegirisimcibulusmasi.com.tr/", "Türkiye Girişimci Buluşması", "o_odul"]
];
const ortaklar = `<ul class="ortaklar">${ORTAK.map(([u, n, r, f, w, h]) => `
    <li><a href="${u}" target="_blank" rel="noopener">${f ? `<img src="/asset/${f}" width="${w}" height="${h}" alt="${n}" loading="lazy">` : `<strong>${n}</strong>`}<span t="${r}"></span></a></li>`).join("")}
</ul>`;
const katman = `<div class="katman"><img class="gok" src="/demoo/gorsel/uska-gok.webp" width="2400" height="1200" alt=""><img class="ucak" src="/demoo/gorsel/uska.webp" width="1600" height="824" a="alt:uska_alt"><img class="bulut" src="/demoo/gorsel/bulut.webp" width="1200" height="420" alt=""></div>`;
const kapanis = (img, h, buttons) => `
<section class="kapanis">
    <div class="fon"><picture><img src="/demoo/gorsel/${img}.webp" width="${IMG[img][0]}" height="${IMG[img][1]}" alt="" loading="lazy" style="object-position: ${YER[img] ?? "50% 50%"}"></picture></div>
    <div class="sar">
        <h2 t="${h}"></h2>
        <p class="eylem">${buttons}</p>
    </div>
</section>`;
const yazin = `<a class="dugme" href="/demoo/iletisim/" t="son_form"></a><a class="bag" href="mailto:firnastechno@gmail.com">firnastechno@gmail.com</a>`;

const IMG = { "k-fico": [1600, 900], "k-uska": [1600, 900], "k-otonom": [1600, 900], "k-goruntu": [1600, 900], "k-egitim": [1600, 900], zirve: [2000, 1000], sira: [2000, 1000], muhafiz: [1024, 1024], firnas: [1024, 1024], masa: [1080, 1080], odul: [1080, 1080] };
const YER = { "k-fico": "82% 50%", "k-goruntu": "64% 50%", "k-egitim": "58% 50%" }; // the subject, for narrow screens
const img = (g, more = "") => `<img src="/demoo/gorsel/${g}.webp" width="${IMG[g][0]}" height="${IMG[g][1]}" alt="" loading="lazy"${more}>`;
const ad = k => k[0] === "=" ? k.slice(1) : `<span t="${k}"></span>`;
const olgu = list => `<div class="olgu"><div class="sar"><dl>${list.map(([dt, dd]) => `
        <div><dt t="${dt}"></dt><dd${dd.startsWith("data-") ? ` ${dd}` : ` t="${dd}"`}></dd></div>`).join("")}
    </dl></div></div>`;
// slanted panels, each a link to a page
const panolar = (list, h = "h3") => `<ul class="pano n${list.length}">${list.map(([u, k, s, g, pos]) => `
    <li><a href="/demoo/${u}/">${img(g, pos ? ` style="object-position: ${pos}"` : "")}<span class="yazi"><${h}>${ad(k)}</${h}><span t="${s}"></span></span></a></li>`).join("")}
</ul>`;
const satirlar = list => `<ul class="satirlar">${list.map(([h, t]) => `
    <li><h3 t="${h}"></h3><p t="${t}"></p></li>`).join("")}
</ul>`;
// three steps, each with its picture (gorsel/adim-<key><n>.webp)
const adimlar = (key, more = {}) => `<ul class="adimlar">${[1, 2, 3].map(n => `
    <li class="iki"><div><h3 t="${key}${n}_h3"></h3><p t="${key}${n}_p"></p></div><div class="kesik enli"><img src="/demoo/gorsel/adim-${key}${n}.webp" width="1600" height="900" alt="" loading="lazy">${more[n] ?? ""}</div></li>`).join("")}
</ul>`;
const kutu = (key, l, t, w, h) => `<i class="bulunan" aria-hidden="true" style="left: ${l}%; top: ${t}%; width: ${w}%; height: ${h}%"><b t="${key}"></b></i>`; // measured in the picture
const FICO = ["fico", "=FiCo", "m_fico", "k-fico", "72% 50%"], USKA = ["uska", "=ÜSKA", "uska_ad", "k-uska", "70% 50%"], MUH = ["muhafiz", "=MUHAFIZ", "muh_ad", "muhafiz"];
const OTO = ["otonom-sistemler", "alan1_h3", "m_oto", "k-otonom", "70% 50%"], GOR = ["goruntu-isleme", "alan2_h3", "m_gor", "k-goruntu", "70% 50%"], EGI = ["egitim-teknolojileri", "alan3_h3", "m_egi", "k-egitim", "70% 50%"];
const alan = (id, key, field) => `<p class="alan a-${id}"><label for="${id}" t="${key}"></label>${field}<span class="hata" id="${id}-hata" role="alert" hidden></span></p>`;
const girdi = (id, type, auto, more = "") => `<input id="${id}" name="${id}" type="${type}" autocomplete="${auto}" aria-describedby="${id}-hata"${more}>`;
const onay = `<p class="alan onay"><input id="onay" name="onay" type="checkbox" required aria-describedby="onay-hata"><label for="onay" t="onay"></label><span class="hata" id="onay-hata" role="alert" hidden></span></p>`;
const sahne = (name, still) => `<div class="fon"><div class="tuval" data-sahne="${name}"><img class="yedek" src="/demoo/gorsel/${still}.webp" alt=""></div></div>`;
const sonraki = (img, name, type, url, link) => `
<section class="kapanis">
    <div class="fon"><picture><img src="/demoo/gorsel/${img}.webp" width="${IMG[img][0]}" height="${IMG[img][1]}" alt="" loading="lazy" style="object-position: ${YER[img] ?? "50% 50%"}"></picture></div>
    <div class="sar">
        <h2>${ad(name)}</h2>
        <p class="tur" t="${type}"></p>
        <p class="eylem"><a class="dugme" href="/demoo/${url}/" t="${link}"></a></p>
    </div>
</section>`;

export default ({ social }) => [
{ id: "ana", url: "/demoo/", title: "ana_baslik", desc: "ana_p", body: `
<section class="film">
    <div class="perde">
        <article class="kare" id="firnas">
            <div class="fon">
                <picture><source media="(max-aspect-ratio: 4/5)" srcset="/demoo/gorsel/ufuk-dik.webp" width="1080" height="1920"><img src="/demoo/gorsel/ufuk.webp" width="2560" height="1280" alt="" fetchpriority="high"></picture>
                <div class="tuval" data-sahne="planor"><img class="yedek" src="/demoo/gorsel/planor.webp" alt=""></div>
            </div>
            <div class="orta"><div class="sar"><div class="ic">
                <h1 t="ana_h1"></h1>
                <p class="giris" t="ana_p"></p>
                <p class="eylem"><a class="dugme" href="/demoo/urunler/" t="ana_urun"></a><a class="bag" href="/demoo/hakkimizda/" t="ana_tani"></a></p>
                <a class="kaydir" href="#fico" t="kaydir"></a>
            </div></div></div>
        </article>
        <article class="kare" id="fico">
            <div class="fon"><div class="tuval" data-sahne="ucus"><img class="yedek" src="/demoo/gorsel/k-fico.webp" alt="" loading="lazy"></div></div>
            <div class="orta"><div class="sar"><div class="ic">
                <h2 class="ad">FiCo</h2>
                <p class="tur" t="m_fico"></p>
                <p t="fico_kisa"></p>
                <p class="eylem"><a class="dugme" href="/demoo/fico/" t="fico_bag"></a><a class="bag" href="/demoo/on-siparis/" t="on_siparis"></a></p>
            </div></div></div>
        </article>
        <article class="kare" id="uska">
            <div class="fon" data-sahne="katman">${katman}</div>
            <div class="orta"><div class="sar"><div class="ic">
                <h2 class="ad">ÜSKA</h2>
                <p class="tur" t="uska_ad"></p>
                <p t="uska_kisa"></p>
                <p class="eylem"><a class="dugme" href="/demoo/uska/" t="uska_bag"></a></p>
            </div></div></div>
        </article>
        <article class="kare" id="muhafiz">
            <div class="fon sag"><img src="/demoo/gorsel/muhafiz.webp" width="1024" height="1024" a="alt:muh_alt"></div>
            <div class="orta"><div class="sar"><div class="ic">
                <h2 class="ad">MUHAFIZ</h2>
                <p class="tur" t="muh_ad"></p>
                <p t="muh_p"></p>
                <p class="eylem"><a class="dugme" href="/demoo/muhafiz/" t="muh_bag"></a></p>
            </div></div></div>
        </article>
        <nav class="sira" a="aria-label:sahneler"><div class="sar"><ul>
            <li><a href="#firnas" aria-current="true">Firnas</a></li>
            <li><a href="#fico">FiCo</a></li>
            <li><a href="#uska">ÜSKA</a></li>
            <li><a href="#muhafiz">MUHAFIZ</a></li>
        </ul></div></nav>
    </div>
</section>

<section class="bolum" id="biz">
    <div class="sar iki">
        <div>
            <h2 t="biz_h2"></h2>
            <p class="giris" t="biz_p"></p>
            <p class="eylem"><a class="bag" href="/demoo/ekip/" t="nav_ekip"></a></p>
        </div>
        <div class="kesik"><img src="/demoo/gorsel/masa.webp" width="1080" height="1080" a="alt:e_masa" loading="lazy" style="object-position: 50% 34%"></div>
    </div>
</section>

<section class="bolum yuzey" id="alanlar">
    <div class="sar">
        <h2 t="alan_h2"></h2>
        <div class="secici">
            <ul>${[["otonom-sistemler", 1, "k-otonom"], ["goruntu-isleme", 2, "k-goruntu"], ["egitim-teknolojileri", 3, "k-egitim"]].map(([p, n, g]) => `
                <li${n === 1 ? ' class="bu"' : ""}><a href="/demoo/${p}/"><img src="/demoo/gorsel/${g}.webp" alt="" loading="lazy"><h3 t="alan${n}_h3"></h3><p t="alan${n}_p"></p></a></li>`).join("")}
            </ul>
            <div class="vitrin" aria-hidden="true"><img class="bu" src="/demoo/gorsel/k-otonom.webp" alt="" loading="lazy"><img src="/demoo/gorsel/k-goruntu.webp" alt="" loading="lazy"><img src="/demoo/gorsel/k-egitim.webp" alt="" loading="lazy"></div>
        </div>
    </div>
</section>

<section class="bolum" id="odul">
    <div class="sar iki ters">
        <div class="kesik"><img src="/demoo/gorsel/odul.webp" width="1080" height="1080" a="alt:odul_alt" loading="lazy" style="object-position: 50% 82%"></div>
        <div>
            <h2 t="odul_h2"></h2>
            <p class="eylem"><a class="bag" href="/demoo/basarilar/" t="odul_bag"></a></p>
        </div>
    </div>
</section>

<section class="bolum yuzey" id="ortaklar">
    <div class="sar">
        <h2 t="ortak_h2"></h2>
        ${ortaklar}
    </div>
</section>
${kapanis("zirve", "son_h2", yazin)}` },
{ id: "urunler", url: "/demoo/urunler/", title: "t_urun", desc: "urun_p", body: `
<section class="vitrinler">
    <div class="sar bas"><h1 t="urun_h1"></h1><p class="giris" t="urun_p"></p></div>
    ${panolar([FICO, USKA, MUH], "h2")}
</section>
<section class="bolum" id="yan-yana">
    <div class="sar">
        <h2 t="kar_h2"></h2>
        <table class="kiyas">
            <thead><tr><th scope="col" t="kar_urun"></th><th scope="col">FiCo</th><th scope="col">ÜSKA</th><th scope="col">MUHAFIZ</th></tr></thead>
            <tbody>
                <tr><th scope="row" t="kar_ne"></th><td data-ad="FiCo"><span t="m_fico"></span></td><td data-ad="ÜSKA"><span t="kar_uska_ne"></span></td><td data-ad="MUHAFIZ"><span t="kar_muh_ne"></span></td></tr>
                <tr><th scope="row" t="kar_yer"></th><td data-ad="FiCo"><span t="kar_fico_yer"></span></td><td data-ad="ÜSKA"><span t="kar_uska_yer"></span></td><td data-ad="MUHAFIZ"><span t="kar_muh_yer"></span></td></tr>
                <tr><th scope="row" t="kar_oz"></th>${[["FiCo", ["p1_h3", "p2_h3", "p3_h3"]], ["ÜSKA", ["uska_1", "uska_2", "uska_3"]], ["MUHAFIZ", ["muh_1", "muh_2", "muh_3"]]].map(([n, l]) => `<td data-ad="${n}"><ul class="liste">${l.map(k => `<li t="${k}"></li>`).join("")}</ul></td>`).join("")}</tr>
            </tbody>
        </table>
    </div>
</section>
${kapanis("zirve", "son_h2", yazin)}` },
{ id: "fico", url: "/demoo/fico/", title: "f_baslik", desc: "f_p", body: `
<section class="hikaye">
    ${sahne("fico", "fico")}
    <div class="adim">
        <div class="orta"><div class="sar"><div class="ic">
            <h1 class="ad">FiCo</h1>
            <p class="tur" t="m_fico"></p>
            <p t="f_p"></p>
            <p class="eylem"><a class="dugme" href="/demoo/on-siparis/" t="on_siparis"></a><a class="bag" href="/demoo/egitim-teknolojileri/" t="f_kodu"></a></p>
        </div></div></div>
        ${olgu([["f_o1", "f_d1"], ["f_o2", "f_d2"], ["alan2_h3", "f_d3"]])}
    </div>${["sensor", "frame", "ai", "fc"].map((part, i) => `
    <div class="adim" data-part="${part}"${i ? "" : ' id="parcalar"'}>
        <div class="orta"><div class="sar"><div class="ic">
            <h2 t="p${i + 1}_h3"></h2>
            <p t="p${i + 1}_p"></p>
        </div></div></div>
    </div>`).join("")}
</section>
<section class="bolum" id="kod">
    <div class="sar iki">
        <div>
            <h2 t="k_h2"></h2>
            <p class="giris" t="k_p"></p>
            <p class="eylem"><a class="bag" href="/demoo/egitim-teknolojileri/" t="kod_bag"></a></p>
        </div>
        <a class="kesik" href="/demoo/egitim-teknolojileri/" tabindex="-1" aria-hidden="true">${img("k-egitim", ' style="object-position: 62% 50%"')}</a>
    </div>
</section>
<section class="bolum yuzey" id="okullar">
    <div class="sar">
        <h2 t="s_h2"></h2>
        ${satirlar([["s1_h3", "s1_p"], ["s2_h3", "s2_p"], ["s3_h3", "s3_p"]])}
    </div>
</section>
${kapanis("k-fico", "os_h2", `<a class="dugme" href="/demoo/on-siparis/" t="on_siparis"></a>`)}` },
{ id: "uska", url: "/demoo/uska/", title: "t_uska", desc: "uska_kisa", body: `
<section class="acilis">
    <div class="fon" data-sahne="katman">${katman}</div>
    <div class="orta"><div class="sar"><div class="ic">
        <h1 class="ad">ÜSKA</h1>
        <p class="tur" t="uska_ad"></p>
        <p t="uska_kisa"></p>
    </div></div></div>
    ${olgu([["uska_o1", "uska_1"], ["uska_o2", "uska_2"], ["uska_o3", "uska_3"]])}
</section>
<section class="bolum" id="alanlar">
    <div class="sar"><h2 t="ilgili_alan"></h2></div>
    ${panolar([OTO, GOR])}
</section>
${sonraki("muhafiz", "=MUHAFIZ", "muh_ad", "muhafiz", "muh_bag")}` },
{ id: "muhafiz", url: "/demoo/muhafiz/", title: "t_muh", desc: "muh_uzun", body: `
<section class="acilis">
    <div class="fon sag"><img src="/demoo/gorsel/muhafiz.webp" width="1024" height="1024" a="alt:muh_alt" fetchpriority="high"></div>
    <div class="orta"><div class="sar"><div class="ic">
        <h1 class="ad">MUHAFIZ</h1>
        <p class="tur" t="muh_ad"></p>
        <p t="muh_uzun"></p>
        <p class="eylem"><a class="dugme" href="#yetenekler" t="muh_gor"></a></p>
    </div></div></div>
</section>
<section class="hikaye" id="yetenekler">
    ${sahne("kubbe", "kubbe")}${[1, 2, 3].map(n => `
    <div class="adim">
        <div class="orta"><div class="sar"><div class="ic">
            <h2 t="muh_${n}"></h2>
            <p t="mh${n}_p"></p>
        </div></div></div>
    </div>`).join("")}
</section>
<section class="bolum" id="alanlar">
    <div class="sar"><h2 t="ilgili_alan"></h2></div>
    ${panolar([OTO, GOR])}
</section>
${sonraki("k-fico", "=FiCo", "m_fico", "fico", "fico_bag")}` },
{ id: "otonom-sistemler", url: "/demoo/otonom-sistemler/", title: "t_oto", desc: "alan1_p", body: `
<section class="acilis canli">
    ${sahne("arazi", "k-otonom")}
    <div class="orta"><div class="sar"><div class="ic dar">
        <h1 t="alan1_h3"></h1>
        <p class="giris" t="alan1_p"></p>
        <p class="ipucu" t="oto_ip"></p>
        <p class="eylem"><button class="cip" type="button" data-hedef t="oto_hedef"></button><button class="cip" type="button" data-engel t="oto_engel"></button></p>
    </div></div></div>
    ${olgu([["oto_yol", 'data-o="yol"'], ["oto_nokta", 'data-o="nokta"'], ["oto_sure", 'data-o="sure"']])}
</section>
<section class="bolum">
    <div class="sar">
        <h2 t="oto_h2"></h2>
        ${adimlar("oto")}
    </div>
</section>
<section class="bolum yuzey">
    <div class="sar"><h2 t="ilgili_urun"></h2></div>
    ${panolar([USKA, FICO])}
</section>
${sonraki("k-goruntu", "alan2_h3", "m_gor", "goruntu-isleme", "gor_git")}` },
{ id: "goruntu-isleme", url: "/demoo/goruntu-isleme/", title: "t_gor", desc: "alan2_p", body: `
<section class="acilis canli">
    ${sahne("goruntu", "k-goruntu")}
    <div class="orta"><div class="sar"><div class="ic dar">
        <h1 t="alan2_h3"></h1>
        <p class="giris" t="alan2_p"></p>
        <p class="ipucu" t="gor_ip"></p>
        <p class="eylem"><button class="cip" type="button" data-cisim t="yeni_cisim"></button><input class="bolme" type="range" min="0" max="100" value="60" data-bol a="aria-label:gor_bol"></p>
    </div></div></div>
    ${olgu([["gor_sayi", 'data-o="sayi"'], ["gor_ad", 'data-o="ad"'], ["gor_hiz", 'data-o="hiz"']])}
</section>
<section class="bolum">
    <div class="sar">
        <h2 t="gor_h2"></h2>
        ${adimlar("gor", { 2: kutu("c_top", 18.1, 40.6, 15.5, 26.6) + kutu("c_kutu", 38.3, 32.6, 18.9, 31.8) + kutu("c_dron", 59.4, 34.5, 30.3, 14.6) })}
    </div>
</section>
<section class="bolum yuzey">
    <div class="sar"><h2 t="ilgili_urun"></h2></div>
    ${panolar([FICO, USKA, MUH])}
</section>
${sonraki("k-egitim", "alan3_h3", "m_egi", "egitim-teknolojileri", "egi_git")}` },
{ id: "egitim-teknolojileri", url: "/demoo/egitim-teknolojileri/", title: "t_egi", desc: "alan3_p", body: `
<section class="acilis canli">
    ${sahne("gorev", "k-egitim")}
    <div class="orta"><div class="sar"><div class="ic dar">
        <h1 t="alan3_h3"></h1>
        <p class="giris" t="alan3_p"></p>
        <div class="secim" role="tablist" a="aria-label:k_h2">
            <button class="cip" type="button" role="tab" id="s-blok" aria-controls="d-blok" aria-selected="true" t="k_blok"></button>
            <button class="cip" type="button" role="tab" id="s-python" aria-controls="d-python" aria-selected="false" tabindex="-1">Python</button>
        </div>
        <div class="editor">
            <ol class="gorev" id="d-blok" role="tabpanel" aria-labelledby="s-blok">
                <li t="k1"></li><li t="k2"></li><li t="k3"></li><li t="k4"></li>
            </ol>
            <pre class="python" id="d-python" role="tabpanel" aria-labelledby="s-python" dir="ltr" hidden><code><span><i>import</i> fico_drone<br>drone = fico_drone.connect()</span><span>drone.takeoff(altitude=<b>1.2</b>)</span><span>drone.detect_object(<b>'ball'</b>, color=<b>'red'</b>)</span><span>drone.follow_target()</span></code></pre>
        </div>
        <p class="eylem"><button class="dugme" type="button" id="calistir" t="k_calistir"></button><span class="durum" id="durum" role="status" t="k_d0"></span></p>
    </div></div></div>
</section>
<section class="bolum">
    <div class="sar">
        <h2 t="egi_h2"></h2>
        ${adimlar("egi")}
    </div>
</section>
${sonraki("k-fico", "=FiCo", "m_fico", "fico", "fico_bag")}` },
{ id: "hakkimizda", url: "/demoo/hakkimizda/", title: "h_baslik", desc: "h_p", body: `
<section class="acilis">
    <div class="fon sag"><img src="/demoo/gorsel/firnas.webp" width="1024" height="1024" a="alt:firnas_alt" fetchpriority="high"></div>
    <div class="orta"><div class="sar"><div class="ic">
        <h1 t="h_h1"></h1>
        <p class="giris" t="h_p"></p>
    </div></div></div>
</section>
<section class="hikaye" id="isim">
    ${sahne("yildiz", "yildiz")}
    <div class="adim"><div class="orta"><div class="sar"><div class="ic">
        <h2 t="hk_h2"></h2>
        <p t="hk_p1"></p>
    </div></div></div></div>
    <div class="adim"><div class="orta"><div class="sar"><div class="ic">
        <h2 t="yl_h2"></h2>
        <p t="isim_yildiz"></p>
    </div></div></div></div>
</section>
<section class="bolum yuzey" id="hedef">
    <div class="sar iki basta">
        <h2 t="hd_h2"></h2>
        <div class="soz">
            <p t="hd_p1"></p>
            <p t="hk_p2"></p>
            <p t="hd_p2"></p>
        </div>
    </div>
</section>
<section class="bolum">
    <div class="sar"><h2 t="kur_h2"></h2></div>
    ${panolar([["ekip", "nav_ekip", "m_ekip", "masa", "50% 30%"], ["basarilar", "nav_bas", "m_bas", "odul", "50% 82%"], ["paydaslar", "nav_pay", "m_pay", "sira"]])}
</section>` },
{ id: "ekip", url: "/demoo/ekip/", title: "t_ekip", desc: "ekip_p", body: `
<section class="acilis">
    <div class="fon sag"><img src="/demoo/gorsel/masa.webp" width="1080" height="1080" a="alt:e_masa" fetchpriority="high" style="object-position: 50% 30%"></div>
    <div class="orta"><div class="sar"><div class="ic">
        <h1 t="nav_ekip"></h1>
        <p class="giris" t="ekip_p"></p>
    </div></div></div>
</section>
<section class="bolum" id="kisiler">
    <div class="sar">
        <ul class="ekip">
            <li><img src="/demoo/gorsel/enes.webp" width="539" height="539" alt="" loading="lazy"><h2 t="e1"></h2><p t="e1_r"></p><a class="bag" href="https://www.linkedin.com/in/ens-bkkr/" target="_blank" rel="noopener">LinkedIn</a></li>
            <li><img src="/demoo/gorsel/mahmud.webp" width="296" height="296" alt="" loading="lazy"><h2 t="e2"></h2><p t="e2_r"></p><a class="bag" href="https://www.linkedin.com/in/mahmut-bayerli/" target="_blank" rel="noopener">LinkedIn</a></li>
            <li><img src="/asset/serkan_yildirim.webp" width="400" height="400" alt="" loading="lazy"><h2 t="e3"></h2><p t="e3_r"></p><p class="kucuk" t="e3_o"></p></li>
            <li><span class="amblem"><img src="/brand/04-amblem-negatif-seffaf.svg" width="358" height="250" alt="" loading="lazy"></span><h2 t="e4"></h2><p t="e4_r"></p></li>
        </ul>
    </div>
</section>
${kapanis("sira", "son_h2", yazin)}` },
{ id: "basarilar", url: "/demoo/basarilar/", title: "t_bas", desc: "b0_p", body: `
<section class="acilis">
    <div class="fon sag"><img src="/demoo/gorsel/odul.webp" width="1080" height="1080" a="alt:odul_alt" fetchpriority="high" style="object-position: 50% 78%"></div>
    <div class="orta"><div class="sar"><div class="ic">
        <h1 t="nav_bas"></h1>
        <p class="tur" t="b0_h3"></p>
        <p t="b0_p"></p>
    </div></div></div>
</section>
<section class="bolum">
    <div class="sar">
        <h2 t="bas_h2"></h2>
        ${satirlar([["bas1_h3", "bas1_p"], ["bas2_h3", "bas2_p"], ["bas3_h3", "bas3_p"]])}
    </div>
</section>
${sonraki("k-fico", "=FiCo", "m_fico", "fico", "fico_bag")}` },
{ id: "paydaslar", url: "/demoo/paydaslar/", title: "t_pay", desc: "pay_p", body: `
<section class="acilis kisa">
    <div class="fon"><picture><img src="/demoo/gorsel/sira.webp" width="2000" height="1000" alt="" fetchpriority="high"></picture></div>
    <div class="orta"><div class="sar"><div class="ic">
        <h1 t="ortak_h2"></h1>
        <p class="giris" t="pay_p"></p>
    </div></div></div>
</section>
<section class="bolum"><div class="sar">${ortaklar}</div></section>
${kapanis("zirve", "son_h2", yazin)}` },
{ id: "iletisim", url: "/demoo/iletisim/", title: "i_baslik", desc: "i_p", body: `
<section class="acilis basvuru">
    <div class="fon"><picture><img src="/demoo/gorsel/zirve.webp" width="2000" height="1000" alt="" fetchpriority="high"></picture></div>
    <div class="sar iki basta">
        <div>
            <h1 t="i_h1"></h1>
            <p class="giris" t="i_p"></p>
            <p class="eylem"><a class="bag posta" href="mailto:firnastechno@gmail.com">firnastechno@gmail.com</a></p>
            ${social("sosyal")}
        </div>
        <form class="form" novalidate>
            ${alan("ad", "l_adi", girdi("ad", "text", "name", " required"))}
            ${alan("kurum", "l_kurum", girdi("kurum", "text", "organization"))}
            ${alan("posta", "l_posta", girdi("posta", "email", "email", ' dir="ltr" required'))}
            ${alan("konu", "l_konu", `<select id="konu" name="konu" aria-describedby="konu-hata">${[1, 2, 3, 4].map(n => `<option value="${n}" t="konu_${n}"></option>`).join("")}</select>`)}
            ${alan("mesaj", "l_mesaj", `<textarea id="mesaj" name="mesaj" rows="5" required aria-describedby="mesaj-hata"></textarea>`)}
            ${onay}
            <button class="dugme" type="submit" t="i_gonder"></button>
            <p class="sonuc" tabindex="-1" hidden t="sonuc_ilet"></p>
        </form>
    </div>
</section>
<section class="bolum" id="konum">
    <div class="sar">
        <h2 t="y_h2"></h2>
        <p class="giris" t="y_p"></p>
        <div class="harita" data-sahne="harita"><canvas aria-hidden="true"></canvas></div>
        <ul class="yerler">
            <li><h3 t="y_ofis"></h3><p dir="ltr">41.0343° N, 28.7909° E</p><a class="bag" href="https://maps.app.goo.gl/3j9v6SBgUsWTbXsV7" target="_blank" rel="noopener" t="y_harita"></a></li>
            <li><h3 t="y_atolye"></h3><p dir="ltr">41.0204° N, 29.0200° E</p><a class="bag" href="https://maps.app.goo.gl/Heiv9WaVFLo93AG39" target="_blank" rel="noopener" t="y_harita"></a></li>
        </ul>
    </div>
</section>` },
{ id: "on-siparis", url: "/demoo/on-siparis/", title: "t_on", desc: "os_p", body: `
<section class="acilis basvuru">
    <div class="fon"><picture><img src="/demoo/gorsel/k-fico.webp" width="1600" height="900" alt="" fetchpriority="high"></picture></div>
    <div class="sar iki basta">
        <div>
            <h1 t="os_h2"></h1>
            <p class="giris" t="os_p"></p>
            <p class="eylem"><a class="bag" href="/demoo/fico/" t="fico_bag"></a></p>
        </div>
        <form class="form" novalidate>
            ${alan("ad", "l_ad", girdi("ad", "text", "name", " required"))}
            ${alan("posta", "l_posta", girdi("posta", "email", "email", ' dir="ltr" required'))}
            ${alan("adet", "l_adet", `<input id="adet" name="adet" type="number" min="1" max="1000" value="1" inputmode="numeric" required aria-describedby="adet-hata">`)}
            ${alan("not", "l_not", `<textarea id="not" name="not" rows="3" aria-describedby="not-hata"></textarea>`)}
            ${onay}
            <button class="dugme" type="submit" t="os_gonder"></button>
            <p class="sonuc" tabindex="-1" hidden t="sonuc_sip"></p>
        </form>
    </div>
</section>` }
];
