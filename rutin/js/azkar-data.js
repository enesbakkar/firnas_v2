// The user's own collection of dhikr and duas, copied from the pictures they send; nothing is added from memory.
// kind: zikr | dua. group: day | misc. Item: { ar, n: times to say it, tr, en: meaning, note: source or virtue }.
const AZKAR = [
  { id: 'wake', kind: 'zikr', group: 'day', ar: 'أذكار الاستيقاظ', tr: 'Uyanınca', en: 'On waking', items: [] },
  { id: 'prayer', kind: 'zikr', group: 'day', ar: 'أذكار بعد الصلاة', tr: 'Namazdan sonra', en: 'After prayer', items: [] },
  { id: 'morning', kind: 'zikr', group: 'day', ar: 'أذكار الصباح', tr: 'Sabah', en: 'Morning', items: [] },
  { id: 'evening', kind: 'zikr', group: 'day', ar: 'أذكار المساء', tr: 'Akşam', en: 'Evening', items: [] },
  { id: 'sleep', kind: 'zikr', group: 'day', ar: 'أذكار قبل النوم', tr: 'Uyumadan önce', en: 'Before sleep', items: [] },
  { id: 'toilet', kind: 'zikr', group: 'misc', ar: 'الخلاء', tr: 'Tuvalete girip çıkarken', en: 'Entering and leaving the toilet', items: [] },
  { id: 'clothes', kind: 'zikr', group: 'misc', ar: 'لبس الثوب وخلعه', tr: 'Elbise giyip çıkarırken', en: 'Dressing and undressing', items: [] },
  { id: 'wudu', kind: 'zikr', group: 'misc', ar: 'الوضوء', tr: 'Abdest', en: 'Wudu', items: [] },
  { id: 'home', kind: 'zikr', group: 'misc', ar: 'دخول المنزل والخروج', tr: 'Eve girip çıkarken', en: 'Entering and leaving home', items: [] },
  { id: 'mosque', kind: 'zikr', group: 'misc', ar: 'دخول المسجد والخروج', tr: 'Mescide girip çıkarken', en: 'Entering and leaving the mosque', items: [] },
  { id: 'walk', kind: 'zikr', group: 'misc', ar: 'المشي إلى المسجد', tr: 'Mescide yürürken', en: 'Walking to the mosque', items: [] },
  { id: 'food', kind: 'zikr', group: 'misc', ar: 'الأكل والشرب', tr: 'Yemek ve içmek', en: 'Eating and drinking', items: [] },
  { id: 'ride', kind: 'zikr', group: 'misc', ar: 'الركوب', tr: 'Araca binerken', en: 'Riding', items: [] }
];
