import { QuranWord } from '../types/app';

export interface WordGrammarAnalysis {
  kalimaTypeBn: string;
  kalimaTypeEn: string;
  kalimaSubBn: string;
  kalimaSubEn: string;
  irabBn: string;
  irabEn: string;
  nahwRoleBn: string;
  nahwRoleEn: string;
  rootBn?: string;
  rootEn?: string;
  waznBn?: string;
  waznEn?: string;
  numberBn?: string;
  numberEn?: string;
  genderBn?: string;
  genderEn?: string;
  definitenessBn?: string;
  definitenessEn?: string;
  breakdownBn?: string;
  breakdownEn?: string;
}

interface CoreLexEntry {
  kalima: 'noun' | 'verb' | 'particle' | 'pronoun';
  subBn: string;
  subEn: string;
  root?: string;
  waznBn?: string;
  waznEn?: string;
  irabBn?: string;
  irabEn?: string;
  roleBn?: string;
  roleEn?: string;
  numberBn?: string;
  numberEn?: string;
  genderBn?: string;
  genderEn?: string;
}

const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u08F0-\u08F2]/g;

function stripDiacritics(input: string): string {
  return (input || '')
    .replace(ARABIC_DIACRITICS_RE, '')
    .replace(/[ٱأإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .trim();
}

function stripDiacriticsPreserveHamza(input: string): string {
  return (input || '')
    .replace(ARABIC_DIACRITICS_RE, '')
    .replace(/ٱ/g, 'ا')
    .trim();
}

function formatRootLetters(root: string): string {
  return root.split('').join('-');
}

// High-frequency Quranic particles, pronouns & foundational vocabulary
const CORE_LEXICON: Record<string, CoreLexEntry> = {
  'الله': {
    kalima: 'noun',
    subBn: 'ইসমে জালালাহ (আল্লাহর নাম)',
    subEn: 'Proper Noun (Ism al-Jalalah)',
    root: 'أله',
    waznBn: 'ফীআ’ল / ইসমে আলাম',
    waznEn: 'Proper Divine Name',
    numberBn: 'একবচন (অদ্বিতীয়)',
    numberEn: 'Singular (Unique)',
    genderBn: 'পুংলিঙ্গ (ব্যাকরণগত)',
    genderEn: 'Masculine (grammatical)',
  },
  'لله': {
    kalima: 'noun',
    subBn: 'হরফে জার (لِ) + ইসমে জালালাহ',
    subEn: 'Preposition (li) + Allah',
    root: 'أله',
    waznBn: 'لِ + ٱللَّهِ',
    waznEn: 'Prep + Divine Name',
    irabBn: 'মাজরূর (যের-যুক্ত)',
    irabEn: 'Majroor (Genitive)',
    roleBn: 'জার ও মাজরূর (আল্লাহর জন্য)',
    roleEn: 'Prepositional Phrase',
    numberBn: 'একবচন',
    numberEn: 'Singular',
  },
  'بسم': {
    kalima: 'noun',
    subBn: 'হরফে জার (بِ) + ইসম (اسْم)',
    subEn: 'Preposition (bi) + Noun (ism)',
    root: 'سمو',
    waznBn: 'فِعْل / بِـ + اسْم',
    waznEn: 'bi + ism',
    irabBn: 'মাজরূর (বিসমিল্লাহর বা-এর কারণে যের)',
    irabEn: 'Majroor (Genitive after bi)',
    roleBn: 'জার ও মাজরূর (মুতাআল্লিক ও মুযাফ)',
    roleEn: 'Prepositional Phrase + Mudaf',
    numberBn: 'একবচন (ওয়াহিদ)',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ (মুযাক্কার)',
    genderEn: 'Masculine',
  },
  'الرحمن': {
    kalima: 'noun',
    subBn: 'সিফাতে মুশাব্বাহাহ (অতিশয় গুণবাচক)',
    subEn: 'Intensive Adjective (Sifah)',
    root: 'رحم',
    waznBn: 'فَعْلَان (ফা‘লান — অতিশয়তা)',
    waznEn: 'Fa‘lan (Intensive)',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'الرحيم': {
    kalima: 'noun',
    subBn: 'সিফাতে মুশাব্বাহাহ (চিরন্তন গুণবাচক)',
    subEn: 'Permanent Attribute (Sifah)',
    root: 'رحم',
    waznBn: 'فَعِيل (ফা‘ঈল — স্থায়ী গুণ)',
    waznEn: 'Fa‘eel (Adjective)',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'الحمد': {
    kalima: 'noun',
    subBn: 'ইসম / মাসদার (ক্রিয়াবাচক বিশেষ্য)',
    subEn: 'Verbal Noun (Masdar)',
    root: 'حمد',
    waznBn: 'فَعْل (ফা‘ল)',
    waznEn: 'Fa‘l (Masdar)',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'رب': {
    kalima: 'noun',
    subBn: 'ইসম / সিফাত (প্রতিপালক)',
    subEn: 'Noun / Attribute',
    root: 'ربب',
    waznBn: 'فَعْل (মুযাফ বা মাওসূফ)',
    waznEn: 'Fa‘l',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'العالمين': {
    kalima: 'noun',
    subBn: 'জমা মুযাক্কার (সকল জগৎ)',
    subEn: 'Masculine Plural Noun',
    root: 'علم',
    waznBn: 'فَاعَلِين (মুলহাক্ব বি-জমা)',
    waznEn: '‘Alameen (Plural)',
    irabBn: 'মাজরূর / মানসূব (ـينَ প্রত্যয়)',
    irabEn: 'Genitive / Accusative (-eena)',
    numberBn: 'বহুবচন (জমা)',
    numberEn: 'Plural',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'مالك': {
    kalima: 'noun',
    subBn: 'ইসমে ফায়েল (কর্তাবাচক বিশেষ্য)',
    subEn: 'Active Participle (Ism Fa‘il)',
    root: 'ملك',
    waznBn: 'فَاعِل (ফা‘ইল)',
    waznEn: 'Fa‘il (Active Participle)',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'يوم': {
    kalima: 'noun',
    subBn: 'ইসমে যারফ (সময়বাচক বিশেষ্য)',
    subEn: 'Adverbial Noun of Time',
    root: 'يوم',
    waznBn: 'فَعْل',
    waznEn: 'Fa‘l',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'الدين': {
    kalima: 'noun',
    subBn: 'ইসম / মাসদার (প্রতিদান / দ্বীন)',
    subEn: 'Noun (Judgment / Religion)',
    root: 'دين',
    waznBn: 'فِعْل',
    waznEn: 'Fi‘l',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'اياك': {
    kalima: 'pronoun',
    subBn: 'দমীরে মানসূব মুনফাসিল (পৃথক কর্মবাচক সর্বনাম)',
    subEn: 'Detached Accusative Pronoun',
    root: 'أيا',
    waznBn: 'إِيَّا + كَ (২য় পুরুষ)',
    waznEn: 'Iyya + ka',
    irabBn: 'মাবনী (মানসূব স্থানে — মাফঊল বিহী মুকাদ্দাম)',
    irabEn: 'Mabni in Accusative (Fronted Object)',
    roleBn: 'মাফঊল বিহী মুকাদ্দাম (একান্তভাবে তোমাকেই)',
    roleEn: 'Fronted Direct Object (Exclusivity)',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'نعبد': {
    kalima: 'verb',
    subBn: "ফে'লে মুযারি' (বর্তমান ও ভবিষ্যৎ ক্রিয়া)",
    subEn: 'Imperfect Verb (Present/Future)',
    root: 'عبد',
    waznBn: 'نَفْعُلُ (সুলাসী মুজাররাদ — বাবে নাসারা)',
    waznEn: 'Naf‘ulu (Form I)',
    irabBn: "মারফু' (শেষে দাম্মাহ/পেশ)",
    irabEn: 'Marfoo‘ (Indicative -u)',
    roleBn: "ফে'ল (ক্রিয়া) + উহ্য ফায়েল (نَحْنُ — আমরা)",
    roleEn: 'Verb + Implied Subject (We)',
    numberBn: 'বহুবচন (উত্তম পুরুষ)',
    numberEn: '1st Person Plural',
  },
  'نستعين': {
    kalima: 'verb',
    subBn: "ফে'লে মুযারি' (সাহায্য প্রার্থনা — বাবে ইস্তিফ'আল)",
    subEn: 'Imperfect Verb (Form X — Seeking Help)',
    root: 'عون',
    waznBn: "نَسْتَفْعِلُ (বাবে ইস্তিফ'আল — X)",
    waznEn: 'Nastaf‘ilu (Form X)',
    irabBn: "মারফু' (শেষে দাম্মাহ/পেশ)",
    irabEn: 'Marfoo‘ (Indicative -u)',
    roleBn: "ফে'ল (ক্রিয়া) + উহ্য ফায়েল (আমরা)",
    roleEn: 'Verb + Implied Subject (We)',
    numberBn: 'বহুবচন (উত্তম পুরুষ)',
    numberEn: '1st Person Plural',
  },
  'اهدنا': {
    kalima: 'verb',
    subBn: "ফে'লে আমর (প্রার্থনা/আদেশ) + যুক্ত সর্বনাম",
    subEn: 'Imperative/Supplicative Verb + Pronoun',
    root: 'هدي',
    waznBn: 'اِفْعِلْ + نَا (নাকিস ইয়াঈ)',
    waznEn: 'If‘il + naa (Form I)',
    irabBn: 'মাবনী আলা হাযফি হারফিল ইল্লাত (ইয়া বিলুপ্ত)',
    irabEn: 'Mabni (Elision of final weak letter)',
    roleBn: "ফে'লে দুআ + মাফঊল বিহী (نَا — আমাদেরকে)",
    roleEn: 'Supplicative Verb + Object (us)',
    numberBn: 'একবচন আমর + বহুবচন সর্বনাম',
    numberEn: '2nd Sg Imperative + 1st Pl Object',
  },
  'الصراط': {
    kalima: 'noun',
    subBn: 'ইসমে মারিফাহ (নির্দিষ্ট বিশেষ্য)',
    subEn: 'Definite Noun',
    root: 'صرط',
    waznBn: 'فِعَال',
    waznEn: 'Fi‘aal',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'المستقيم': {
    kalima: 'noun',
    subBn: "ইসমে ফায়েল (বাবে ইস্তিফ'আল — সুদৃঢ়/সরল)",
    subEn: 'Active Participle (Form X)',
    root: 'قوم',
    waznBn: "مُسْتَفْعِل (বাবে ইস্তিফ'আল)",
    waznEn: 'Mustaf‘il (Form X)',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'صراط': {
    kalima: 'noun',
    subBn: 'ইসম (বদল / মুযাফ)',
    subEn: 'Noun (Apposition / Mudaf)',
    root: 'صرط',
    waznBn: 'فِعَال',
    waznEn: 'Fi‘aal',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'الذين': {
    kalima: 'pronoun',
    subBn: 'ইসমে মাওসূল (সম্বন্ধবাচক সর্বনাম — যাঁরা)',
    subEn: 'Relative Pronoun (Those who)',
    irabBn: 'মাবনী (অপরিবর্তনীয়)',
    irabEn: 'Mabni (Indeclinable)',
    roleBn: 'মুযাফ ইলাইহি / সিলাহ-পূর্ব মাওসূল',
    roleEn: 'Relative Pronoun introducing clause',
    numberBn: 'বহুবচন (জমা)',
    numberEn: 'Plural',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'انعمت': {
    kalima: 'verb',
    subBn: "ফে'লে মাযী (অতীত ক্রিয়া — বাবে ইফ'আল)",
    subEn: 'Perfect Verb (Form IV)',
    root: 'نعم',
    waznBn: "أَفْعَلْتَ (বাবে ইফ'আল — IV)",
    waznEn: 'Af‘alta (Form IV)',
    irabBn: "মাবনী আলাস-সুকূন + তামীর ফায়েল (تَ)",
    irabEn: 'Mabni + Subject Suffix (-ta)',
    roleBn: "ফে'ল ও ফায়েল (আপনি অনুগ্রহ করেছেন)",
    roleEn: 'Verb + Subject (You bestowed favor)',
    numberBn: 'একবচন (মধ্যম পুরুষ)',
    numberEn: '2nd Person Masc. Singular',
  },
  'غير': {
    kalima: 'noun',
    subBn: 'ইসমে মুব্বাহাম / ব্যতিক্রমসূচক বিশেষ্য',
    subEn: 'Noun of Exception / Negation',
    root: 'غير',
    waznBn: 'فَعْل',
    waznEn: 'Fa‘l',
    numberBn: 'একবচন',
    numberEn: 'Singular',
  },
  'المغضوب': {
    kalima: 'noun',
    subBn: 'ইসমে মাফঊল (কর্মবাচক বিশেষণ — ক্রোধাপতিত)',
    subEn: 'Passive Participle (Ism Maf‘ool)',
    root: 'غضب',
    waznBn: 'مَفْعُول (মাফ‘ঊল — সুলাসী)',
    waznEn: 'Maf‘ool (Passive Participle)',
    numberBn: 'একবচন (সমষ্টিবাচক অর্থে)',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'الضالين': {
    kalima: 'noun',
    subBn: 'ইসমে ফায়েল (জমা মুযাক্কার — পথভ্রষ্টগণ)',
    subEn: 'Active Participle Plural',
    root: 'ضلل',
    waznBn: 'فَاعِلِين (মুযাআফ ধাতু)',
    waznEn: 'Fa‘ileen (Plural)',
    irabBn: 'মাজরূর (ـينَ প্রত্যয় — পূর্ববর্তী মা’তুফ হিসেবে)',
    irabEn: 'Majroor (Genitive -eena)',
    numberBn: 'বহুবচন (জমা)',
    numberEn: 'Plural',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  // Prepositions & Particles
  'في': {
    kalima: 'particle',
    subBn: 'হরফে জার (স্থান/অবস্থানসূচক অব্যয় — মধ্যে)',
    subEn: 'Preposition (In / Within)',
    irabBn: 'মাবনী আলাস-সুকূন (অপরিবর্তনীয়)',
    irabEn: 'Mabni (Indeclinable)',
    roleBn: 'পরবর্তী ইসমকে মাজরূর (যের) করে',
    roleEn: 'Governs following noun in Genitive (Majroor)',
  },
  'من': {
    kalima: 'particle',
    subBn: 'হরফে জার / ইসমে ইস্তিফহাম ও মাওসূল',
    subEn: 'Preposition (From) / Pronoun (Who)',
    irabBn: 'মাবনী (অপরিবর্তনীয়)',
    irabEn: 'Mabni (Indeclinable)',
    roleBn: 'হতে/থেকে অর্থে পরবর্তী ইসমকে মাজরূর করে',
    roleEn: 'Preposition governing Genitive or Relative/Interrogative',
  },
  'الي': {
    kalima: 'particle',
    subBn: 'হরফে জার (দিক/প্রান্তসূচক অব্যয় — দিকে)',
    subEn: 'Preposition (To / Towards)',
    irabBn: 'মাবনী (অপরিবর্তনীয়)',
    irabEn: 'Mabni (Indeclinable)',
    roleBn: 'পরবর্তী ইসমকে মাজরূর করে',
    roleEn: 'Governs following noun in Genitive',
  },
  'علي': {
    kalima: 'particle',
    subBn: 'হরফে জার (উপর/অবস্থানসূচক অব্যয়)',
    subEn: 'Preposition (On / Upon)',
    irabBn: 'মাবনী (অপরিবর্তনীয়)',
    irabEn: 'Mabni (Indeclinable)',
    roleBn: 'পরবর্তী ইসমকে মাজরূর করে',
    roleEn: 'Governs following noun in Genitive',
  },
  'عن': {
    kalima: 'particle',
    subBn: 'হরফে জার (থেকে/সম্পর্কে অব্যয়)',
    subEn: 'Preposition (About / From)',
    irabBn: 'মাবনী (অপরিবর্তনীয়)',
    irabEn: 'Mabni (Indeclinable)',
    roleBn: 'পরবর্তী ইসমকে মাজরূর করে',
    roleEn: 'Governs following noun in Genitive',
  },
  'حتي': {
    kalima: 'particle',
    subBn: 'হরফে জার / গায়াত (এমনকি / পর্যন্ত)',
    subEn: 'Preposition / Conjunction (Until)',
    irabBn: 'মাবনী (অপরিবর্তনীয়)',
    irabEn: 'Mabni (Indeclinable)',
    roleBn: 'সীমা নির্দেশক অব্যয়',
    roleEn: 'Limit / Boundary Particle',
  },
  'ان': {
    kalima: 'particle',
    subBn: 'হরফে মুশাব্বাহাহ বিল-ফে’ল / শর্তীয় হরফ',
    subEn: 'Particle of Emphasis (Inna) / Conditional',
    irabBn: 'মাবনী (অপরিবর্তনীয়)',
    irabEn: 'Mabni (Indeclinable)',
    roleBn: 'إِنَّ হলে ইসমকে মানসূব ও খবরকে মারফু করে',
    roleEn: 'Makes its subject Accusative (Mansoob)',
  },
  'لا': {
    kalima: 'particle',
    subBn: 'হরফে নাফী (নেতিবাচক) / নাহী (নিষেধ)',
    subEn: 'Particle of Negation / Prohibition',
    irabBn: 'মাবনী (অপরিবর্তনীয়)',
    irabEn: 'Mabni (Indeclinable)',
    roleBn: 'না-বোধক অথবা নিষেধবাচক অব্যয়',
    roleEn: 'Negates verb/noun or sets Jussive prohibition',
  },
  'لم': {
    kalima: 'particle',
    subBn: 'হরফে নাফী ও জাযম (অতীত নাবাচক)',
    subEn: 'Jussive Negation Particle (Did not)',
    irabBn: 'মাবনী (অপরিবর্তনীয়)',
    irabEn: 'Mabni (Indeclinable)',
    roleBn: "পরবর্তী ফে'লে মুযারি'কে মাজযূম ও অতীত অর্থ করে",
    roleEn: 'Places following imperfect verb in Jussive',
  },
  'لن': {
    kalima: 'particle',
    subBn: 'হরফে নাফী ও নাসব (কখনই না)',
    subEn: 'Subjunctive Negation (Never)',
    irabBn: 'মাবনী (অপরিবর্তনীয়)',
    irabEn: 'Mabni (Indeclinable)',
    roleBn: "পরবর্তী মুযারি' ক্রিয়াকে মানসূব করে",
    roleEn: 'Places following imperfect verb in Subjunctive',
  },
  'قد': {
    kalima: 'particle',
    subBn: 'হরফে তাহক্বীক্ব (নিশ্চয়তা/সম্পন্নতা)',
    subEn: 'Particle of Certainty (Indeed)',
    irabBn: 'মাবনী (অপরিবর্তনীয়)',
    irabEn: 'Mabni (Indeclinable)',
    roleBn: "মাযীর পূর্বে দৃঢ়তা এবং মুযারি'-এর পূর্বে সম্ভাবনা বোঝায়",
    roleEn: 'Emphasizes past completion',
  },
  'ما': {
    kalima: 'particle',
    subBn: 'মাওসূল (যা) / নাফী (না) / ইস্তিফহাম (কী)',
    subEn: 'Relative / Negative / Interrogative Particle',
    irabBn: 'মাবনী (অপরিবর্তনীয়)',
    irabEn: 'Mabni (Indeclinable)',
    roleBn: 'বাক্য অনুসারে না-বোধক বা সম্বন্ধ পদ',
    roleEn: 'Negation or relative/interrogative particle',
  },
  'و': {
    kalima: 'particle',
    subBn: 'হরফে আত্বফ (সংযোজক অব্যয় — এবং)',
    subEn: 'Coordinating Conjunction (And)',
    irabBn: 'মাবনী',
    irabEn: 'Mabni',
    roleBn: 'দুই পদ বা বাক্যের সংযোগকারী',
    roleEn: 'Links coordinated words/clauses',
  },
  'ثم': {
    kalima: 'particle',
    subBn: 'হরফে আত্বফ (অতঃপর)',
    subEn: 'Sequential Conjunction (Then)',
    irabBn: 'মাবনী',
    irabEn: 'Mabni',
    roleBn: 'পর্যায়ক্রমিক সংযোগ অব্যয়',
    roleEn: 'Sequential conjunction',
  },
  'او': {
    kalima: 'particle',
    subBn: 'হরফে আত্বফ (অথবা)',
    subEn: 'Disjunctive Conjunction (Or)',
    irabBn: 'মাবনী',
    irabEn: 'Mabni',
    roleBn: 'বিকল্প নির্দেশক অব্যয়',
    roleEn: 'Alternative conjunction',
  },
  'بل': {
    kalima: 'particle',
    subBn: 'হরফে ইদরাব (বরং)',
    subEn: 'Retraction Particle (Rather)',
    irabBn: 'মাবনী',
    irabEn: 'Mabni',
    roleBn: 'পূর্ব কথার সংশোধন বা দৃঢ়তা',
    roleEn: 'Corrective particle',
  },
  // Pronouns & Demonstratives
  'هو': {
    kalima: 'pronoun',
    subBn: "দমীরে মারফু' মুনফাসিল (তিনি / সে)",
    subEn: '3rd Person Masc. Sg. Pronoun (He)',
    irabBn: "মাবনী (মারফু' স্থানে)",
    irabEn: 'Mabni (Nominative)',
    roleBn: 'মুবতাদা / ফায়েল (কর্তৃপদ)',
    roleEn: 'Subject Pronoun',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'هي': {
    kalima: 'pronoun',
    subBn: "দমীরে মারফু' মুনফাসিল (সে — স্ত্রীলিঙ্গ)",
    subEn: '3rd Person Fem. Sg. Pronoun (She/It)',
    irabBn: "মাবনী (মারফু' স্থানে)",
    irabEn: 'Mabni (Nominative)',
    roleBn: 'মুবতাদা / ফায়েল',
    roleEn: 'Subject Pronoun',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'স্ত্রীলিঙ্গ',
    genderEn: 'Feminine',
  },
  'هم': {
    kalima: 'pronoun',
    subBn: "দমীরে মারফু' মুনফাসিল (তারা)",
    subEn: '3rd Person Masc. Pl. Pronoun (They)',
    irabBn: "মাবনী (মারফু' স্থানে)",
    irabEn: 'Mabni (Nominative)',
    roleBn: 'মুবতাদা (উদ্দেশ্য পদ)',
    roleEn: 'Subject Pronoun',
    numberBn: 'বহুবচন',
    numberEn: 'Plural',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'انتم': {
    kalima: 'pronoun',
    subBn: "দমীরে মারফু' মুনফাসিল (তোমরা)",
    subEn: '2nd Person Masc. Pl. Pronoun (You all)',
    irabBn: "মাবনী (মারফু' স্থানে)",
    irabEn: 'Mabni (Nominative)',
    roleBn: 'মুবতাদা (উদ্দেশ্য পদ)',
    roleEn: 'Subject Pronoun',
    numberBn: 'বহুবচন',
    numberEn: 'Plural',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'نحن': {
    kalima: 'pronoun',
    subBn: "দমীরে মারফু' মুনফাসিল (আমরা)",
    subEn: '1st Person Pl. Pronoun (We)',
    irabBn: "মাবনী (মারফু' স্থানে)",
    irabEn: 'Mabni (Nominative)',
    roleBn: 'মুবতাদা (উদ্দেশ্য পদ)',
    roleEn: 'Subject Pronoun',
    numberBn: 'বহুবচন',
    numberEn: 'Plural',
  },
  'انا': {
    kalima: 'pronoun',
    subBn: "দমীরে মারফু' মুনফাসিল (আমি)",
    subEn: '1st Person Sg. Pronoun (I)',
    irabBn: "মাবনী (মারফু' স্থানে)",
    irabEn: 'Mabni (Nominative)',
    roleBn: 'মুবতাদা',
    roleEn: 'Subject Pronoun',
    numberBn: 'একবচন',
    numberEn: 'Singular',
  },
  'انت': {
    kalima: 'pronoun',
    subBn: "দমীরে মারফু' মুনফাসিল (তুমি / আপনি)",
    subEn: '2nd Person Sg. Pronoun (You)',
    irabBn: "মাবনী (মারফু' স্থানে)",
    irabEn: 'Mabni (Nominative)',
    roleBn: 'মুবতাদা',
    roleEn: 'Subject Pronoun',
    numberBn: 'একবচন',
    numberEn: 'Singular',
  },
  'ذلك': {
    kalima: 'pronoun',
    subBn: 'ইসমে ইশারাহ (দূরবর্তী নির্দেশক — ঐটি)',
    subEn: 'Demonstrative Pronoun (That)',
    irabBn: 'মাবনী (অপরিবর্তনীয়)',
    irabEn: 'Mabni',
    roleBn: 'মুবতাদা / নির্দেশক পদ',
    roleEn: 'Demonstrative Subject/Object',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'تلك': {
    kalima: 'pronoun',
    subBn: 'ইসমে ইশারাহ মুআন্নাস (ঐগুলো / ঐটি)',
    subEn: 'Feminine Demonstrative Pronoun',
    irabBn: 'মাবনী',
    irabEn: 'Mabni',
    numberBn: 'একবচন / ভগ্ন বহুবচন',
    numberEn: 'Feminine Sg./Broken Pl.',
    genderBn: 'স্ত্রীলিঙ্গ',
    genderEn: 'Feminine',
  },
  'هذا': {
    kalima: 'pronoun',
    subBn: 'ইসমে ইশারাহ (নিকটবর্তী — এটি)',
    subEn: 'Demonstrative Pronoun (This)',
    irabBn: 'মাবনী',
    irabEn: 'Mabni',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'اولئك': {
    kalima: 'pronoun',
    subBn: 'ইসমে ইশারাহ জমা (দূরবর্তী বহুবচন — তারাই)',
    subEn: 'Plural Demonstrative Pronoun (Those)',
    irabBn: 'মাবনী',
    irabEn: 'Mabni',
    numberBn: 'বহুবচন',
    numberEn: 'Plural',
  },
  // High-frequency Verbs & Nouns
  'قل': {
    kalima: 'verb',
    subBn: "ফে'লে আমর (আদেশসূচক ক্রিয়া — বলো)",
    subEn: 'Imperative Verb (Say!)',
    root: 'قول',
    waznBn: 'فُلْ (আজওয়াফ ওয়াওয়ী)',
    waznEn: 'Qul (Hollow Form I)',
    irabBn: 'মাবনী আলাস-সুকূন',
    irabEn: 'Mabni (Jussive state)',
    roleBn: "ফে'লে আমর + উহ্য ফায়েল (أَنْتَ)",
    roleEn: 'Imperative Verb + Implied Subject',
    numberBn: 'একবচন (মধ্যম পুরুষ)',
    numberEn: '2nd Person Singular',
  },
  'قال': {
    kalima: 'verb',
    subBn: "ফে'লে মাযী (অতীত ক্রিয়া — বললেন)",
    subEn: 'Perfect Verb (Said)',
    root: 'قول',
    waznBn: 'فَعَلَ (আজওয়াফ ওয়াওয়ী)',
    waznEn: 'Fa‘ala (Form I Hollow)',
    irabBn: 'মাবনী আলাল-ফাতহ',
    irabEn: 'Mabni on Fatha',
    numberBn: 'একবচন (নাম পুরুষ)',
    numberEn: '3rd Person Masc. Sg.',
  },
  'قالوا': {
    kalima: 'verb',
    subBn: "ফে'লে মাযী (তারা বলল)",
    subEn: 'Perfect Verb Plural (They said)',
    root: 'قول',
    waznBn: 'فَعَلُوا',
    waznEn: 'Fa‘aloo (Form I)',
    irabBn: 'মাবনী আলাদ-দাম্ম + ওয়াও ফায়েল',
    irabEn: 'Mabni + Subject Pronoun (-oo)',
    numberBn: 'বহুবচন (নাম পুরুষ)',
    numberEn: '3rd Person Masc. Pl.',
  },
  'كان': {
    kalima: 'verb',
    subBn: "ফে'লে নাকিস (অসম্পূর্ণ ক্রিয়া — ছিলেন/হলেন)",
    subEn: 'Incomplete Verb (Kaana)',
    root: 'كون',
    waznBn: 'فَعَلَ (কানা ও তার ভগিনীসমূহ)',
    waznEn: 'Fa‘ala (Kaana Verb)',
    irabBn: 'মাবনী আলাল-ফাতহ',
    irabEn: 'Mabni on Fatha',
    roleBn: "নিজ ইসমকে মারফু' ও খবরকে মানসূব করে",
    roleEn: 'Raises subject (Ism) & puts predicate in Accusative',
    numberBn: 'একবচন',
    numberEn: '3rd Sg. Masc.',
  },
  'كانوا': {
    kalima: 'verb',
    subBn: "ফে'লে নাকিস বহুবচন (তারা ছিল)",
    subEn: 'Incomplete Verb Plural (They were)',
    root: 'كون',
    waznBn: 'فَعَلُوا',
    waznEn: 'Fa‘aloo',
    numberBn: 'বহুবচন',
    numberEn: '3rd Pl. Masc.',
  },
  'الكتاب': {
    kalima: 'noun',
    subBn: 'ইসমে মারিফাহ (কিতাব / গ্রন্থ)',
    subEn: 'Definite Noun (The Book)',
    root: 'كتب',
    waznBn: 'فِعَال',
    waznEn: 'Fi‘aal',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'هدي': {
    kalima: 'noun',
    subBn: 'ইসমে মাকসূর / মাসদার (পথনির্দেশ)',
    subEn: 'Verbal Noun (Guidance)',
    root: 'هدي',
    waznBn: 'فُعَل / فِعَل (নাকিস ইয়াঈ)',
    waznEn: 'Fu‘al (Masdar)',
    irabBn: 'তাকদীরী (মাকসূর আলিফে উহ্য ইরাব)',
    irabEn: 'Implicit case (Ism Maqsoor)',
    numberBn: 'একবচন',
    numberEn: 'Singular',
  },
  'المتقين': {
    kalima: 'noun',
    subBn: 'ইসমে ফায়েল জমা (বাবে ইফতি‘আল — মুত্তাকীগণ)',
    subEn: 'Active Participle Plural (Form VIII)',
    root: 'وقي',
    waznBn: 'مُفْتَعِلِين (বাবে ইফতি‘আল — VIII)',
    waznEn: 'Mufta‘ileen (Form VIII Pl.)',
    numberBn: 'বহুবচন (জমা)',
    numberEn: 'Plural',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'الصلاة': {
    kalima: 'noun',
    subBn: 'ইসমে মারিফাহ (নামাজ / সালাত)',
    subEn: 'Definite Feminine Noun (Prayer)',
    root: 'صلو',
    waznBn: 'فَعَلَة',
    waznEn: 'Fa‘alah',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'স্ত্রীলিঙ্গ (মুআন্নাস — ة)',
    genderEn: 'Feminine (-ah)',
  },
  'الارض': {
    kalima: 'noun',
    subBn: 'ইসমে মারিফাহ (পৃথিবী — সামাঈ মুআন্নাস)',
    subEn: 'Definite Noun (Earth — Fem.)',
    root: 'ارض',
    waznBn: 'فَعْل',
    waznEn: 'Fa‘l',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'স্ত্রীলিঙ্গ (সামাঈ মুআন্নাস)',
    genderEn: 'Feminine (by usage)',
  },
  'السماوات': {
    kalima: 'noun',
    subBn: 'জমা মুআন্নাস সালিম (আকাশমণ্ডলী)',
    subEn: 'Sound Feminine Plural (Heavens)',
    root: 'سمو',
    waznBn: 'فَعَالَات (জমা মুআন্নাস)',
    waznEn: 'Fa‘alaat (Fem. Pl.)',
    numberBn: 'বহুবচন (জমা)',
    numberEn: 'Plural',
    genderBn: 'স্ত্রীলিঙ্গ (মুআন্নাস)',
    genderEn: 'Feminine',
  },
  'الناس': {
    kalima: 'noun',
    subBn: 'ইসমে জামি’ (মানবজাতি)',
    subEn: 'Collective Noun (Mankind)',
    root: 'أنس',
    waznBn: 'فَعْل (মূল: أُنَاس)',
    waznEn: 'Collective Noun',
    numberBn: 'বহুবচন (সমষ্টিবাচক)',
    numberEn: 'Collective Plural',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'الاخره': {
    kalima: 'noun',
    subBn: 'ইসমে মারিফাহ (পরকাল)',
    subEn: 'Definite Noun (Hereafter)',
    root: 'أخر',
    waznBn: 'فَاعِلَة',
    waznEn: 'Fa‘ilah',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'স্ত্রীলিঙ্গ (মুআন্নাস)',
    genderEn: 'Feminine',
  },
  'عليم': {
    kalima: 'noun',
    subBn: 'সিফাতে মুশাব্বাহাহ (সর্বজ্ঞ)',
    subEn: 'Intensive Attribute (All-Knowing)',
    root: 'علم',
    waznBn: 'فَعِيل (সিফাত)',
    waznEn: 'Fa‘eel (Intensive)',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'حكيم': {
    kalima: 'noun',
    subBn: 'সিফাতে মুশাব্বাহাহ (প্রজ্ঞাময়)',
    subEn: 'Intensive Attribute (All-Wise)',
    root: 'حكم',
    waznBn: 'فَعِيل (সিফাত)',
    waznEn: 'Fa‘eel (Intensive)',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'غفور': {
    kalima: 'noun',
    subBn: 'সিফাতে মুবালাগাহ (অতি ক্ষমাশীল)',
    subEn: 'Intensive Adjective (Most Forgiving)',
    root: 'غفر',
    waznBn: 'فَعُول (মুবালাগাহ)',
    waznEn: 'Fa‘ool (Intensive)',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'سميع': {
    kalima: 'noun',
    subBn: 'সিফাতে মুশাব্বাহাহ (সর্বশ্রোতা)',
    subEn: 'Intensive Attribute (All-Hearing)',
    root: 'سمع',
    waznBn: 'فَعِيل',
    waznEn: 'Fa‘eel',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'بصير': {
    kalima: 'noun',
    subBn: 'সিফাতে মুশাব্বাহাহ (সর্বদ্রষ্টা)',
    subEn: 'Intensive Attribute (All-Seeing)',
    root: 'بصر',
    waznBn: 'فَعِيل',
    waznEn: 'Fa‘eel',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'قدير': {
    kalima: 'noun',
    subBn: 'সিফাতে মুশাব্বাহাহ (সর্বশক্তিমান)',
    subEn: 'Intensive Attribute (All-Capable)',
    root: 'قدر',
    waznBn: 'فَعِيل',
    waznEn: 'Fa‘eel',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'عزيز': {
    kalima: 'noun',
    subBn: 'সিফাতে মুশাব্বাহাহ (পরাক্রমশালী)',
    subEn: 'Intensive Attribute (Almighty)',
    root: 'عزز',
    waznBn: 'فَعِيل',
    waznEn: 'Fa‘eel',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'عظيم': {
    kalima: 'noun',
    subBn: 'সিফাতে মুশাব্বাহাহ (মহান)',
    subEn: 'Intensive Attribute (Supreme)',
    root: 'عظم',
    waznBn: 'فَعِيل',
    waznEn: 'Fa‘eel',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'كريم': {
    kalima: 'noun',
    subBn: 'সিফাতে মুশাব্বাহাহ (সম্মানিত ও দাতা)',
    subEn: 'Intensive Attribute (Noble)',
    root: 'كرم',
    waznBn: 'فَعِيل',
    waznEn: 'Fa‘eel',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'شيء': {
    kalima: 'noun',
    subBn: 'ইসম (বস্তু / বিষয়)',
    subEn: 'Noun (Thing)',
    root: 'شيأ',
    waznBn: 'فَعْل',
    waznEn: 'Fa‘l',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'قلب': {
    kalima: 'noun',
    subBn: 'ইসম (অন্তর / হৃদয়)',
    subEn: 'Noun (Heart)',
    root: 'قلب',
    waznBn: 'فَعْل',
    waznEn: 'Fa‘l',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'قلوب': {
    kalima: 'noun',
    subBn: 'জমা মুকাসসার (ভগ্ন বহুবচন — অন্তরসমূহ)',
    subEn: 'Broken Plural (Hearts)',
    root: 'قلب',
    waznBn: 'فُعُول',
    waznEn: 'Fu‘ool (Broken Plural)',
    numberBn: 'বহুবচন (জমা মুকাসসার)',
    numberEn: 'Broken Plural',
  },
  'نفس': {
    kalima: 'noun',
    subBn: 'ইসম (আত্মা / সত্তা — সামাঈ মুআন্নাস)',
    subEn: 'Noun (Soul / Self)',
    root: 'نفس',
    waznBn: 'فَعْل',
    waznEn: 'Fa‘l',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'স্ত্রীলিঙ্গ (মুআন্নাস)',
    genderEn: 'Feminine',
  },
  'حق': {
    kalima: 'noun',
    subBn: 'ইসম / সিফাত (সত্য / ন্যায়)',
    subEn: 'Noun (Truth)',
    root: 'حقق',
    waznBn: 'فَعْل',
    waznEn: 'Fa‘l',
    numberBn: 'একবচন',
    numberEn: 'Singular',
  },
  'نور': {
    kalima: 'noun',
    subBn: 'ইসম (আলো / জ্যোতি)',
    subEn: 'Noun (Light)',
    root: 'نور',
    waznBn: 'فُعْل',
    waznEn: 'Fu‘l',
    numberBn: 'একবচন',
    numberEn: 'Singular',
  },
  'جنة': {
    kalima: 'noun',
    subBn: 'ইসম (জান্নাত / উদ্যান)',
    subEn: 'Feminine Noun (Garden/Paradise)',
    root: 'جنن',
    waznBn: 'فَعْلَة',
    waznEn: 'Fa‘lah',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'স্ত্রীলিঙ্গ (মুআন্নাস — ة)',
    genderEn: 'Feminine',
  },
  'جنات': {
    kalima: 'noun',
    subBn: 'জমা মুআন্নাস সালিম (জান্নাতসমূহ)',
    subEn: 'Sound Feminine Plural (Gardens)',
    root: 'جنن',
    waznBn: 'فَعْلَات',
    waznEn: 'Fa‘laat',
    numberBn: 'বহুবচন (জমা)',
    numberEn: 'Plural',
    genderBn: 'স্ত্রীলিঙ্গ',
    genderEn: 'Feminine',
  },
  'نار': {
    kalima: 'noun',
    subBn: 'ইসম (আগুন — সামাঈ মুআন্নাস)',
    subEn: 'Feminine Noun (Fire)',
    root: 'نور',
    waznBn: 'فَعْل',
    waznEn: 'Fa‘l',
    numberBn: 'একবচন',
    numberEn: 'Singular',
    genderBn: 'স্ত্রীলিঙ্গ (সামাঈ মুআন্নাস)',
    genderEn: 'Feminine',
  },
  'سبيل': {
    kalima: 'noun',
    subBn: 'ইসম (পথ / পন্থা)',
    subEn: 'Noun (Way / Path)',
    root: 'سبل',
    waznBn: 'فَعِيل',
    waznEn: 'Fa‘eel',
    numberBn: 'একবচন',
    numberEn: 'Singular',
  },
  'قوم': {
    kalima: 'noun',
    subBn: 'ইসমে জামি’ (সম্প্রদায় / জাতি)',
    subEn: 'Collective Noun (People / Nation)',
    root: 'قوم',
    waznBn: 'فَعْل',
    waznEn: 'Fa‘l',
    numberBn: 'সমষ্টিবাচক বহুবচন',
    numberEn: 'Collective Plural',
  },
  'مؤمنون': {
    kalima: 'noun',
    subBn: "ইসমে ফায়েল জমা (বাবে ইফ'আল — মুমিনগণ)",
    subEn: 'Active Participle Plural (Believers)',
    root: 'أمن',
    waznBn: 'مُفْعِلُون',
    waznEn: 'Muf‘iloon (Form IV Pl.)',
    irabBn: "মারফু' (ওয়াও-নূন ـونَ প্রত্যয়)",
    irabEn: 'Marfoo‘ (Nominative -oona)',
    numberBn: 'বহুবচন (জমা)',
    numberEn: 'Plural',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
  'مؤمنين': {
    kalima: 'noun',
    subBn: "ইসমে ফায়েল জমা (বাবে ইফ'আল — মুমিনগণ)",
    subEn: 'Active Participle Plural (Believers)',
    root: 'أمن',
    waznBn: 'مُفْعِلِين',
    waznEn: 'Muf‘ileen (Form IV Pl.)',
    irabBn: 'মাজরূর / মানসূব (ইয়া-নূন ـينَ প্রত্যয়)',
    irabEn: 'Majroor / Mansoob (-eena)',
    numberBn: 'বহুবচন (জমা)',
    numberEn: 'Plural',
    genderBn: 'পুংলিঙ্গ',
    genderEn: 'Masculine',
  },
};

const HARF_JARR_SET = new Set(['في', 'من', 'الي', 'علي', 'عن', 'حتي', 'بين', 'عند', 'مع', 'لدن']);
const INNA_SISTERS_SET = new Set(['ان', 'كان', 'لكن', 'لعل', 'ليت']);
const JAZM_PARTICLES_SET = new Set(['لم', 'لما', 'ان']);

interface StrippedSegments {
  proclitics: Array<{ ar: string; bn: string; en: string; kind: 'conj' | 'prep' | 'future' | 'interrog' }>;
  hasAl: boolean;
  enclitic: { ar: string; bn: string; en: string } | null;
  corePlain: string;
}

function splitProcliticsAndEnclitics(rawUthmani: string): StrippedSegments {
  const withHamza = stripDiacriticsPreserveHamza(rawUthmani);
  const plain = stripDiacritics(rawUthmani).replace(/ة/g, 'ه');

  // Check if entire word is directly in CORE_LEXICON first
  if (CORE_LEXICON[plain]) {
    return {
      proclitics: [],
      hasAl: plain.startsWith('ال') && plain.length > 3,
      enclitic: null,
      corePlain: plain,
    };
  }

  let rem = withHamza;
  const proclitics: StrippedSegments['proclitics'] = [];

  // 1. Conjunctions و / ف / أَ (at start if word is long enough)
  if (/^[وف]/.test(rem) && rem.length >= 3) {
    const ch = rem[0];
    // Avoid stripping root waw in words like وعد / وجد / وقف / وقت / ولد / وهب if preceded by nothing and short
    const looksLikeVerbOrPrepositionPrefix =
      /^و(ب|ل|ك|ف|ال|الله|لله|ما|لا|من|في|ان|قد|ان|اذا|هم|هو|هي|انتم|نحن|ن|ت|ي|ا)/.test(rem) ||
      /^ف(ب|ل|ك|ال|الله|لله|ما|لا|من|في|ان|قد|اذا|هم|هو|ن|ت|ي|ا)/.test(rem) ||
      rem.length >= 4;
    if (looksLikeVerbOrPrepositionPrefix) {
      if (ch === 'و') {
        proclitics.push({ ar: 'وَ', bn: 'হরফে আত্বফ (এবং)', en: 'Conj. wa (and)', kind: 'conj' });
        rem = rem.slice(1);
      } else if (ch === 'ف' && !/^فعل|^فهم|^فتح|^فرض|^فاز|^فسد|^فق/.test(rem)) {
        proclitics.push({ ar: 'فَ', bn: 'হরফে আত্বফ (অতঃপর/তাই)', en: 'Conj. fa (then/so)', kind: 'conj' });
        rem = rem.slice(1);
      }
    }
  }

  // 2. Prepositions بـ / لـ / كـ or future سَـ
  const normRem = stripDiacritics(rem);
  if (normRem.length >= 3) {
    if (rem.startsWith('ب') && (/بِ/.test(rawUthmani) || normRem.startsWith('بال') || normRem.startsWith('بسم'))) {
      proclitics.push({ ar: 'بِ', bn: 'হরফে জার (দ্বারা/সাথে)', en: 'Prep. bi (with/by/in)', kind: 'prep' });
      rem = rem.slice(1);
    } else if (rem.startsWith('ل') && (/لِ|لَ|لْ/.test(rawUthmani) || normRem.startsWith('لل') || normRem.startsWith('لهم') || normRem.startsWith('لكم') || normRem.startsWith('لنا'))) {
      proclitics.push({ ar: 'لِ', bn: 'হরফে জার / তা‘লীল (জন্য)', en: 'Prep. li (for/to)', kind: 'prep' });
      rem = rem.slice(1);
    } else if (rem.startsWith('ك') && (/كَ/.test(rawUthmani) || normRem.startsWith('كال'))) {
      proclitics.push({ ar: 'كَ', bn: 'হরফে জার (মতো/সদৃশ)', en: 'Prep. ka (like/as)', kind: 'prep' });
      rem = rem.slice(1);
    } else if (rem.startsWith('س') && /^س[يتأن]/.test(normRem) && normRem.length >= 4) {
      proclitics.push({ ar: 'سَ', bn: 'হরফে ইস্তিকবাল (অদূর ভবিষ্যৎ)', en: 'Future marker sa- (will)', kind: 'future' });
      rem = rem.slice(1);
    }
  }

  // 3. Definite Article الـ (or لـ after لِ preposition e.g. للناس -> ل + ال + ناس)
  let hasAl = false;
  let remPlain = stripDiacritics(rem).replace(/ة/g, 'ه');
  if (remPlain.startsWith('ال') && remPlain.length > 4) {
    hasAl = true;
    remPlain = remPlain.slice(2);
  } else if (proclitics.some((p) => p.ar === 'لِ') && remPlain.startsWith('ل') && remPlain.length > 3) {
    hasAl = true;
    remPlain = remPlain.slice(1);
  }

  // 4. Attached Pronoun Enclitic (suffixes like كم, هم, هن, نا, ها, ه)
  let enclitic: StrippedSegments['enclitic'] = null;
  const encliticCandidates: Array<{ pat: RegExp; ar: string; bn: string; en: string }> = [
    { pat: /كما$/, ar: 'كُمَا', bn: 'যুক্ত সর্বনাম (তোমাদের দুজনের)', en: 'Attached Pronoun (you two)' },
    { pat: /هما$/, ar: 'هُمَا', bn: 'যুক্ত সর্বনাম (তাদের দুজনের)', en: 'Attached Pronoun (both of them)' },
    { pat: /كم$/, ar: 'كُمْ', bn: 'যুক্ত সর্বনাম (তোমাদের/তোমাদেরকে)', en: 'Attached Pronoun (your/you pl.)' },
    { pat: /هم$/, ar: 'هُمْ', bn: 'যুক্ত সর্বনাম (তাদের/তাদেরকে)', en: 'Attached Pronoun (their/them)' },
    { pat: /هن$/, ar: 'هُنَّ', bn: 'যুক্ত সর্বনাম (তাদের — স্ত্রীলিঙ্গ)', en: 'Attached Pronoun (their/them fem.)' },
    { pat: /كن$/, ar: 'كُنَّ', bn: 'যুক্ত সর্বনাম (তোমাদের — স্ত্রীলিঙ্গ)', en: 'Attached Pronoun (your fem. pl.)' },
    { pat: /نا$/, ar: 'نَا', bn: 'যুক্ত সর্বনাম (আমাদের/আমাদেরকে)', en: 'Attached Pronoun (our/us)' },
    { pat: /ها$/, ar: 'هَا', bn: 'যুক্ত সর্বনাম (তার/এটির — স্ত্রীলিঙ্গ)', en: 'Attached Pronoun (her/its)' },
    { pat: /ني$/, ar: 'نِي', bn: 'যুক্ত সর্বনাম (আমাকে)', en: 'Attached Pronoun (me)' },
  ];

  if (!CORE_LEXICON[remPlain]) {
    for (const cand of encliticCandidates) {
      if (cand.pat.test(remPlain) && remPlain.length - cand.ar.replace(ARABIC_DIACRITICS_RE, '').length >= 2) {
        enclitic = { ar: cand.ar, bn: cand.bn, en: cand.en };
        remPlain = remPlain.replace(cand.pat, '');
        break;
      }
    }
    // Single-letter attached pronouns ـهُ / ـهِ / ـكَ / ـكِ
    if (!enclitic && remPlain.length >= 4) {
      const lastChar = remPlain[remPlain.length - 1];
      if (lastChar === 'ه' && /[ُِ]$/.test(rawUthmani.replace(/[\u06D6-\u06ED]/g, '')) && !/ة$/.test(withHamza)) {
        enclitic = { ar: 'هُ/هِ', bn: 'যুক্ত সর্বনাম (তার/তাকে)', en: 'Attached Pronoun (his/him)' };
        remPlain = remPlain.slice(0, -1);
      } else if (lastChar === 'ك' && /[َِ]$/.test(rawUthmani.replace(/[\u06D6-\u06ED]/g, ''))) {
        enclitic = { ar: 'كَ/كِ', bn: 'যুক্ত সর্বনাম (তোমার/তোমাকে)', en: 'Attached Pronoun (your/you sg.)' };
        remPlain = remPlain.slice(0, -1);
      }
    }
  }

  return {
    proclitics,
    hasAl,
    enclitic,
    corePlain: remPlain,
  };
}

function detectArabicEndingCase(
  rawWord: string,
  prevWordPlain: string,
  enHint: string,
  hasPrepPrefix: boolean,
  isInvariableParticleOrVerb: boolean
): { irabBn: string; irabEn: string; triggerBn?: string; triggerEn?: string } {
  if (hasPrepPrefix) {
    return {
      irabBn: 'মাজরূর (যের-যুক্ত অবস্থান)',
      irabEn: 'Majroor (Genitive)',
      triggerBn: 'শব্দের শুরুতে হরফে জার যুক্ত থাকায়',
      triggerEn: 'Preceded by attached preposition',
    };
  }
  if (HARF_JARR_SET.has(prevWordPlain)) {
    return {
      irabBn: 'মাজরূর (যের-যুক্ত অবস্থান)',
      irabEn: 'Majroor (Genitive)',
      triggerBn: `পূর্ববর্তী হরফে জার (${prevWordPlain}) এর কারণে`,
      triggerEn: `Preceded by preposition (${prevWordPlain})`,
    };
  }
  if (INNA_SISTERS_SET.has(prevWordPlain)) {
    return {
      irabBn: 'মানসূব (যবর-যুক্ত অবস্থান)',
      irabEn: 'Mansoob (Accusative)',
      triggerBn: `পূর্ববর্তী হরফে মুশাব্বাহাহ (${prevWordPlain}) এর ইসম`,
      triggerEn: `Subject of particle (${prevWordPlain})`,
    };
  }
  if (JAZM_PARTICLES_SET.has(prevWordPlain)) {
    return {
      irabBn: 'মাজযূম (সাকিন / জযম অবস্থা)',
      irabEn: 'Majzoom (Jussive)',
      triggerBn: `পূর্ববর্তী জযমদানকারী হরফ (${prevWordPlain}) এর কারণে`,
      triggerEn: `Preceded by jussive particle (${prevWordPlain})`,
    };
  }

  if (isInvariableParticleOrVerb) {
    return {
      irabBn: 'মাবনী (অপরিবর্তনীয়)',
      irabEn: 'Mabni (Indeclinable)',
    };
  }

  // Inspect trailing diacritic of the word (excluding waqf signs U+06D6-U+06ED)
  const cleanMarks = (rawWord || '').replace(/[\u06D6-\u06ED\u0640]/g, '').trim();
  const tail = cleanMarks.slice(-3);

  if (/ينَ?$/.test(stripDiacritics(rawWord)) && !/دِين|مِين|عِين|حِين/.test(stripDiacritics(rawWord))) {
    return {
      irabBn: 'মানসূব বা মাজরূর (ـينَ প্রত্যয়)',
      irabEn: 'Mansoob / Majroor (-eena)',
    };
  }
  if (/ونَ$/.test(stripDiacritics(rawWord))) {
    return {
      irabBn: "মারফু' (ـونَ প্রত্যয় — কর্তৃকারক/বহুবচন)",
      irabEn: 'Marfoo‘ (-oona Nominative)',
    };
  }

  if (/[ٍِ]$/.test(cleanMarks) || /ِ/.test(tail.slice(-1))) {
    const isTanween = /ٍ/.test(cleanMarks.slice(-2));
    return {
      irabBn: isTanween
        ? 'মাজরূর (দুই যের / তানউইন — নাকিরাহ)'
        : 'মাজরূর (যের / কাসরাহ)',
      irabEn: isTanween ? 'Majroor (Genitive Tanween)' : 'Majroor (Genitive)',
    };
  }
  if (/[ٌُ]$/.test(cleanMarks) || /ُ/.test(tail.slice(-1))) {
    const isTanween = /ٌ/.test(cleanMarks.slice(-2));
    return {
      irabBn: isTanween
        ? "মারফু' (দুই পেশ / তানউইন — নাকিরাহ)"
        : "মারফু' (পেশ / দাম্মাহ)",
      irabEn: isTanween ? 'Marfoo‘ (Nominative Tanween)' : 'Marfoo‘ (Nominative)',
    };
  }
  if (/[ًَ]$/.test(cleanMarks) || /ً/.test(tail) || /َ$/.test(cleanMarks)) {
    const isTanween = /ً/.test(cleanMarks.slice(-3));
    return {
      irabBn: isTanween
        ? 'মানসূব (দুই যবর / তানউইন — কর্ম/হাল)'
        : 'মানসূব (যবর / ফাতহাহ)',
      irabEn: isTanween ? 'Mansoob (Accusative Tanween)' : 'Mansoob (Accusative)',
    };
  }
  if (/[ْۡ]$/.test(cleanMarks)) {
    return {
      irabBn: 'মাজযূম বা সাকিন-যুক্ত',
      irabEn: 'Majzoom / Sukoon ending',
    };
  }

  // Fallback clue from English WBW
  const eLow = (enHint || '').toLowerCase();
  if (/\b(of|in|by|for|to|from|upon|with)\b/.test(eLow)) {
    return {
      irabBn: 'মাজরূর (সম্বন্ধ / পরসর্গীয়)',
      irabEn: 'Majroor (Genitive context)',
    };
  }
  return {
    irabBn: 'বাক্যস্থিত অবস্থান (তাকদীরী/প্রেক্ষাপটভিত্তিক)',
    irabEn: 'Contextual grammatical case',
  };
}

function estimateRootAndBab(
  corePlain: string,
  hasAl: boolean,
  rawWord: string,
  enHint: string
): {
  kalima: 'noun' | 'verb' | 'particle';
  subBn: string;
  subEn: string;
  root?: string;
  waznBn?: string;
  waznEn?: string;
  numberBn: string;
  numberEn: string;
  genderBn: string;
  genderEn: string;
} {
  let stem = corePlain;
  let numberBn = 'একবচন (ওয়াহিদ)';
  let numberEn = 'Singular';
  let genderBn = 'পুংলিঙ্গ (মুযাক্কার)';
  let genderEn = 'Masculine';

  const eLow = (enHint || '').toLowerCase();

  // Number & Gender detection
  if (stem.endsWith('ون') || stem.endsWith('ين')) {
    numberBn = 'বহুবচন (জমা মুযাক্কার)';
    numberEn = 'Masculine Plural';
    if (stem.length > 4) stem = stem.slice(0, -2);
  } else if (stem.endsWith('ات') && stem.length > 4) {
    numberBn = 'বহুবচন (জমা মুআন্নাস)';
    numberEn = 'Feminine Plural';
    genderBn = 'স্ত্রীলিঙ্গ (মুআন্নাস)';
    genderEn = 'Feminine';
    stem = stem.slice(0, -2);
  } else if (stem.endsWith('ان') && stem.length > 4 && !/رحمان|قرآن|سبحان|برهان|سلطان|شيطان|انسان/.test(stem)) {
    numberBn = 'দ্বিবচন (তাসনিয়াহ) অথবা ফা‘লান ওযন';
    numberEn = 'Dual / -aan pattern';
  } else if (/ة$|ـة$/.test(stripDiacriticsPreserveHamza(rawWord)) || /\b(she|her|female)\b/.test(eLow)) {
    genderBn = 'স্ত্রীলিঙ্গ (মুআন্নাস — ة)';
    genderEn = 'Feminine (-ah)';
    if (stem.endsWith('ه') && stem.length >= 4) stem = stem.slice(0, -1);
  }

  // Detect Verb vs Noun
  const verbImperativeMask = /^ا[^\s]{2,}$/.test(corePlain) && /[ْۡ]$/.test(rawWord.replace(/[\u06D6-\u06ED]/g, ''));
  const hasPastPluralEnding = /(وا|تم|تن|نا)$/.test(corePlain) && !hasAl;
  const hasImperfectPrefix = /^[يتأن]/.test(corePlain) && !hasAl && !/ة$/.test(rawWord);
  const enLooksVerb =
    /\b(say|said|believe|believed|do|did|does|make|made|create|created|know|knows|knew|see|saw|give|gave|send|sent|worship|seek|guide|forgive|fear|enter|will|shall|were|was|are|is)\b/.test(eLow) &&
    !/^(of|the|a|an|in|to|for|with|and|on)\b/.test(eLow.replace(/[()]/g, '').trim());

  let kalima: 'noun' | 'verb' | 'particle' = 'noun';
  let subBn = hasAl ? 'ইসমে মারিফাহ (নির্দিষ্ট বিশেষ্য)' : 'ইসম (বিশেষ্য / বিশেষণ)';
  let subEn = hasAl ? 'Definite Noun' : 'Noun / Adjective';
  let waznBn: string | undefined;
  let waznEn: string | undefined;

  if (!hasAl && (verbImperativeMask || hasPastPluralEnding || (hasImperfectPrefix && enLooksVerb) || enLooksVerb)) {
    kalima = 'verb';
    if (verbImperativeMask || /\b(say|be|fear|worship|seek|enter|remember)\b/i.test(eLow)) {
      subBn = "ফে'লে আমর (আদেশসূচক ক্রিয়া)";
      subEn = 'Imperative Verb (Amr)';
    } else if (/^[يتأن]/.test(corePlain) && (/\b(will|shall|do|does|are|is)\b/i.test(eLow) || !hasPastPluralEnding)) {
      subBn = "ফে'লে মুযারি' (বর্তমান/ভবিষ্যৎ ক্রিয়া)";
      subEn = 'Imperfect Verb (Mudari‘)';
    } else {
      subBn = "ফে'লে মাযী (অতীত ক্রিয়া)";
      subEn = 'Perfect Verb (Madi)';
    }
    if (hasPastPluralEnding) {
      numberBn = 'বহুবচন (জমা)';
      numberEn = 'Plural';
    }
  }

  // Detect Form / Wazn
  if (stem.startsWith('است') && stem.length >= 6) {
    waznBn = "বাবে ইস্তিফ'আল (X — اسْتَفْعَلَ)";
    waznEn = 'Form X (Istaf‘ala)';
    stem = stem.slice(3);
  } else if (stem.startsWith('مست') && stem.length >= 6) {
    waznBn = "মীম-যুক্ত সিফাত / বাবে ইস্তিফ'আল (X)";
    waznEn = 'Form X Participle (Mustaf‘il)';
    stem = stem.slice(3);
  } else if (stem.startsWith('ان') && stem.length >= 5 && kalima === 'verb') {
    waznBn = "বাবে ইনফি'আল (VII — اِنْفَعَلَ)";
    waznEn = 'Form VII (Infa‘ala)';
    stem = stem.slice(2);
  } else if (stem.startsWith('م') && stem.length === 5 && stem[3] === 'و') {
    subBn = kalima === 'noun' ? 'ইসমে মাফঊল (কর্মবাচক)' : subBn;
    waznBn = 'مَفْعُول (ইসমে মাফঊল ওযন)';
    waznEn = 'Maf‘ool (Passive Participle)';
    stem = stem[1] + stem[2] + stem[4];
  } else if (stem.length === 4 && stem[1] === 'ا') {
    subBn = kalima === 'noun' ? 'ইসমে ফায়েল (কর্তাবাচক)' : subBn;
    waznBn = 'فَاعِل (ইসমে ফায়েল ওযন)';
    waznEn = 'Fa‘il (Active Participle)';
    stem = stem[0] + stem[2] + stem[3];
  } else if (stem.length === 4 && stem[2] === 'ي') {
    waznBn = 'فَعِيل (সিফাত ওযন)';
    waznEn = 'Fa‘eel (Attribute pattern)';
    stem = stem[0] + stem[1] + stem[3];
  } else if (stem.startsWith('م') && stem.length >= 4) {
    waznBn = 'مَفْعَل / مُفْعِل (মীম-প্রত্যয়িত)';
    waznEn = 'Mim-prefixed Form';
    stem = stem.slice(1);
  } else if (kalima === 'verb' && /^[يتأن]/.test(stem) && stem.length >= 4) {
    stem = stem.slice(1);
  }

  // Strip trailing verb markers
  stem = stem.replace(/(وا|تم|تن|نا|ت)$/, '');
  if (stem.startsWith('ت') && stem.length >= 5) {
    waznBn = waznBn || "বাবে তাফা‘উল / তাফা‘আল (V/VI)";
    waznEn = waznEn || 'Form V / VI';
    stem = stem.slice(1);
  }

  // Extract candidate 3-letter root
  const letters = stem.replace(/[^ابتثجحخدذرزسشصضطظعغفقكلمنهويء]/g, '');
  const root =
    letters.length === 3
      ? letters
      : letters.length > 3
      ? letters.replace(/[اوي]/g, '').slice(0, 3) || letters.slice(0, 3)
      : undefined;

  return {
    kalima,
    subBn,
    subEn,
    root: root && root.length >= 2 ? root : undefined,
    waznBn,
    waznEn,
    numberBn,
    numberEn,
    genderBn,
    genderEn,
  };
}

export function analyzeQuranicWordGrammar(
  word: QuranWord,
  verseWords: QuranWord[],
  wordIndex: number
): WordGrammarAnalysis {
  const raw = word.textUthmani || word.textIndopak || '';
  const plainFull = stripDiacritics(raw).replace(/ة/g, 'ه');
  const prevWord = wordIndex > 0 ? verseWords[wordIndex - 1] : null;
  const prevPlain = prevWord ? stripDiacritics(prevWord.textUthmani || '').replace(/ة/g, 'ه') : '';
  const enHint = word.translationEn || '';

  const seg = splitProcliticsAndEnclitics(raw);
  const directLex = CORE_LEXICON[plainFull];
  const coreLex = directLex || CORE_LEXICON[seg.corePlain];

  const hasPrepPrefix = seg.proclitics.some((p) => p.kind === 'prep');
  const isConjOnly = seg.proclitics.length > 0 && !coreLex;

  const est = coreLex
    ? {
        kalima: coreLex.kalima,
        subBn: coreLex.subBn,
        subEn: coreLex.subEn,
        root: coreLex.root,
        waznBn: coreLex.waznBn,
        waznEn: coreLex.waznEn,
        numberBn: coreLex.numberBn || 'একবচন (ওয়াহিদ)',
        numberEn: coreLex.numberEn || 'Singular',
        genderBn: coreLex.genderBn || 'পুংলিঙ্গ (মুযাক্কার)',
        genderEn: coreLex.genderEn || 'Masculine',
      }
    : estimateRootAndBab(seg.corePlain, seg.hasAl, raw, enHint);

  const kalimaLabels: Record<'noun' | 'verb' | 'particle' | 'pronoun', { bn: string; en: string }> = {
    noun: { bn: 'ইসম (বিশেষ্য / গুণ)', en: 'Ism (Noun / Adjective)' },
    verb: { bn: "ফে'ল (ক্রিয়া)", en: 'Fi‘l (Verb)' },
    particle: { bn: 'হরফ (অব্যয়)', en: 'Harf (Particle)' },
    pronoun: { bn: 'দমীর / ইশারাহ (সর্বনাম)', en: 'Pronoun / Demonstrative' },
  };

  const isInvariable = est.kalima === 'particle' || est.kalima === 'pronoun' || (est.kalima === 'verb' && /মাযী|আমর/.test(est.subBn));
  const irabInfo = coreLex?.irabBn
    ? { irabBn: coreLex.irabBn, irabEn: coreLex.irabEn || '' }
    : detectArabicEndingCase(raw, prevPlain, enHint, hasPrepPrefix, isInvariable);

  // Build Breakdown / Tarkib string
  const partsBn: string[] = [];
  const partsEn: string[] = [];
  for (const p of seg.proclitics) {
    partsBn.push(`${p.ar} (${p.bn})`);
    partsEn.push(`${p.ar} (${p.en})`);
  }
  if (seg.hasAl) {
    partsBn.push("ٱلْ (আলিফ-লাম: নির্দিষ্ট)");
    partsEn.push('al- (Definite)');
  }
  if (seg.proclitics.length > 0 || seg.hasAl || seg.enclitic) {
    partsBn.push(`${seg.corePlain} (মূল পদ)`);
    partsEn.push(`${seg.corePlain} (Stem)`);
  }
  if (seg.enclitic) {
    partsBn.push(`${seg.enclitic.ar} (${seg.enclitic.bn})`);
    partsEn.push(`${seg.enclitic.ar} (${seg.enclitic.en})`);
  }

  let nahwRoleBn = coreLex?.roleBn || '';
  let nahwRoleEn = coreLex?.roleEn || '';
  if (!nahwRoleBn) {
    if (hasPrepPrefix || HARF_JARR_SET.has(prevPlain)) {
      nahwRoleBn = irabInfo.triggerBn
        ? `${irabInfo.triggerBn} মাজরূর (সম্বন্ধ/পরসর্গ পদ)`
        : 'জার ও মাজরূর (মুতাআল্লিক)';
      nahwRoleEn = irabInfo.triggerEn || 'Prepositional Genitive';
    } else if (seg.enclitic && est.kalima === 'noun') {
      nahwRoleBn = 'মুযাফ (সম্বন্ধিত পদ) + মুযাফ ইলাইহি (যুক্ত সর্বনাম)';
      nahwRoleEn = 'Mudaf + Mudaf Ilayhi (Possessive)';
    } else if (seg.enclitic && est.kalima === 'verb') {
      nahwRoleBn = "ফে'ল (ক্রিয়া) + মাফঊল বিহী (যুক্ত কর্ম সর্বনাম)";
      nahwRoleEn = 'Verb + Attached Object Pronoun';
    } else if (/মাজরূর/.test(irabInfo.irabBn) && /\bof\b/i.test(enHint)) {
      nahwRoleBn = 'মুযাফ ইলাইহি (সম্বন্ধ পদ) অথবা সিফাত';
      nahwRoleEn = 'Mudaf Ilayhi (Genitive Construct) / Adjective';
    } else if (/মারফু'/.test(irabInfo.irabBn) && est.kalima === 'noun') {
      nahwRoleBn = 'ফায়েল (কর্তা) / মুবতাদা / খবর';
      nahwRoleEn = 'Subject (Fa‘il / Mubtada) or Predicate';
    } else if (/মানসূব/.test(irabInfo.irabBn) && est.kalima === 'noun') {
      nahwRoleBn = 'মাফঊল (কর্মপদ) / হাল / তামীয';
      nahwRoleEn = 'Object (Maf‘ool) or Adverbial Accusative';
    } else if (est.kalima === 'verb') {
      nahwRoleBn = "ফে'ল (ক্রিয়া) ও ফায়েল (কর্তা)";
      nahwRoleEn = 'Verb & Subject';
    } else {
      nahwRoleBn = isConjOnly ? 'সংযোগ ও ব্যাকরণগত সম্পর্ক' : 'বাক্যের উপাদান পদ';
      nahwRoleEn = 'Syntactic constituent';
    }
  }

  const definitenessBn =
    est.kalima === 'noun'
      ? seg.hasAl || est.subBn.includes('জালালাহ') || est.subBn.includes('মারিফাহ') || Boolean(seg.enclitic)
        ? "মা'রিফাহ (নির্দিষ্ট)"
        : /[ًٌٍ]/.test(raw)
        ? 'নাকিরাহ (অনির্দিষ্ট — তানউইন)'
        : seg.enclitic
        ? "মা'রিফাহ (ইযাফত দ্বারা নির্দিষ্ট)"
        : 'বাক্য-নির্ভর'
      : undefined;

  const definitenessEn =
    est.kalima === 'noun'
      ? seg.hasAl || est.subEn.includes('Proper') || est.subEn.includes('Definite') || Boolean(seg.enclitic)
        ? 'Definite (Ma‘rifah)'
        : /[ًٌٍ]/.test(raw)
        ? 'Indefinite (Nakirah)'
        : 'Contextual'
      : undefined;

  return {
    kalimaTypeBn: kalimaLabels[est.kalima].bn,
    kalimaTypeEn: kalimaLabels[est.kalima].en,
    kalimaSubBn: est.subBn,
    kalimaSubEn: est.subEn,
    irabBn: irabInfo.irabBn,
    irabEn: irabInfo.irabEn,
    nahwRoleBn,
    nahwRoleEn,
    rootBn: est.root ? formatRootLetters(est.root) : undefined,
    rootEn: est.root ? formatRootLetters(est.root) : undefined,
    waznBn: est.waznBn,
    waznEn: est.waznEn,
    numberBn: est.kalima !== 'particle' ? est.numberBn : undefined,
    numberEn: est.kalima !== 'particle' ? est.numberEn : undefined,
    genderBn: est.kalima !== 'particle' ? est.genderBn : undefined,
    genderEn: est.kalima !== 'particle' ? est.genderEn : undefined,
    definitenessBn,
    definitenessEn,
    breakdownBn: partsBn.length >= 2 ? partsBn.join(' + ') : undefined,
    breakdownEn: partsEn.length >= 2 ? partsEn.join(' + ') : undefined,
  };
}
