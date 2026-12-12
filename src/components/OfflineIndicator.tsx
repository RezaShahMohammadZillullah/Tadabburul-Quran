import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { TRANSLATIONS } from '../i18n/translations';
import { LanguageCode } from '../types/app';

interface Props {
  lang: LanguageCode;
}

export const OfflineIndicator: React.FC<Props> = ({ lang }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 md:bottom-4 left-4 right-4 md:right-auto md:max-w-md z-40 flex items-center gap-2.5 rounded-xl bg-amber-700 dark:bg-amber-600 text-white px-3.5 py-2 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>{TRANSLATIONS[lang].pwa.offlineNotice}</span>
    </div>
  );
};
