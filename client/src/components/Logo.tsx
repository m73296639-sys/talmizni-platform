import React from 'react';

export const TalmizniLogo: React.FC<{ size?: number; showText?: boolean }> = ({
  size = 44,
  showText = true,
}) => (
  <div className="flex items-center gap-3">
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      className="shrink-0 drop-shadow-sm"
    >
      <rect width="120" height="120" rx="28" fill="#0B192C" />
      <path
        d="M60 12V24M33 21L40 30M87 21L80 30M20 44L31 48M100 44L89 48"
        stroke="#D4AF37"
        strokeWidth="3.5"
        strokeLinecap="round"
        opacity="0.9"
      />
      <path
        d="M22 54C22 50 25 48 29 48H56C58.5 48 60 50 60 52.5V92C60 89.5 57.5 88 55 88H29C25 88 22 85.5 22 82V54Z"
        fill="#13294B"
        stroke="#D4AF37"
        strokeWidth="3"
      />
      <path
        d="M98 54C98 50 95 48 91 48H64C61.5 48 60 50 60 52.5V92C60 89.5 62.5 88 65 88H91C95 88 98 85.5 98 82V54Z"
        fill="#13294B"
        stroke="#D4AF37"
        strokeWidth="3"
      />
      <path
        d="M60 26V72M43 44H77"
        stroke="#F5D77F"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </svg>
    {showText && (
      <div className="leading-tight">
        <div className="flex items-center gap-2">
          <span className="text-xl font-extrabold tracking-tight text-[#0B192C] dark:text-white">
            تلمذني
          </span>
          <span className="text-[11px] font-bold tracking-widest text-[#D4AF37] uppercase">
            TALMIZNI
          </span>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-300">
          إعداد وتطوير: <span className="font-bold text-[#D4AF37]">بشارة فريد</span>
        </p>
      </div>
    )}
  </div>
);
