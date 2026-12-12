import { AyahSearchResult, LanguageCode } from '../types/app';
import { CONTEXTUAL_CLARIFICATIONS } from '../data/contextualNotes';
import { THEMATIC_QURAN_INDEX } from '../data/thematicIndex';

export type CompactSearchEntry = [
  verseKey: string,
  textUthmani: string,
  translitEn: string,
  translitBn: string,
  meaningBn: string,
  meaningEn: string,
];

interface IndexedAyah {
  verseKey: string;
  chapterId: number;
  verseNumber: number;
  textArabic: string;
  translitEn: string;
  translitBn: string;
  meaningBn: string;
  meaningEn: string;
  normAr: string;
  normTrEn: string;
  elidedTrEn: string;
  phonTrEn: string;
  trEnTokens: string[];
  trEnPhonTokens: string[];
  normBn: string;
  phonBn: string;
  normEn: string;
  enContentTokens: string[];
  bnContentTokens: string[];
}

const INDEX_URL = '/data/quran-search-index.json';

let indexPromise: Promise<IndexedAyah[]> | null = null;
let cachedIndex: IndexedAyah[] | null = null;

const EN_STOPWORDS = new Set([
  'a', 'an', 'the', 'of', 'in', 'on', 'at', 'to', 'for', 'from', 'with', 'by',
  'into', 'onto', 'upon', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'am', 'has', 'have', 'had', 'do', 'does', 'did', 'will', 'would', 'shall',
  'should', 'can', 'could', 'may', 'might', 'must', 'that', 'this', 'these',
  'those', 'it', 'its', 'they', 'them', 'their', 'we', 'our', 'us', 'you',
  'your', 'he', 'him', 'his', 'she', 'her', 'who', 'whom', 'whose', 'which',
  'what', 'when', 'where', 'why', 'how', 'and', 'or', 'as', 'if', 'then',
  'than', 'so', 'any', 'anything', 'something', 'about', 'context', 'verse',
  'ayah', 'ayat', 'quran', 'surah', 'meaning', 'find', 'search',
]);

const BN_STOPWORDS = new Set([
  'এবং', 'ও', 'আর', 'যে', 'যা', 'যাহা', 'কি', 'কী', 'বা', 'অথবা', 'কিন্তু',
  'থেকে', 'হতে', 'হইতে', 'মধ্যে', 'ভিতর', 'ভেতর', 'উপর', 'নিচে', 'নীচে', 'জন্য',
  'এর', 'কে', 'রে', 'সে', 'তিনি', 'তাঁরা', 'তারা', 'তোমরা', 'আমরা', 'আমি',
  'তুমি', 'এই', 'সেই', 'ওই', 'একটি', 'একটা', 'কোন', 'কোনো', 'আয়াত', 'আয়াত',
  'সূরা', 'কুরআন', 'কোরআন', 'অর্থ', 'সম্পর্কে',
]);

const ARABIC_CONNECTOR_PARTICLES = new Set([
  'wa', 'fa', 'bi', 'li', 'fi', 'ka', 'ma', 'la', 'in', 'an', 'aw', 'ya',
  'min', 'ila', 'ala', 'ani', 'hu', 'hum', 'kum',
]);

/**
 * Bidirectional English/Bangla concept synonym groups so half-remembered translations
 * (e.g., "return for a good deed except good" matching "reward for good but good" 55:60)
 * resolve naturally without requiring exact phrasing from a single translator.
 */
const WORD_SYNONYMS: Record<string, string[]> = {
  return: ['reward', 'recompense', 'requital', 'repay', 'back', 'turn'],
  reward: ['return', 'recompense', 'requital', 'wage', 'prize', 'bounty'],
  recompense: ['reward', 'return', 'repay', 'retribution'],
  except: ['but', 'only', 'save', 'unless', 'other', 'anything'],
  but: ['except', 'other', 'only'],
  good: ['goodness', 'virtue', 'righteous', 'best', 'kindness', 'ihsan', 'benefit', 'excellence'],
  goodness: ['good', 'kindness', 'righteousness', 'virtue'],
  deed: ['work', 'works', 'act', 'acts', 'action', 'doing', 'earned'],
  deeds: ['works', 'actions', 'good', 'earned'],
  work: ['deed', 'deeds', 'action', 'actions'],
  deceased: ['dead', 'death', 'die', 'dying', 'mortal', 'corpse', 'grave', 'earth'],
  dead: ['deceased', 'death', 'die', 'Lifeless', 'corpse'],
  death: ['die', 'dead', 'deceased', 'taste', 'mawti'],
  grave: ['graves', 'earth', 'soil', 'dust', 'bury', 'burial', 'tomb', 'return'],
  graves: ['grave', 'burial', 'earth', 'resurrected'],
  burial: ['grave', 'earth', 'soil', 'deceased', 'dead', 'return'],
  bury: ['grave', 'earth', 'soil', 'burial'],
  placement: ['place', 'put', 'lay', 'enter', 'return', 'earth'],
  place: ['placement', 'put', 'abode', 'earth'],
  soil: ['earth', 'dust', 'clay', 'ground'],
  earth: ['soil', 'dust', 'ground', 'land', 'world'],
  taste: ['tasting', 'experience', 'encounter'],
  soul: ['self', 'person', 'life', 'nafs'],
  protector: ['ally', 'guardian', 'master', 'helper', 'mawla'],
  helper: ['protector', 'supporter', 'aid', 'nasir'],
  forgive: ['forgiveness', 'pardon', 'mercy', 'repent', 'absolve'],
  forgiveness: ['forgive', 'pardon', 'mercy', 'repentance'],
  mercy: ['merciful', 'compassion', 'grace', 'kindness', 'pardon'],
  patience: ['patient', 'steadfast', 'endure', 'persevere', 'fortitude'],
  patient: ['patience', 'steadfast', 'persevering'],
  fasting: ['fast', 'abstain', 'ramadan', 'siyam'],
  charity: ['zakah', 'zakat', 'alms', 'spend', 'spending'],
  interest: ['usury', 'riba'],
  usury: ['interest', 'riba'],
  backbiting: ['backbite', 'gossip', 'slander', 'dead', 'flesh'],
  debt: ['loan', 'lend', 'borrow', 'write', 'witness'],
  parents: ['mother', 'father', 'kindred'],
  orphan: ['orphans', 'fatherless'],
  orphans: ['orphan', 'fatherless'],
  hell: ['hellfire', 'fire', 'blaze', 'torment'],
  paradise: ['garden', 'gardens', 'heaven', 'eternity'],
  calamity: ['disaster', 'affliction', 'trial', 'hardship', 'misfortune'],
  hardship: ['difficulty', 'distress', 'calamity', 'ease'],
  ease: ['relief', 'facility', 'hardship'],
  fear: ['afraid', 'mindful', 'conscious', 'righteous'],
  trust: ['rely', 'reliance', 'depend', 'entrust'],
  grateful: ['gratitude', 'thankful', 'thanks'],
  ungrateful: ['disbelieve', 'deny', 'ingratitude'],
  knowledge: ['wisdom', 'know', 'understand', 'learn'],
};

