import React from 'react';
import { HeartHandshake, ScrollText } from 'lucide-react';
import { LanguageCode } from '../types/app';
import { toLocalizedDigits } from '../utils/astronomy';

interface PreludeAndRulesSectionProps {
  lang: LanguageCode;
}

export const PreludeAndRulesSection: React.FC<PreludeAndRulesSectionProps> = ({
  lang,
}) => {
  const rules = [
    {
      ruleBn: 'ক্বাফ (ق) বনাম কাফ (ك)',
      detailBn:
        'গলার ভেতরের গভীর মাখরাজ ‘ق’ কে ‘ক্ব’ এবং সাধারণ ‘ك’ কে ‘ক’ লেখা হয়েছে (যেমন: মুসতাক্বীমা)।',
    },
    {
      ruleBn: 'ত্ব (ط) এবং দ্ব (ض) — তাফখিম হরফ',
      detailBn:
        'নূরানী ধারা অনুযায়ী মোটা হরফ ‘ط’ -> ‘ত্ব’ (সিরাত্বাল) এবং ‘ض’ -> ‘দ্ব’ (ওয়ালাদ-দ্বাল্লীনা) হিসেবে লেখা হয়েছে।',
    },
    {
      ruleBn: 'জীম (ج) বনাম যাল/যা/যোয়া (ذ / ز / ظ)',
      detailBn:
        '‘ج’ এর জন্য বর্গীয় ‘জ’ এবং নরম ও শীষযুক্ত ‘ذ / ز / ظ’ হরফের জন্য অন্তঃস্থ ‘য’ ব্যবহার করা হয়েছে।',
    },
    {
      ruleBn: 'অযাচিত য-ফলা বর্জন ও শাদ্দাহ',
      detailBn:
        'বাংলা য-ফলার উচ্চারণ বিভ্রান্তি এড়াতে দ্বিত্ব ‘য’ কে ‘য্‌য’ (যেমন: আল্লাযীনা / মুয্‌যাম্মিল) লেখা হয়েছে; কেবল বৈধ ইয়া তাশদীদ ‘য়্য’ রূপে রাখা হয়েছে।',
    },
    {
      ruleBn: 'কলক্বলাহ (ق ط ب ج د) ও হসন্ত',
      detailBn:
        'সাকিনযুক্ত কলক্বলাহ হরফে প্রতিধ্বনি বোঝাতে হসন্ত (‘্‌’) ব্যবহার করা হয়েছে (যেমন: সুব্‌হান)।',
    },
    {
      ruleBn: 'ইক্বলাব ও ইদগাম (বা-গুন্নাহ / বিলা-গুন্নাহ)',
      detailBn:
        'নূন সাকিন বা তানউইনের পর ‘ب’ থাকলে ‘ম’ (ইক্বলাব); এবং ইদগাম বা-গুন্নাহ ও বিলা-গুন্নাহ (‘র/ল’) আলাদা করা হয়েছে।',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Prelude & Humble Dua Appeal */}
      <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
          <HeartHandshake className="w-5 h-5" />
          <h2 className="text-base sm:text-lg font-bold">
            {lang === 'bn'
              ? 'প্রিলুড (ভূমিকা) ও দোয়ার আবেদন'
              : 'Prelude & Humble Appeal for Dua'}
          </h2>
        </div>

        {lang === 'bn' ? (
          <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            <p>
              বিসমিল্লাহির রাহমানির রাহীম। পবিত্র আল-কোরআনুল কারীম আমাদের জীবনের সর্বোত্তম পথপ্রদর্শক। সাধারণ পাঠক ও হিফজ শিক্ষার্থীদের সুবিধার্থে{' '}
              <strong>ভার্টেক্স ইঞ্জিনিয়ারিং (Vartex Engineering)</strong> সম্পূর্ণ নিঃস্বার্থভাবে{' '}
              <strong>তাদাব্বুরুল কুরআন ও হিফজুল কুরআন</strong> অ্যাপটি নির্মাণের ক্ষুদ্র প্রয়াস নিয়েছে।
            </p>
            <p>
              যেহেতু মানুষ ভুল-ত্রুটির ঊর্ধ্বে নয়, তাই আরবি লিপি, বাংলা উচ্চারণ, অনুবাদ বা সফটওয়্যারের কোথাও কোনো অনিচ্ছাকৃত ত্রুটি চোখে পড়লে দয়া করে ক্ষমা-সুন্দর দৃষ্টিতে দেখে আমাদেরকে জানালে আমরা কৃতজ্ঞচিত্তে তা সংশোধন করে নেব—ইনশাআল্লাহ।
            </p>
            <p className="font-semibold text-emerald-900 dark:text-amber-200">
              সব পাঠক ও ব্যবহারকারীর নিকট বিনীত অনুরোধ—আপনারা নিজেদের নেক দোয়ায় ভার্টেক্স ইঞ্জিনিয়ারিং, এই অ্যাপের নির্মাতা দল, গবেষক ও সংশ্লিষ্ট সকলকে এবং আমাদের পিতা-মাতা ও পরিবারবর্গকে শামিল রাখবেন। আল্লাহ তাআলা আমাদের এই ক্ষুদ্র খেদমতকে কবুল করুন ও সদকায়ে জারিয়া হিসেবে গণ্য করুন। আমীন।
            </p>
          </div>
        ) : (
          <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            <p>
              Bismillahir Rahmanir Rahim. <strong>Tadabburul Quran &amp; Hifzul Quran</strong> is crafted by{' '}
              <strong>Vartex Engineering</strong> as a humble effort to help daily readers and memorizers connect with the Book of Allah.
            </p>
            <p>
              Human effort is never free from imperfection. If you notice any unintended error in transliteration, translation formatting, or software behavior, please inform us so we may correct it promptly, InshaAllah.
            </p>
            <p className="font-semibold text-emerald-900 dark:text-amber-200">
              We kindly request you to remember the Vartex Engineering team, contributors, and all our families in your sincere Duas. May Allah accept this humble service as Sadaqah Jariyah. Ameen.
            </p>
          </div>
        )}
      </section>

      {/* Bangla Transliteration & Tajweed Basis Note */}
      <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
          <ScrollText className="w-5 h-5" />
          <h2 className="text-base sm:text-lg font-bold">
            {lang === 'bn'
              ? 'বাংলা উচ্চারণ ও তাজউইদ নীতিমালা (ব্যবহৃত ভিত্তি নোট)'
              : 'Bangla Transliteration & Tajweed Basis Note'}
          </h2>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {lang === 'bn'
            ? 'এই অ্যাপের আরবি-থেকে-বাংলা উচ্চারণ ইঞ্জিনটি ইসলামিক ফাউন্ডেশন বাংলাদেশ এবং নূরানী কায়েদা/তাজউইদ পদ্ধতি অনুসরণ করে তৈরি করা হয়েছে, যাতে বাংলা পাঠকেরা তিলাওয়াতের মূল মাখরাজ ও তাজউইদ কাছাকাছি রাখতে পারেন:'
            : 'The app’s Bangla transliteration engine follows Islamic Foundation Bangladesh & Noorani Tajweed standards:'}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
          {rules.map((row, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 space-y-1"
            >
              <p className="font-bold text-emerald-900 dark:text-amber-300">
                {toLocalizedDigits(idx + 1, lang)}. {row.ruleBn}
              </p>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                {row.detailBn}
              </p>
            </div>
          ))}
        </div>

        <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-500/20 rounded-xl p-3">
          {lang === 'bn'
            ? 'বিশেষ দ্রষ্টব্য: পৃথিবীর কোনো ভাষার বর্ণমালাই আরবি মাখরাজের শতভাগ বিকল্প নয়। তাই সহীহ তাজউইদ শেখার জন্য অ্যাপের প্রতিটি শব্দে ও আয়াতে থাকা হারামাইন ও বিশ্ববরেণ্য ক্বারীগণের অডিও শুনে অনুশীলন করার জন্য অনুরোধ করা হচ্ছে।'
            : 'Note: No non-Arabic script captures 100% of Arabic Makharij. Always pair transliteration with the built-in Haramain Qari word-by-word audio.'}
        </p>
      </section>
    </div>
  );
};
