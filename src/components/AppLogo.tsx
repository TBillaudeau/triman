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
      className={`${dim} shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)]`}
    >
      <rect x="2" y="2" width="32" height="32" rx="9" fill="#FAF6EC" />
      <rect
        x="2.75"
        y="2.75"
        width="30.5"
        height="30.5"
        rx="8.25"
        stroke="#D4AF37"
        strokeWidth="1.5"
      />
      <circle cx="24.5" cy="11.5" r="3" fill="#15803D" />
      <circle cx="18" cy="18" r="3" fill="#15803D" />
      <circle cx="11.5" cy="24.5" r="3" fill="#15803D" />
    </svg>
  );
};
