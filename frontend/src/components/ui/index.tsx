import React from 'react';
import { AlertCircle, CheckCircle2, Clock, HelpCircle, Loader2, Moon, Sun, X } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useTheme } from '../../hooks/useTheme';

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`fb-card ${className}`}>{children}</div>;
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col gap-4 border-b border-[#E5E1D8] pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight text-[#17243A]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-[#606875]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  children,
  disabled,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[#17243A]/15 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';
  const variants: Record<string, string> = {
    primary:
      'bg-[var(--fb-accent)] text-[var(--fb-accent-fg)] hover:bg-[var(--fb-accent-hover)] border border-[var(--fb-accent)]',
    secondary:
      'bg-[var(--fb-surface)] text-[var(--fb-text)] hover:bg-[var(--fb-cream)] border border-[var(--fb-border-strong)]',
    danger: 'bg-[#FCEEEE] text-[#9B2C2C] hover:bg-[#F8DFDF] border border-[#EAC6C6]',
    ghost: 'text-[var(--fb-text-body)] hover:text-[var(--fb-text)] hover:bg-[var(--fb-cream)]',
  };
  const sizes: Record<string, string> = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-5 py-2.5 text-sm',
  };
  return (
    <button
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </button>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'navy' | 'emerald' | 'amber' | 'rose' | 'slate' | 'blue' | 'violet';
}) {
  const tones: Record<string, string> = {
    neutral: 'bg-[#F0EDE4] text-[#263650] border-[#E5E1D8]',
    slate: 'bg-[#F0EDE4] text-[#475569] border-[#E5E1D8]',
    navy: 'bg-[#17243A]/8 text-[#17243A] border-[#17243A]/20',
    blue: 'bg-[#17243A]/8 text-[#17243A] border-[#17243A]/20',
    violet: 'bg-[#F0EDE4] text-[#263650] border-[#D9D4C7]',
    emerald: 'bg-[#ECF5F0] text-[#1E6B4B] border-[#C6DFD2]',
    amber: 'bg-[#FDF6E9] text-[#9A6314] border-[#ECD6AF]',
    rose: 'bg-[#FCEEEE] text-[#9B2C2C] border-[#EAC6C6]',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  if (status === 'completed') {
    return (
      <Badge tone="emerald">
        <CheckCircle2 className="h-3 w-3" /> {t('common.completed')}
      </Badge>
    );
  }
  if (status === 'failed') {
    return (
      <Badge tone="rose">
        <AlertCircle className="h-3 w-3" /> {t('common.failed')}
      </Badge>
    );
  }
  if (status === 'queued') {
    return (
      <Badge tone="neutral">
        <Clock className="h-3 w-3" /> {t('common.queued')}
      </Badge>
    );
  }
  const labelKey = `common.${status}`;
  const label = t(labelKey);
  return (
    <Badge tone="navy">
      <Loader2 className="h-3 w-3 animate-spin" /> {label !== labelKey ? label : status}
    </Badge>
  );
}

export function RiskBadge({ level }: { level?: string | null }) {
  const { t } = useTranslation();
  if (!level) return <Badge tone="neutral">{t('common.unassessed')}</Badge>;
  const l = level.toLowerCase();
  if (l === 'low') return <Badge tone="emerald">{t('common.lowRisk')}</Badge>;
  if (l === 'moderate') return <Badge tone="amber">{t('common.moderateRisk')}</Badge>;
  return <Badge tone="rose">{t('common.highRisk')}</Badge>;
}

export function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: string;
}) {
  return (
    <div className="fb-card p-5 transition-colors hover:border-[#D3CEC2]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#898B8D]">{label}</p>
          <p className="font-tabular mt-2 text-[26px] font-semibold leading-none text-[#17243A]">{value}</p>
          {sublabel && <p className="mt-2 text-xs text-[#606875]">{sublabel}</p>}
        </div>
        <div className="rounded-lg border border-[#E5E1D8] bg-[#F7F5EF] p-2 text-[#17243A]">
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}

export function ProgressBar({ value }: { value: number }) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E1D8]">
      <div
        className="h-full rounded-full bg-[#17243A] transition-all duration-300"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export function LoadingState({ label }: { label?: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center py-16 text-[#606875]">
      <Loader2 className="h-6 w-6 animate-spin text-[#17243A]" />
      <p className="mt-3 text-sm">{label || t('common.loading')}</p>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="fb-card flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="rounded-lg border border-[#E5E1D8] bg-[#F7F5EF] p-3 text-[#263650]">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-4 text-[15px] font-semibold text-[#17243A]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#606875]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-[#EAC6C6] bg-[#FCEEEE] px-4 py-3 text-sm text-[#7F1D1D]">
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9B2C2C]" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button onClick={onDismiss} className="text-[#9B2C2C] hover:text-[#7F1D1D] cursor-pointer">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function SuccessBanner({
  message,
  children,
  onDismiss,
}: {
  message: string;
  children?: React.ReactNode;
  onDismiss?: () => void;
}) {
  return (
    <div className="mb-4 flex flex-col gap-2 rounded-lg border border-[#C6DFD2] bg-[#ECF5F0] px-4 py-3 text-sm text-[#1E563E]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1E6B4B]" />
          <span>{message}</span>
        </div>
        {onDismiss && (
          <button onClick={onDismiss} className="text-[#1E6B4B] hover:text-[#14432F] cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-3xl',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17243A]/40 p-4">
      <div className={`fb-card w-full ${maxWidth} max-h-[88vh] overflow-hidden flex flex-col animate-fb-fade shadow-lg`}>
        <div className="flex items-center justify-between border-b border-[#E5E1D8] bg-[#F7F5EF] px-5 py-3.5">
          <h3 className="text-sm font-semibold text-[#17243A]">{title}</h3>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-[#606875] hover:bg-[#E5E1D8] hover:text-[#17243A] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto bg-white p-5">{children}</div>
      </div>
    </div>
  );
}

export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useTranslation();
  return (
    <div
      className="inline-flex items-center rounded-md border border-[#E5E1D8] bg-[#F7F5EF] p-0.5 text-xs font-medium"
      role="group"
      aria-label="Language switch"
    >
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`rounded px-2 py-1 transition-colors cursor-pointer ${
          lang === 'en' ? 'bg-[#17243A] text-[#F7F5EF]' : 'text-[#606875] hover:text-[#17243A]'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('hi')}
        className={`rounded px-2 py-1 transition-colors cursor-pointer ${
          lang === 'hi' ? 'bg-[#17243A] text-[#F7F5EF]' : 'text-[#606875] hover:text-[#17243A]'
        }`}
      >
        {compact ? 'हिं' : 'हिंदी'}
      </button>
    </div>
  );
}

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const { t } = useTranslation();
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? t('settings.switchToLight') : t('settings.switchToDark')}
      aria-label={isDark ? t('settings.switchToLight') : t('settings.switchToDark')}
      className="flex h-8 w-8 items-center justify-center rounded-md border border-[#E5E1D8] bg-[#F7F5EF] text-[#263650] transition-colors hover:bg-[#F0EDE4] cursor-pointer"
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

export function InfoTooltip({ text }: { text: string }) {
  return (
    <span className="group relative inline-flex cursor-help items-center text-[#898B8D] hover:text-[#17243A]">
      <HelpCircle className="h-3.5 w-3.5" />
      <span className="pointer-events-none invisible absolute bottom-full left-1/2 z-30 mb-2 w-60 -translate-x-1/2 rounded-lg border border-[#263650] bg-[#17243A] px-3 py-2 text-[11px] font-normal leading-relaxed text-[#F7F5EF] opacity-0 transition-opacity group-hover:visible group-hover:opacity-100">
        {text}
      </span>
    </span>
  );
}
