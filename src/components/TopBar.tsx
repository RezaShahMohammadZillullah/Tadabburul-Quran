import React from 'react';
import { ArrowLeft, ArrowUpRight, LogOut, Moon, Sun } from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations';
import { LanguageCode, NavTab, ThemeMode } from '../types/app';
import { PWAInstallButton } from './PWAInstallButton';
import { VartexIslamicLogo } from './VartexIslamicLogo';

interface TopBarProps {
  lang: LanguageCode;
  onToggleLang: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  canGoBack: boolean;
  onGoBack: () => void;
  onRequestExit: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  lang,
  onToggleLang,
  theme,
  onToggleTheme,
  activeTab,
  onSelectTab,
  canGoBack,
  onGoBack,
  onRequestExit,
}) => {
  const t = TRANSLATIONS[lang];

  const navItems: Array<{ id: NavTab; label: string }> = [
    { id: 'prayers', label: t.nav.prayers },
    { id: 'qibla', label: t.nav.qibla },
    { id: 'quran', label: t.nav.quran },
    { id: 'hifz', label: t.nav.hifz },
    { id: 'qaida', label: lang === 'bn' ? 'কায়দা' : 'Qaida' },
    { id: 'dua', label: t.nav.dua },
    { id: 'settings', label: t.nav.settings },
  ];

  return (
    <header className="sticky top-0 z-30 h-14 backdrop-blur-md bg-white/90 dark:bg-[#07110E]/90 border-b border-emerald-950/10 dark:border-emerald-100/10">
      <div className="max-w-6xl mx-auto h-full px-2.5 sm:px-6 flex items-center justify-between gap-2 md:gap-6">
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {canGoBack && (
            <button
              type="button"
              onClick={onGoBack}
              className="min-h-[44px] px-2 sm:px-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 text-emerald-900 dark:text-amber-300 hover:bg-emerald-100 dark:hover:bg-emerald-900 text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={t.backButton}
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{t.backButton}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onSelectTab('prayers')}
            aria-label={t.brandName}
            title={t.brandName}
            className="flex items-center justify-center min-h-[44px] min-w-[40px] shrink-0 cursor-pointer"
          >
            <VartexIslamicLogo size={36} variant="svg" />
          </button>
        </div>

        <nav className="hidden md:flex items-center gap-6 shrink-0">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`min-h-[44px] px-1 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-emerald-700 dark:border-amber-400 text-emerald-900 dark:text-amber-300'
                    : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-emerald-800 dark:hover:text-emerald-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <a
            href="https://www.vartexengg.com/apps.html"
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t.backToWebsite}
            title="Vartex Engineering Apps — www.vartexengg.com/apps.html"
            className="min-h-[44px] px-1.5 rounded-xl hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-0.5 cursor-pointer"
          >
            <img
              src="/vartex-apps-icon.png"
              alt="Vartex Engineering Apps"
              className="h-8 w-8 object-contain shrink-0"
            />
            <ArrowUpRight className="w-3.5 h-3.5 text-emerald-900 dark:text-[#C5A049] shrink-0" />
          </a>

          <button
            type="button"
            onClick={onToggleLang}
            className="min-h-[44px] px-2 sm:px-2.5 rounded-xl text-xs font-semibold text-emerald-900 dark:text-emerald-100 hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {lang === 'bn' ? 'EN' : 'বাংলা'}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="min-h-[44px] min-w-[40px] sm:min-w-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-amber-300 hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
          </button>

          <PWAInstallButton lang={lang} compact />

          <button
            type="button"
            onClick={onRequestExit}
            aria-label={lang === 'bn' ? 'অ্যাপ থেকে বের হোন' : 'Exit App'}
            title={lang === 'bn' ? 'অ্যাপ বন্ধ করুন' : 'Exit App'}
            className="min-h-[44px] min-w-[40px] sm:min-w-[44px] flex items-center justify-center rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>
    </header>
  );
};