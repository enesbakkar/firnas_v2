// The user's own collection of dhikr and duas, copied from the pictures they send; nothing is added from memory.
// kind: zikr (tapped and counted) | dua (read). Item: { ar, n: times to say it, intro / after: the hadith around it,
// tl: reading in Latin letters, tr: Turkish meaning, src: source as given in the picture, plain: a text, not a dua }.
const NO_SOURCE = { ar: 'لا يوجد مصدر في الصورة', tr: 'Görselde kaynak yazmıyor' };
const KHALAQTANI = {
  intro: 'قال رسول الله ﷺ: مَنْ قَالَ إِذَا أَصْبَحَ وَإِذَا أَمْسَى:',
  ar: 'اللَّهُمَّ أَنْتَ خَلَقْتَنِي وَأَنْتَ تَهْدِينِي، وَأَنْتَ تُطْعِمُنِي وَأَنْتَ تَسْقِينِي، وَأَنْتَ تُمِيتُنِي وَأَنْتَ تُحْيِينِي',
  after: 'لَمْ يَسَلِ اللهَ شَيْئًا إِلَّا أَعْطَاهُ إِيَّاهُ.',
  tr: "Resûlullah ﷺ buyurdu: Kim sabaha ve akşama erdiğinde şöyle derse: “Allah'ım! Beni sen yarattın, bana hidayet veren sensin. Beni yediren sensin, içiren sensin. Beni öldürecek olan sensin, diriltecek olan da sensin.” Allah'tan ne isterse Allah onu kendisine verir.",
  src: { ar: 'رواه الطبراني في الأوسط، وحسّنه الإمام الهيثمي في المجمع', tr: "Taberânî, el-Evsat; Heysemî, Mecma'da hasen demiştir" }
};
const AZKAR = [
  { id: 'wake', kind: 'zikr', group: 'day', ar: 'أذكار الاستيقاظ', tr: 'Uyanınca', en: 'On waking', items: [] },
  { id: 'prayer', kind: 'zikr', group: 'day', ar: 'أذكار بعد الصلاة', tr: 'Namazdan sonra', en: 'After prayer', items: [] },
  { id: 'morning', kind: 'zikr', group: 'day', ar: 'أذكار الصباح', tr: 'Sabah', en: 'Morning', items: [KHALAQTANI] },
  { id: 'evening', kind: 'zikr', group: 'day', ar: 'أذكار المساء', tr: 'Akşam', en: 'Evening', items: [KHALAQTANI] },
  { id: 'sleep', kind: 'zikr', group: 'day', ar: 'أذكار قبل النوم', tr: 'Uyumadan önce', en: 'Before sleep', items: [] },
  { id: 'toilet', kind: 'zikr', group: 'misc', ar: 'الخلاء', tr: 'Tuvalete girip çıkarken', en: 'Entering and leaving the toilet', items: [] },
  { id: 'clothes', kind: 'zikr', group: 'misc', ar: 'لبس الثوب وخلعه', tr: 'Elbise giyip çıkarırken', en: 'Dressing and undressing', items: [] },
  { id: 'wudu', kind: 'zikr', group: 'misc', ar: 'الوضوء', tr: 'Abdest', en: 'Wudu', items: [] },
  { id: 'home', kind: 'zikr', group: 'misc', ar: 'دخول المنزل والخروج', tr: 'Eve girip çıkarken', en: 'Entering and leaving home', items: [] },
  { id: 'mosque', kind: 'zikr', group: 'misc', ar: 'دخول المسجد والخروج', tr: 'Mescide girip çıkarken', en: 'Entering and leaving the mosque', items: [] },
  { id: 'walk', kind: 'zikr', group: 'misc', ar: 'المشي إلى المسجد', tr: 'Mescide yürürken', en: 'Walking to the mosque', items: [] },
  { id: 'food', kind: 'zikr', group: 'misc', ar: 'الأكل والشرب', tr: 'Yemek ve içmek', en: 'Eating and drinking', items: [] },
  { id: 'ride', kind: 'zikr', group: 'misc', ar: 'الركوب', tr: 'Araca binerken', en: 'Riding', items: [] },

  // ---------- Duas ----------
  { id: 'hamm', kind: 'dua', group: 'distress', ar: 'دعاء الهمّ والحزن', tr: 'Keder ve üzüntü duası', en: 'For worry and grief', items: [{
    intro: 'عن عبد الله بن مسعود رضي الله عنه أن رسول الله ﷺ قال: ما أصابَ أحدًا قطُّ همٌّ ولا حزنٌ، فقال:',
    ar: 'اللهمَّ إني عبدُك، وابنُ عبدِك، وابنُ أمَتِك، ناصيتي بيدِك، ماضٍ فيَّ حكمُك، عدلٌ فيَّ قضاؤُك، أسألُك بكلِّ اسمٍ هو لك سمَّيتَ به نفسَك، أو علَّمتَه أحدًا من خلقِك، أو أنزلتَه في كتابِك، أو استأثرتَ به في علمِ الغيبِ عندَك، أن تجعلَ القرآنَ ربيعَ قلبي، ونورَ صدري، وجلاءَ حزني، وذهابَ همِّي',
    after: 'إلا أذهبَ اللهُ همَّهُ وحزنَه، وأبدلَه مكانَه فرجًا. قال: فقيل: يا رسولَ الله، ألا نتعلَّمُها؟ فقال: بلى، ينبغي لمن سمعَها أن يتعلَّمَها.',
    tr: "Abdullah b. Mes'ûd'dan (r.a.): Resûlullah ﷺ buyurdu: Bir kimseye keder veya üzüntü isabet eder de şöyle derse: “Allah'ım! Ben senin kulunum, erkek kulunun ve kadın kulunun çocuğuyum. Alnım senin elindedir. Hakkımdaki hükmün geçerlidir, hakkımdaki takdirin adildir. Kendini isimlendirdiğin, yaratıklarından birine öğrettiğin, kitabında indirdiğin ya da katındaki gayb ilminde kendine ayırdığın sana ait her isimle senden istiyorum: Kur'an'ı kalbimin baharı, göğsümün nuru, üzüntümün gidericisi ve kederimin yok edicisi kıl.” Allah mutlaka onun keder ve üzüntüsünü giderir, yerine ferahlık verir. “Ey Allah'ın Resûlü, bunu öğrenmeyelim mi?” denildi. “Evet, duyan herkesin öğrenmesi gerekir” buyurdu.",
    src: { ar: 'حديث صحيح، أخرجه الألباني في السلسلة الصحيحة', tr: 'Sahih hadis; Elbânî, es-Silsiletü’s-sahîha' } }] },
  { id: 'karb', kind: 'dua', group: 'distress', ar: 'كلمات الكرب والشدة', tr: 'Sıkıntı ve darlık anında', en: 'In hardship', items: [{
    intro: 'عن علي بن أبي طالب رضي الله عنه: لقَّنَني رسولُ اللهِ صلَّى اللهُ عليه وسلَّم هؤلاءِ الكلماتِ، وأمَرني إنْ أصابني كَرْبٌ أو شِدَّةٌ أقولُهنَّ:',
    ar: 'لا إلهَ إلَّا اللهُ الحليمُ الكريمُ، سُبحانَه وتبارَك اللهُ ربُّ العرشِ العظيمِ، والحمدُ للهِ ربِّ العالَمينَ',
    tr: "Hz. Ali (r.a.) anlatıyor: Resûlullah ﷺ bana bu sözleri öğretti ve başıma bir sıkıntı ya da darlık geldiğinde söylememi emretti: “Halîm ve Kerîm olan Allah'tan başka ilâh yoktur. O'nu tenzih ederim. Büyük arşın Rabbi olan Allah yücedir. Hamd, âlemlerin Rabbi Allah'a mahsustur.”",
    src: { ar: 'صحيح ابن حبان (865)، وأخرجه أحمد (726)، والحاكم (1874)، وابن السني في عمل اليوم والليلة (341)', tr: "Sahîhu İbn Hibbân, 865; Ahmed, 726; Hâkim, 1874; İbnü's-Sünnî, Amelü'l-yevm ve'l-leyle, 341" } }] },
  { id: 'tawakkul', kind: 'dua', group: 'distress', ar: 'توكلتُ على الحيّ الذي لا يموت', tr: 'Ölmeyen Diri’ye tevekkül', en: 'I rely on the Living who never dies', items: [{
    intro: 'ما كرَبني أمرٌ إلا تمثَّل لي جبريلُ فقال: يا محمدُ ﷺ، قل:',
    ar: 'توكلتُ على الحيِّ الذي لا يموتُ، والحمدُ للهِ الذي لم يتخِذْ ولدًا، ولم يكن له شريكٌ في الملكِ، ولم يكن له وليٌّ من الذُّلِّ، وكبِّرْه تكبيرًا',
    tr: "“Beni sıkan bir iş olduğunda mutlaka Cebrâil bana göründü ve dedi ki: Ey Muhammed, de ki: Ölmeyen Diri'ye tevekkül ettim. Hamd, çocuk edinmeyen, mülkünde ortağı olmayan, acizlikten ötürü bir yardımcıya ihtiyacı bulunmayan Allah'a mahsustur. O'nu tekbir ile yücelt.”",
    src: { ar: 'الراوي: أبو هريرة، المحدث: الألباني (الحكم غير مذكور في الصورة)', tr: 'Râvi: Ebû Hüreyre; muhaddis: Elbânî (hükmü görselde yazmıyor)' } }] },
  { id: 'hazan', kind: 'dua', group: 'distress', ar: 'الاستعاذة من الهمّ والحزن والدَّين', tr: 'Keder, tembellik ve borçtan sığınma', en: 'Refuge from worry, laziness and debt', items: [{
    ar: 'اللَّهُمَّ إني أعوذ بك من الهمّ والحزن، والعجز والكسل، والبخل والجبن، وضلع الدَّين وغلبة الرجال',
    tr: "Allah'ım! Kederden ve üzüntüden, acizlikten ve tembellikten, cimrilikten ve korkaklıktan, borcun ağırlığından ve insanların baskısından sana sığınırım.",
    src: NO_SOURCE }] },
  { id: 'wadud1', kind: 'dua', group: 'distress', ar: 'يا ودود (لدفع الشر)', tr: 'Yâ Vedûd (kötülüklere karşı)', en: 'Ya Wadud (against evil)', items: [{
    ar: 'يا ودود، يا ودود، يا ذا العرش المجيد، يا فعّال لما يريد، أسألك بعزك الذي لا يُرام، وملكك الذي لا يُضام، وبنورك الذي ملأ أركان عرشك، أن تكفيني شر الأشرار، وكيد الفجار، وشر طوارق الليل والنهار، إلا طارقًا يطرق بخير، يا مغيث أغثني',
    tr: "Ey Vedûd, ey Vedûd! Ey şerefli arşın sahibi, ey dilediğini yapan! Erişilmez izzetinle, zarar görmez mülkünle ve arşının her köşesini dolduran nurunla senden istiyorum: Kötülerin şerrine, günahkârların tuzağına, gece ve gündüz ansızın gelenlerin şerrine karşı bana yet; hayırla gelen müstesna. Ey imdada yetişen, imdadıma yetiş!",
    src: NO_SOURCE }] },
  { id: 'wadud2', kind: 'dua', group: 'distress', ar: 'يا ودود (لما أهمّني)', tr: 'Yâ Vedûd (dert edindiğim işler için)', en: 'Ya Wadud (for what worries me)', items: [{
    ar: 'يا ودود، يا ذا العرش المجيد، يا فعّالًا لما تريد، أسألك بعزّك الذي لا يُرام، وملكك الذي لا يُضام، وبنورك الذي ملأ أركان عرشك، أن تكفيني ما أهمّني من أمر الدّنيا والآخرة',
    tr: "Ey Vedûd! Ey şerefli arşın sahibi, ey dilediğini yapan! Erişilmez izzetinle, zarar görmez mülkünle ve arşının her köşesini dolduran nurunla senden istiyorum: Dünya ve âhiret işlerinden beni kaygılandıran şeylerde bana yet.",
    src: NO_SOURCE }] },

  { id: 'istighfar', kind: 'dua', group: 'ask', ar: 'سيد الاستغفار', tr: 'Seyyidü’l-istiğfâr', en: 'The master of seeking forgiveness', items: [{
    ar: 'اللَّهُمَّ أنت ربِّي لا إلهَ إلا أنت، خلقتني وأنا عبدك، وأنا على عهدِكَ ووعدك ما استطعت، أعوذُ بك من شرِّ ما صنعت، أبوءُ لك بنعمتك عليَّ، وأبوءُ بذنبي، فاغفر لي فإنهُ لا يغفرُ الذنوبَ إلا أنت',
    tr: "Allah'ım! Sen benim Rabbimsin, senden başka ilâh yoktur. Beni sen yarattın, ben senin kulunum. Gücüm yettiğince sana verdiğim söz ve ahit üzereyim. Yaptıklarımın şerrinden sana sığınırım. Üzerimdeki nimetini itiraf ederim, günahımı da itiraf ederim. Beni bağışla; çünkü günahları senden başka bağışlayacak yoktur.",
    src: NO_SOURCE }] },
  { id: 'ighfir', kind: 'dua', group: 'ask', ar: 'اللهم اغفر لي وارحمني', tr: 'Bağışlanma, rahmet ve rızık', en: 'Forgiveness, mercy and provision', items: [{
    intro: 'من دعاء النبي ﷺ:',
    ar: 'اللَّهُمَّ اغْفِرْ لِي، وَارْحَمْنِي، وَاهْدِنِي، وَعَافِنِي، وَارْزُقْنِي.\nوَاجْبُرْنِي، وَارْفَعْنِي.',
    tr: "Peygamberimizin ﷺ duasından: Allah'ım! Beni bağışla, bana merhamet et, bana hidayet ver, bana âfiyet ver, beni rızıklandır. (Ek rivayette:) Kırıklarımı onar ve beni yükselt.",
    src: { ar: 'رواه مسلم. وزاد الترمذي وابن ماجه والحاكم: «واجبرني وارفعني»، وصححه الألباني', tr: 'Müslim. “Vecburnî, verfa‘nî” kısmı: Tirmizî, İbn Mâce ve Hâkim; Elbânî sahih demiştir' } }] },
  { id: 'huda', kind: 'dua', group: 'ask', ar: 'اللهم إني أسألك الهدى والتقى', tr: 'Hidayet, takvâ ve iffet', en: 'Guidance and piety', items: [{
    ar: 'اللهم إني أسألك الهدى والتقى، والعفاف والغنى، والفوز بالجنة والنجاة من النار',
    tr: "Allah'ım! Senden hidayet, takvâ, iffet ve gönül zenginliği; cenneti kazanmayı ve cehennemden kurtulmayı isterim.",
    src: NO_SOURCE }] },
  { id: 'sidq', kind: 'dua', group: 'ask', ar: 'رب أدخلني مدخل صدق', tr: 'Doğrulukla girip çıkmak', en: 'An entrance of truth', items: [{
    ar: 'رَّبِّ أَدْخِلْنِي مُدْخَلَ صِدْقٍ وَأَخْرِجْنِي مُخْرَجَ صِدْقٍ وَاجْعَل لِّي مِن لَّدُنكَ سُلْطَانًا نَّصِيرًا',
    tr: "Rabbim! Gireceğim yere doğrulukla girmemi, çıkacağım yerden doğrulukla çıkmamı sağla ve bana katından yardımcı bir güç ver.",
    src: { ar: 'سورة الإسراء، الآية 80', tr: 'İsrâ sûresi, 80. âyet' } }] },
  { id: 'ilm', kind: 'dua', group: 'ask', ar: 'يا معلّم موسى علّمني', tr: 'İlim, anlayış ve hikmet', en: 'Knowledge and wisdom', items: [{
    ar: 'اللَّهُمَّ يا معلّم موسى علّمني، ويا مفهّم سليمان فهّمني، ويا مؤتي لقمان الحكمة وفصل الخطاب آتني الحكمة وفصل الخطاب، اللَّهُمَّ اجعل ألسنتنا عامرة بذكرك، وقلوبنا بخشيتك، وأسرارنا بطاعتك، إنك على كل شيء قدير، حسبنا الله ونعم الوكيل، اللَّهُمَّ إني توكلت عليك وفوضت أمري إليك',
    tr: "Allah'ım! Ey Mûsâ'ya öğreten, bana öğret. Ey Süleyman'a kavratan, bana kavrat. Ey Lokman'a hikmeti ve güzel söz söylemeyi veren, bana da hikmet ve güzel söz ver. Allah'ım! Dillerimizi zikrinle, kalplerimizi haşyetinle, içimizi itaatinle doldur. Şüphesiz senin her şeye gücün yeter. Allah bize yeter, O ne güzel vekildir. Allah'ım! Sana tevekkül ettim ve işimi sana havale ettim.",
    src: NO_SOURCE }] },

  { id: 'nur', kind: 'dua', group: 'refuge', ar: 'اللهم إني أسألك بنور وجهك', tr: 'Allah’ın korumasını isteme', en: 'Asking for His protection', items: [{
    ar: 'اللهم إني أسألك بنور وجهك الذي أشرقت له السموات والأرض أن تجعلني في حرزك وحفظك وجوارك وتحت كنفك.',
    tr: "Allah'ım! Göklerin ve yerin kendisiyle aydınlandığı yüzünün nuru hürmetine senden beni korumana, muhafazana, himayene ve kanadının altına almanı isterim.",
    src: NO_SOURCE }] },
  { id: 'shirk', kind: 'dua', group: 'refuge', ar: 'الاستعاذة من الشرك', tr: 'Şirkten sığınma', en: 'Refuge from shirk', items: [{
    intro: 'من جوامع دعاء النبي ﷺ:',
    ar: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ أَنْ أُشْرِكَ بِكَ وَأَنَا أَعْلَمُ، وَأَسْتَغْفِرُكَ لِمَا لَا أَعْلَمُ',
    tr: "Allah'ım! Bilerek sana ortak koşmaktan sana sığınırım, bilmediklerim için de senden bağışlanma dilerim.",
    src: { ar: 'رواه البخاري في الأدب المفرد (716)', tr: "Buhârî, el-Edebü'l-müfred, 716" } }] },
  { id: 'hadm', kind: 'dua', group: 'refuge', ar: 'الاستعاذة من الهدم والتردي والغرق', tr: 'Kazadan ve kötü ölümden sığınma', en: 'Refuge from accidents and a bad end', items: [{
    intro: 'عن كعب بن عمرو رضي الله عنه أن رسول الله ﷺ كان يدعو:',
    ar: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَدْمِ، وَأَعُوذُ بِكَ مِنَ التَّرَدِّي، وَأَعُوذُ بِكَ مِنَ الْغَرَقِ وَالْحَرْقِ وَالْهَرَمِ، وَأَعُوذُ بِكَ أَنْ يَتَخَبَّطَنِيَ الشَّيْطَانُ عِنْدَ الْمَوْتِ، وَأَعُوذُ بِكَ أَنْ أَمُوتَ فِي سَبِيلِكَ مُدْبِرًا، وَأَعُوذُ بِكَ أَنْ أَمُوتَ لَدِيغًا',
    tr: "Kâ'b b. Amr'dan (r.a.): Resûlullah ﷺ şöyle dua ederdi: “Allah'ım! Yıkıntı altında kalmaktan sana sığınırım. Yüksekten düşmekten sana sığınırım. Boğulmaktan, yanmaktan ve ihtiyarlık düşkünlüğünden sana sığınırım. Ölüm anında şeytanın beni şaşırtmasından sana sığınırım. Senin yolunda arkamı dönmüş kaçarken ölmekten sana sığınırım. Zehirli bir hayvan sokmasıyla ölmekten sana sığınırım.”",
    src: { ar: 'صحيح أبي داود (1552)', tr: 'Sahîhu Ebî Dâvûd, 1552' } }] },

  { id: 'istikhara', kind: 'dua', group: 'occasion', ar: 'صلاة الاستخارة ودعاؤها', tr: 'İstihâre namazı ve duası', en: 'Istikhara', items: [{
    ar: 'اَللّٰهُمَّ إِنِّي أَسْتَخِيرُكَ بِعِلْمِكَ وَأَسْتَقْدِرُكَ بِقُدْرَتِكَ وَأَسْأَلُكَ مِنْ فَضْلِكَ الْعَظِيمِ، فَإِنَّكَ تَقْدِرُ وَلَا أَقْدِرُ وَتَعْلَمُ وَلَا أَعْلَمُ وَأَنْتَ عَلَّامُ الْغُيُوبِ. اَللّٰهُمَّ إِنْ كُنْتَ تَعْلَمُ أَنَّ هٰذَا الْأَمْرَ خَيْرٌ لِي فِي دِينِي وَمَعِيشَتِي وَعَاقِبَةِ أَمْرِي فَيَسِّرْهُ لِي ثُمَّ بَارِكْ لِي فِيهِ، وَإِنْ كُنْتَ تَعْلَمُ أَنَّ هٰذَا الْأَمْرَ شَرٌّ لِي فِي دِينِي وَمَعِيشَتِي وَعَاقِبَةِ أَمْرِي فَاصْرِفْهُ عَنِّي وَاصْرِفْنِي عَنْهُ وَاقْدِرْ لِيَ الْخَيْرَ حَيْثُ كَانَ ثُمَّ أَرْضِنِي بِهِ',
    tl: "Allâhümme innî estehîrüke bi-‘ılmike ve estakdirüke bi-kudretike ve es’elüke min fadlike’l-‘azîm. Fe-inneke takdiru ve lâ akdiru ve ta’lemü ve lâ a’lemü ve ente ‘allâmü’l-ğuyûb. Allahümme in künte ta’lemu enne hâze’l-emre hayrun lî fî dînî ve me’îşetî ve ‘âkıbeti emrî fe yessirhü lî. Sümme bârik lî fîh. Ve in künte ta’lemü enne hâze’l-emre şerrun lî fî dînî ve me’îşetî ve ‘âkıbeti emrî, fa’srifhü ‘annî vasrifnî ‘anhü vakdir liye’l-hayra haysü kâne. Sümme ardınî bihî.",
    tr: "Rasûlullah ﷺ Efendimiz şöyle buyurmuşlardır: “Sizden birinize bir iş hakkında tereddüt ve üzüntü çöktüğü zaman farz namazlarından başka olarak iki rekat namaz kılsın, sonra şöyle duâda bulunsun:”\n\n“Ey Allah’ım! Senin ilmine güvenerek senden hakkımda hayırlısını istiyorum ve kudretine sığınarak senden kudret istiyorum ve senin sınırsız lütfundan bana ihsan etmeni istiyorum; çünkü sen, her şeye kadirsin, ben bir şeye kadir değilim. Sen bilirsin, ben bilmem, Sen bilinmeyenleri bilirsin. Allah’ım! Senin ezelî ilminde, yapmayı düşündüğüm bu iş benim dinim ve dünyam ve geleceğim açısından hayırlı olacaksa, bu işi benim hakkımda takdir buyur, onu bana kolaylaştır, uğurlu ve bereketli eyle. Eğer bu iş senin ezelî ilminde, benim dinim ve hayatım hakkında ve işimin akıbeti hakkında -erken veya geç olmasında- şerli ise onu benden geri çevir, beni de ondan vazgeçir ve benim için nerede olursa olsun yalnızca hayırlı olanı takdîr et, sonra beni ona râzı kıl.”",
    src: { ar: 'الترمذي، الصلاة (349)؛ البخاري، الدعوات (48)', tr: "Tirmizî, Salât, 349; Buhârî, De'avât, 48 (islamveihsan.com)" } }] },
  { id: 'travel', kind: 'dua', group: 'occasion', ar: 'دعاء السفر', tr: 'Yolculuk duası', en: 'Travelling', items: [{
    ar: 'الله أكبر، الله أكبر، الله أكبر، سُبْحانَ الَّذِي سَخَّرَ لَنَا هَذَا وَمَا كُنَّا لَهُ مُقْرِنِينَ وَإِنَّا إِلَى رَبِّنَا لَمُنقَلِبُونَ، اللهم إنا نسألُكَ في سفرنا هذا البرَّ والتقوى، ومن العمل ما ترضى، اللهم هوّن علينا سفرنا هذا واطوِ عنا بعده، اللهم أنت الصاحب في السفر، والخليفة في الأهل، اللهم إني أعوذ بك من وعْثاءِ السفر، وكآبة المنظر، وسوء المنقلب في المال والأهل',
    tr: "Allahu ekber, Allahu ekber, Allahu ekber. Bunu bizim hizmetimize veren Allah'ı tenzih ederiz; yoksa bizim buna gücümüz yetmezdi. Şüphesiz biz Rabbimize döneceğiz. Allah'ım! Bu yolculuğumuzda senden iyilik ve takvâ, bir de razı olacağın ameller isteriz. Allah'ım! Bu yolculuğumuzu bize kolaylaştır, uzağını yakın et. Allah'ım! Yolculukta yoldaşımız, geride kalan ailemizin koruyucusu sensin. Allah'ım! Yolculuğun zorluğundan, üzücü manzaralardan, malda ve ailede kötü bir dönüşten sana sığınırım.",
    src: NO_SOURCE }] },

  { id: 'adab', kind: 'dua', group: 'hadith', ar: 'متى لا يُردّ الدعاء (ابن القيم)', tr: 'Reddedilmeyen dua (İbnü’l-Kayyim)', en: 'The dua that is not turned away (Ibn al-Qayyim)', items: [{
    plain: true, intro: 'يقول ابن القيم رحمه الله: إذا جُمِعَ مع الدعاء:',
    ar: '١- حضور القلب،\n٢- وصادف وقتًا من أوقات الإجابة،\n٣- وصادف خشوعًا في القلب، وانكسارًا بين يدي الرب، وذلةً وتضرعًا ورقة،\n٤- واستقبل الداعي القبلة،\n٥- وكان على طهارة،\n٦- ورفع يديه إلى الله،\n٧- وبدأ بحمد الله والثناء عليه،\n٨- ثم ثَنَّى بالصلاة والسلام على رسول الله ﷺ،\n٩- ثم قدَّم بين يدي حاجته التوبة والاستغفار،\n١٠- ثم دخل على الله وألحّ عليه في المسألة وتَمَلَّقَه، ودعاه رغبةً ورهبة، وتوسَّل إليه بأسمائه وصفاته وتوحيده،\n١١- وقدَّم بين يدي دعائه صدقة،',
    after: '«فإن هذا الدعاء لا يكاد يُردّ أبدًا.»',
    tr: "İbnü'l-Kayyim (rahimehullah) der ki: Duayla birlikte şunlar bir araya gelirse:\n1. Kalbin hazır olması,\n2. Duaların kabul edildiği vakitlerden birine denk gelmesi,\n3. Kalpte huşû; Rabbin huzurunda boyun büküklüğü, tevazu, yakarış ve incelik,\n4. Kıbleye dönmek,\n5. Abdestli olmak,\n6. Elleri Allah'a kaldırmak,\n7. Allah'a hamd ve övgüyle başlamak,\n8. Ardından Resûlullah'a ﷺ salât ve selâm getirmek,\n9. İhtiyacını söylemeden önce tevbe ve istiğfar etmek,\n10. Sonra Allah'a yönelip ısrarla istemek, O'na yalvarmak, umarak ve korkarak dua etmek; isimleri, sıfatları ve tevhidiyle O'na yaklaşmak,\n11. Duadan önce sadaka vermek,\n“Bu dua neredeyse hiç geri çevrilmez.”",
    src: { ar: 'ابن القيم رحمه الله', tr: "İbnü'l-Kayyim" } }] },
  { id: 'wali', kind: 'dua', group: 'hadith', ar: 'حديث الوليّ', tr: 'Velî hadisi: nafilelerle yaklaşmak', en: 'Drawing near through voluntary worship', items: [{
    plain: true, intro: 'قال رسول الله صلى الله عليه وسلم:',
    ar: 'إنَّ اللهَ قال: من عادَى لي وليًّا فقد آذنتُه بالحربِ، وما تقرَّب إليَّ عبدي بشيءٍ أحبَّ إليَّ ممَّا افترضتُ عليه، وما يزالُ عبدي يتقرَّبُ إليَّ بالنَّوافلِ حتَّى أُحبَّه، فإذا أحببتُه: كنتُ سمعَه الَّذي يسمَعُ به، وبصرَه الَّذي يُبصِرُ به، ويدَه الَّتي يبطِشُ بها، ورِجلَه الَّتي يمشي بها، وإن سألني لأعطينَّه، ولئن استعاذني لأُعيذنَّه، وما تردَّدتُ عن شيءٍ أنا فاعلُه تردُّدي عن نفسِ المؤمنِ، يكرهُ الموتَ وأنا أكرهُ مُساءتَه.',
    tr: "Resûlullah ﷺ buyurdu: Allah şöyle buyurdu: “Kim benim bir velî kuluma düşmanlık ederse ona savaş ilan ederim. Kulum bana, üzerine farz kıldığım şeylerden daha sevimli bir şeyle yaklaşamaz. Kulum nafilelerle bana yaklaşmaya devam eder, sonunda onu severim. Onu sevince işiten kulağı, gören gözü, tutan eli ve yürüyen ayağı olurum. Benden isterse mutlaka veririm, bana sığınırsa mutlaka korurum. Yapacağım hiçbir şeyde, ölümü istemeyen mümin kulumun canını almakta tereddüt ettiğim kadar tereddüt etmedim; çünkü onu üzmek istemem.”",
    src: { ar: 'رواه البخاري', tr: 'Buhârî' } }] },
  { id: 'forty', kind: 'dua', group: 'hadith', ar: 'أربعون يومًا يدرك تكبيرة الإحرام', tr: '40 gün iftitah tekbirine yetişmek', en: 'Forty days with the opening takbir', items: [{
    plain: true, intro: 'قال رسول الله صلى الله عليه وسلم:',
    ar: 'مَن صلَّى للهِ أربعينَ يومًا في جماعةٍ يدرِكُ التَّكبيرةَ الأولَى كُتِبَ لَه براءتانِ: براءةٌ منَ النَّارِ، وبراءةٌ منَ النِّفاقِ.',
    tr: "Resûlullah ﷺ buyurdu: “Kim Allah için kırk gün, ilk tekbire yetişerek cemaatle namaz kılarsa ona iki berat yazılır: Ateşten kurtuluş beratı ve münafıklıktan uzak oluş beratı.”",
    src: { ar: 'صحيح الترمذي (241)', tr: 'Sahîhu’t-Tirmizî, 241' } }] }
];
