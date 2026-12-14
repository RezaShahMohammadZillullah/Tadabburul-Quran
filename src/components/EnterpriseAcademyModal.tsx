import React from 'react';
import { LanguageCode } from '../types/app';
import { HifzAcademyDemo } from './hifz/HifzAcademyDemo';
import { MdoHsAcademyPortal } from './hifz/MdoHsAcademyPortal';

interface EnterpriseAcademyModalProps {
  lang?: LanguageCode;
  open: boolean;
  forcePortal?: boolean;
  onOpen?: () => void;
  onClose: () => void;
}

export const EnterpriseAcademyModal: React.FC<EnterpriseAcademyModalProps> = ({
  open,
  forcePortal = false,
  onOpen,
  onClose,
}) => {
  const academyCode = typeof window !== 'undefined'
    ? (new URLSearchParams(window.location.search).get('academy') || '').trim()
    : '';
  const isAcademyPortal = /^[A-Z0-9-]{3,40}$/i.test(academyCode);

  if (forcePortal || isAcademyPortal) {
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