/**
 * Situational & Half-Remembered Concept Map:
 * Maps descriptive situations, Sunnah burial/life occasions, and common Bangla/English
 * thematic memories cleanly to their canonical Ayah references.
 */
const SITUATIONAL_CONCEPTS: Array<{
  keywords: string[];
  minHits: number;
  verseKeys: string[];
  boost: number;
}> = [
  {
    keywords: ['grave', 'deceased', 'burial', 'bury', 'funeral', 'janazah', 'dafan', 'কবর', 'দাফন', 'মৃতদেহ', 'লাশ', 'মাটি'],
    minHits: 2,
    verseKeys: ['20:55', '80:21', '77:25', '77:26'],
    boost: 260,
  },
  {
    keywords: ['created', 'earth', 'return', 'extract', 'soil', 'dust', 'মাটি', 'সৃষ্টি', 'ফিরিয়ে'],
    minHits: 3,
    verseKeys: ['20:55'],
    boost: 220,
  },
  {
    keywords: ['return', 'reward', 'recompense', 'good', 'deed', 'except', 'but', 'ihsan', 'প্রতিফল', 'উত্তম', 'পুরস্কার', 'ইহসান'],
    minHits: 3,
    verseKeys: ['55:60'],
    boost: 260,
  },
  {
    keywords: ['every', 'soul', 'taste', 'death', 'protek', 'prani', 'mrittu', 'আত্মা', 'মৃত্যু', 'স্বাদ'],
    minHits: 3,
    verseKeys: ['3:185', '21:35', '29:57'],
    boost: 240,
  },
  {
    keywords: ['calamity', 'disaster', 'belong', 'allah', 'return', 'patience', 'বিপদ', 'মুসিবত', 'ইন্না'],
    minHits: 3,
    verseKeys: ['2:156', '2:155'],
    boost: 220,
  },
  {
    keywords: ['best', 'protector', 'helper', 'mawla', 'nasir', 'অভিভাবক', 'সাহায্যকারী', 'উত্তম'],
    minHits: 2,
    verseKeys: ['8:40', '22:78'],
    boost: 200,
  },
  {
    keywords: ['debt', 'loan', 'write', 'contract', 'witness', 'ঋণ', 'লেনদেন', 'চুক্তি', 'সাক্ষী'],
    minHits: 2,
    verseKeys: ['2:282'],
    boost: 210,
  },
  {
    keywords: ['backbite', 'backbiting', 'dead', 'brother', 'flesh', 'গীবত', 'পরনিন্দা', 'মৃত', 'ভাইয়ের', 'গোশত'],
    minHits: 2,
    verseKeys: ['49:12'],
    boost: 240,
  },
  {
    keywords: ['despair', 'mercy', 'sins', 'forgive', 'transgressed', 'হতাশ', 'নিরাশ', 'রহমত', 'ক্ষমা', 'গুনাহ'],
    minHits: 2,
    verseKeys: ['39:53'],
    boost: 220,
  },
  {
    keywords: ['hardship', 'ease', 'difficulty', 'relief', 'কষ্ট', 'স্বস্তি', 'সহজ'],
    minHits: 2,
    verseKeys: ['94:5', '94:6'],
    boost: 210,
  },
  {
    keywords: ['no', 'compulsion', 'religion', 'force', 'faith', 'জোরজবরদস্তি', 'ধর্ম', 'বাধ্য'],
    minHits: 2,
    verseKeys: ['2:256'],
    boost: 220,
  },
  {
    keywords: ['parents', 'mother', 'father', 'uff', 'harsh', 'পিতা', 'মাতা', 'মা', 'বাবা', 'উফ'],
    minHits: 2,
    verseKeys: ['17:23', '17:24', '31:14'],
    boost: 200,
  },
  {
    keywords: ['iron', 'sent', 'down', 'strength', 'লোহা', 'নাযিল', 'শক্তি'],
    minHits: 2,
    verseKeys: ['57:25'],
    boost: 220,
  },
  {
    keywords: ['universe', 'expanding', 'expand', 'cosmos', 'heavens', 'মহাবিশ্ব', 'সম্প্রসারণ', 'আকাশ'],
    minHits: 2,
    verseKeys: ['51:47', '21:30'],
    boost: 220,
  },
  {
    keywords: ['embryo', 'womb', 'clot', 'bones', 'flesh', 'ভ্রূণ', 'মাতৃগর্ভ', 'হাড়', 'মাংস'],
    minHits: 2,
    verseKeys: ['23:12', '23:13', '23:14'],
    boost: 210,
  },
  {
    keywords: ['friday', 'jumuah', 'call', 'prayer', 'trade', 'জুমুআ', 'জুমা', 'ব্যবসা', 'বেচাকেনা'],
    minHits: 2,
    verseKeys: ['62:9', '62:10'],
    boost: 220,
  },
  {
    keywords: ['qadr', 'decree', 'power', 'thousand', 'months', 'কদর', 'হাজার', 'মাস', 'রাত'],
    minHits: 2,
    verseKeys: ['97:1', '97:3', '97:4', '97:5'],
    boost: 220,
  },
  {
    keywords: ['zakat', 'zakah', 'eight', 'categories', 'poor', 'যাকাত', 'খাত', 'দরিদ্র', 'ফকির'],
    minHits: 2,
    verseKeys: ['9:60'],
    boost: 220,
  },
  {
    keywords: ['fasting', 'ramadan', 'prescribed', 'sawm', 'রোজা', 'সিয়াম', 'সিয়াম', 'ফরজ', 'রমজান'],
    minHits: 2,
    verseKeys: ['2:183', '2:185'],
    boost: 210,
  },
  {
    keywords: ['intoxicant', 'alcohol', 'wine', 'gambling', 'মদ', 'নেশা', 'জুয়া', 'জুয়া', 'হারাম'],
    minHits: 2,
    verseKeys: ['5:90', '2:219'],
    boost: 220,
  },
  {
    keywords: ['hijab', 'veil', 'modesty', 'gaze', 'garment', 'পর্দা', 'হিজাব', 'দৃষ্টি', 'চাদর'],
    minHits: 2,
    verseKeys: ['24:30', '24:31', '33:59'],
    boost: 210,
  },
  {
    keywords: ['record', 'deeds', 'dead', 'revive', 'bring', 'life', 'আমলনামা', 'মৃত', 'জীবিত'],
    minHits: 2,
    verseKeys: ['36:12'],
    boost: 200,
  },
];

