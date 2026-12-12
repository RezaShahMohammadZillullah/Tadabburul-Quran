import React from 'react';
import { LanguageCode } from '../types/app';
import { HifzAcademyDemo } from './hifz/HifzAcademyDemo';
import { MdoHsAcademyPortal } from './hifz/MdoHsAcademyPortal';

interface EnterpriseAcademyModalProps {
  lang?: LanguageCode;
  open: boolean;
  onOpen?: () => void;
  onClose: () => void;
}

export const EnterpriseAcademyModal: React.FC<EnterpriseAcademyModalProps> = ({
  open,
  onOpen,
  onClose,
}) => {
  const isMdoHsAcademy = typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('academy') === 'MDOHS-2026';

  if (isMdoHsAcademy) {
    return open ? <MdoHsAcademyPortal onClose={onClose} /> : null;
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
