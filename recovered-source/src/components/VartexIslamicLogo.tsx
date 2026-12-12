import React, { useState } from 'react';

interface LogoProps {
  className?: string;
  size?: number;
  variant?: 'svg' | 'emblem';
}

export const VartexIslamicLogo: React.FC<LogoProps> = ({
  className = '',
  size = 36,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (!imgFailed) {
    return (
      <img
        src="/pwa-512x512.png"
        alt="Tadabburul Quran · Vartex Engineering"
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`object-contain shrink-0 rounded-xl ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {/* Masjid an-Nabawi Green Dome rising behind top of badge */}
      <path d="M32 3.5 C30 5.5 34 5.5 32 3.5 Z" fill="#C5A049" />
      <path
        d="M19 20 C19 12.5 26 9.5 32 6.5 C38 9.5 45 12.5 45 20 Z"
        fill="#127346"
        stroke="#C5A049"
        strokeWidth="1.6"
      />
      {/* Vartex Navy & Gold Rounded Badge */}
      <rect x="11" y="19" width="42" height="42" rx="9" fill="#081426" stroke="#C5A049" strokeWidth="2.5" />
      <path
        d="M21 31 L25 36 L34 27 M34 27 L30 27 M34 27 L34 31"
        stroke="#FFFFFF"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M32 33 C36 33 41 35 41 40 C41 45 36 48 32 49 C28 48 23 45 23 40"
        stroke="#FFFFFF"
        strokeWidth="2"
      />
      <rect x="16" y="48" width="32" height="9" rx="4.5" fill="#C5A049" />
    </svg>
  );
};
