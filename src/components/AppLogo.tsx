import React from 'react';

interface AppLogoProps {
  size?: 'sm' | 'md';
}

export const AppLogo: React.FC<AppLogoProps> = ({ size = 'sm' }) => {
  const dim = size === 'md' ? 'h-7 w-7' : 'h-6 w-6';
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={`${dim} shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.4)]`}
    >
      <rect x="2" y="2" width="32" height="32" rx="7.5" fill="#F5F0E3" />
      <rect
        x="2.75"
        y="2.75"
        width="30.5"
        height="30.5"
        rx="6.75"
        stroke="#A67B24"
        strokeWidth="1.4"
      />
      <circle cx="24.5" cy="11.5" r="2.9" fill="#0B4D24" />
      <circle cx="18" cy="18" r="2.9" fill="#0B4D24" />
      <circle cx="11.5" cy="24.5" r="2.9" fill="#0B4D24" />
    </svg>
  );
};
