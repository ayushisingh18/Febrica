import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Bell,
  ChevronDown,
  Database,
  FileText,
  GitCompare,
  History,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldAlert,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTranslation } from '../i18n';
import { dashboardApi } from '../services/api';
import { formatDate } from '../utils/format';
import { FebricaLogo, FebricaMark } from '../components/FebricaLogo';
import { LanguageSwitch, ThemeToggle } from '../components/ui';

const NAV_ITEMS = [
  { to: '/dashboard', labelKey: 'nav.overview', icon: LayoutDashboard, end: true },
  { to: '/datasets', labelKey: 'nav.datasets', icon: Database },
  { to: '/profiling', labelKey: 'nav.profiling', icon: Activity },
  { to: '/generate', labelKey: 'nav.generate', icon: Sparkles },
  { to: '/evaluation', labelKey: 'nav.evaluation', icon: BarChart3 },
  { to: '/privacy', labelKey: 'nav.privacy', icon: ShieldAlert },
  { to: '/benchmark', labelKey: 'nav.benchmark', icon: GitCompare },
  { to: '/history', labelKey: 'nav.history', icon: History },
  { to: '/reports', labelKey: 'nav.reports', icon: FileText },
  { to: '/settings', labelKey: 'nav.settings', icon: Settings },
];

const TRANSITION_COOLDOWN_MS = 480;

