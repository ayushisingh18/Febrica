import React from 'react';
import { useTheme } from '../hooks/useTheme';

export function FebricaMark({
  size = 32,
  variant,
}: {
  size?: number;
  variant?: 'navy' | 'ivory';
}) {
  const { theme } = useTheme();
  const resolved = variant ?? (theme === 'dark' ? 'ivory' : 'navy');
  const bg = resolved === 'navy' ? '#17243A' : '#F2EFE9';
  const stroke = resolved === 'navy' ? '#F7F5EF' : '#0E1624';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="36" height="36" rx="7" fill={bg} />
      <path d="M18 8L27 18L18 28L9 18L18 8Z" stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M9 18H27M18 8V28" stroke={stroke} strokeWidth="1.1" strokeOpacity="0.45" />
      <circle cx="18" cy="8" r="2.1" fill={stroke} />
      <circle cx="27" cy="18" r="2.1" fill={stroke} />
      <circle cx="18" cy="28" r="2.1" fill={stroke} />
      <circle cx="9" cy="18" r="2.1" fill={stroke} />
      <circle cx="18" cy="18" r="2.5" fill={stroke} />
    </svg>
  );
}

export function FebricaLogo({
  collapsed = false,
  variant,
  showTagline = false,
  tagline = 'Creating the Patterns of Reality.',
  size = 32,
}: {
  collapsed?: boolean;
  variant?: 'light' | 'dark';
  showTagline?: boolean;
  tagline?: string;
  size?: number;
}) {
  const { theme } = useTheme();
  const isDarkSurface = variant ? variant === 'dark' : theme === 'dark';
  const textColor = isDarkSurface ? 'text-[#F2EFE9]' : 'text-[#17243A]';
  const subColor = isDarkSurface ? 'text-[#9AA6B8]' : 'text-[#898B8D]';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <FebricaMark size={size} variant={isDarkSurface ? 'ivory' : 'navy'} />
      {!collapsed && (
        <div className="min-w-0 leading-none">
          <div className={`text-[15px] font-bold tracking-[0.16em] ${textColor}`}>FEBRICA</div>
          {showTagline && (
            <div className={`mt-1 text-[11px] font-normal tracking-wide ${subColor}`}>{tagline}</div>
          )}
        </div>
      )}
    </div>
  );
}

export function FebricaSplashLoader({
  label,
  tagline = 'Creating the Patterns of Reality.',
}: {
  label?: string;
  tagline?: string;
}) {
  return (
    <div
      className="flex h-screen w-full flex-col items-center justify-center px-4 text-center"
      style={{ backgroundColor: 'var(--fb-bg)' }}
    >
      <div className="animate-fb-pulse">
        <FebricaMark size={52} />
      </div>
      <div className="mt-4 text-lg font-bold tracking-[0.2em]" style={{ color: 'var(--fb-text)' }}>
        FEBRICA
      </div>
      <p className="mt-1.5 text-xs tracking-wide" style={{ color: 'var(--fb-muted)' }}>
        {tagline}
      </p>
      {label && (
        <p className="mt-6 text-xs" style={{ color: 'var(--fb-text-body)' }}>
          {label}
        </p>
      )}
      <div className="mt-4 h-0.5 w-28 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--fb-border)' }}>
        <div className="h-full w-1/2 animate-pulse rounded-full" style={{ backgroundColor: 'var(--fb-accent)' }} />
      </div>
    </div>
  );
}

export const FebricaLogoSpacer: React.FC = () => null;
