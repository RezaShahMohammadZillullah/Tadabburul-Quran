export interface AzkarAudioVerseSegment {
  ch: number;
  v: number;
  wFrom?: number;
  wTo?: number;
}

export interface DailyAzkarItem {
  id: number;
  chapterId: number;
  verseNumber: number;
  verseKey: string;
  refBn: string;
  refEn: string;
  titleBn: string;
  titleEn: string;
  isExcerpt: boolean;
  audioVerses: AzkarAudioVerseSegment[];
  arabicUthmani: string;
  arabicIndopak: string;
  pronunciationBn: string;
  pronunciationEn: string;
  meaningBn: string;
  meaningEn: string;
}

export const DAILY_AZKAR: DailyAzkarItem[] = [
  {
    "id": 1,
    "chapterId": 9,
    "verseNumber": 129,
    "verseKey": "9:129",
    "refBn": "সূরা আত-তাওবাহ ৯:১২৯",
    "refEn": "At-Tawbah 9:129",
    "titleBn": "দুনিয়া ও আখিরাতের সকল দুশ্চিন্তা থেকে মুক্তির দোয়া",
    "titleEn": "Relief from All Worries of This World & Hereafter",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 9,
        "v": 129,
        "wFrom": 4
      }
    ],
    "arabicUthmani": "حَسْبِىَ ٱللَّهُ لَآ إِلَـٰهَ إِلَّا هُوَ ۖ عَلَيْهِ تَوَكَّلْتُ ۖ وَهُوَ رَبُّ ٱلْعَرْشِ ٱلْعَظِيمِ",
    "arabicIndopak": "حَسۡبِىَ اللّٰهُ ۖ  لَاۤ اِلٰهَ اِلَّا هُوَ ؕ عَلَيۡهِ تَوَكَّلۡتُ​ ؕ وَهُوَ رَبُّ الۡعَرۡشِ الۡعَظِيۡمِ‏",
    "pronunciationBn": "হাসবিয়াল্লাহু লা ইলাহা ইল্লা হুয়া, আলাইহি তাওয়াক্কালতু ওয়া হুয়া রাব্বুল আরশিল আযিম।",
    "pronunciationEn": "Hasbiyallahu la ilaha illa Huwa, 'alayhi tawakkaltu wa Huwa Rabbul-'Arshil-'Azim.",
    "meaningBn": "আমার জন্য আল্লাহ্ই যথেষ্ট, তিনি ব্যতীত অন্য কোন ইলাহ্ নাই। আমি তাহারই উপর নির্ভর করি এবং তিনি মহাআর্‌শের অধিপতি।",
    "meaningEn": "Allah is sufficient for me; there is no deity except Him. On Him I have relied, and He is the Lord of the Great Throne."
  },
  {
    "id": 2,
    "chapterId": 3,
    "verseNumber": 173,
    "verseKey": "3:173",
    "refBn": "সূরা আলে-ইমরান ৩:১৭৩",
    "refEn": "Ali Imran 3:173",
    "titleBn": "আল্লাহর ওপর পূর্ণ ভরসা ও বিপদ থেকে রক্ষার দোয়া",
    "titleEn": "Complete Trust in Allah & Protection from Harm",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 3,
        "v": 173,
        "wFrom": 14
      }
    ],
    "arabicUthmani": "حَسْبُنَا ٱللَّهُ وَنِعْمَ ٱلْوَكِيلُ",
    "arabicIndopak": "حَسۡبُنَا اللّٰهُ وَنِعۡمَ الۡوَكِيۡلُ‏",
    "pronunciationBn": "হাসবুনাল্লাহু ওয়া নি’মাল ওয়াকিল।",
    "pronunciationEn": "Hasbunallahu wa ni'mal Wakil.",
    "meaningBn": "আল্লাহ্ই আমাদের জন্য যথেষ্ট এবং তিনি কত উত্তম কর্মবিধায়ক !",
    "meaningEn": "Sufficient for us is Allah, and [He is] the best Disposer of affairs."
  },
  {
    "id": 3,
    "chapterId": 17,
    "verseNumber": 24,
    "verseKey": "17:24",
    "refBn": "সূরা বনী ইসরাঈল ১৭:২৪",
    "refEn": "Al-Isra 17:24",
    "titleBn": "পিতা-মাতার জন্য দোয়া",
    "titleEn": "Dua for Mercy upon Parents",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 17,
        "v": 24,
        "wFrom": 8
      }
    ],
    "arabicUthmani": "رَّبِّ ٱرْحَمْهُمَا كَمَا رَبَّيَانِى صَغِيرًۭا",
    "arabicIndopak": "رَّبِّ ارۡحَمۡهُمَا كَمَا رَبَّيٰنِىۡ صَغِيۡرًا ؕ‏",
    "pronunciationBn": "রাব্বির হামহুমা কামা রাব্বাইয়ানি সাগীরা।",
    "pronunciationEn": "Rabbir-hamhuma kama rabbayani saghira.",
    "meaningBn": "হে আমার প্রতিপালক! তাহাদের প্রতি দয়া কর যেভাবে শৈশবে তাহারা আমাকে প্রতিপালন করিয়াছিলেন।",
    "meaningEn": "My Lord, have mercy upon them as they brought me up when I was small."
  },
  {
    "id": 4,
    "chapterId": 20,
    "verseNumber": 114,
    "verseKey": "20:114",
    "refBn": "সূরা ত্বহা ২০:১১৪",
    "refEn": "Ta-Ha 20:114",
    "titleBn": "জ্ঞান বৃদ্ধির দোয়া",
    "titleEn": "Dua for Increase in Knowledge",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 20,
        "v": 114,
        "wFrom": 15
      }
    ],
    "arabicUthmani": "رَّبِّ زِدْنِى عِلْمًۭا",
    "arabicIndopak": "رَّبِّ زِدۡنِىۡ عِلۡمًا‏",
    "pronunciationBn": "রাব্বি যিদনি ইলমা।",
    "pronunciationEn": "Rabbi zidni 'ilma.",
    "meaningBn": "হে আমার প্রতিপালক! আমাকে জ্ঞানে সমৃদ্ধ কর।",
    "meaningEn": "My Lord, increase me in knowledge."
  },
  {
    "id": 5,
    "chapterId": 20,
    "verseNumber": 25,
    "verseKey": "20:25-28",
    "refBn": "সূরা ত্বহা ২০:২৫-২৮",
    "refEn": "Ta-Ha 20:25-28",
    "titleBn": "কাজ সহজ করা ও কথায় জড়তা দূর করার দোয়া",
    "titleEn": "Ease in Tasks, Courage & Clarity of Speech",
    "isExcerpt": false,
    "audioVerses": [
      {
        "ch": 20,
        "v": 25,
        "wFrom": 2
      },
      {
        "ch": 20,
        "v": 26
      },
      {
        "ch": 20,
        "v": 27
      },
      {
        "ch": 20,
        "v": 28
      }
    ],
    "arabicUthmani": "رَبِّ ٱشْرَحْ لِى صَدْرِى ۝ وَيَسِّرْ لِىٓ أَمْرِى ۝ وَٱحْلُلْ عُقْدَةًۭ مِّن لِّسَانِى ۝ يَفْقَهُوا۟ قَوْلِى",
    "arabicIndopak": "رَبِّ اشۡرَحۡ لِىۡ صَدۡرِىْ ۙ‏ ۝ وَيَسِّرۡ لِىۡۤ اَمۡرِىْ ۙ‏ ۝ وَاحۡلُلۡ عُقۡدَةً مِّنۡ لِّسَانِیْ ۙ‏ ۝ يَفۡقَهُوۡا قَوۡلِیْ ‏",
    "pronunciationBn": "রাব্বিশ রাহলি ছাদরি, ওয়া ইয়াসসিরলি আমরি, ওয়াহলুল উক্বদাতাম মিল লিসানি, ইয়াফক্বাহু ক্বাওলি।",
    "pronunciationEn": "Rabbish-rahli sadri, wa yassirli amri, wahlul 'uqdatan min lisani, yafqahu qawli.",
    "meaningBn": "হে আমার প্রতিপালক! আমার বক্ষ প্রশস্ত করিয়া দাও। এবং আমার কর্ম সহজ করিয়া দাও। আমার জিহ্‌বার জড়তা দূর করিয়া দাও। যাহাতে উহারা আমার কথা বুঝিতে পারে।",
    "meaningEn": "My Lord, expand for me my breast, ease for me my task, and untie the knot from my tongue that they may understand my speech."
  },
  {
    "id": 6,
    "chapterId": 43,
    "verseNumber": 13,
    "verseKey": "43:13-14",
    "refBn": "সূরা আয-যুখরুফ ৪৩:১৩-১৪",
    "refEn": "Az-Zukhruf 43:13-14",
    "titleBn": "যানবাহনে আরোহণ ও সফরের দোয়া",
    "titleEn": "Dua for Travel & Riding Vehicles",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 43,
        "v": 13,
        "wFrom": 12
      },
      {
        "ch": 43,
        "v": 14
      }
    ],
    "arabicUthmani": "سُبْحَـٰنَ ٱلَّذِى سَخَّرَ لَنَا هَـٰذَا وَمَا كُنَّا لَهُۥ مُقْرِنِينَ ۝ وَإِنَّآ إِلَىٰ رَبِّنَا لَمُنقَلِبُونَ",
    "arabicIndopak": "سُبۡحٰنَ الَّذِىۡ سَخَّرَ لَنَا هٰذَا وَمَا كُنَّا لَهٗ مُقۡرِنِيۡنَۙ‏ ۝ وَاِنَّاۤ اِلٰى رَبِّنَا لَمُنۡقَلِبُوۡنَ‏",
    "pronunciationBn": "সুবহানাল্লাযি সাখখারালানা হাযা ওয়া মা কুন্না লাহু মুক্বরিনিন, ওয়া ইন্না ইলা রাব্বিনা লামুনক্বালিবুন।",
    "pronunciationEn": "Subhanalladhi sakhkhara lana hadha wa ma kunna lahu muqrinin, wa inna ila Rabbina lamunqalibun.",
    "meaningBn": "পবিত্র ও মহান তিনি, যিনি ইহাদেরকে আমাদের বশীভূত করিয়া দিয়াছেন, যদিও আমরা সমর্থ ছিলাম না ইহাদেরকে বশীভূত করিতে। আমরা আমাদের প্রতিপালকের নিকট অবশ্যই প্রত্যাবর্তন করিব।",
    "meaningEn": "Exalted is He who has subjected this to us, and we could not have otherwise subdued it. And indeed we, to our Lord, will surely return."
  },
  {
    "id": 7,
    "chapterId": 50,
    "verseNumber": 22,
    "verseKey": "50:22",
    "refBn": "সূরা ক্বাফ ৫০:২২",
    "refEn": "Qaf 50:22",
    "titleBn": "দৃষ্টিশক্তি ও অন্তরের স্বচ্ছতার আমল",
    "titleEn": "Clarity & Sharpness of Vision",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 50,
        "v": 22,
        "wFrom": 7
      }
    ],
    "arabicUthmani": "فَكَشَفْنَا عَنكَ غِطَآءَكَ فَبَصَرُكَ ٱلْيَوْمَ حَدِيدٌۭ",
    "arabicIndopak": "فَكَشَفۡنَا عَنۡكَ غِطَآءَكَ فَبَصَرُكَ الۡيَوۡمَ حَدِيۡدٌ‏",
    "pronunciationBn": "ফাকাশাফনা আনকা গিত্বাআকা ফাবাছারুকাল ইয়াওমা হাদীদ।",
    "pronunciationEn": "Fakashafna 'anka ghita'aka fabasarukal-yawma hadid.",
    "meaningBn": "এখন আমি তোমার সম্মুখ হইতে পর্দা উন্মোচন করিয়াছি। অদ্য তোমার দৃষ্টি প্রখর।",
    "meaningEn": "We have removed from you your cover, so your sight today is sharp."
  },
  {
    "id": 8,
    "chapterId": 28,
    "verseNumber": 16,
    "verseKey": "28:16",
    "refBn": "সূরা আল-ক্বাসাস ২৮:১৬",
    "refEn": "Al-Qasas 28:16",
    "titleBn": "ভুল-ত্রুটির পর ক্ষমা প্রার্থনার দোয়া",
    "titleEn": "Dua for Forgiveness After Wrongdoing Oneself",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 28,
        "v": 16,
        "wFrom": 2,
        "wTo": 7
      }
    ],
    "arabicUthmani": "رَبِّ إِنِّى ظَلَمْتُ نَفْسِى فَٱغْفِرْ لِى",
    "arabicIndopak": "رَبِّ اِنِّىۡ ظَلَمۡتُ نَفۡسِىۡ فَاغۡفِرۡ لِىۡ",
    "pronunciationBn": "রাব্বি ইন্নি যলামতু নাফসি ফাগফিরলি।",
    "pronunciationEn": "Rabbi inni zalamtu nafsi faghfir li.",
    "meaningBn": "হে আমার প্রতিপালক! আমি তো আমার নিজের প্রতি জুলুম করিয়াছি; সুতরাং আমাকে ক্ষমা কর।",
    "meaningEn": "My Lord, indeed I have wronged myself, so forgive me."
  },
  {
    "id": 9,
    "chapterId": 21,
    "verseNumber": 87,
    "verseKey": "21:87",
    "refBn": "সূরা আল-আম্বিয়া ২১:৮৭",
    "refEn": "Al-Anbiya 21:87",
    "titleBn": "কঠিন বিপদ থেকে মুক্তির দোয়া (দোয়ায়ে ইউনুস)",
    "titleEn": "Dua of Yunus (AS) for Relief from Distress",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 21,
        "v": 87,
        "wFrom": 15
      }
    ],
    "arabicUthmani": "لَّآ إِلَـٰهَ إِلَّآ أَنتَ سُبْحَـٰنَكَ إِنِّى كُنتُ مِنَ ٱلظَّـٰلِمِينَ",
    "arabicIndopak": "لَّاۤ اِلٰهَ اِلَّاۤ اَنۡتَ سُبۡحٰنَكَ ​ۖ  اِنِّىۡ كُنۡتُ مِنَ الظّٰلِمِيۡنَ​ ۖ ​ۚ‏",
    "pronunciationBn": "লা ইলাহা ইল্লা আনতা সুবহানাকা ইন্নি কুনতু মিনায যালিমীন।",
    "pronunciationEn": "La ilaha illa Anta Subhanaka inni kuntu minaz-zalimin.",
    "meaningBn": "তুমি ব্যতীত কোন ইলাহ্ নাই ; তুমি পবিত্র, মহান ! আমি তো সীমালংঘনকারী।",
    "meaningEn": "There is no deity except You; exalted are You. Indeed, I have been of the wrongdoers."
  },
  {
    "id": 10,
    "chapterId": 21,
    "verseNumber": 83,
    "verseKey": "21:83",
    "refBn": "সূরা আল-আম্বিয়া ২১:৮৩",
    "refEn": "Al-Anbiya 21:83",
    "titleBn": "রোগব্যাধি ও কষ্ট থেকে আরোগ্যের দোয়া (দোয়ায়ে আইয়ূব)",
    "titleEn": "Dua of Ayyub (AS) for Healing & Mercy",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 21,
        "v": 83,
        "wFrom": 5
      }
    ],
    "arabicUthmani": "أَنِّى مَسَّنِىَ ٱلضُّرُّ وَأَنتَ أَرْحَمُ ٱلرَّٰحِمِينَ",
    "arabicIndopak": "اَنِّىۡ مَسَّنِىَ الضُّرُّ وَاَنۡتَ اَرۡحَمُ الرّٰحِمِيۡنَ​ ۖ​ۚ‏",
    "pronunciationBn": "আন্নি মাসসানিয়াদ দুররু ওয়া আনতা আরহামুর রাহিমীন।",
    "pronunciationEn": "Anni massaniyad-durru wa Anta Arhamur-Rahimin.",
    "meaningBn": "আমি দুঃখ - কষ্টে পড়িয়াছি, আর তুমি তো সর্বশ্রেষ্ঠ দয়ালু!",
    "meaningEn": "Indeed, adversity has touched me, and You are the Most Merciful of the merciful."
  },
  {
    "id": 11,
    "chapterId": 28,
    "verseNumber": 24,
    "verseKey": "28:24",
    "refBn": "সূরা আল-ক্বাসাস ২৮:২৪",
    "refEn": "Al-Qasas 28:24",
    "titleBn": "রিজিক ও কল্যাণ লাভের দোয়া",
    "titleEn": "Dua of Musa (AS) for Provision & Goodness",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 28,
        "v": 24,
        "wFrom": 8
      }
    ],
    "arabicUthmani": "رَبِّ إِنِّى لِمَآ أَنزَلْتَ إِلَىَّ مِنْ خَيْرٍۢ فَقِيرٌۭ",
    "arabicIndopak": "رَبِّ اِنِّىۡ لِمَاۤ اَنۡزَلۡتَ اِلَىَّ مِنۡ خَيۡرٍ فَقِيۡرٌ‏",
    "pronunciationBn": "রাব্বি ইন্নি লিমা আনযালতা ইলাইয়্যা মিন খাইরিন ফাক্বীর।",
    "pronunciationEn": "Rabbi inni lima anzalta ilayya min khayrin faqir.",
    "meaningBn": "হে আমার প্রতিপালক! তুমি আমার প্রতি যে অনুগ্রহ করিবে আমি তো তাহার কাঙ্গাল।",
    "meaningEn": "My Lord, indeed I am, for whatever good You would send down to me, in need."
  },
  {
    "id": 12,
    "chapterId": 23,
    "verseNumber": 97,
    "verseKey": "23:97-98",
    "refBn": "সূরা আল-মুমিনূন ২৩:৯৭-৯৮",
    "refEn": "Al-Mu'minun 23:97-98",
    "titleBn": "শয়তানের কুমন্ত্রণা থেকে আশ্রয়ের দোয়া",
    "titleEn": "Seeking Refuge from Whispers of Devils",
    "isExcerpt": false,
    "audioVerses": [
      {
        "ch": 23,
        "v": 97,
        "wFrom": 2
      },
      {
        "ch": 23,
        "v": 98
      }
    ],
    "arabicUthmani": "رَّبِّ أَعُوذُ بِكَ مِنْ هَمَزَٰتِ ٱلشَّيَـٰطِينِ ۝ وَأَعُوذُ بِكَ رَبِّ أَن يَحْضُرُونِ",
    "arabicIndopak": "رَّبِّ اَعُوۡذُ بِكَ مِنۡ هَمَزٰتِ الشَّيٰطِيۡنِۙ‏ ۝ وَاَعُوۡذُ بِكَ رَبِّ اَنۡ يَّحۡضُرُوۡنِ‏",
    "pronunciationBn": "রাব্বি আউযু বিকা মিন হামাযাতিশ শায়াত্বীন, ওয়া আউযু বিকা রাব্বি আইঁ ইয়াহদুরূন।",
    "pronunciationEn": "Rabbi a'udhu bika min hamazatish-shayatin, wa a'udhu bika Rabbi ay-yahdurun.",
    "meaningBn": "হে আমার প্রতিপালক! আমি তোমার আশ্রয় প্রার্থনা করি শয়তানের প্ররোচনা হইতে, হে আমার প্রতিপালক! আমি তোমার আশ্রয় প্রার্থনা করি আমার নিকট উহাদের উপস্থিতি হইতে।",
    "meaningEn": "My Lord, I seek refuge in You from the incitements of the devils, and I seek refuge in You, my Lord, lest they be present with me."
  },
  {
    "id": 13,
    "chapterId": 23,
    "verseNumber": 118,
    "verseKey": "23:118",
    "refBn": "সূরা আল-মুমিনূন ২৩:১১৮",
    "refEn": "Al-Mu'minun 23:118",
    "titleBn": "ক্ষমা ও দয়া লাভের সংক্ষিপ্ত দোয়া",
    "titleEn": "Dua for Forgiveness & Best of Mercy",
    "isExcerpt": false,
    "audioVerses": [
      {
        "ch": 23,
        "v": 118,
        "wFrom": 2
      }
    ],
    "arabicUthmani": "رَّبِّ ٱغْفِرْ وَٱرْحَمْ وَأَنتَ خَيْرُ ٱلرَّٰحِمِينَ",
    "arabicIndopak": "رَّبِّ اغۡفِرۡ وَارۡحَمۡ وَاَنۡتَ خَيۡرُ الرّٰحِمِيۡنَ‏",
    "pronunciationBn": "রাব্বিগফির ওয়ারহাম ওয়া আনতা খাইরুর রাহিমীন।",
    "pronunciationEn": "Rabbigh-fir warham wa Anta Khayrur-Rahimin.",
    "meaningBn": "হে আমার প্রতিপালক! ক্ষমা কর ও দয়া কর, তুমিই তো সর্বশ্রেষ্ঠ দয়ালু।",
    "meaningEn": "My Lord, forgive and have mercy, and You are the best of the merciful."
  },
  {
    "id": 14,
    "chapterId": 71,
    "verseNumber": 28,
    "verseKey": "71:28",
    "refBn": "সূরা নূহ ৭১:২৮",
    "refEn": "Nuh 71:28",
    "titleBn": "নিজে, পিতা-মাতা, ঘরবাসী ও মুমিনদের ক্ষমার দোয়া",
    "titleEn": "Dua of Nuh (AS) for Self, Parents & Believers",
    "isExcerpt": false,
    "audioVerses": [
      {
        "ch": 71,
        "v": 28
      }
    ],
    "arabicUthmani": "رَّبِّ ٱغْفِرْ لِى وَلِوَٰلِدَىَّ وَلِمَن دَخَلَ بَيْتِىَ مُؤْمِنًۭا وَلِلْمُؤْمِنِينَ وَٱلْمُؤْمِنَـٰتِ وَلَا تَزِدِ ٱلظَّـٰلِمِينَ إِلَّا تَبَارًۢا",
    "arabicIndopak": "رَبِّ اغۡفِرۡ لِىۡ وَلِـوَالِدَىَّ وَلِمَنۡ دَخَلَ بَيۡتِىَ مُؤۡمِنًا وَّلِلۡمُؤۡمِنِيۡنَ وَالۡمُؤۡمِنٰتِؕ وَلَا تَزِدِ الظّٰلِمِيۡنَ اِلَّا تَبَارًا‏",
    "pronunciationBn": "রাব্বিগফিরলি ওয়ালিওয়ালিদাইয়্যা ওয়ালিমান দাখালা বাইতিয়া মু’মিনাওঁ ওয়ালিল মু’মিনিনা ওয়াল মু’মিনাতি ওয়ালা তাযিদিয যালিমিনা ইল্লা তাবারা।",
    "pronunciationEn": "Rabbigh-fir li waliwalidayya waliman dakhala baytiya mu'minan walil-mu'minina wal-mu'minati wa la tazidiz-zalimina illa tabara.",
    "meaningBn": "হে আমার প্রতিপালক ! তুমি ক্ষমা কর আমাকে, আমার পিতামাতাকে এবং যাহারা মু’মিন হইয়া আমার গৃহে প্রবেশ করে তাহাদেরকে এবং মু’মিন পুরুষ ও মু’মিন নারীদেরকে ; আর জালিমদের শুধু ধ্বংসই বৃদ্ধি কর।",
    "meaningEn": "My Lord, forgive me and my parents and whoever enters my house a believer and the believing men and believing women. And do not increase the wrongdoers except in destruction."
  },
  {
    "id": 15,
    "chapterId": 23,
    "verseNumber": 29,
    "verseKey": "23:29",
    "refBn": "সূরা আল-মুমিনূন ২৩:২৯",
    "refEn": "Al-Mu'minun 23:29",
    "titleBn": "বরকতময় স্থানে অবতরণ ও নিরাপদ আশ্রয়ের দোয়া",
    "titleEn": "Dua for a Blessed Landing & Safe Arrival",
    "isExcerpt": false,
    "audioVerses": [
      {
        "ch": 23,
        "v": 29,
        "wFrom": 2
      }
    ],
    "arabicUthmani": "رَّبِّ أَنزِلْنِى مُنزَلًۭا مُّبَارَكًۭا وَأَنتَ خَيْرُ ٱلْمُنزِلِينَ",
    "arabicIndopak": "رَّبِّ اَنۡزِلۡنِىۡ مُنۡزَلًا مُّبٰـرَكًا وَّاَنۡتَ خَيۡرُ الۡمُنۡزِلِيۡنَ‏",
    "pronunciationBn": "রাব্বি আনযিলনি মুনযালাম মুবারাকাওঁ ওয়া আনতা খাইরুল মুনযিলীন।",
    "pronunciationEn": "Rabbi anzilni munzalan mubarakan wa Anta khayrul-munzilin.",
    "meaningBn": "হে আমার প্রতিপালক! আমাকে এমনভাবে অবতরণ করাও যাহা হইবে কল্যাণকর; আর তুমিই শ্রেষ্ঠ অবতরণকারী।",
    "meaningEn": "My Lord, let me land at a blessed landing place, and You are the best to accommodate us."
  },
  {
    "id": 16,
    "chapterId": 37,
    "verseNumber": 100,
    "verseKey": "37:100",
    "refBn": "সূরা আস-সাফফাত ৩৭:১০০",
    "refEn": "As-Saffat 37:100",
    "titleBn": "নেককার সন্তান লাভের দোয়া",
    "titleEn": "Dua of Ibrahim (AS) for Righteous Offspring",
    "isExcerpt": false,
    "audioVerses": [
      {
        "ch": 37,
        "v": 100
      }
    ],
    "arabicUthmani": "رَبِّ هَبْ لِى مِنَ ٱلصَّـٰلِحِينَ",
    "arabicIndopak": "رَبِّ هَبۡ لِىۡ مِنَ الصّٰلِحِيۡنَ‏",
    "pronunciationBn": "রাব্বি হাবলি মিনাস সালিহীন।",
    "pronunciationEn": "Rabbi hab li minas-salihin.",
    "meaningBn": "হে আমার প্রতিপালক! আমাকে এক সৎকর্মপরায়ণ সন্তান দান কর।",
    "meaningEn": "My Lord, grant me [a child] from among the righteous."
  },
  {
    "id": 17,
    "chapterId": 14,
    "verseNumber": 40,
    "verseKey": "14:40-41",
    "refBn": "সূরা ইব্রাহীম ১৪:৪০-৪১",
    "refEn": "Ibrahim 14:40-41",
    "titleBn": "নামায কায়েম রাখা ও নিজের, পিতা-মাতা ও মুমিনদের ক্ষমার দোয়া",
    "titleEn": "Steadfastness in Prayer & Forgiveness on Judgment Day",
    "isExcerpt": false,
    "audioVerses": [
      {
        "ch": 14,
        "v": 40
      },
      {
        "ch": 14,
        "v": 41
      }
    ],
    "arabicUthmani": "رَبِّ ٱجْعَلْنِى مُقِيمَ ٱلصَّلَوٰةِ وَمِن ذُرِّيَّتِى ۚ رَبَّنَا وَتَقَبَّلْ دُعَآءِ ۝ رَبَّنَا ٱغْفِرْ لِى وَلِوَٰلِدَىَّ وَلِلْمُؤْمِنِينَ يَوْمَ يَقُومُ ٱلْحِسَابُ",
    "arabicIndopak": "رَبِّ اجۡعَلۡنِىۡ مُقِيۡمَ الصَّلٰوةِ وَمِنۡ ذُرِّيَّتِىۡ​​ ۖ  رَبَّنَا وَتَقَبَّلۡ دُعَآءِ‏ ۝ رَبَّنَا اغۡفِرۡ لِىۡ وَلـِوَالِدَىَّ وَلِلۡمُؤۡمِنِيۡنَ يَوۡمَ يَقُوۡمُ الۡحِسَابُ‏",
    "pronunciationBn": "রাব্বিজ’আলনি মুক্বিমাস সালাতি ওয়া মিন যুররিয়্যাতি, রাব্বানা ওয়া তাক্বাব্বাল দুআ’। রাব্বানাগফির লি ওয়ালিওয়ালিদাইয়্যা ওয়ালিল মু’মিনিনা ইয়াওমা ইয়াক্বূমুল হিসাব।",
    "pronunciationEn": "Rabbij-'alni muqimas-salati wa min dhurriyyati, Rabbana wa taqabbal du'a. Rabbanaghfir li waliwalidayya walil-mu'minina yawma yaqumul-hisab.",
    "meaningBn": "হে আমার প্রতিপালক! আমাকে সালাত কায়েমকারী কর এবং আমার বংশধরদের মধ্য হইতেও। হে আমাদের প্রতিপালক! আমার প্রার্থনা কবূল কর। হে আমাদের প্রতিপালক! যেই দিন হিসাব অনুষ্ঠিত হইবে সেই দিন আমাকে, আমার পিতা - মাতাকে এবং মু’মিনগণকে ক্ষমা করিও।",
    "meaningEn": "My Lord, make me an establisher of prayer, and from my descendants. Our Lord, and accept my supplication. Our Lord, forgive me and my parents and the believers the Day the account is established."
  },
  {
    "id": 18,
    "chapterId": 27,
    "verseNumber": 19,
    "verseKey": "27:19",
    "refBn": "সূরা আন-নামল ২৭:১৯",
    "refEn": "An-Naml 27:19",
    "titleBn": "কৃতজ্ঞতা প্রকাশ ও সৎকর্ম করার তাওফিকের দোয়া",
    "titleEn": "Dua of Sulaiman (AS) for Gratitude & Righteousness",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 27,
        "v": 19,
        "wFrom": 6
      }
    ],
    "arabicUthmani": "رَبِّ أَوْزِعْنِىٓ أَنْ أَشْكُرَ نِعْمَتَكَ ٱلَّتِىٓ أَنْعَمْتَ عَلَىَّ وَعَلَىٰ وَٰلِدَىَّ وَأَنْ أَعْمَلَ صَـٰلِحًۭا تَرْضَىٰهُ وَأَدْخِلْنِى بِرَحْمَتِكَ فِى عِبَادِكَ ٱلصَّـٰلِحِينَ",
    "arabicIndopak": "رَبِّ اَوۡزِعۡنِىۡۤ اَنۡ اَشۡكُرَ نِعۡمَتَكَ الَّتِىۡۤ اَنۡعَمۡتَ عَلَىَّ وَعَلٰى وَالِدَىَّ وَاَنۡ اَعۡمَلَ صَالِحًـا تَرۡضٰٮهُ وَاَدۡخِلۡنِىۡ بِرَحۡمَتِكَ فِىۡ عِبَادِكَ الصّٰلِحِيۡنَ‏",
    "pronunciationBn": "রাব্বি আওযি’নি আন আশকুরা নি’মাতাকাল্লাতি আন’আমতা আলাইয়্যা ওয়া আলা ওয়ালিদাইয়্যা ওয়া আন আ’মালা সালিহান তারদাহু ওয়া আদখিলনি বিরাহমাতিকা ফি ইবাদিকাস সালিহীন।",
    "pronunciationEn": "Rabbi awzi'ni an ashkura ni'matakallati an'amta 'alayya wa 'ala walidayya wa an a'mala salihan tardahu wa adkhilni birahmatika fi 'ibadikas-salihin.",
    "meaningBn": "হে আমার প্রতিপালক! তুমি আমাকে সামর্থ্য দাও যাহাতে আমি তোমার প্রতি কৃতজ্ঞতা প্রকাশ করিতে পারি, আমার প্রতি ও আমার পিতামাতার প্রতি তুমি যে অনুগ্রহ করিয়াছ তাহার জন্য এবং যাহাতে আমি সৎকার্য করিতে পারি, যাহা তুমি পসন্দ কর এবং তোমার অনুগ্রহে আমাকে তোমার সৎকর্মপরায়ণ বান্দাদের শামিল কর।",
    "meaningEn": "My Lord, enable me to be grateful for Your favor which You have bestowed upon me and upon my parents and to do righteousness of which You approve. And admit me by Your mercy into the ranks of Your righteous servants."
  },
  {
    "id": 19,
    "chapterId": 28,
    "verseNumber": 21,
    "verseKey": "28:21",
    "refBn": "সূরা আল-ক্বাসাস ২৮:২১",
    "refEn": "Al-Qasas 28:21",
    "titleBn": "জালিম সম্প্রদায় থেকে রক্ষার দোয়া",
    "titleEn": "Protection from Wrongdoing People",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 28,
        "v": 21,
        "wFrom": 6
      }
    ],
    "arabicUthmani": "رَبِّ نَجِّنِى مِنَ ٱلْقَوْمِ ٱلظَّـٰلِمِينَ",
    "arabicIndopak": "رَبِّ نَجِّنِىۡ مِنَ الۡقَوۡمِ الظّٰلِمِيۡنَ‏",
    "pronunciationBn": "রাব্বি নাজ্জিনি মিনাল ক্বাওমিয যালিমীন।",
    "pronunciationEn": "Rabbi najjini minal-qawmiz-zalimin.",
    "meaningBn": "হে আমার প্রতিপালক! তুমি জালিম সম্প্রদায় হইতে আমাকে রক্ষা কর।",
    "meaningEn": "My Lord, save me from the wrongdoing people."
  },
  {
    "id": 20,
    "chapterId": 18,
    "verseNumber": 39,
    "verseKey": "18:39",
    "refBn": "সূরা আল-কাহফ ১৮:৩৯",
    "refEn": "Al-Kahf 18:39",
    "titleBn": "নিয়ামতে বরকত ও বদনজর থেকে বাঁচার দোয়া",
    "titleEn": "Blessings & Protection Against Evil Eye",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 18,
        "v": 39,
        "wFrom": 6,
        "wTo": 12
      }
    ],
    "arabicUthmani": "مَا شَآءَ ٱللَّهُ لَا قُوَّةَ إِلَّا بِٱللَّهِ ۚ",
    "arabicIndopak": "مَا شَآءَ اللّٰهُ ۙ لَا قُوَّةَ اِلَّا بِاللّٰهِ​ ۚ",
    "pronunciationBn": "মাশাআল্লাহু লা ক্বুওয়্যাতা ইল্লা বিল্লাহ।",
    "pronunciationEn": "Masha'Allahu la quwwata illa billah.",
    "meaningBn": "আল্লাহ্‌ যাহা চাহেন তাহাই হয়, আল্লাহ্‌র সাহায্য ব্যতীত কোন শক্তি নাই।",
    "meaningEn": "What Allah willed [has occurred]; there is no power except in Allah."
  },
  {
    "id": 21,
    "chapterId": 3,
    "verseNumber": 26,
    "verseKey": "3:26-27",
    "refBn": "সূরা আলে-ইমরান ৩:২৬-২৭",
    "refEn": "Ali Imran 3:26-27",
    "titleBn": "সর্বভৌমত্ব, সম্মান, রিজিক ও ঋণমুক্তির দোয়া",
    "titleEn": "Sovereignty, Honor & Limitless Provision",
    "isExcerpt": false,
    "audioVerses": [
      {
        "ch": 3,
        "v": 26
      },
      {
        "ch": 3,
        "v": 27
      }
    ],
    "arabicUthmani": "قُلِ ٱللَّهُمَّ مَـٰلِكَ ٱلْمُلْكِ تُؤْتِى ٱلْمُلْكَ مَن تَشَآءُ وَتَنزِعُ ٱلْمُلْكَ مِمَّن تَشَآءُ وَتُعِزُّ مَن تَشَآءُ وَتُذِلُّ مَن تَشَآءُ ۖ بِيَدِكَ ٱلْخَيْرُ ۖ إِنَّكَ عَلَىٰ كُلِّ شَىْءٍۢ قَدِيرٌۭ ۝ تُولِجُ ٱلَّيْلَ فِى ٱلنَّهَارِ وَتُولِجُ ٱلنَّهَارَ فِى ٱلَّيْلِ ۖ وَتُخْرِجُ ٱلْحَىَّ مِنَ ٱلْمَيِّتِ وَتُخْرِجُ ٱلْمَيِّتَ مِنَ ٱلْحَىِّ ۖ وَتَرْزُقُ مَن تَشَآءُ بِغَيْرِ حِسَابٍۢ",
    "arabicIndopak": "قُلِ اللّٰهُمَّ مٰلِكَ الۡمُلۡكِ تُؤۡتِى الۡمُلۡكَ مَنۡ تَشَآءُ وَتَنۡزِعُ الۡمُلۡكَ مِمَّنۡ تَشَآءُ وَتُعِزُّ مَنۡ تَشَآءُ وَتُذِلُّ مَنۡ تَشَآءُ​ ؕ بِيَدِكَ الۡخَيۡرُ​ؕ اِنَّكَ عَلٰى كُلِّ شَىۡءٍ قَدِيۡرٌ‏ ۝ تُوۡلِجُ الَّيۡلَ فِى النَّهَارِ وَتُوۡلِجُ النَّهَارَ فِى الَّيۡلِ​ وَتُخۡرِجُ الۡحَـىَّ مِنَ الۡمَيِّتِ وَتُخۡرِجُ الۡمَيِّتَ مِنَ الۡحَـىِّ​ وَتَرۡزُقُ مَنۡ تَشَآءُ بِغَيۡرِ حِسَابٍ‏",
    "pronunciationBn": "ক্বুলিল্লাহুম্মা মালিকাল মুলকি তু’তিল মুলকা মান তাশাউ ওয়া তানযি’উল মুলকা মিম্মান তাশাউ, ওয়া তু’ইযযু মান তাশাউ ওয়া তুযিল্লু মান তাশাউ, বিয়াদিকাল খাইরু ইন্নাকা আলা কুল্লি শাইয়িন ক্বাদীর। তুলিজুল লাইলা ফিন নাহারি ওয়া তুলিজুন নাহারা ফিল লাইলি, ওয়া তুখরিজুল হাইয়্যা মিনাল মাইয়্যিতি ওয়া তুখরিজুল মাইয়্যিতা মিনাল হাইয়্যি, ওয়া তারযুক্বু মান তাশাউ বিগাইরি হিসাব।",
    "pronunciationEn": "Qulillahumma Malikal-mulki tu'til-mulka man tasha'u wa tanzi'ul-mulka mimman tasha', wa tu'izzu man tasha'u wa tudhillu man tasha', biyadikal-khayr, innaka 'ala kulli shay'in Qadir. Tulijul-layla fin-nahari wa tulijun-nahara fil-layl, wa tukhrijul-hayya minal-mayyiti wa tukhrijul-mayyita minal-hayy, wa tarzuqu man tasha'u bighayri hisab.",
    "meaningBn": "বল, ‘হে সার্বভৌম শক্তির মালিক আল্লাহ্! তুমি যাহাকে ইচ্ছা ক্ষমতা প্রদান কর এবং যাহার নিকট হইতে ইচ্ছা ক্ষমতা কাড়িয়া লও; যাহাকে ইচ্ছা তুমি ইজ্জত দান কর, আর যাহাকে ইচ্ছা তুমি হীন কর। কল্যাণ তোমার হাতেই। নিশ্চয়ই তুমি সকল বিষয়ে সর্বশক্তিমান। ‘তুমি রাত্রিকে দিবসে পরিণত এবং দিবসকে রাত্রিতে পরিণত কর : তুমিই মৃত হইতে জীবন্তের আবির্ভাব ঘটাও, আবার জীবন্ত হইতে মৃতের আবির্ভাব ঘটাও। তুমি যাহাকে ইচ্ছা অপরিমিত জীবনোপকরণ দান কর।’",
    "meaningEn": "Say, O Allah, Owner of Sovereignty, You give sovereignty to whom You will and take sovereignty away from whom You will. You honor whom You will and humble whom You will. In Your hand is all good. Indeed, You are over all things competent. You cause night to enter day and day to enter night, bring the living out of the dead and the dead out of the living, and provide for whom You will without account."
  },
  {
    "id": 22,
    "chapterId": 6,
    "verseNumber": 17,
    "verseKey": "6:17",
    "refBn": "সূরা আল-আন’আম ৬:১৭",
    "refEn": "Al-An'am 6:17",
    "titleBn": "বিপদ দূর ও কল্যাণ লাভের একক তাওয়াক্কুল",
    "titleEn": "Only Allah Removes Adversity & Bestows Good",
    "isExcerpt": false,
    "audioVerses": [
      {
        "ch": 6,
        "v": 17
      }
    ],
    "arabicUthmani": "وَإِن يَمْسَسْكَ ٱللَّهُ بِضُرٍّۢ فَلَا كَاشِفَ لَهُۥٓ إِلَّا هُوَ ۖ وَإِن يَمْسَسْكَ بِخَيْرٍۢ فَهُوَ عَلَىٰ كُلِّ شَىْءٍۢ قَدِيرٌۭ",
    "arabicIndopak": "وَاِنۡ يَّمۡسَسۡكَ اللّٰهُ بِضُرٍّ فَلَا كَاشِفَ لَهٗۤ اِلَّا هُوَ​ؕ وَاِنۡ يَّمۡسَسۡكَ بِخَيۡرٍ فَهُوَ عَلٰى كُلِّ شَىۡءٍ قَدِيۡرٌ‏",
    "pronunciationBn": "ওয়া ইঁ ইয়ামসাসকাল্লাহু বিদুররিন ফালা কাশিফা লাহু ইল্লা হুয়া, ওয়া ইঁ ইয়ামসাসকা বিখাইরিন ফাহুয়া আলা কুল্লি শাইয়িন ক্বাদীর।",
    "pronunciationEn": "Wa iy-yamsaskallahu bidurrin fala kashifa lahu illa Huwa, wa iy-yamsaska bikhayrin fahuwa 'ala kulli shay'in Qadir.",
    "meaningBn": "আল্লাহ্ তোমাকে ক্লেশ দিলে তিনি ব্যতীত উহা মোচনকারী আর কেহ নাই। আর তিনি তোমার কল্যাণ করিলে তবে তিনিই তো সর্ববিষয়ে শক্তিমান।",
    "meaningEn": "And if Allah should touch you with adversity, there is no remover of it except Him. And if He touches you with good, then He is over all things competent."
  },
  {
    "id": 23,
    "chapterId": 10,
    "verseNumber": 107,
    "verseKey": "10:107",
    "refBn": "সূরা ইউনুস ১০:১০৭",
    "refEn": "Yunus 10:107",
    "titleBn": "ক্ষতিমুক্তি ও অপ্রতিরোধ্য অনুগ্রহ লাভের আয়াত",
    "titleEn": "Allah's Unstoppable Grace & Relief",
    "isExcerpt": false,
    "audioVerses": [
      {
        "ch": 10,
        "v": 107
      }
    ],
    "arabicUthmani": "وَإِن يَمْسَسْكَ ٱللَّهُ بِضُرٍّۢ فَلَا كَاشِفَ لَهُۥٓ إِلَّا هُوَ ۖ وَإِن يُرِدْكَ بِخَيْرٍۢ فَلَا رَآدَّ لِفَضْلِهِۦ ۚ يُصِيبُ بِهِۦ مَن يَشَآءُ مِنْ عِبَادِهِۦ ۚ وَهُوَ ٱلْغَفُورُ ٱلرَّحِيمُ",
    "arabicIndopak": "وَاِنۡ يَّمۡسَسۡكَ اللّٰهُ بِضُرٍّ فَلَا كَاشِفَ لَهٗۤ اِلَّا هُوَ ​ۚ وَاِنۡ يُّرِدۡكَ بِخَيۡرٍ فَلَا رَآدَّ لِفَضۡلِهٖ​ ؕ يُصِيۡبُ بِهٖ مَنۡ يَّشَآءُ مِنۡ عِبَادِهٖ​ ؕ وَهُوَ الۡغَفُوۡرُ الرَّحِيۡمُ‏",
    "pronunciationBn": "ওয়া ইঁ ইয়ামসাসকাল্লাহু বিদুররিন ফালা কাশিফা লাহু ইল্লা হুয়া, ওয়া ইঁ ইয়ুরিদকা বিখাইরিন ফালা রাদ্দা লিফাদলিহি; ইয়ুছীবু বিহি মাইঁ ইয়াশাউ মিন ইবাদিহি ওয়া হুওয়াল গাফূরুর রাহীম।",
    "pronunciationEn": "Wa iy-yamsaskallahu bidurrin fala kashifa lahu illa Huwa, wa iy-yuridka bikhayrin fala radda lifadlih; yusibu bihi may-yasha'u min 'ibadihi wa Huwal-Ghafurur-Rahim.",
    "meaningBn": "এবং আল্লাহ্‌ তোমাকে ক্লেশ দিলে তিনি ব্যতীত ইহা মোচনকারী আর কেহ নাই এবং আল্লাহ্‌ যদি তোমার মঙ্গল চান তবে তাঁহার অনুগ্রহ রদ করিবার কেহ নাই। তাঁহার বান্দাদের মধ্যে যাহাকে ইচ্ছা তিনি মঙ্গল দান করেন। তিনি ক্ষমাশীল, পরম দয়ালু।",
    "meaningEn": "And if Allah should touch you with adversity, there is no remover of it except Him; and if He intends for you good, then there is no repeller of His bounty. He causes it to reach whom He wills of His servants. And He is the Forgiving, the Merciful."
  },
  {
    "id": 24,
    "chapterId": 54,
    "verseNumber": 10,
    "verseKey": "54:10",
    "refBn": "সূরা আল-ক্বামার ৫৪:১০",
    "refEn": "Al-Qamar 54:10",
    "titleBn": "নিরুপায় ও অসহায় অবস্থায় আল্লাহর সাহায্য চাওয়ার দোয়া",
    "titleEn": "Dua of Nuh (AS) When Overpowered",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 54,
        "v": 10,
        "wFrom": 3
      }
    ],
    "arabicUthmani": "أَنِّى مَغْلُوبٌۭ فَٱنتَصِرْ",
    "arabicIndopak": "اَنِّىۡ مَغۡلُوۡبٌ فَانْـتَصِرۡ‏",
    "pronunciationBn": "আন্নি মাগলুবুন ফানতাসির।",
    "pronunciationEn": "Anni maghlubun fantasir.",
    "meaningBn": "আমি তো অসহায়, অতএব তুমি প্রতিবিধান কর।",
    "meaningEn": "Indeed, I am overpowered, so help [me]."
  },
  {
    "id": 25,
    "chapterId": 46,
    "verseNumber": 15,
    "verseKey": "46:15",
    "refBn": "সূরা আল-আহক্বাফ ৪৬:১৫",
    "refEn": "Al-Ahqaf 46:15",
    "titleBn": "কৃতজ্ঞতা, সৎকর্ম ও সন্তানদের সংশোধনের দোয়া",
    "titleEn": "Gratitude, Righteousness & Righteous Progeny",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 46,
        "v": 15,
        "wFrom": 22
      }
    ],
    "arabicUthmani": "رَبِّ أَوْزِعْنِىٓ أَنْ أَشْكُرَ نِعْمَتَكَ ٱلَّتِىٓ أَنْعَمْتَ عَلَىَّ وَعَلَىٰ وَٰلِدَىَّ وَأَنْ أَعْمَلَ صَـٰلِحًۭا تَرْضَىٰهُ وَأَصْلِحْ لِى فِى ذُرِّيَّتِىٓ ۖ إِنِّى تُبْتُ إِلَيْكَ وَإِنِّى مِنَ ٱلْمُسْلِمِينَ",
    "arabicIndopak": "رَبِّ اَوۡزِعۡنِىۡۤ اَنۡ اَشۡكُرَ نِعۡمَتَكَ الَّتِىۡۤ اَنۡعَمۡتَ عَلَىَّ وَعَلٰى وَالِدَىَّ وَاَنۡ اَعۡمَلَ صَالِحًا تَرۡضٰٮهُ وَاَصۡلِحۡ لِىۡ فِىۡ ذُرِّيَّتِىۡ ؕۚ اِنِّىۡ تُبۡتُ اِلَيۡكَ وَاِنِّىۡ مِنَ الۡمُسۡلِمِيۡنَ‏",
    "pronunciationBn": "রাব্বি আওযি’নি আন আশকুরা নি’মাতাকাল্লাতি আন’আমতা আলাইয়্যা ওয়া আলা ওয়ালিদাইয়্যা ওয়া আন আ’মালা সালিহান তারদাহু ওয়া আসলিহলি ফি যুররিয়্যাতি, ইন্নি তুবতু ইলাইকা ওয়া ইন্নি মিনাল মুসলিমীন।",
    "pronunciationEn": "Rabbi awzi'ni an ashkura ni'matakallati an'amta 'alayya wa 'ala walidayya wa an a'mala salihan tardahu wa aslih li fi dhurriyyati, inni tubtu ilayka wa inni minal-muslimin.",
    "meaningBn": "হে আমার প্রতিপালক ! তুমি আমাকে সামর্থ্য দাও, যাহাতে আমি তোমার প্রতি কৃতজ্ঞতা প্রকাশ করিতে পারি, আমার প্রতি ও আমার পিতা - মাতার প্রতি তুমি যে অনুগ্রহ করিয়াছ, তাহার জন্য এবং যাহাতে আমি সৎকর্ম করিতে পারি যাহা তুমি পসন্দ কর ; আমার জন্য আমার সন্তান - সন্ততিদেরকে সৎকর্মপরায়ণ কর, আমি তোমারই অভিমুখী হইলাম এবং আমি অবশ্যই আত্মসমর্পণকারীদের অন্তর্ভুক্ত।",
    "meaningEn": "My Lord, enable me to be grateful for Your favor which You have bestowed upon me and upon my parents and to work righteousness of which You will approve and make righteous for me my offspring. Indeed, I have repented to You, and indeed, I am of the Muslims."
  },
  {
    "id": 26,
    "chapterId": 30,
    "verseNumber": 17,
    "verseKey": "30:17-19",
    "refBn": "সূরা আর-রূম ৩০:১৭-১৯",
    "refEn": "Ar-Rum 30:17-19",
    "titleBn": "সকাল-সন্ধ্যার ফযিলতপূর্ণ তাসবিহ (হাদিসসম্মত আজকার)",
    "titleEn": "Morning & Evening Glorification (Sunnah Azkar)",
    "isExcerpt": false,
    "audioVerses": [
      {
        "ch": 30,
        "v": 17
      },
      {
        "ch": 30,
        "v": 18
      },
      {
        "ch": 30,
        "v": 19
      }
    ],
    "arabicUthmani": "فَسُبْحَـٰنَ ٱللَّهِ حِينَ تُمْسُونَ وَحِينَ تُصْبِحُونَ ۝ وَلَهُ ٱلْحَمْدُ فِى ٱلسَّمَـٰوَٰتِ وَٱلْأَرْضِ وَعَشِيًّۭا وَحِينَ تُظْهِرُونَ ۝ يُخْرِجُ ٱلْحَىَّ مِنَ ٱلْمَيِّتِ وَيُخْرِجُ ٱلْمَيِّتَ مِنَ ٱلْحَىِّ وَيُحْىِ ٱلْأَرْضَ بَعْدَ مَوْتِهَا ۚ وَكَذَٰلِكَ تُخْرَجُونَ",
    "arabicIndopak": "فَسُبۡحٰنَ اللّٰهِ حِيۡنَ تُمۡسُوۡنَ وَحِيۡنَ تُصۡبِحُوۡنَ‏ ۝ وَلَـهُ الۡحَمۡدُ فِىۡ السَّمٰوٰتِ وَالۡاَرۡضِ وَعَشِيًّا وَّحِيۡنَ تُظۡهِرُوۡنَ‏ ۝ يُخۡرِجُ الۡحَـىَّ مِنَ الۡمَيِّتِ وَيُخۡرِجُ الۡمَيِّتَ مِنَ الۡحَـىِّ وَيُحۡىِ الۡاَرۡضَ بَعۡدَ مَوۡتِهَا ​ؕ وَكَذٰلِكَ تُخۡرَجُوۡنَ‏",
    "pronunciationBn": "ফাসুবহানাল্লাহি হীনা তুমসূনা ওয়া হীনা তুসবিহূন। ওয়া লাহুল হামদু ফিস সামাওয়াতি ওয়াল আরদি ওয়া আশিইয়্যাও ওয়া হীনা তুযহিরূন। ইয়ুখরিজুল হাইয়্যা মিনাল মাইয়্যিতি ওয়া ইয়ুখরিজুল মাইয়্যিতা মিনাল হাইয়্যি ওয়া ইয়ুহয়িল আরদা বা’দা মাওতিহা, ওয়া কাযালিকা তুখরাজূন।",
    "pronunciationEn": "Fasubhanallahi hina tumsuna wa hina tusbihun. Wa lahul-hamdu fis-samawati wal-ardi wa 'ashiyyan wa hina tuzhirun. Yukhrijul-hayya minal-mayyiti wa yukhrijul-mayyita minal-hayyi wa yuhyil-arda ba'da mawtiha, wa kadhalika tukhrajun.",
    "meaningBn": "সুতরাং তোমরা আল্লাহ্‌র পবিত্রতা ও মহিমা ঘোষণা কর সন্ধ্যায় ও প্রভাতে - এবং অপরাহ্নে ও যোহরের সময়ে; আর আকাশমণ্ডলী ও পৃথিবীতে সকল প্রশংসা তো তাঁহারই। তিনিই মৃত হইতে জীবন্তের আবির্ভাব ঘটান এবং তিনিই জীবন্ত হইতে মৃতের আবির্ভাব ঘটান এবং ভূমিকে পুনর্জীবিত করেন উহার মৃত্যুর পর। এইভাবেই তোমরা উত্থিত হইবে।",
    "meaningEn": "So exalted is Allah when you reach the evening and when you reach the morning. And to Him is all praise throughout the heavens and the earth, at night and when you are at noon. He brings the living out of the dead and the dead out of the living and gives life to the earth after its death; and thus will you be brought out."
  },
  {
    "id": 27,
    "chapterId": 7,
    "verseNumber": 155,
    "verseKey": "7:155",
    "refBn": "সূরা আল-আ’রাফ ৭:১৫৫",
    "refEn": "Al-A'raf 7:155",
    "titleBn": "তুমি আমাদের অভিভাবক — ক্ষমা ও রহমতের দোয়া",
    "titleEn": "Our Protector — Forgive Us & Have Mercy",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 7,
        "v": 155,
        "wFrom": 34
      }
    ],
    "arabicUthmani": "أَنتَ وَلِيُّنَا فَٱغْفِرْ لَنَا وَٱرْحَمْنَا ۖ وَأَنتَ خَيْرُ ٱلْغَـٰفِرِينَ",
    "arabicIndopak": "اَنۡتَ وَلِيُّنَا فَاغۡفِرۡ لَـنَا وَارۡحَمۡنَا​ وَاَنۡتَ خَيۡرُ الۡغَافِرِيۡنَ‏",
    "pronunciationBn": "আনতা ওয়ালিয়্যুনা ফাগফির লানা ওয়ারহামনা, ওয়া আনতা খাইরুল গাফিরীন।",
    "pronunciationEn": "Anta waliyyuna faghfir lana warhamna, wa Anta khayrul-ghafirin.",
    "meaningBn": "তুমিই তো আমাদের অভিভাবক ; সুতরাং আমাদেরকে ক্ষমা কর ও আমাদের প্রতি দয়া কর এবং ক্ষমাশীলদের মধ্যে তুমিই তো শ্রেষ্ঠ।",
    "meaningEn": "You are our Protector, so forgive us and have mercy upon us; and You are the best of forgivers."
  },
  {
    "id": 28,
    "chapterId": 94,
    "verseNumber": 5,
    "verseKey": "94:5-6",
    "refBn": "সূরা আল-ইনশিরাহ ৯৪:৫-৬",
    "refEn": "Ash-Sharh 94:5-6",
    "titleBn": "কষ্টের সাথেই স্বস্তির সুসংবাদ ও সান্ত্বনার আমল",
    "titleEn": "Assurance of Relief After Hardship",
    "isExcerpt": false,
    "audioVerses": [
      {
        "ch": 94,
        "v": 5
      },
      {
        "ch": 94,
        "v": 6
      }
    ],
    "arabicUthmani": "فَإِنَّ مَعَ ٱلْعُسْرِ يُسْرًا ۝ إِنَّ مَعَ ٱلْعُسْرِ يُسْرًۭا",
    "arabicIndopak": "فَاِنَّ مَعَ الۡعُسۡرِ يُسۡرًا ۙ‏ ۝ اِنَّ مَعَ الۡعُسۡرِ يُسۡرًا ؕ‏",
    "pronunciationBn": "ফাইন্না মা’আল উসরি ইউসরা, ইন্না মা’আল উসরি ইউসরা।",
    "pronunciationEn": "Fa-inna ma'al-'usri yusra, inna ma'al-'usri yusra.",
    "meaningBn": "কষ্টের সঙ্গেই তো স্বস্তি আছে, অবশ্য কষ্টের সঙ্গেই স্বস্তি আছে।",
    "meaningEn": "For indeed, with hardship will be ease. Indeed, with hardship will be ease."
  },
  {
    "id": 29,
    "chapterId": 12,
    "verseNumber": 101,
    "verseKey": "12:101",
    "refBn": "সূরা ইউসুফ ১২:১০১",
    "refEn": "Yusuf 12:101",
    "titleBn": "ঈমানের ওপর মৃত্যু ও নেককারদের সাথী হওয়ার দোয়া",
    "titleEn": "Dua of Yusuf (AS) to Die as a Muslim & Join the Righteous",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 12,
        "v": 101,
        "wFrom": 10
      }
    ],
    "arabicUthmani": "فَاطِرَ ٱلسَّمَـٰوَٰتِ وَٱلْأَرْضِ أَنتَ وَلِىِّۦ فِى ٱلدُّنْيَا وَٱلْـَٔاخِرَةِ ۖ تَوَفَّنِى مُسْلِمًۭا وَأَلْحِقْنِى بِٱلصَّـٰلِحِينَ",
    "arabicIndopak": "فَاطِرَ السَّمٰوٰتِ وَالۡاَرۡضِ اَنۡتَ وَلِىّٖ فِى الدُّنۡيَا وَالۡاٰخِرَةِ​ ۚ تَوَفَّنِىۡ مُسۡلِمًا وَّاَلۡحِقۡنِىۡ بِالصّٰلِحِيۡنَ‏",
    "pronunciationBn": "ফাত্বিরাস সামাওয়াতি ওয়াল আরদি আনতা ওয়ালিয়্যী ফিদ দুনইয়া ওয়াল আখিরাতি, তাওয়াফফানি মুসলিমাওঁ ওয়া আলহিক্বনি বিস সালিহীন।",
    "pronunciationEn": "Fatiras-samawati wal-ardi Anta waliyyi fid-dunya wal-akhirah, tawaffani musliman wa alhiqni bis-salihin.",
    "meaningBn": "হে আকাশমণ্ডলী ও পৃথিবীর স্রষ্টা! তুমিই ইহলোক ও পরলোকে আমার অভিভাবক। তুমি আমাকে মুসলিম হিসাবে মৃত্যু দাও এবং আমাকে সৎকর্মপরায়ণদের অন্তর্ভুক্ত কর।",
    "meaningEn": "Creator of the heavens and earth, You are my protector in this world and the Hereafter. Cause me to die a Muslim and join me with the righteous."
  },
  {
    "id": 30,
    "chapterId": 11,
    "verseNumber": 47,
    "verseKey": "11:47",
    "refBn": "সূরা হূদ ১১:৪৭",
    "refEn": "Hud 11:47",
    "titleBn": "অজ্ঞতাবশত চাওয়া থেকে পানাহ ও ক্ষমা লাভের দোয়া",
    "titleEn": "Seeking Refuge from Ignorant Asking & Forgiveness",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 11,
        "v": 47,
        "wFrom": 2
      }
    ],
    "arabicUthmani": "رَبِّ إِنِّىٓ أَعُوذُ بِكَ أَنْ أَسْـَٔلَكَ مَا لَيْسَ لِى بِهِۦ عِلْمٌۭ ۖ وَإِلَّا تَغْفِرْ لِى وَتَرْحَمْنِىٓ أَكُن مِّنَ ٱلْخَـٰسِرِينَ",
    "arabicIndopak": "رَبِّ اِنِّىۡۤ اَعُوۡذُ بِكَ اَنۡ اَسۡــَٔلَكَ مَا لَـيۡسَ لِىۡ بِهٖ عِلۡمٌ​ؕ وَاِلَّا تَغۡفِرۡ لِىۡ وَتَرۡحَمۡنِىۡۤ اَكُنۡ مِّنَ الۡخٰسِرِيۡنَ‏",
    "pronunciationBn": "রাব্বি ইন্নি আউযু বিকা আন আস’আলাকা মা লাইসা লি বিহি ইলমুন, ওয়া ইল্লা তাগফিরলি ওয়া তারহামনি আকুম মিনাল খাসিরীন।",
    "pronunciationEn": "Rabbi inni a'udhu bika an as'alaka ma laysa li bihi 'ilm, wa illa taghfir li wa tarhamni akum minal-khasirin.",
    "meaningBn": "হে আমার প্রতিপালক! যে বিষয়ে আমার জ্ঞান নাই, সে বিষয়ে যাহাতে আপনাকে অনুরোধ না করি, এইজন্য আমি আপনার শরণ লইতেছি। আপনি যদি আমাকে ক্ষমা না করেন এবং আমাকে দয়া না করেন, তবে আমি ক্ষতিগ্রস্তদের অন্তর্ভুক্ত হইব।",
    "meaningEn": "My Lord, I seek refuge in You from asking that of which I have no knowledge. And unless You forgive me and have mercy upon me, I will be among the losers."
  },
  {
    "id": 31,
    "chapterId": 59,
    "verseNumber": 22,
    "verseKey": "59:22-24",
    "refBn": "সূরা আল-হাশর ৫৯:২২-২৪",
    "refEn": "Al-Hashr 59:22-24",
    "titleBn": "সূরা হাশরের শেষ ৩ আয়াত (সকাল-সন্ধ্যার শ্রেষ্ঠ আজকার)",
    "titleEn": "Last 3 Ayahs of Surah Al-Hashr (Morning & Evening Azkar)",
    "isExcerpt": false,
    "audioVerses": [
      {
        "ch": 59,
        "v": 22
      },
      {
        "ch": 59,
        "v": 23
      },
      {
        "ch": 59,
        "v": 24
      }
    ],
    "arabicUthmani": "هُوَ ٱللَّهُ ٱلَّذِى لَآ إِلَـٰهَ إِلَّا هُوَ ۖ عَـٰلِمُ ٱلْغَيْبِ وَٱلشَّهَـٰدَةِ ۖ هُوَ ٱلرَّحْمَـٰنُ ٱلرَّحِيمُ ۝ هُوَ ٱللَّهُ ٱلَّذِى لَآ إِلَـٰهَ إِلَّا هُوَ ٱلْمَلِكُ ٱلْقُدُّوسُ ٱلسَّلَـٰمُ ٱلْمُؤْمِنُ ٱلْمُهَيْمِنُ ٱلْعَزِيزُ ٱلْجَبَّارُ ٱلْمُتَكَبِّرُ ۚ سُبْحَـٰنَ ٱللَّهِ عَمَّا يُشْرِكُونَ ۝ هُوَ ٱللَّهُ ٱلْخَـٰلِقُ ٱلْبَارِئُ ٱلْمُصَوِّرُ ۖ لَهُ ٱلْأَسْمَآءُ ٱلْحُسْنَىٰ ۚ يُسَبِّحُ لَهُۥ مَا فِى ٱلسَّمَـٰوَٰتِ وَٱلْأَرْضِ ۖ وَهُوَ ٱلْعَزِيزُ ٱلْحَكِيمُ",
    "arabicIndopak": "هُوَ اللّٰهُ الَّذِىۡ لَاۤ اِلٰهَ اِلَّا هُوَ​ ۚ عٰلِمُ الۡغَيۡبِ وَالشَّهَادَةِ​ ۚ هُوَ الرَّحۡمٰنُ الرَّحِيۡمُ‏ ۝ هُوَ اللّٰهُ الَّذِىۡ لَاۤ اِلٰهَ اِلَّا هُوَ​ۚ اَلۡمَلِكُ الۡقُدُّوۡسُ السَّلٰمُ الۡمُؤۡمِنُ الۡمُهَيۡمِنُ الۡعَزِيۡزُ الۡجَـبَّارُ الۡمُتَكَبِّرُ​ؕ سُبۡحٰنَ اللّٰهِ عَمَّا يُشۡرِكُوۡنَ‏ ۝ هُوَ اللّٰهُ الۡخَـالِـقُ الۡبَارِئُ الۡمُصَوِّرُ​ لَـهُ الۡاَسۡمَآءُ الۡحُسۡنٰى​ؕ يُسَبِّحُ لَهٗ مَا فِى السَّمٰوٰتِ وَالۡاَرۡضِ​ۚ وَهُوَ الۡعَزِيۡزُ الۡحَكِيۡمُ‏",
    "pronunciationBn": "হুওয়াল্লাহুল্লাযি লা ইলাহা ইল্লা হুয়া আলিমুল গাইবি ওয়াশ শাহাদাতি হুওয়ার রাহমানুর রাহীম। হুওয়াল্লাহুল্লাযি লা ইলাহা ইল্লা হুওয়াল মালিকুল কুদ্দূসুস সালামুল মু’মিনুল মুহাইমিনুল আযীযুল জাব্বারুল মুতাকাব্বির, সুবহানাল্লাহি আম্মা ইউশরিকূন। হুওয়াল্লাহুল খালিক্বুল বারিউল মুসাউয়্যিরু লাহুল আসমাউল হুসনা, ইউসাব্বিহু লাহু মা ফিস সামাওয়াতি ওয়াল আরদি ওয়া হুওয়াল আযীযুল হাকীম।",
    "pronunciationEn": "HuwAllahu-lladhi la ilaha illa Huwa 'Alimul-ghaybi wash-shahadati Huwar-Rahmanur-Rahim. HuwAllahu-lladhi la ilaha illa Huwal-Malikul-Quddusus-Salamul-Mu'minul-Muhayminul-'Azizul-Jabbarul-Mutakabbir, SubhanAllahi 'amma yushrikun. HuwAllahu-l-Khaliqul-Bari'ul-Musawwiru lahul-Asma'ul-Husna, yusabbihu lahu ma fis-samawati wal-ardi wa Huwal-'Azizul-Hakim.",
    "meaningBn": "তিনিই আল্লাহ্‌, তিনি ব্যতীত কোন ইলাহ্ নাই, তিনি অদৃশ্য ও দৃশ্যের পরিজ্ঞাতা; তিনি দয়াময়, পরম দয়ালু। তিনিই আল্লাহ্‌, তিনি ব্যতীত কোন ইলাহ্ নাই। তিনিই অধিপতি, তিনিই পবিত্র, তিনিই শান্তি, তিনিই নিরাপত্তা বিধায়ক, তিনিই রক্ষক, তিনিই পরাক্রমশালী, তিনিই প্রবল, তিনিই অতীব মহিমান্বিত। উহারা যাহাকে শরীক স্থির করে আল্লাহ্ তাহা হইতে পবিত্র, মহান। তিনিই আল্লাহ্‌, সৃজনকর্তা, উদ্ভাবনকর্তা, রূপদাতা, তাঁহারই সকল উত্তম নাম। আকাশমণ্ডলী ও পৃথিবীতে যাহা কিছু আছে, সমস্তই তাঁহার পবিত্রতা ও মহিমা ঘোষণা করে। তিনি পরাক্রমশালী, প্রজ্ঞাময়।",
    "meaningEn": "He is Allah, other than whom there is no deity, Knower of the unseen and the witnessed; He is the Entirely Merciful, the Especially Merciful. He is Allah, the Sovereign, the Pure, the Perfection, the Grantor of Security, the Overseer, the Exalted in Might, the Compeller, the Superior; exalted is Allah above what they associate with Him. He is Allah, the Creator, the Producer, the Fashioner; to Him belong the Best Names. Whatever is in the heavens and earth is exalting Him, and He is the Exalted in Might, the Wise."
  },
  {
    "id": 32,
    "chapterId": 6,
    "verseNumber": 162,
    "verseKey": "6:162-163",
    "refBn": "সূরা আল-আন’আম ৬:১৬২-১৬৩",
    "refEn": "Al-An'am 6:162-163",
    "titleBn": "নামায, ইবাদত, জীবন ও মরণ আল্লাহর জন্য নিবেদনের দোয়া",
    "titleEn": "Complete Devotion of Prayer, Life & Death to Allah",
    "isExcerpt": true,
    "audioVerses": [
      {
        "ch": 6,
        "v": 162,
        "wFrom": 2
      },
      {
        "ch": 6,
        "v": 163
      }
    ],
    "arabicUthmani": "إِنَّ صَلَاتِى وَنُسُكِى وَمَحْيَاىَ وَمَمَاتِى لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ ۝ لَا شَرِيكَ لَهُۥ ۖ وَبِذَٰلِكَ أُمِرْتُ وَأَنَا۠ أَوَّلُ ٱلْمُسْلِمِينَ",
    "arabicIndopak": "اِنَّ صَلَاتِىۡ وَنُسُكِىۡ وَ مَحۡيَاىَ وَمَمَاتِىۡ لِلّٰهِ رَبِّ الۡعٰلَمِيۡنَۙ‏ ۝ لَا شَرِيۡكَ لَهٗ​ۚ وَبِذٰلِكَ اُمِرۡتُ وَاَنَا اَوَّلُ الۡمُسۡلِمِيۡنَ‏",
    "pronunciationBn": "ইন্না সালাতি ওয়া নুসুকি ওয়া মাহইয়ায়া ওয়া মামাতি লিল্লাহি রাব্বিল আলামীন, লা শারীকা লাহু ওয়া বিযালিকা উমিরতু ওয়া আনা আউয়্যালুল মুসলিমীন।",
    "pronunciationEn": "Inna salati wa nusuki wa mahyaya wa mamati lillahi Rabbil-'Alamin, la sharika lahu wa bidhalika umirtu wa ana awwalul-muslimin.",
    "meaningBn": "আমার সালাত, আমার ‘ইবাদত, আমার জীবন ও আমার মরণ জগতসমূহের প্রতিপালক আল্লাহ্‌রই উদ্দেশ্যে। তাঁহার কোন শরীক নাই এবং আমি ইহারই জন্য আদিষ্ট হইয়াছি এবং আমিই প্রথম মুসলিম।",
    "meaningEn": "Indeed, my prayer, my rites of sacrifice, my living and my dying are for Allah, Lord of the worlds. No partner has He. And this I have been commanded, and I am the first of the Muslims."
  }
];
