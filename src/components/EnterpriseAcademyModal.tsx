import React from 'react';
import { LanguageCode } from '../types/app';
import { HifzAcademyDemo } from './hifz/HifzAcademyDemo';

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
  return (
    <HifzAcademyDemo
      isOpen={open}
      onOpen={onOpen ?? (() => {})}
      onClose={onClose}
      showFloatingLauncher
    />
  );
};