function isInsideScrollableChild(target: EventTarget | null): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== document.body && el !== document.documentElement) {
    const tag = el.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'INPUT') {
      return true;
    }
    const cls = el.className;
    if (
      typeof cls === 'string' &&
      (cls.includes('overflow-y-auto') || cls.includes('overflow-auto') || cls.includes('overflow-y-scroll')) &&
      el.scrollHeight > el.clientHeight + 2
    ) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [activities, setActivities] = useState<{ id: string; description: string; created_at: string }[]>([]);

  const [pageAnimClass, setPageAnimClass] = useState('animate-fb-fade');

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const navScrollRef = useRef<HTMLDivElement>(null);
  const activeNavBtnRef = useRef<HTMLAnchorElement | null>(null);

  const prevIdxRef = useRef<number>(-1);
  const cooldownRef = useRef<number>(0);

  const currentIdx = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)))
  );
  const currentNav = NAV_ITEMS[currentIdx];

  // Track directional transition whenever route tab index changes
  useEffect(() => {
    const prev = prevIdxRef.current;
    if (prev !== -1 && prev !== currentIdx) {
      setPageAnimClass(currentIdx > prev ? 'animate-fb-slide-next' : 'animate-fb-slide-prev');
      window.scrollTo(0, 0);
    } else {
      setPageAnimClass('animate-fb-fade');
    }
    prevIdxRef.current = currentIdx;
    // Only auto-scroll horizontal bottom bar on mobile viewports (avoids desktop reflow jitter)
    if (window.innerWidth < 640 && activeNavBtnRef.current) {
      activeNavBtnRef.current.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' });
    }
  }, [currentIdx, location.pathname]);

  // Close header dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Zero-reflow rAF-guarded edge-scroll tab switcher
  useEffect(() => {
    let scrollEdge = { top: true, bottom: false };
    let tickScheduled = false;

    const measureEdge = () => {
      tickScheduled = false;
      const sy = window.scrollY;
      const vh = window.innerHeight;
      const sh = document.documentElement.scrollHeight;
      scrollEdge.top = sy <= 4;
      scrollEdge.bottom = sy + vh >= sh - 8;
    };

    measureEdge();

    const onScroll = () => {
      if (!tickScheduled) {
        tickScheduled = true;
        window.requestAnimationFrame(measureEdge);
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < 8 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (notifOpen || profileOpen) return;
      if (Date.now() < cooldownRef.current) return;

      // Refresh edge check once only if scrolling might hit a boundary
      if (e.deltaY > 0 && !scrollEdge.bottom) return;
      if (e.deltaY < 0 && !scrollEdge.top) return;
      if (isInsideScrollableChild(e.target)) return;

      if (e.deltaY > 0 && currentIdx < NAV_ITEMS.length - 1) {
        cooldownRef.current = Date.now() + TRANSITION_COOLDOWN_MS;
        navigate(NAV_ITEMS[currentIdx + 1].to);
      } else if (e.deltaY < 0 && currentIdx > 0) {
        cooldownRef.current = Date.now() + TRANSITION_COOLDOWN_MS;
        navigate(NAV_ITEMS[currentIdx - 1].to);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    window.addEventListener('wheel', handleWheel, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('wheel', handleWheel);
    };
  }, [currentIdx, navigate, notifOpen, profileOpen]);

  const openNotifications = async () => {
    setProfileOpen(false);
    const next = !notifOpen;
    setNotifOpen(next);
    if (next) {
      try {
        const res = await dashboardApi.summary();
        setActivities(res.recent_activities.slice(0, 6));
      } catch {
        setActivities([]);
      }
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const initials = (user?.full_name || 'U')
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const nextTab = currentIdx < NAV_ITEMS.length - 1 ? NAV_ITEMS[currentIdx + 1] : null;
  const prevTab = currentIdx > 0 ? NAV_ITEMS[currentIdx - 1] : null;

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F5EF]">
      {/* Top Header */}
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[#E5E1D8] bg-white px-4 lg:px-8">
        <div className="flex min-w-0 items-center gap-4">
          <NavLink to="/dashboard" className="shrink-0">
            <FebricaLogo size={30} />
          </NavLink>
          <div className="hidden h-5 w-px bg-[#E5E1D8] sm:block" />
          <div className="hidden min-w-0 sm:block">
            <div className="flex items-center gap-1.5 text-[11px] text-[#898B8D]">
              <span>{t('nav.workspace')}</span>
              <span>/</span>
              <span className="truncate font-medium text-[#263650]">{t(currentNav.labelKey)}</span>
              <span className="ml-1 font-mono text-[10px] opacity-70">
                ({currentIdx + 1}/{NAV_ITEMS.length})
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <LanguageSwitch compact={false} />
          <ThemeToggle />

          <a
            href="/api/docs"
            target="_blank"
            rel="noreferrer"
            className="hidden rounded-md border border-[#E5E1D8] bg-[#F7F5EF] px-2.5 py-1.5 text-xs font-medium text-[#263650] transition-colors hover:bg-[#F0EDE4] md:inline-flex"
          >
            {t('nav.apiDocs')}
          </a>

          {/* Notifications */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={openNotifications}
              aria-label={t('nav.notifications')}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-[#E5E1D8] bg-[#F7F5EF] text-[#263650] transition-colors hover:bg-[#F0EDE4] cursor-pointer"
            >
              <Bell className="h-4 w-4" />
            </button>
            {notifOpen && (
              <div className="absolute right-0 z-50 mt-2 w-80 max-w-[90vw] rounded-lg border border-[#E5E1D8] bg-white shadow-md animate-fb-fade">
                <div className="border-b border-[#E5E1D8] bg-[#F7F5EF] px-4 py-2.5 text-xs font-semibold text-[#17243A]">
                  {t('nav.notifications')}
                </div>
                <div className="max-h-72 overflow-y-auto p-2">
                  {activities.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#898B8D]">
                      {t('nav.noNotifications')}
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#F0EDE4]">
                      {activities.map((a) => (
                        <li key={a.id} className="px-2 py-2.5">
                          <p className="text-xs leading-snug text-[#17243A]">{a.description}</p>
                          <p className="mt-1 text-[10px] text-[#898B8D]">{formatDate(a.created_at)}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Profile Menu */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen(false);
                setProfileOpen((p) => !p);
              }}
              className="flex items-center gap-1.5 rounded-md border border-[#E5E1D8] bg-[#F7F5EF] px-2 py-1 text-xs font-medium text-[#17243A] transition-colors hover:bg-[#F0EDE4] cursor-pointer"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded bg-[#17243A] text-[10px] font-semibold text-[#F7F5EF]">
                {initials}
              </span>
              <ChevronDown className="hidden h-3.5 w-3.5 text-[#606875] sm:block" />
            </button>
            {profileOpen && (
              <div className="absolute right-0 z-50 mt-2 w-56 rounded-lg border border-[#E5E1D8] bg-white shadow-md animate-fb-fade">
                <div className="border-b border-[#E5E1D8] px-3.5 py-2.5">
                  <p className="truncate text-xs font-semibold text-[#17243A]">{user?.full_name}</p>
                  <p className="truncate text-[11px] text-[#898B8D]">{user?.email}</p>
                </div>
                <div className="p-1.5">
                  <button
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/welcome');
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs text-[#263650] hover:bg-[#F0EDE4] cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> {t('landing.viewIntro')}
                  </button>
                  <button
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/settings');
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs text-[#263650] hover:bg-[#F0EDE4] cursor-pointer"
                  >
                    <UserIcon className="h-3.5 w-3.5" /> {t('nav.settings')}
                  </button>
                  <button
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs text-[#9B2C2C] hover:bg-[#FCEEEE] cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" /> {t('nav.signOut')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content with clearance for the flush curved side+bottom dock */}
      <main className="flex-1 overflow-x-clip px-4 pb-28 pt-7 sm:pl-[104px] sm:pr-8 sm:pb-28 lg:pl-[112px]">
        <div key={location.pathname} className={`mx-auto max-w-7xl ${pageAnimClass}`}>
          <Outlet />

          {/* Subtle Editorial Next / Previous Tab Footer Hint */}
          <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E1D8] pt-5 text-xs text-[#898B8D]">
            {prevTab ? (
              <button
                type="button"
                onClick={() => navigate(prevTab.to)}
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[#606875] transition-colors hover:bg-[#F0EDE4] hover:text-[#17243A] cursor-pointer"
              >
                <ArrowUp className="h-3.5 w-3.5" />
                <span>{t('nav.scrollPrevTab')}:</span>
                <strong className="font-medium text-[#17243A]">{t(prevTab.labelKey)}</strong>
              </button>
            ) : (
              <span />
            )}

            {nextTab && (
              <button
                type="button"
                onClick={() => navigate(nextTab.to)}
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[#606875] transition-colors hover:bg-[#F0EDE4] hover:text-[#17243A] cursor-pointer"
              >
                <span>{t('nav.scrollNextTab')}:</span>
                <strong className="font-medium text-[#17243A]">{t(nextTab.labelKey)}</strong>
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </main>

      {/* Flush Curved L-Shape Navigation Dock (half left side + half bottom, zero gap) */}
      {/* Desktop & Tablet: continuous curved corner filling bottom-left completely */}
      <nav
        aria-label="Primary navigation"
        className="pointer-events-none fixed bottom-0 left-0 z-40 hidden sm:block"
        style={{ transform: 'translateZ(0)', contain: 'layout style' }}
      >
        <div className="relative">
          {/* Vertical Left Rail (Tabs 1–5) — flush to left: 0 */}
          <div
            className="pointer-events-auto relative z-10 flex w-[76px] flex-col items-center gap-1 rounded-tr-[28px] border-r border-t pt-3.5 pb-1.5"
            style={{
              backgroundColor: 'var(--fb-surface)',
              borderColor: 'var(--fb-border)',
            }}
          >
            {NAV_ITEMS.slice(0, 5).map(({ to, labelKey, icon: Icon, end }, idx) => {
              const isActive = idx === currentIdx;
              return (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  title={t(labelKey)}
                  className={`flex w-[60px] flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-[10px] font-medium transition-colors duration-150 ${
                    isActive
                      ? 'bg-[#17243A] text-[#F7F5EF]'
                      : 'text-[#606875] hover:bg-[#F0EDE4] hover:text-[#17243A]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="max-w-[54px] truncate leading-none">{t(labelKey)}</span>
                </NavLink>
              );
            })}
          </div>

          {/* Seamless Bottom-Left Corner Block + Horizontal Bottom Rail (Tabs 6–10) — flush to bottom: 0, left: 0 */}
          <div className="pointer-events-auto flex items-stretch">
            {/* Solid corner anchor filling left:0 bottom:0 with zero gap */}
            <NavLink
              to="/dashboard"
              title={t('brand.name')}
              className="flex h-[70px] w-[76px] shrink-0 items-center justify-center"
              style={{ backgroundColor: 'var(--fb-surface)' }}
            >
              <FebricaMark size={30} />
            </NavLink>

            {/* Horizontal Bottom Rail */}
            <div
              className="relative flex h-[70px] items-center gap-1 rounded-tr-[28px] border-r border-t pl-2 pr-4"
              style={{
                backgroundColor: 'var(--fb-surface)',
                borderColor: 'var(--fb-border)',
              }}
            >
              {/* Inner Concave Curve Fillet joining vertical rail & horizontal rail seamlessly */}
              <svg
                width="28"
                height="28"
                viewBox="0 0 28 28"
                fill="none"
                aria-hidden="true"
                className="pointer-events-none absolute -top-[28px] -left-[1px] z-20"
              >
                <path
                  d="M0 0 L0 28 L28 28 A28 28 0 0 1 0 0 Z"
                  fill="var(--fb-surface)"
                />
                <path
                  d="M0 0 A28 28 0 0 0 28 28"
                  stroke="var(--fb-border)"
                  strokeWidth="1"
                  fill="none"
                />
              </svg>

              {NAV_ITEMS.slice(5).map(({ to, labelKey, icon: Icon, end }, offset) => {
                const idx = offset + 5;
                const isActive = idx === currentIdx;
                return (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    title={t(labelKey)}
                    className={`flex min-w-[66px] flex-col items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-[10px] font-medium transition-colors duration-150 ${
                      isActive
                        ? 'bg-[#17243A] text-[#F7F5EF]'
                        : 'text-[#606875] hover:bg-[#F0EDE4] hover:text-[#17243A]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="max-w-[62px] truncate leading-none">{t(labelKey)}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>

          {/* Seamless mask over the vertical-to-corner join line */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[69px] left-0 z-20 h-[3px] w-[75px]"
            style={{ backgroundColor: 'var(--fb-surface)' }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-[75px] z-20 h-[69px] w-[3px]"
            style={{ backgroundColor: 'var(--fb-surface)' }}
          />
        </div>
      </nav>

      {/* Mobile: Flush Curved Bottom Navigation Bar (no gap at bottom) */}
      <nav
        aria-label="Primary navigation"
        className="fixed inset-x-0 bottom-0 z-40 rounded-t-[20px] border-t sm:hidden"
        style={{
          backgroundColor: 'var(--fb-surface)',
          borderColor: 'var(--fb-border)',
        }}
      >
        <div className="px-2 py-2">
          <div
            ref={navScrollRef}
            className="no-scrollbar flex items-center gap-1 overflow-x-auto"
          >
            {NAV_ITEMS.map(({ to, labelKey, icon: Icon, end }, idx) => {
              const isActive = idx === currentIdx;
              return (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  ref={isActive ? activeNavBtnRef : undefined}
                  title={t(labelKey)}
                  className={`flex min-w-[64px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-[10px] font-medium transition-colors duration-150 ${
                    isActive
                      ? 'bg-[#17243A] text-[#F7F5EF]'
                      : 'text-[#606875] hover:bg-[#F0EDE4] hover:text-[#17243A]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="max-w-[74px] truncate leading-tight">{t(labelKey)}</span>
                </NavLink>
              );
            })}
          </div>
        </div>
      </nav>
    </div>
  );
}
