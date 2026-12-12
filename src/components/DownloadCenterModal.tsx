import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Laptop,
  Package,
  ShieldCheck,
  X,
} from 'lucide-react';
import { LanguageCode } from '../types/app';

interface DownloadCenterModalProps {
  lang: LanguageCode;
  open: boolean;
  onClose: () => void;
  onOpenEnterpriseDemo?: () => void;
  showEnterpriseDownloads?: boolean;
}

export const DownloadCenterModal: React.FC<DownloadCenterModalProps> = ({
  lang,
  open,
  onClose,
  onOpenEnterpriseDemo,
  showEnterpriseDownloads = false,
}) => {
  const [roadmapText, setRoadmapText] = useState<string>('');
  const [showRoadmapPreview, setShowRoadmapPreview] = useState(false);
  const [loadingRoadmap, setLoadingRoadmap] = useState(false);

  useEffect(() => {
    if (!open || !showRoadmapPreview || roadmapText) return;
    let active = true;
    setLoadingRoadmap(true);
    fetch('/Tadabburul-Quran-Feature-Roadmap-Summary.md')
      .then((res) => (res.ok ? res.text() : Promise.reject(new Error('Failed to load'))))
      .then((text) => {
        if (active) setRoadmapText(text);
      })
      .catch(() => {
        if (active) {
          setRoadmapText(
            'Unable to preview inline here. Use the Download (.md) button above to open locally.'
          );
        }
      })
      .finally(() => {
        if (active) setLoadingRoadmap(false);
      });
    return () => {
      active = false;
    };
  }, [open, showRoadmapPreview, roadmapText]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'bn' ? 'ডাউনলোড ও রোডম্যাপ সেন্টার' : 'Download & Roadmap Center'}
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-3xl bg-white dark:bg-[#0D1E19] border border-emerald-950/15 dark:border-amber-200/20 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-[#064E3B] via-[#065F46] to-[#0B3B30] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <Package className="w-5 h-5 text-amber-200" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold leading-snug">
                {lang === 'bn'
                  ? 'ডাউনলোড ও রোডম্যাপ সেন্টার — তাদাব্বুরুল কুরআন'
                  : 'Download & Roadmap Center — Tadabburul Quran'}
              </h2>
              <p className="text-[11px] sm:text-xs text-emerald-100/85">
                {lang === 'bn'
                  ? 'স্ট্যান্ডার্ড cPanel প্যাক, এন্টারপ্রাইজ ল্যাপটপ ইনস্টলার এবং ইংরেজি রোডম্যাপ গাইড'
                  : 'Standard cPanel pack, Enterprise laptop demo installer & English Roadmap Summary'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Card 1: Standard cPanel ZIP */}
          <div className="rounded-2xl border border-emerald-700/25 dark:border-emerald-300/20 bg-emerald-50/70 dark:bg-emerald-950/35 p-4 space-y-2.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 max-w-xl">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? '১. স্ট্যান্ডার্ড এডিশন (cPanel লাইভ আপডেট .zip)'
                      : '1. Standard Edition (cPanel Live Update .zip)'}
                  </span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {lang === 'bn'
                    ? 'আপনার cPanel-এর public_html/web-app/ ফোল্ডারে আপলোড করে সরাসরি আনজিপ করুন। বিদ্যমান UI/UX ও কম্পাস অপরিবর্তিত থাকবে এবং আপনার পুরনো azkar-audio/bn/*.mp3 ফাইলগুলো মোটেও ওভাররাইট হবে না।'
                    : 'Upload to public_html/web-app/ in cPanel and extract directly. Preserves existing UI/UX, compass, and live azkar-audio/bn/*.mp3 files untouched.'}
                </p>
              </div>
              <a
                href="/downloads/tadabburul-quran-app-pack.zip"
                download="tadabburul-quran-app-pack.zip"
                className="min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-2 shrink-0 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>tadabburul-quran-app-pack.zip</span>
              </a>
            </div>
          </div>

          {showEnterpriseDownloads && (
            <div className="rounded-2xl border border-amber-500/35 dark:border-amber-300/25 bg-amber-50/75 dark:bg-amber-950/30 p-4 space-y-2.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 max-w-xl">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-300">
                  <Laptop className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? '২. এন্টারপ্রাইজ ও হিফজ অ্যাকাডেমি (ল্যাপটপ লোকাল ইনস্টলার .zip)'
                      : '2. Enterprise & Hifz Academy (Local Laptop Installer .zip)'}
                  </span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {lang === 'bn'
                    ? 'ল্যাপটপে আনজিপ করে INSTALL-AND-RUN-WINDOWS.bat অথবা START-HIFZ-DEMO.bat ডাবল-ক্লিক করলেই সরাসরি ৪-প্যানেল হিফজ একাডেমি (http://127.0.0.1:3250/?demo=hifz) চালু হবে।'
                    : 'Extract on your laptop and double-click INSTALL-AND-RUN-WINDOWS.bat or START-HIFZ-DEMO.bat to launch the 4-panel Hifz Academy (http://127.0.0.1:3250/?demo=hifz) immediately.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href="/downloads/tadabburul-quran-enterprise-academy-local.zip"
                  download="tadabburul-quran-enterprise-academy-local.zip"
                  className="min-h-[42px] px-4 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold inline-flex items-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>tadabburul-quran-enterprise-academy-local.zip</span>
                </a>
                {onOpenEnterpriseDemo && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenEnterpriseDemo();
                    }}
                    className="min-h-[42px] px-3.5 rounded-xl border border-amber-600/35 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'অ্যাকাডেমি ডেমো' : 'Preview Demo'}</span>
                  </button>
                )}
              </div>
            </div>
            </div>
          )}

          {/* Card 3: English Feature & Roadmap Summary */}
          <div className="rounded-2xl border border-emerald-950/15 dark:border-white/15 bg-slate-50/90 dark:bg-[#10261F] p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 max-w-xl">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                  <FileText className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? '৩. পূর্ণাঙ্গ ফিচার ও রোডম্যাপ সামারি ডকুমেন্ট (ইংরেজি .md)'
                      : '3. Complete Feature & Roadmap Summary Document (.md)'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {lang === 'bn'
                    ? 'অ্যাপের সব বিদ্যমান ফিচার (✅), সম্পন্ন হওয়া সমাধান ও নতুন ফিচার, ভবিষ্যৎ পরিকল্পনা (📋), এবং নিরাপদ cPanel রোলব্যাক পদ্ধতি।'
                    : 'All existing live features (✅), fixes & upgrades shipped in this release, future roadmap (📋), and safe cPanel rollback steps.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href="/Tadabburul-Quran-Feature-Roadmap-Summary.md"
                  download="Tadabburul-Quran-Feature-Roadmap-Summary.md"
                  className="min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'ডকুমেন্ট ডাউনলোড (.md)' : 'Download Summary (.md)'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setShowRoadmapPreview((v) => !v)}
                  className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-white/20 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>
                    {showRoadmapPreview
                      ? lang === 'bn'
                        ? 'প্রিভিউ লুকান'
                        : 'Hide Preview'
                      : lang === 'bn'
                        ? 'এখানে পড়ুন'
                        : 'Read Here'}
                  </span>
                </button>
              </div>
            </div>

            {showRoadmapPreview && (
              <div className="rounded-xl bg-white dark:bg-[#07110E] border border-emerald-950/10 dark:border-white/10 p-3.5 max-h-64 overflow-y-auto">
                {loadingRoadmap ? (
                  <p className="text-xs text-slate-500">Loading document...</p>
                ) : (
                  <pre className="whitespace-pre-wrap text-[11px] sm:text-xs font-mono text-slate-800 dark:text-slate-200 leading-relaxed">
                    {roadmapText}
                  </pre>
                )}
              </div>
            )}
          </div>

          {/* Card 4: GitHub Complete Source Backup */}
          <div className="rounded-2xl border border-emerald-950/10 dark:border-white/10 bg-white dark:bg-[#0B1915] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              <strong className="text-slate-800 dark:text-white">
                {lang === 'bn' ? '৪. সম্পূর্ণ সোর্স কোড ব্যাকআপ (GitHub): ' : '4. Complete Source Backup (GitHub): '}
              </strong>
              <span>
                {lang === 'bn'
                  ? 'সমস্ত সোর্স ফাইল, server.ts ও স্ক্রিপ্টসহ।'
                  : 'Full reproducible repository archive including server.ts & build scripts.'}
              </span>
            </div>
            <a
              href="/downloads/tadabburul-quran-github-source.zip"
              download="tadabburul-quran-github-source.zip"
              className="min-h-[38px] px-3.5 rounded-xl border border-emerald-700/30 dark:border-emerald-300/25 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>tadabburul-quran-github-source.zip</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
