import React from 'react';

export function PiceFastLogo({
  size = 'md',
  showTagline = true,
  inverted = false,
}: {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  inverted?: boolean;
}) {
  const iconSizes = {
    sm: 'w-12 h-8',
    md: 'w-20 h-12',
    lg: 'w-28 h-16',
  };
  const textSizes = {
    sm: 'text-lg',
    md: 'text-2xl',
    lg: 'text-3xl sm:text-4xl',
  };

  return (
    <div className="inline-flex flex-col items-center select-none">
      {/* Custom Scooter Rider SVG with Speed Lines matching reference showcase */}
      <svg
        viewBox="0 0 120 68"
        className={iconSizes[size]}
        fill="none"
        aria-hidden="true"
      >
        {/* Speed lines */}
        <path
          d="M6 22H32M2 30H28M10 38H34"
          stroke={inverted ? '#FFFFFF' : '#E9232E'}
          strokeWidth="3"
          strokeLinecap="round"
        />
        {/* Delivery Box */}
        <rect
          x="33"
          y="16"
          width="17"
          height="13"
          rx="2.5"
          fill={inverted ? '#FFFFFF' : '#E9232E'}
        />
        <path
          d="M36 21H47"
          stroke={inverted ? '#E9232E' : '#FFFFFF'}
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* Rider Helmet & Torso */}
        <circle cx="62" cy="12" r="6.5" fill={inverted ? '#FFFFFF' : '#E9232E'} />
        <path
          d="M58 11.5H68.5C68.5 8 65.5 5.5 62 5.5"
          stroke="#FF8A24"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M52 31L59 19L71 25L65 36H52V31Z"
          fill={inverted ? '#FFF8F8' : '#D71920'}
        />
        {/* Scooter Body */}
        <path
          d="M37 42C37 35.5 42.5 32 50 32H65L74 22H82L78 39C81.5 39 85 42 86 47H35C35 45 36 43 37 42Z"
          fill={inverted ? '#FFFFFF' : '#E9232E'}
        />
        {/* Glowing food cloche / dome badge at front */}
        <path
          d="M78 26C86 26 92 31 92 37H78V26Z"
          fill="#FF8A24"
          opacity="0.9"
        />
        {/* Wheels */}
        <circle
          cx="43"
          cy="52"
          r="9"
          fill="#171717"
          stroke={inverted ? '#FFFFFF' : '#FFF8F8'}
          strokeWidth="2.5"
        />
        <circle cx="43" cy="52" r="3.5" fill="#FFFFFF" />
        <circle
          cx="82"
          cy="52"
          r="9"
          fill="#171717"
          stroke={inverted ? '#FFFFFF' : '#FFF8F8'}
          strokeWidth="2.5"
        />
        <circle cx="82" cy="52" r="3.5" fill="#FFFFFF" />
      </svg>

      <div className={`font-display font-extrabold tracking-tight leading-none mt-1 ${textSizes[size]}`}>
        <span className={inverted ? 'text-white' : 'text-[#171717]'}>PICE </span>
        <span className={inverted ? 'text-[#FF8A24]' : 'text-[#E9232E]'}>FAST</span>
      </div>

      {showTagline && (
        <p
          className={`mt-1 italic font-medium tracking-tight ${
            size === 'sm' ? 'text-[10px]' : size === 'md' ? 'text-xs' : 'text-sm'
          } ${inverted ? 'text-white/90' : 'text-[#171717]/80'}`}
        >
          Food Delivery Made Easy!
        </p>
      )}
    </div>
  );
}

export function TopCornerWave({ position = 'left' }: { position?: 'left' | 'right' }) {
  if (position === 'right') {
    return (
      <svg
        viewBox="0 0 360 120"
        className="w-full h-24 sm:h-28 pointer-events-none select-none"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M90 0H360V95C290 85 215 45 90 0Z" fill="#FF8A24" opacity="0.85" />
        <path d="M120 0H360V82C280 72 215 35 120 0Z" fill="#E9232E" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 360 120"
      className="w-full h-20 sm:h-24 pointer-events-none select-none"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d="M0 0H260C185 38 95 75 0 92V0Z" fill="#E9232E" />
      <path d="M0 0H210C140 34 70 62 0 74V0Z" fill="#D71920" opacity="0.85" />
    </svg>
  );
}

export function CitySkylineSilhouette({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 400 72"
      className={`w-full pointer-events-none select-none ${className}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0 72V42H18V26H34V45H46V16H64V40H78V28H96V48H112V12H134V38H150V24H172V44H188V8H210V36H226V22H248V46H264V18H288V40H306V26H328V44H344V14H368V38H382V28H400V72H0Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function CustomerRoleBadgeIcon() {
  return (
    <div className="w-12 h-12 rounded-2xl bg-[#E9232E]/10 flex items-center justify-center shrink-0">
      <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none" aria-hidden="true">
        <circle cx="20" cy="13" r="6" fill="#E9232E" />
        <path
          d="M8 33C8 26.9 13.4 22 20 22C26.6 22 32 26.9 32 33"
          fill="#E9232E"
        />
      </svg>
    </div>
  );
}

export function RiderRoleBadgeIcon() {
  return (
    <div className="w-12 h-12 rounded-2xl bg-[#E9232E]/10 flex items-center justify-center shrink-0">
      <svg viewBox="0 0 56 40" className="w-10 h-8" fill="none" aria-hidden="true">
        <rect x="9" y="10" width="9" height="8" rx="1.5" fill="#E9232E" />
        <circle cx="26" cy="9" r="4" fill="#E9232E" />
        <path d="M19 23L24 14L31 18L27 25H19V23Z" fill="#D71920" />
        <path d="M12 27C12 23 15 21 20 21H30L35 15H39L37 26H43V29H12V27Z" fill="#E9232E" />
        <circle cx="16" cy="31" r="5" fill="#171717" />
        <circle cx="40" cy="31" r="5" fill="#171717" />
        <circle cx="16" cy="31" r="2" fill="#FFFFFF" />
        <circle cx="40" cy="31" r="2" fill="#FFFFFF" />
      </svg>
    </div>
  );
}
