import { Suspense, lazy, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, X } from 'lucide-react';
import { useTranslation } from '../i18n';
import { useAuth } from '../hooks/useAuth';
import { FebricaLogo } from '../components/FebricaLogo';
import { FebricaObjectCanvas, type ObjectKind } from '../components/FebricaObjectCard';
import { Button, LanguageSwitch, ThemeToggle } from '../components/ui';

const Febrica3DScene = lazy(() => import('../components/Febrica3DScene'));

const SCENE_KEYS = ['intro', 'vessel', 'elements', 'transform'] as const;

export function LandingPage() {
  const { t, lang, dict } = useTranslation();
  const { user } = useAuth();

  const [sceneIdx, setSceneIdx] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0.08);
  const [selectedPillar, setSelectedPillar] = useState<{
    key: string;
    title: string;
    short: string;
    detail: string;
  } | null>(null);

  const tagline = lang === 'hi' ? t('landing.hindiTagline') : t('brand.tagline');
  const primaryHref = user ? '/dashboard' : '/register';

  const targets = [0.08, 0.36, 0.62, 0.92];

  // Smooth autonomous scene playback (no scroll-pinning or scroll-jacking)
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSceneIdx((prev) => {
        const next = (prev + 1) % SCENE_KEYS.length;
        setScrollProgress(targets[next]);
        return next;
      });
    }, 4500);
    return () => window.clearInterval(timer);
  }, []);

  const activeCopy = dict.landing.stageCopy[sceneIdx] || dict.landing.stageCopy[0];

  const jumpToScene = (idx: number) => {
    setSceneIdx(idx);
    setScrollProgress(targets[idx]);
  };

  return (
    <div id="home" className="min-h-screen bg-[#F7F5EF] text-[#17243A]">
      {/* Minimal Ivory Top Navigation */}
      <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-[#E5E1D8] bg-white/95 px-4 lg:px-10">
        <a href="#home" className="shrink-0">
          <FebricaLogo size={28} />
        </a>

        <nav className="hidden items-center gap-6 text-[13px] font-medium text-[#606875] lg:flex">
          <a href="#home" className="transition-colors hover:text-[#17243A]">
            {t('landing.nav.home')}
          </a>
          <a href="#how-it-works" className="transition-colors hover:text-[#17243A]">
            {t('landing.nav.howItWorks')}
          </a>
          <a href="#algorithms" className="transition-colors hover:text-[#17243A]">
            {t('landing.nav.algorithms')}
          </a>
          <a href="#features" className="transition-colors hover:text-[#17243A]">
            {t('landing.nav.features')}
          </a>
          <a href="#about" className="transition-colors hover:text-[#17243A]">
            {t('landing.nav.about')}
          </a>
        </nav>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <LanguageSwitch compact={false} />
          <ThemeToggle />
          {user ? (
            <Link to="/dashboard">
              <Button size="sm">
                {t('nav.overview')} <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          ) : (
            <>
              <Link to="/login" className="hidden sm:inline-block">
                <Button variant="ghost" size="sm">
                  {t('landing.signIn')}
                </Button>
              </Link>
              <Link to="/register">
                <Button size="sm">{t('landing.getStarted')}</Button>
              </Link>
            </>
          )}
        </div>
      </header>

      {/* ==================== 3D STUDIO HERO (NORMAL SCROLL, AUTO-PLAYING SCENES 1–4) ==================== */}
      <section
        id="how-it-works"
        className="relative flex min-h-[calc(100vh-4rem)] w-full flex-col justify-between overflow-hidden border-b border-[#E5E1D8]"
      >
        <div className="absolute inset-0">
          <Suspense fallback={<div className="h-full w-full bg-[#F7F5EF]" />}>
            <Febrica3DScene scrollProgress={scrollProgress} />
          </Suspense>
        </div>

        {/* Top Editorial Brand Header + Scene Selector Pills */}
        <div className="relative z-10 flex flex-col items-center gap-3 px-4 pt-6 text-center">
          {sceneIdx === 0 && (
            <div className="animate-fb-fade">
              <div className="text-2xl font-bold tracking-[0.22em] text-[#17243A] sm:text-3xl">
                {t('brand.name')}
              </div>
              <p className="mt-1 text-xs font-medium tracking-wide text-[#606875] sm:text-sm">
                {tagline}
              </p>
            </div>
          )}

          <div className="inline-flex flex-wrap items-center justify-center gap-1 rounded-full border border-[#E5E1D8] bg-white/90 px-1.5 py-1">
            {SCENE_KEYS.map((key, idx) => (
              <button
                key={key}
                type="button"
                onClick={() => jumpToScene(idx)}
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  sceneIdx === idx
                    ? 'bg-[#17243A] text-[#F7F5EF]'
                    : 'text-[#606875] hover:text-[#17243A]'
                }`}
              >
                0{idx + 1} · {t(`landing.scenes.${key}`)}
              </button>
            ))}
          </div>
        </div>

        {/* Bottom Storytelling Caption */}
        <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-4 px-6 pb-8 sm:flex-row sm:items-end">
          <div className="max-w-md rounded-xl border border-[#E5E1D8] bg-white/90 px-5 py-4 text-left">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#898B8D]">
              {activeCopy.eyebrow}
            </p>
            <h2 className="mt-1 text-base font-semibold leading-snug text-[#17243A] sm:text-lg">
              {activeCopy.title}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#606875]">{activeCopy.desc}</p>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="#algorithms"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E1D8] bg-white/90 px-4 py-2 text-xs font-medium text-[#17243A] hover:bg-[#F0EDE4]"
            >
              <span>{t('landing.nav.algorithms')}</span>
              <ArrowDown className="h-3.5 w-3.5" />
            </a>
            <Link to={primaryHref}>
              <Button size="md">
                {t('landing.exploreBtn')} <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* ==================== SCENE 5: INGREDIENT-STYLE 6-OBJECT SHOWCASE ==================== */}
      <section id="algorithms" className="mx-auto max-w-6xl px-6 py-24">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#898B8D]">
            {t('landing.showcaseLabel')}
          </p>
          <h2 className="mt-2.5 text-3xl font-semibold tracking-tight text-[#17243A]">
            {t('landing.showcaseTitle')}
          </h2>
          <p className="mt-3 text-sm text-[#606875]">{t('landing.showcaseSubtitle')}</p>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {dict.landing.pillars.map((pillar) => (
            <button
              key={pillar.key}
              type="button"
              onClick={() => setSelectedPillar(pillar)}
              className="fb-card group flex flex-col overflow-hidden text-left transition-colors hover:border-[#17243A]/45 cursor-pointer"
            >
              <div className="border-b border-[#E5E1D8] p-3">
                <FebricaObjectCanvas kind={pillar.key as ObjectKind} height={180} />
              </div>
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <h3 className="text-[15px] font-semibold text-[#17243A]">{pillar.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#606875]">{pillar.short}</p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[#17243A] opacity-80 transition-opacity group-hover:opacity-100">
                  {t('landing.showcaseLearnMore')} <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* ==================== FEATURES SECTION ==================== */}
      <section id="features" className="border-y border-[#E5E1D8] bg-[#FAF9F5] py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#898B8D]">
              {t('landing.featuresLabel')}
            </p>
            <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-[#17243A] sm:text-3xl">
              {t('landing.featuresTitle')}
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {dict.landing.features.map((f, idx) => (
              <div key={f.title} className="fb-card p-6">
                <span className="font-mono text-[11px] text-[#898B8D]">0{idx + 1}</span>
                <h3 className="mt-3 text-sm font-semibold text-[#17243A]">{f.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#606875]">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== ABOUT SECTION ==================== */}
      <section id="about" className="mx-auto max-w-4xl px-6 py-20 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#898B8D]">
          {t('landing.aboutLabel')}
        </p>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight text-[#17243A] sm:text-3xl">
          {t('landing.aboutTitle')}
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-[#606875]">
          {t('landing.aboutBody')}
        </p>
      </section>

      {/* ==================== SCENE 6: FINAL 3-PEDESTAL BRAND PRESENTATION ==================== */}
      <section className="border-t border-[#E5E1D8] bg-white py-24">
        <div className="mx-auto max-w-6xl px-6 text-center">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {dict.landing.finalPedestals.map((item) => (
              <div key={item.key} className="fb-card overflow-hidden p-3 text-center">
                <FebricaObjectCanvas kind={item.key as ObjectKind} height={190} />
                <div className="px-3 pb-3 pt-4">
                  <h3 className="text-sm font-semibold text-[#17243A]">{item.title}</h3>
                  <p className="mt-1 text-xs text-[#606875]">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <h2 className="mt-14 text-3xl font-semibold tracking-tight text-[#17243A] sm:text-4xl">
            {t('landing.finalTitle')}
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-[#606875]">
            {t('landing.finalSubtitle')}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link to={primaryHref}>
              <Button size="lg">
                {t('landing.exploreBtn')} <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to={user ? '/datasets' : '/register'}>
              <Button variant="secondary" size="lg">
                {t('landing.getStarted')}
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Minimal Editorial Footer */}
      <footer className="border-t border-[#E5E1D8] bg-[#F7F5EF] py-7">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 text-xs text-[#898B8D]">
          <FebricaLogo size={24} showTagline tagline={tagline} />
          <span>{t('brand.philosophy')}</span>
        </div>
      </footer>

      {/* Algorithm Explanation Modal */}
      {selectedPillar && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#17243A]/40 p-4"
          onClick={() => setSelectedPillar(null)}
        >
          <div
            className="fb-card w-full max-w-lg overflow-hidden shadow-lg animate-fb-fade"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E1D8] bg-[#FAF9F5] px-5 py-3.5">
              <h3 className="text-sm font-semibold text-[#17243A]">{selectedPillar.title}</h3>
              <button
                type="button"
                onClick={() => setSelectedPillar(null)}
                className="rounded p-1 text-[#606875] hover:bg-[#E5E1D8] hover:text-[#17243A] cursor-pointer"
                aria-label={t('landing.showcaseClose')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5">
              <div className="mb-4 overflow-hidden rounded-lg border border-[#E5E1D8]">
                <FebricaObjectCanvas kind={selectedPillar.key as ObjectKind} height={170} />
              </div>
              <p className="text-xs font-medium text-[#263650]">{selectedPillar.short}</p>
              <p className="mt-2.5 text-sm leading-relaxed text-[#606875]">{selectedPillar.detail}</p>
              <div className="mt-5 flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setSelectedPillar(null)}>
                  {t('landing.showcaseClose')}
                </Button>
                <Link to={primaryHref}>
                  <Button size="sm">
                    {t('landing.getStarted')} <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default LandingPage;
