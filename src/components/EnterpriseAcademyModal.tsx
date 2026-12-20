import React, { useEffect, useState } from 'react';
import { LanguageCode } from '../types/app';
import { HifzAcademyDemo } from './hifz/HifzAcademyDemo';
import { MdoHsAcademyPortal } from './hifz/MdoHsAcademyPortal';

interface EnterpriseAcademyModalProps {
  lang?: LanguageCode;
  onChangeLang?: (lang: LanguageCode) => void;
  open: boolean;
  forcePortal?: boolean;
  /** Coaching edition: there is no Main App to return to, so hide that button. */
  hideMainApp?: boolean;
  onOpen?: () => void;
  onClose: () => void;
}

export const EnterpriseAcademyModal: React.FC<EnterpriseAcademyModalProps> = ({
  lang = 'bn',
  onChangeLang,
  open,
  forcePortal = false,
  hideMainApp = false,
  onOpen,
  onClose,
}) => {
  const academyCode = typeof window !== 'undefined'
    ? (new URLSearchParams(window.location.search).get('academy') || '').trim()
    : '';
  const isAcademyPortal = /^[A-Z0-9-]{3,40}$/i.test(academyCode);
  const [portalMounted, setPortalMounted] = useState(forcePortal || isAcademyPortal);
  useEffect(() => {
    if (forcePortal || isAcademyPortal) setPortalMounted(true);
  }, [forcePortal, isAcademyPortal]);

  if (forcePortal || isAcademyPortal || portalMounted) {
    // Keep the authenticated portal mounted while the user visits the Main App.
    // This preserves the active role panel, selected sub-view, form state and scroll position.
    return <div className={open ? 'contents' : 'hidden'} aria-hidden={!open}>
      <MdoHsAcademyPortal lang={lang} onChangeLang={onChangeLang} onClose={hideMainApp ? undefined : onClose} isVisible={open} />
    </div>;
  }

  return (
    <HifzAcademyDemo
      isOpen={open}
      onOpen={onOpen ?? (() => {})}
      onClose={onClose}
      showFloatingLauncher
    />
  );
};