const CROSS_LANGUAGE_ALIASES: Array<{ triggers: string[]; expansions: string[] }> = [
  {
    triggers: ['sabr', 'saboor', 'patience', 'patient', 'dhairjo', 'dhairya', 'sobor', 'ধৈর্য', 'সবর'],
    expansions: ['patience', 'patient', 'steadfast', 'ধৈর্য', 'সবর', 'sabr', 'sabir'],
  },
  {
    triggers: ['shukr', 'gratitude', 'grateful', 'thankful', 'kritoggota', 'shokor', 'কৃতজ্ঞতা', 'শোকর'],
    expansions: ['grateful', 'thankful', 'কৃতজ্ঞ', 'শোকর', 'shukr', 'ashkur'],
  },
  {
    triggers: ['salah', 'salat', 'namaz', 'namaj', 'prayer', 'নামাজ', 'সালাত', 'সলাত'],
    expansions: ['prayer', 'establish prayer', 'সালাত', 'নামাজ', 'salat', 'salah'],
  },
  {
    triggers: ['zakat', 'zakah', 'charity', 'sadaqah', 'sadakah', 'দান', 'যাকাত', 'সদকা'],
    expansions: ['charity', 'zakah', 'spend', 'যাকাত', 'দান', 'সদকা', 'zakat', 'sadaq'],
  },
  {
    triggers: ['sawm', 'fasting', 'ramadan', 'ramzan', 'roza', 'roja', 'রোজা', 'সিয়াম', 'সিয়াম', 'রমজান'],
    expansions: ['fasting', 'ramadan', 'রোজা', 'সিয়াম', 'রমজান', 'siyam', 'sawm'],
  },
  {
    triggers: ['forgive', 'forgiveness', 'maghfirah', 'istighfar', 'tawbah', 'tauba', 'khoma', 'ক্ষমা', 'তাওবা', 'মাগফিরাত'],
    expansions: ['forgive', 'forgiveness', 'repent', 'ক্ষমা', 'মাগফিরাত', 'তাওবা', 'ghafur', 'istaghfir'],
  },
  {
    triggers: ['riba', 'interest', 'usury', 'shud', 'sud', 'সুদ', 'রিবা'],
    expansions: ['usury', 'interest', 'সুদ', 'রিবা', 'riba'],
  },
  {
    triggers: ['parents', 'mother', 'father', 'walidayn', 'ma baba', 'pita mata', 'পিতা-মাতা', 'মা বাবা', 'মাতা পিতা'],
    expansions: ['parents', 'পিতা-মাতা', 'মাতা-পিতা', 'মা-বাবা', 'walidayn'],
  },
  {
    triggers: ['tawakkul', 'trust', 'reliance', 'vorosha', 'bhorosha', 'তাওয়াক্কুল', 'ভরসা'],
    expansions: ['rely', 'trust in allah', 'ভরসা', 'তাওয়াক্কুল', 'tawakkal'],
  },
  {
    triggers: ['taqwa', 'piety', 'righteous', 'muttaqin', 'তাকওয়া', 'পরহেজগার', 'খোদাভীতি'],
    expansions: ['righteous', 'fear allah', 'তাকওয়া', 'মুত্তাকী', 'ittaqu', 'muttaq'],
  },
  {
    triggers: ['jannah', 'paradise', 'heaven', 'bhehest', 'জান্নাত', 'বেহেশত', 'স্বর্গ'],
    expansions: ['paradise', 'gardens', 'জান্নাত', 'উদ্যান', 'jannat'],
  },
  {
    triggers: ['jahannam', 'hell', 'dozokh', 'জাহান্নাম', 'দোজখ', 'নরক'],
    expansions: ['hell', 'fire', 'জাহান্নাম', 'আগুন', 'jahannam'],
  },
  {
    triggers: ['justice', 'fair', 'insaf', 'adl', 'ন্যায়', 'ইনসাফ', 'ন্যায়বিচার'],
    expansions: ['justice', 'justly', 'ন্যায়', 'ইনসাফ', 'adl', 'qist'],
  },
  {
    triggers: ['dua', 'supplication', 'praying', 'মুনাজাত', 'দোয়া', 'দোয়া'],
    expansions: ['call upon', 'invoke', 'দোয়া', 'দোয়া', 'প্রার্থনা', 'rabbana', 'uduni'],
  },
  {
    triggers: ['contradiction', 'mutashabihat', 'scientific', 'কন্ট্রাডিকশন', 'সংশয়', 'বৈপরীত্য'],
    expansions: ['mutashabihat', 'allegorical', 'তাত্ত্বিক', 'সংশয়'],
  },
];

