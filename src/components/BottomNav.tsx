import React from 'react';
import { Award, BookOpen, BookOpenCheck, Clock, Compass, Settings, Sparkles } from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations';
import { LanguageCode, NavTab } from '../types/app';

interface BottomNavProps {
  lang: LanguageCode;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  lang,
  activeTab,
  onSelectTab,
}) => {
  const t = TRANSLATIONS[lang].nav;

  const items: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'prayers', label: t.prayers, icon: Clock },
    { id: 'qibla', label: t.qibla, icon: Compass },
    { id: 'quran', label: t.quran, icon: BookOpen },
    { id: 'hifz', label: t.hifz, icon: Award },
    { id: 'qaida', label: lang === 'bn' ? 'কায়দা' : 'Qaida', icon: BookOpenCheck },
    { id: 'dua', label: t.dua, icon: Sparkles },
    { id: 'settings', label: t.settings, icon: Settings },
  ];

  return (
    <nav
      aria-label="Primary mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 pb-safe bg-white/95 dark:bg-[#0B1914]/95 backdrop-blur-md border-t border-emerald-950/10 dark:border-emerald-100/10"
    >
      <div className="grid grid-cols-7 h-full max-w-lg mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'text-emerald-800 dark:text-amber-300 font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
              <span className="text-[11px] leading-tight mt-0.5 tracking-tight">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
