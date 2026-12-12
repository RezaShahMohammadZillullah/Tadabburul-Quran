import React from 'react';
import { CheckCircle2, ExternalLink, LogOut, X } from 'lucide-react';
import { LanguageCode } from '../types/app';
import { VartexIslamicLogo } from './VartexIslamicLogo';

interface ExitConfirmModalProps {
  isOpen: boolean;
  lang: LanguageCode;
  onStay: () => void;
  onConfirmExit: () => void;
}

export const ExitConfirmModal: React.FC<ExitConfirmModalProps> = ({
  isOpen,
  lang,
  onStay,
  onConfirmExit,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tadabbur-exit-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm transition-opacity"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#0D1E18] border border-emerald-950/15 dark:border-amber-400/25 shadow-2xl p-6 space-y-5">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="relative">
            <VartexIslamicLogo size={54} variant="svg" />
            <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center ring-2 ring-white dark:ring-[#0D1E18]">
              <LogOut className="w-3.5 h-3.5" />
            </span>
          </div>

          <div className="space-y-1.5">
            <h2
              id="tadabbur-exit-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-50"
            >
              {lang === 'bn'
                ? 'অ্যাপ থেকে বের হতে চান?'
                : 'Exit Tadabburul Quran?'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {lang === 'bn'
                ? 'আপনি কি তাদাব্বুরুল কুরআন অ্যাপটি বন্ধ করতে চান? হ্যাঁ চাপলে চলমান তিলাওয়াত ও স্ক্রিন অ্যাওয়েক বন্ধ করে অ্যাপ থেকে নিরাপদে প্রস্থান করা হবে।'
                : 'Are you sure you want to close the app? Confirming will stop audio playback, release screen wake lock, and exit cleanly.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={onStay}
            autoFocus
            className="min-h-[46px] px-4 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {lang === 'bn' ? 'না, থাকুন' : 'Stay'}
          </button>
          <button
            type="button"
            onClick={onConfirmExit}
            className="min-h-[46px] px-4 rounded-2xl border border-rose-500/35 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-sm font-semibold transition-colors cursor-pointer"
          >
            {lang === 'bn' ? 'হ্যাঁ, বের হোন' : 'Yes, Exit'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface ExitedScreenProps {
  lang: LanguageCode;
  onForceClose: () => void;
}

export const AppExitedScreen: React.FC<ExitedScreenProps> = ({ lang, onForceClose }) => {
  return (
    <div
      className={`min-h-screen flex items-center justify-center p-6 bg-[#F8FAF9] dark:bg-[#07110E] text-slate-900 dark:text-slate-100 ${
        lang === 'bn' ? 'font-bangla' : ''
      }`}
    >
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#0D1E18] border border-emerald-950/10 dark:border-emerald-200/15 shadow-xl p-7 text-center space-y-5">
        <div className="flex flex-col items-center space-y-3">
          <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {lang === 'bn'
              ? 'অ্যাপ নিরাপদে বন্ধ হয়েছে'
              : 'App Closed Safely'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {lang === 'bn'
              ? 'সকল অডিও ও স্ক্রিন অ্যাওয়েক বন্ধ করা হয়েছে। এখন নিচের ক্লোজ বাটনে চাপুন অথবা ফোনের Back / ট্যাব বন্ধ (✕) করে বের হয়ে যান।'
              : 'All audio and wake-lock processes have stopped. Tap Close below or use your device Back / tab close button to exit.'}
          </p>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onForceClose}
            className="w-full min-h-[48px] px-5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>{lang === 'bn' ? 'অ্যাপ ক্লোজ করুন' : 'Close App'}</span>
          </button>

          <a
            href="https://www.vartexengg.com/apps.html"
            className="w-full min-h-[42px] px-4 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-emerald-950/50 inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>
              {lang === 'bn' ? 'ভার্টেক্স অ্যাপস পোর্টালে ফিরুন' : 'Go to Vartex Apps Portal'}
            </span>
          </a>
        </div>
      </div>
    </div>
  );
};
