import React, { useEffect, useMemo, useState } from 'react';
import {
  Cloud,
  Download,
  EyeOff,
  Package,
  Radio,
  Server,
  Smartphone,
} from 'lucide-react';
import {
  HifzStorageConfig,
  HifzSubmission,
  toBnDigits,
} from '../../data/hifzDemoData';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface HifzFounderViewProps {
  submissions: HifzSubmission[];
  storageConfig: HifzStorageConfig;
  onUpdateStorageConfig: (patch: Partial<HifzStorageConfig>) => void;
  onHideFounderTabForDemo: () => void;
}

export const HifzFounderView: React.FC<HifzFounderViewProps> = ({
  submissions,
  storageConfig,
  onUpdateStorageConfig,
  onHideFounderTabForDemo,
}) => {
  const [schoolCount, setSchoolCount] = useState(25);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installNotice, setInstallNotice] = useState<string | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
        setInstallNotice('অ্যাপটি ইনস্টল হচ্ছে — মূল সফটওয়্যার ও হিফজ ডেমো একসাথে যুক্ত হয়েছে।');
      }
    } else {
      setInstallNotice(
        'নতুন ট্যাবে মূল লিংক খুলে ব্রাউজার মেনু (⋮) থেকে "Install App / Add to Home Screen" দিন অথবা ডানপাশ থেকে .ZIP ইনস্টলার ডাউনলোড করুন।'
      );
    }
  };

  const sessionTotalKb = useMemo(
    () => submissions.reduce((sum, s) => sum + s.fileSizeKb, 0),
    [submissions]
  );

  const storageCalc = useMemo(() => {
    const naiveRawMb = schoolCount * 500;
    const perSchoolServerMb = (storageConfig.retentionHours / 24) * 7.5;
    return {
      naiveRawMb,
      optimizedServerMb: Math.round(schoolCount * perSchoolServerMb),
      gdriveAudioServerMb: 0,
      perSchoolServerMb,
    };
  }, [schoolCount, storageConfig.retentionHours]);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
          ভার্টেক্স অ্যাডমিন ও স্টোরেজ স্কেলিং
        </h2>
        <button
          type="button"
          onClick={onHideFounderTabForDemo}
          className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] hover:bg-slate-100 dark:hover:bg-emerald-950/50 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <EyeOff className="w-4 h-4 shrink-0" />
          <span>প্রেজেন্টেশন মোড: এই ট্যাব লুকান</span>
        </button>
      </div>

      {/* Madrasa Name & Code */}
      <section className="bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-8">
          <label
            htmlFor="founder-madrasa-name"
            className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
          >
            মাদ্রাসা / একাডেমির নাম পরিবর্তন
          </label>
          <input
            id="founder-madrasa-name"
            type="text"
            value={storageConfig.academyNameBn}
            onChange={(e) => onUpdateStorageConfig({ academyNameBn: e.target.value })}
            className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs sm:text-sm font-medium text-slate-900 dark:text-white"
          />
        </div>
        <div className="md:col-span-4">
          <label
            htmlFor="founder-madrasa-code"
            className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
          >
            মাদ্রাসার কোড
          </label>
          <input
            id="founder-madrasa-code"
            type="text"
            value={storageConfig.academyCode}
            onChange={(e) => onUpdateStorageConfig({ academyCode: e.target.value })}
            className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs sm:text-sm font-medium text-slate-900 dark:text-white"
          />
        </div>
      </section>

      {/* Retention Rule + School Scaling Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>ভার্টেক্স সার্ভার অটো-ডিলিট রুল</span>
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed tabular-nums">
              বর্তমান সেশনে {toBnDigits(submissions.length)}টি জমার মোট সাইজ{' '}
              {(sessionTotalKb / 1024).toFixed(1)} MB। ওস্তাদ রিভিউ করার কতক্ষণ পর ভার্টেক্স সার্ভার থেকে অডিও মুছে যাবে তা নির্ধারণ করুন:
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {([24, 48, 72] as const).map((hrs) => (
              <button
                key={hrs}
                type="button"
                onClick={() => onUpdateStorageConfig({ retentionHours: hrs })}
                className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                  storageConfig.retentionHours === hrs
                    ? 'border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200'
                    : 'border-slate-200 dark:border-emerald-900/70 text-slate-700 dark:text-slate-300'
                }`}
              >
                {toBnDigits(hrs)} ঘণ্টা পর ডিলিট
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-emerald-950/60 space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>
              <strong>ধাপ ১ (শুরুতে):</strong> কোনো স্কুলকে গুগল ড্রাইভের ঝামেলা ছাড়াই ভার্টেক্স সার্ভারে ৪৮ ঘণ্টা রোলিং অটো-ডিলিটে চালান।
            </p>
            <p>
              <strong>ধাপ ২ (আর্কাইভ চাইলে):</strong> স্কুল ৬ মাস বা ১ বছরের পুরোনো অডিও আর্কাইভ চাইলে প্রিন্সিপাল প্যানেল থেকে তাদের নিজস্ব ১৫ জিবি ফ্রি Google Drive যুক্ত করে দিলে ভার্টেক্স সার্ভারে অডিও জায়গা লাগবে না।
            </p>
          </div>
        </section>

        <section className="lg:col-span-7 bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                স্কুলের সংখ্যা বাড়লে ভার্টেক্স সার্ভার স্পেসের হিসাব
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                প্রতিটি স্কুলে গড়ে ৩৫ জন ছাত্র ও দৈনিক ২.৫ মিনিট তিলাওয়াত (১৬ kbps Opus) ধরে হিসাব
              </p>
            </div>
            <div className="text-lg font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {toBnDigits(schoolCount)}টি স্কুল
            </div>
          </div>

          <div>
            <input
              type="range"
              min={1}
              max={100}
              value={schoolCount}
              onChange={(e) => setSchoolCount(Number(e.target.value))}
              className="w-full accent-emerald-700 cursor-pointer"
            />
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {[1, 10, 25, 50, 100].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setSchoolCount(num)}
                  className={`px-2.5 py-1 rounded-lg border text-xs tabular-nums cursor-pointer ${
                    schoolCount === num
                      ? 'border-emerald-700 bg-emerald-700 text-white'
                      : 'border-slate-200 dark:border-emerald-900/70 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {toBnDigits(num)}টি স্কুল
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-emerald-950/60 text-xs tabular-nums">
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">
                অটো-ডিলিট ছাড়া (১৫ দিনের পুরোনো পদ্ধতি, ~৫০০ MB/স্কুল)
              </span>
              <span className="font-semibold text-red-600 dark:text-red-400 whitespace-nowrap">
                {(storageCalc.naiveRawMb / 1024).toFixed(1)} GB ({toBnDigits(storageCalc.naiveRawMb)} MB)
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-slate-700 dark:text-slate-200 font-medium">
                ধাপ ১ (ভার্টেক্স সার্ভার · {toBnDigits(storageConfig.retentionHours)} ঘণ্টা অটো-ডিলিট · ~
                {toBnDigits(storageCalc.perSchoolServerMb)} MB/স্কুল)
              </span>
              <span className="font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                {toBnDigits(storageCalc.optimizedServerMb)} MB
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-slate-700 dark:text-slate-200 font-medium">
                ধাপ ২ (স্কুল নিজস্ব Google Drive যুক্ত করলে ভার্টেক্স সার্ভারে অডিও)
              </span>
              <span className="font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                {toBnDigits(storageCalc.gdriveAudioServerMb)} MB (টেক্সট রিপোর্ট ~২ MB/স্কুল/বছর)
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Multi-school directory table */}
      <section className="bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-5">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          মাল্টি-স্কুল স্টোরেজ ডিরেক্টরি (ম্যানেজমেন্ট প্রিভিউ)
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-emerald-950 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-3 font-semibold">মাদ্রাসা / একাডেমি</th>
                <th className="py-2.5 px-3 font-semibold">ছাত্র সংখ্যা</th>
                <th className="py-2.5 px-3 font-semibold">স্টোরেজ মাধ্যম</th>
                <th className="py-2.5 px-3 font-semibold text-right">ভার্টেক্স সার্ভারে অডিও</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/60 tabular-nums">
              <tr className="h-11">
                <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">
                  {storageConfig.academyNameBn} (বর্তমান লাইভ)
                </td>
                <td className="py-2 px-3">৩৫ জন · ৫ ওস্তাদ</td>
                <td className="py-2 px-3">
                  {storageConfig.storageMode === 'gdrive' && storageConfig.gdriveConnected ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-medium">
                      <Cloud className="w-3.5 h-3.5" />
                      নিজস্ব Google Drive ({storageConfig.gdriveEmail})
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-medium">
                      <Server className="w-3.5 h-3.5" />
                      ভার্টেক্স সার্ভার ({toBnDigits(storageConfig.retentionHours)} ঘণ্টা অটো-ডিলিট)
                    </span>
                  )}
                </td>
                <td className="py-2 px-3 text-right font-semibold text-emerald-700 dark:text-emerald-300">
                  {storageConfig.storageMode === 'gdrive' && storageConfig.gdriveConnected
                    ? '০ MB'
                    : `~${toBnDigits(Math.round((storageConfig.retentionHours / 24) * 7.5))} MB`}
                </td>
              </tr>
              <tr className="h-11 opacity-75">
                <td className="py-2 px-3 font-medium text-slate-800 dark:text-slate-200">
                  উদাহরণ: আল-হিকমাহ হিফজ মাদ্রাসা (আর্কাইভ গ্রাহক)
                </td>
                <td className="py-2 px-3">৬০ জন · ৮ ওস্তাদ</td>
                <td className="py-2 px-3 text-emerald-700 dark:text-emerald-300">
                  স্কুলের নিজস্ব Google Drive (১৫ জিবি)
                </td>
                <td className="py-2 px-3 text-right font-semibold text-emerald-700 dark:text-emerald-300">
                  ০ MB
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* White-Label Live Audio Engine Settings */}
      <section className="bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>হোয়াইট-লেবেল লাইভ অডিও রুম ইঞ্জিন (ফ্রি Jitsi / নিজস্ব Linux VPS / Google Meet)</span>
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              এখনই লগইন ও টাইম-লিমিট ছাড়া ফ্রি Jitsi অডিও ও Google Meet চলবে; ভবিষ্যতে Linux VPS-এ ডোমেইন বসালে পুরো রুম অ্যাপের ভেতরেই এম্বেড হয়ে যাবে
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#08130F] rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => onUpdateStorageConfig({ liveAudioEngine: 'jitsi-ffmuc' })}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                storageConfig.liveAudioEngine === 'jitsi-ffmuc' ||
                storageConfig.liveAudioEngine === 'livekit'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Jitsi ফ্রি অডিও (লগইন ছাড়া)
            </button>
            <button
              type="button"
              onClick={() => onUpdateStorageConfig({ liveAudioEngine: 'jitsi-vps' })}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                storageConfig.liveAudioEngine === 'jitsi-vps' ||
                storageConfig.liveAudioEngine === 'jitsi-selfhosted'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              নিজস্ব Linux VPS ডোমেইন
            </button>
            <button
              type="button"
              onClick={() => onUpdateStorageConfig({ liveAudioEngine: 'google-meet' })}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                storageConfig.liveAudioEngine === 'google-meet'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Google Meet বিকল্প
            </button>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#08130F] border border-slate-200/80 dark:border-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            <strong className="text-slate-900 dark:text-white block mb-0.5">
              ভবিষ্যৎ Linux VPS অডিও ডোমেইন (ঐচ্ছিক — পাওয়া মাত্র এখানে বসাবেন)
            </strong>
            <span>
              যেমন{' '}
              <code className="px-1.5 py-0.5 rounded bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-900">
                audio.vartexengg.com
              </code>{' '}
              দিলে অ্যাপের ভেতরেই সরাসরি লাইভ iFrame অডিও রুম চালু হবে (খালি থাকলে ফ্রি{' '}
              <strong>meet.ffmuc.net</strong> অডিও-অনলি চালু থাকবে)।
            </span>
          </div>
          <input
            type="text"
            value={storageConfig.customVpsJitsiDomain}
            onChange={(e) =>
              onUpdateStorageConfig({
                customVpsJitsiDomain: e.target.value,
                liveAudioEngine: e.target.value.trim() ? 'jitsi-vps' : 'jitsi-ffmuc',
              })
            }
            placeholder="audio.vartexengg.com"
            className="w-full sm:w-64 min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#0C1B16] text-xs font-medium text-slate-900 dark:text-white shrink-0"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#08130F] border border-slate-200/70 dark:border-emerald-950">
            <div className="font-semibold text-slate-900 dark:text-white mb-1">
              ১. ব্যান্ডউইথ ও সার্ভার লোড (১:১০ ব্যাচ)
            </div>
            <p className="leading-relaxed">
              ক্যামেরা বন্ধ থাকায় প্রতি অডিও স্ট্রিম মাত্র ১৬–২৪ kbps (~০.১৫ MB/মিনিট)। একই সময়ে ৫–৭টি ব্যাচ (৩৫–৪০ জন) চললেও মোট ট্রাফিক ১–২ Mbps-এর নিচে থাকে।
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#08130F] border border-slate-200/70 dark:border-emerald-950">
            <div className="font-semibold text-slate-900 dark:text-white mb-1">
              ২. প্রিন্সিপাল নীরব মনিটরিং (Hidden Observer)
            </div>
            <p className="leading-relaxed">
              প্রিন্সিপাল ১ ক্লিকেই ৫টি ব্যাচের চলমান ক্লাস ও ছাত্রদের পড়া দেওয়ার অবস্থা দেখতে ও শুনতে পারবেন—ওস্তাদের স্ক্রিনে কোনো বিরক্তি বা নোটিফিকেশন ছাড়াই।
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#08130F] border border-slate-200/70 dark:border-emerald-950">
            <div className="font-semibold text-slate-900 dark:text-white mb-1">
              ৩. বর্তমান অডিও মোড (
              {storageConfig.customVpsJitsiDomain.trim()
                ? 'নিজস্ব VPS'
                : storageConfig.liveAudioEngine === 'google-meet'
                  ? 'Google Meet'
                  : 'ফ্রি Jitsi (লগইন ছাড়া)'}
              )
            </div>
            <p className="leading-relaxed">
              {storageConfig.customVpsJitsiDomain.trim()
                ? `নিজস্ব ডোমেইন (${storageConfig.customVpsJitsiDomain}) যুক্ত রয়েছে—অ্যাপের ভেতরেই আনলিমিটেড ফ্রি অডিও রুম চালু হবে।`
                : 'এখনই কোনো খরচ বা লগইন ছাড়াই Jitsi ফ্রি অডিও, Google Meet ও WhatsApp-এ দুই ডিভাইস থেকে কথা বলা যাবে; Linux VPS নিলে শুধু ডোমেইন বসালেই হবে।'}
            </p>
          </div>
        </div>
      </section>

      {/* Isolated Demo Installer Download + PWA Install */}
      <section className="bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>মূল সাইট অক্ষত রেখে আলাদা ডেমো ইনস্টলার (.ZIP)</span>
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              মূল <strong>tadabbur.vartexengg.com</strong> ওয়েবসাইটের কোনো ফাইলে হাত না দিয়েই আলাদা পিসিতে বা সাবডোমেইনে হিফজ ডেমো চালান।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleInstallPwa}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-emerald-700 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>ডিভাইসে PWA ইনস্টল</span>
            </button>
            <a
              href="/downloads/tadabbur-hifz-demo-installer.zip"
              download="tadabbur-hifz-demo-installer.zip"
              className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>ইনস্টলার প্যাকেজ (.ZIP) ডাউনলোড</span>
            </a>
          </div>
        </div>

        {installNotice && (
          <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200">
            {installNotice}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-600 dark:text-slate-300">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#08130F] border border-slate-200/70 dark:border-emerald-950">
            <div className="font-semibold text-slate-900 dark:text-white mb-1">
              ১. পিসিতে ১-ক্লিক (মূল সাইট ছোঁয়া ছাড়াই)
            </div>
            <p className="leading-relaxed">
              ZIP আনজিপ করে সরাসরি হিফজ ডেমো দেখতে <strong>START-HIFZ-DEMO.bat</strong> (অথবা মূল অ্যাপসহ দেখতে <strong>START-WINDOWS.bat</strong> / <strong>START-MAC-LINUX.sh</strong>) ডাবল-ক্লিক করুন।
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#08130F] border border-slate-200/70 dark:border-emerald-950">
            <div className="font-semibold text-slate-900 dark:text-white mb-1">
              ২. আলাদা সাবডোমেইন (যেমন demo.tadabbur...)
            </div>
            <p className="leading-relaxed">
              cPanel-এ মূল <strong>public_html</strong> ফোল্ডার বাদ দিয়ে নতুন একটি সাবডোমেইনের ফোল্ডারে শুধু প্যাকেজের <strong>app/</strong>-এর ভেতরের ফাইল আপলোড করলেই হবে।
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#08130F] border border-slate-200/70 dark:border-emerald-950">
            <div className="font-semibold text-slate-900 dark:text-white mb-1">
              ৩. পিসিতে না থাকলে মোবাইলে PWA অ্যাপ
            </div>
            <p className="leading-relaxed">
              উপরের <strong>ডিভাইসে PWA ইনস্টল</strong> বাটনে চাপলে বা Chrome মেনু থেকে ইনস্টল করলে আলাদা অ্যাপ হিসেবেও ফোন/ট্যাবে চলে।
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