const SPECIAL_VERSE_SHORTCUTS: Array<{ pattern: RegExp; verseKeys: string[] }> = [
  { pattern: /\b(ayat[\s-]*ul[\s-]*kursi|ayatul\s*kursi)\b|আয়াতুল\s*কুরসি|আয়াতুল\s*কুরসি/i, verseKeys: ['2:255'] },
  { pattern: /\b(last\s*two|amanar\s*rasulu)\b|আমানার\s*রাসূলু/i, verseKeys: ['2:285', '2:286'] },
  { pattern: /\b(ayat[\s-]*un[\s-]*nur|verse\s*of\s*light|allahu\s*nurus)\b|আয়াতুন\s*নূর/i, verseKeys: ['24:35'] },
  { pattern: /\b(la\s*ikraha)\b|লা\s*ইকরাহা/i, verseKeys: ['2:256'] },
  { pattern: /\b(fabi\s*ayyi|which\s*of\s*the\s*favors)\b|ফাবি\s*আইয়ি/i, verseKeys: ['55:13'] },
];

export function normalizeBanglaDigits(input: string): string {
  const bn = '০১২৩৪৫৬৭৮৯';
  return input.replace(/[০-৯]/g, (ch) => String(bn.indexOf(ch)));
}

export function normalizeArabicPlain(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u08F0-\u08F2]/g, '')
    .replace(/[ٱأإآ]/g, 'ا')
    .replace(/[ىی]/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ء/g, '')
    .replace(/[^\u0621-\u063A\u0641-\u064A\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeLatinPlain(text: string): string {
  if (!text) return '';
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’‘`ʻʾʿ]/g, '')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Collapses Arabic definite article elisions like "nuhyi l mawta" -> "nuhyil mawta"
 * or "ni'ma l-mawla" -> "nimal mawla" and handles apostrophe-joined forms ("nuhi'l" -> "nuhil").
 */
export function buildElidedLatin(text: string): string {
  if (!text) return '';
  const stripped = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’‘`ʻʾʿ]/g, '')
    .replace(/-/g, ' ')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped.replace(/\b([a-z]{2,})\s+l\b/g, '$1l');
}

/**
 * Phonetic normalization tailored for South Asian / Banglish + Standard Roman Quran transliterations.
 */
export function toPhoneticLatin(text: string): string {
  const base = buildElidedLatin(text);
  if (!base) return '';
  return base
    .replace(/ph/g, 'f')
    .replace(/th/g, 's')
    .replace(/dh/g, 'z')
    .replace(/gh/g, 'g')
    .replace(/kh/g, 'k')
    .replace(/ai/g, 'ay')
    .replace(/au/g, 'aw')
    .replace(/ea/g, 'i')
    .replace(/ia/g, 'i')
    .replace(/ie/g, 'i')
    .replace(/aa+/g, 'a')
    .replace(/yi/g, 'i')
    .replace(/ee+/g, 'i')
    .replace(/oo+/g, 'u')
    .replace(/ou/g, 'u')
    .replace(/q/g, 'k')
    .replace(/v/g, 'b')
    .replace(/(.)\1+/g, '$1');
}

/**
 * Produces a South-Asian-aware Arabic consonant skeleton for a single Latin token
 * so variants like "neamul"/"nimal"/"niamal" -> "nml", "jaikatul"/"dhaiqatul" -> "zktl",
 * "maut"/"mawti" -> "mt", "ilayhi"/"ilaihi" -> "lyh" match cleanly.
 */
export function toArabicConsonantSkeleton(token: string): string {
  if (!token) return '';
  const p = toPhoneticLatin(token)
    .replace(/j/g, 'z')
    .replace(/sh/g, 's')
    .replace(/ch/g, 's')
    .replace(/w/g, 'u');
  if (!p) return '';
  // Strip optional leading conjunction wa-/fa- ONLY on long stems (len >= 5)
  const strippedPrefix =
    p.length >= 5 && (p.startsWith('ua') || p.startsWith('fa')) ? p.slice(2) : p;
  const first = strippedPrefix[0] ?? '';
  // Remove internal vowels & semivowel u/y glides when flanked
  const rest = strippedPrefix.slice(1).replace(/[aeiouy]/g, '');
  const skel = (first + rest).replace(/(.)\1+/g, '$1');
  return skel;
}

/**
 * Strips attached Quran.com wa-/fa- conjunction prefixes so "wanimal" also exposes "nimal"
 */
function stripAttachedConjunction(token: string): string {
  if (token.length >= 5 && (token.startsWith('wa') || token.startsWith('fa'))) {
    return token.slice(2);
  }
  return token;
}

export function normalizeBanglaPlain(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/[।,;:!?'"“”‘’()[\]{}\-–—/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function toPhoneticBangla(text: string): string {
  const clean = normalizeBanglaPlain(text);
  if (!clean) return '';
  return clean
    .replace(/ক্ব/g, 'ক')
    .replace(/[শষ]/g, 'স')
    .replace(/য/g, 'জ')
    .replace(/ণ/g, 'ন')
    .replace(/ী/g, 'ি')
    .replace(/ূ/g, 'ু')
    .replace(/ড়/g, 'র')
    .replace(/ঢ়/g, 'র')
    .replace(/ৎ/g, 'ত');
}

function boundedLevenshtein(a: string, b: string, maxDist = 2): number {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (a === b) return 0;
  if (la === 0) return lb <= maxDist ? lb : maxDist + 1;
  if (lb === 0) return la <= maxDist ? la : maxDist + 1;

  let prev = Array.from({ length: lb + 1 }, (_, j) => j);
  for (let i = 1; i <= la; i++) {
    const curr = [i];
    let rowMin = i;
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
      curr.push(val);
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    prev = curr;
  }
  return prev[lb];
}

function hydrateIndex(rows: CompactSearchEntry[]): IndexedAyah[] {
  return rows.map(([verseKey, textArabic, translitEn, translitBn, meaningBn, meaningEn]) => {
    const [chStr, vStr] = verseKey.split(':');
    const elidedTrEn = buildElidedLatin(translitEn);
    const normTrEn = normalizeLatinPlain(translitEn);
    const phonTrEn = toPhoneticLatin(translitEn);
    const normEn = normalizeLatinPlain(meaningEn);
    const normBn = normalizeBanglaPlain(`${translitBn} ${meaningBn}`);

    return {
      verseKey,
      chapterId: Number(chStr),
      verseNumber: Number(vStr),
      textArabic,
      translitEn,
      translitBn,
      meaningBn,
      meaningEn,
      normAr: normalizeArabicPlain(textArabic),
      normTrEn,
      elidedTrEn,
      phonTrEn,
      trEnTokens: elidedTrEn ? elidedTrEn.split(' ') : [],
      trEnPhonTokens: phonTrEn ? phonTrEn.split(' ') : [],
      normBn,
      phonBn: toPhoneticBangla(`${translitBn} ${meaningBn}`),
      normEn,
      enContentTokens: normEn
        ? normEn.split(' ').filter((w) => w.length >= 2 && !EN_STOPWORDS.has(w))
        : [],
      bnContentTokens: normBn
        ? normBn
            .toLowerCase()
            .split(' ')
            .filter((w) => w.length >= 2 && !BN_STOPWORDS.has(w))
        : [],
    };
  });
}

export function setSearchIndexForTest(rows: CompactSearchEntry[]): void {
  cachedIndex = hydrateIndex(rows);
}

export async function loadQuranSearchIndex(): Promise<IndexedAyah[]> {
  if (cachedIndex) return cachedIndex;
  if (indexPromise) return indexPromise;

  indexPromise = (async () => {
    try {
      const res = await fetch(INDEX_URL);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = (await res.json()) as CompactSearchEntry[];
      cachedIndex = hydrateIndex(rows);
      return cachedIndex;
    } catch {
      indexPromise = null;
      return [];
    }
  })();

  return indexPromise;
}

function getAliasExpansions(rawQuery: string): string[] {
  const qNorm = normalizeLatinPlain(rawQuery);
  const qWords = new Set(qNorm ? qNorm.split(' ') : []);
  const qBn = normalizeBanglaPlain(rawQuery).toLowerCase();
  const out = new Set<string>();

  for (const group of CROSS_LANGUAGE_ALIASES) {
    const matched = group.triggers.some((t) =>
      /^[a-z0-9\s]+$/.test(t)
        ? t.includes(' ')
          ? qNorm.includes(t)
          : qWords.has(t)
        : qBn.includes(t.toLowerCase())
    );
    if (matched) {
      group.expansions.forEach((exp) => out.add(exp));
    }
  }
  return Array.from(out);
}

/**
 * Computes similarity score (0..44) between two individual Roman Arabic transliteration tokens,
 * checking exact phonetic match, stripped wa-/fa- stem, safe prefix (>= 3 chars BOTH sides),
 * tight edit distance, and Arabic consonant-skeleton alignment.
 */
function scoreTranslitPair(qtRaw: string, ttRaw: string): number {
  const qt = toPhoneticLatin(qtRaw);
  const tt = toPhoneticLatin(ttRaw);
  if (!qt || !tt) return 0;

  if (qt === tt || qtRaw === ttRaw) return 42;

  const ttStem = stripAttachedConjunction(tt);
  const qtStem = stripAttachedConjunction(qt);
  if (qtStem.length >= 3 && ttStem.length >= 3 && (qt === ttStem || qtStem === ttStem)) {
    return 39;
  }

  // Safe prefix match ONLY when BOTH query token and target token are >= 3 chars (blocks "maut" matching "ma"!)
  const longEnoughBoth = qt.length >= 3 && ttStem.length >= 3;
  if (longEnoughBoth) {
    // Require overlap of at least 60% length so short 3-letter words don't match 12-letter unrelated stems
    const minL = Math.min(qt.length, ttStem.length);
    const maxL = Math.max(qt.length, ttStem.length);
    if (
      (ttStem.startsWith(qt) || qt.startsWith(ttStem)) &&
      minL / maxL >= 0.55
    ) {
      return 33;
    }
  }

  // Direct phonetic edit distance
  if (qt.length >= 4 && ttStem.length >= 4) {
    const maxD = Math.max(qt.length, ttStem.length) >= 6 ? 2 : 1;
    const d = boundedLevenshtein(qt, ttStem, maxD);
    if (d <= maxD) {
      return 34 - d * 7;
    }
  }

  // Arabic Consonant Skeleton match (e.g. "neamul" vs "nimal" -> "nml", "jaikatul" vs "dhaiqatul" -> "zktl", "mawt" vs "mawti" -> "mt")
  if (qt.length >= 4 && ttStem.length >= 4) {
    const qSk = toArabicConsonantSkeleton(qt);
    const tSk = toArabicConsonantSkeleton(ttStem);
    if (qSk.length >= 2 && tSk.length >= 2 && qSk === tSk && Math.abs(qt.length - ttStem.length) <= 3) {
      // Bonus slightly higher if first consonants also share strict class
      return 31;
    }
  }

  return 0;
}

/**
 * Scores a Roman Arabic / transliteration query against a verse's transliteration tokens.
 * Supports adjacent split-word fusion (e.g. "wa"+"niamal" -> "waniamal", "ja"+"ikatul" -> "jaikatul"),
 * sliding proximity windows (prevents scattered hits across long verses like 73:20),
 * and requires majority of core content tokens to match!
 */
function scoreTranslitQuery(
  rawQueryTokens: string[],
  targetTokens: string[]
): number {
  if (rawQueryTokens.length === 0 || targetTokens.length === 0) return 0;

  // Build candidate query sequences:
  // 1) Raw tokens
  // 2) Tokens with common standalone wa/fa fused onto the following token or split word fused ("ja ikatul" -> "jaikatul")
  const candidateTokenLists: string[][] = [rawQueryTokens];

  // Auto-fuse known split syllables / conjunction prefixes (e.g., "wa niamal" -> "waniamal", "ja ikatul" -> "jaikatul")
  if (rawQueryTokens.length >= 2) {
    const fused: string[] = [];
    for (let i = 0; i < rawQueryTokens.length; i++) {
      const cur = rawQueryTokens[i];
      const next = rawQueryTokens[i + 1];
      if (
        next &&
        (cur === 'wa' || cur === 'fa' || (cur.length <= 2 && next.length >= 4 && !ARABIC_CONNECTOR_PARTICLES.has(cur)))
      ) {
        fused.push(cur + next);
        i++;
      } else {
        fused.push(cur);
      }
    }
    if (fused.length !== rawQueryTokens.length) {
      candidateTokenLists.push(fused);
    }
  }

  let bestOverall = 0;

  for (const qTokens of candidateTokenLists) {
    const coreQueryTokens = qTokens.filter(
      (t) => t.length >= 3 && !ARABIC_CONNECTOR_PARTICLES.has(t)
    );
    const meaningfulTotal = coreQueryTokens.length > 0 ? coreQueryTokens.length : qTokens.length;

    // For multi-word queries, evaluate proximity using ordered window starting near each candidate anchor
    let bestScore = 0;
    let bestCoreMatched = 0;
    let bestTotalMatched = 0;
    let bestContiguous = 0;
    let bestSpan = 999;

    // Collect candidate start positions for the first core token (or token 0) to keep big verses tight
    const firstCoreIdx = qTokens.findIndex(
      (t) => t.length >= 3 && !ARABIC_CONNECTOR_PARTICLES.has(t)
    );
    const anchorQIdx = firstCoreIdx >= 0 ? firstCoreIdx : 0;
    const anchorStarts: number[] = [];
    for (let j = 0; j < targetTokens.length; j++) {
      if (scoreTranslitPair(qTokens[anchorQIdx], targetTokens[j]) > 0) {
        anchorStarts.push(Math.max(0, j - anchorQIdx - 1));
      }
    }
    if (anchorStarts.length === 0) continue;

    // Deduplicate nearby window starts
    const windowStarts = Array.from(new Set(anchorStarts));
    const windowSize = Math.max(qTokens.length * 2 + 2, 8);

    for (const wStart of windowStarts) {
      const wEnd = Math.min(targetTokens.length, wStart + windowSize);
      let cursor = wStart;
      let scoreSum = 0;
      let coreMatched = 0;
      let totalMatched = 0;
      let contiguous = 0;
      let firstMatchPos = -1;
      let lastMatchPos = -1;

      for (let qi = 0; qi < qTokens.length; qi++) {
        const qt = qTokens[qi];
        const isCore = qt.length >= 3 && !ARABIC_CONNECTOR_PARTICLES.has(qt) || coreQueryTokens.length === 0;
        let hitScore = 0;
        let hitPos = -1;

        for (let ti = cursor; ti < wEnd; ti++) {
          const s = scoreTranslitPair(qt, targetTokens[ti]);
          if (s > hitScore) {
            hitScore = s;
            hitPos = ti;
            if (s >= 40) break;
          }
        }

        if (hitScore > 0 && hitPos >= 0) {
          totalMatched++;
          if (isCore) coreMatched++;
          // Give light connector particles less weight than content stems
          scoreSum += isCore ? hitScore : Math.round(hitScore * 0.45);
          if (firstMatchPos < 0) firstMatchPos = hitPos;
          if (lastMatchPos >= 0 && hitPos <= lastMatchPos + 1) {
            contiguous++;
          }
          lastMatchPos = hitPos;
          cursor = hitPos + 1;
        }
      }

      const span = firstMatchPos >= 0 ? lastMatchPos - firstMatchPos + 1 : 999;
      if (
        coreMatched > bestCoreMatched ||
        (coreMatched === bestCoreMatched &&
          (contiguous > bestContiguous || (contiguous === bestContiguous && scoreSum > bestScore)))
      ) {
        bestCoreMatched = coreMatched;
        bestTotalMatched = totalMatched;
        bestContiguous = contiguous;
        bestScore = scoreSum;
        bestSpan = span;
      }
    }

    // Strict coverage gate: prevent 1-2 scattered common words from polluting multi-word searches
    if (meaningfulTotal >= 3 && bestCoreMatched < Math.ceil(meaningfulTotal * 0.65)) {
      continue;
    }
    if (meaningfulTotal === 2 && bestCoreMatched < 2) {
      continue;
    }
    if (qTokens.length >= 2 && bestTotalMatched < 2) {
      continue;
    }

    const coreRatio = bestCoreMatched / meaningfulTotal;
    const ratioBonus = Math.round(coreRatio * 90);
    const contiguousBonus = bestContiguous * 26;
    const tightWindowBonus =
      bestTotalMatched >= 2 && bestSpan <= qTokens.length + 2 ? 45 : 0;

    const total = bestScore + ratioBonus + contiguousBonus + tightWindowBonus;
    if (total > bestOverall) {
      bestOverall = total;
    }
  }

  return bestOverall;
}

/**
 * Scores English meaning content tokens with translator-synonym expansion (e.g. "return" <-> "reward",
 * "except" <-> "but", "deceased" <-> "dead/death/grave") after stopword removal.
 */
function scoreEnglishMeaningWithSynonyms(
  qMeaningTokens: string[],
  verseEnTokens: string[]
): number {
  if (qMeaningTokens.length === 0 || verseEnTokens.length === 0) return 0;

  let exactCount = 0;
  let synonymCount = 0;

  for (const qt of qMeaningTokens) {
    let hit = 0; // 2 = exact/stem, 1 = synonym
    for (const vt of verseEnTokens) {
      if (vt === qt || (qt.length >= 4 && vt.length >= 4 && (vt.startsWith(qt) || qt.startsWith(vt)))) {
        hit = 2;
        break;
      }
      if (qt.length >= 5 && vt.length >= 5 && boundedLevenshtein(qt, vt, 1) <= 1) {
        hit = 2;
        break;
      }
    }
    if (hit === 0) {
      const syns = WORD_SYNONYMS[qt];
      if (syns) {
        for (const syn of syns) {
          if (verseEnTokens.some((vt) => vt === syn || (syn.length >= 4 && vt.startsWith(syn)))) {
            hit = 1;
            break;
          }
        }
      }
    }
    if (hit === 2) exactCount++;
    else if (hit === 1) synonymCount++;
  }

  const totalHits = exactCount + synonymCount;
  if (totalHits === 0) return 0;
  if (qMeaningTokens.length >= 2 && totalHits < Math.ceil(qMeaningTokens.length * 0.6)) {
    return 0;
  }

  const ratioBonus = Math.round((totalHits / qMeaningTokens.length) * 95);
  return exactCount * 42 + synonymCount * 28 + ratioBonus;
}

export async function searchFullQuranIndex(
  rawQuery: string,
  lang: LanguageCode,
  limit = 25
): Promise<AyahSearchResult[]> {
  const index = await loadQuranSearchIndex();
  if (index.length === 0) return [];

  const trimmed = normalizeBanglaDigits(rawQuery.trim());
  if (!trimmed) return [];

  const qNormLat = normalizeLatinPlain(trimmed);
  const qElidedLat = buildElidedLatin(trimmed);
  const qPhonLat = toPhoneticLatin(trimmed);
  const qNormAr = normalizeArabicPlain(trimmed);
  const qNormBn = normalizeBanglaPlain(trimmed).toLowerCase();
  const qPhonBn = toPhoneticBangla(trimmed).toLowerCase();

  const qTranslitTokens = (qElidedLat || qNormLat)
    .split(' ')
    .filter((t) => t.length >= 2 || (t === 'l' && qElidedLat.length > 3));

  const qEnContentTokens = qNormLat
    .split(' ')
    .filter((t) => t.length >= 2 && !EN_STOPWORDS.has(t));
  // Deduplicate repeated meaning words (like "good ... good") when checking coverage, but count phrase boost
  const qEnUniqueTokens = Array.from(new Set(qEnContentTokens));

  const qBnTokens = qNormBn
    .split(' ')
    .filter((t) => t.length >= 2 && !BN_STOPWORDS.has(t));

  // 1. Special Verse Shortcuts + Situational Concept Boosts
  const directBoostMap = new Map<string, number>();
  for (const sc of SPECIAL_VERSE_SHORTCUTS) {
    if (sc.pattern.test(trimmed)) {
      sc.verseKeys.forEach((k) =>
        directBoostMap.set(k, Math.max(directBoostMap.get(k) ?? 0, 260))
      );
    }
  }

  const conceptTokens = new Set<string>([
    ...qEnUniqueTokens,
    ...qBnTokens,
    ...qTranslitTokens,
  ]);
  for (const concept of SITUATIONAL_CONCEPTS) {
    let hits = 0;
    for (const kw of concept.keywords) {
      if (conceptTokens.has(kw)) {
        hits++;
      } else {
        // Also check synonym bridge (e.g. "deeds" -> "deed")
        for (const qt of qEnUniqueTokens) {
          if (WORD_SYNONYMS[qt]?.includes(kw) || WORD_SYNONYMS[kw]?.includes(qt)) {
            hits++;
            break;
          }
        }
      }
    }
    if (hits >= concept.minHits) {
      const weight = concept.boost + (hits - concept.minHits) * 35;
      concept.verseKeys.forEach((vk, idx) => {
        const orderAdj = idx === 0 ? 15 : 0;
        directBoostMap.set(vk, Math.max(directBoostMap.get(vk) ?? 0, weight + orderAdj));
      });
    }
  }

  // Also search Thematic Index titles/descriptions so conceptual queries match curated topics
  for (const topic of THEMATIC_QURAN_INDEX) {
    const titleHay = normalizeLatinPlain(`${topic.titleEn} ${topic.descriptionEn}`);
    const bnHay = `${topic.titleBn} ${topic.descriptionBn}`.toLowerCase();
    const matchedEn =
      qEnUniqueTokens.length >= 1 &&
      qEnUniqueTokens.filter((t) => titleHay.includes(t)).length >=
        Math.max(1, Math.min(2, qEnUniqueTokens.length));
    const matchedBn =
      qBnTokens.length >= 1 &&
      qBnTokens.filter((t) => bnHay.includes(t)).length >=
        Math.max(1, Math.min(2, qBnTokens.length));
    if (matchedEn || matchedBn) {
      topic.references.forEach((v) => {
        directBoostMap.set(v.verseKey, Math.max(directBoostMap.get(v.verseKey) ?? 0, 120));
      });
    }
  }

  const aliases = getAliasExpansions(trimmed);
  const scored: Array<{ item: IndexedAyah; score: number }> = [];

  for (const item of index) {
    let score = 0;

    const conceptBoost = directBoostMap.get(item.verseKey);
    if (conceptBoost) {
      score += conceptBoost;
    }

    // A. Arabic script exact substring search
    if (qNormAr.length >= 2 && item.normAr.includes(qNormAr)) {
      score += 260;
    }

    // B. Exact / elided / phonetic Roman transliteration phrase match (NO quickLead truncation!)
    if (qElidedLat.length >= 3) {
      if (item.elidedTrEn.includes(qElidedLat) || item.normTrEn.includes(qNormLat)) {
        score += 290;
      } else if (qPhonLat.length >= 4 && item.phonTrEn.includes(qPhonLat)) {
        score += 250;
      }
    }

    // C. Exact Bangla pronunciation or translation phrase match
    if (qNormBn.length >= 2) {
      if (item.normBn.toLowerCase().includes(qNormBn)) {
        score += 240;
      } else if (qPhonBn.length >= 3 && item.phonBn.toLowerCase().includes(qPhonBn)) {
        score += 200;
      }
    }

    // D. Exact English translation substring match
    if (qNormLat.length >= 4 && item.normEn.includes(qNormLat)) {
      score += 240;
    }

    // E. Robust Roman-Arabic sequence & consonant-skeleton matching (runs across ALL verses, zero quickLead trap!)
    if (qTranslitTokens.length >= 1) {
      if (qTranslitTokens.length === 1) {
        const single = qTranslitTokens[0];
        let bestS = 0;
        for (const tt of item.trEnTokens) {
          const s = scoreTranslitPair(single, tt);
          if (s > bestS) bestS = s;
        }
        if (bestS >= 30) score += bestS * 3;
      } else {
        const seqScore = scoreTranslitQuery(qTranslitTokens, item.trEnTokens);
        if (seqScore > 0) score += seqScore;
      }
    }

    // F. English meaning word & synonym matching (stopword-cleaned!)
    if (qEnUniqueTokens.length >= 1) {
      const enScore = scoreEnglishMeaningWithSynonyms(
        qEnUniqueTokens,
        item.enContentTokens
      );
      if (enScore > 0) {
        score += enScore;
      }
    }

    // G. Bangla content token matching across meaning & pronunciation (stopword-cleaned!)
    if (qBnTokens.length >= 1) {
      const minNeeded = qBnTokens.length >= 2 ? Math.ceil(qBnTokens.length * 0.6) : 1;
      const bnHitCount = qBnTokens.filter(
        (bt) =>
          item.bnContentTokens.some((vbt) => vbt.includes(bt)) ||
          item.phonBn.includes(toPhoneticBangla(bt))
      ).length;
      if (bnHitCount >= minNeeded) {
        score += bnHitCount * 48 + Math.round((bnHitCount / qBnTokens.length) * 65);
      }
    }

    // H. Cross-language semantic aliases (primarily for single-concept & cross-script lookups)
    if (aliases.length > 0 && score < 110 && qEnUniqueTokens.length <= 2 && qBnTokens.length <= 2) {
      let aliasHits = 0;
      for (const exp of aliases) {
        if (
          item.normEn.includes(exp) ||
          item.elidedTrEn.includes(exp) ||
          item.normBn.includes(exp)
        ) {
          aliasHits++;
        }
      }
      if (aliasHits > 0) {
        score += 65 + Math.min(aliasHits, 3) * 18;
      }
    }

    if (score >= 70) {
      scored.push({ item, score });
    }
  }

  // Contextual Clarifications fallback check
  const noteResults: Array<{ res: AyahSearchResult; score: number }> = [];
  for (const note of Object.values(CONTEXTUAL_CLARIFICATIONS)) {
    const hay = `${note.titleEn} ${note.titleBn} ${note.metaphorEn} ${note.metaphorBn} ${note.misconceptionVsTruthEn} ${note.misconceptionVsTruthBn}`.toLowerCase();
    const qLow = trimmed.toLowerCase();
    if (
      (qLow.length >= 4 && hay.includes(qLow)) ||
      (qEnUniqueTokens.length >= 2 &&
        qEnUniqueTokens.every((t) => hay.includes(t)))
    ) {
      const [chStr, vStr] = note.verseKey.split(':');
      noteResults.push({
        score: 85,
        res: {
          verseKey: note.verseKey,
          chapterId: Number(chStr),
          verseNumber: Number(vStr),
          textArabic: note.arabicFocus,
          snippet: lang === 'bn' ? note.titleBn : note.titleEn,
          sourceName: lang === 'bn' ? 'সংশয় নিরসন ও তাফসির' : 'Clarification & Tafsir',
          isOfflineResult: true,
        },
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  // Adaptive Relative Cutoff: when top match(es) are very strong (>= 220, e.g. multi-word verse
  // or exact conceptual match), prune weak partial noise below 55% of topScore!
  let filteredScored = scored;
  if (scored.length > 0) {
    const topScore = scored[0].score;
    const isMultiWord =
      qTranslitTokens.length >= 3 || qEnUniqueTokens.length >= 3 || qBnTokens.length >= 3;
    if (topScore >= 220 || (isMultiWord && topScore >= 165)) {
      const ratioCutoff = topScore >= 340 ? 0.62 : 0.55;
      const minKeep = Math.max(100, Math.round(topScore * ratioCutoff));
      filteredScored = scored.filter((entry) => entry.score >= minKeep);
    }
  }

  const seen = new Set<string>();
  const finalResults: AyahSearchResult[] = [];

  for (const { item } of filteredScored) {
    if (seen.has(item.verseKey)) continue;
    seen.add(item.verseKey);
    const primaryMeaning =
      lang === 'bn' ? item.meaningBn || item.meaningEn : item.meaningEn || item.meaningBn;
    finalResults.push({
      verseKey: item.verseKey,
      chapterId: item.chapterId,
      verseNumber: item.verseNumber,
      textArabic: item.textArabic,
      snippet: primaryMeaning,
      sourceName:
        lang === 'bn'
          ? 'তাইসিরুল কোরআন · স্মার্ট সার্চ'
          : 'Saheeh International · Smart Search',
      isOfflineResult: true,
    });
    if (finalResults.length >= limit) break;
  }

  // Only append clarification notes if there are few primary verse matches
  if (finalResults.length < 5) {
    for (const nr of noteResults) {
      if (seen.has(nr.res.verseKey)) continue;
      seen.add(nr.res.verseKey);
      finalResults.push(nr.res);
      if (finalResults.length >= limit) break;
    }
  }

  return finalResults;
}
