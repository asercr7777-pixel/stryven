import { Suspense, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { Loader2, RefreshCw } from 'lucide-react';
import { AegisShell } from './components/shell/AegisShell';
import type { ViewId } from './lib/navigation';
import { Background } from './components/Background';
import { ToastContainer } from './components/ui/Toast';
import { Confetti } from './components/ui/Confetti';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { AuthProvider, useAuth } from './lib/auth';
import { StoreProvider } from './store/StoreContext';
import { useStore } from './store/useStore';
import { syncSoundFlag } from './lib/sound';
import { usePWA } from './hooks/usePWA';
import { InstallButton } from './components/pwa/InstallButton';
import { OnboardingWizard } from './components/onboarding/OnboardingWizard';
import { isSupabaseConfigured } from './lib/supabase';
import { RankUpCelebration } from './components/RankUpCelebration';
import { getRouteSeoMeta } from './lib/seo';
import { lazyWithRetry } from './lib/lazyWithRetry';


const Dashboard = lazyWithRetry('Dashboard', () => import('./views/Dashboard').then((m) => ({ default: m.Dashboard })));
const Missions = lazyWithRetry('Missions', () => import('./views/Missions').then((m) => ({ default: m.Missions })));
const Training = lazyWithRetry('Training', () => import('./views/Training').then((m) => ({ default: m.Training })));
const Study = lazyWithRetry('Study', () => import('./views/Study').then((m) => ({ default: m.Study })));
const Leaderboard = lazyWithRetry('Leaderboard', () => import('./views/Leaderboard').then((m) => ({ default: m.Leaderboard })));
const Profile = lazyWithRetry('Profile', () => import('./views/Profile').then((m) => ({ default: m.Profile })));
const Settings = lazyWithRetry('Settings', () => import('./views/Settings').then((m) => ({ default: m.Settings })));
const LandingPage = lazyWithRetry('LandingPage', () => import('./views/LandingPage').then((m) => ({ default: m.LandingPage })));
const Auth = lazyWithRetry('Auth', () => import('./views/Auth').then((m) => ({ default: m.Auth })));
const ResetPassword = lazyWithRetry('ResetPassword', () => import('./views/ResetPassword').then((m) => ({ default: m.ResetPassword })));

const VALID_VIEWS = new Set<ViewId>([
  'dashboard',
  'quests',
  'workout',
  'study',
  'leaderboard',
  'profile',
  'settings',
]);

const VIEW_ALIASES: Record<string, ViewId> = {
  missions: 'quests',
  training: 'workout',
  focus: 'study',
  ranks: 'leaderboard',
  rankings: 'leaderboard',
};

const PUBLIC_LANDING_VIEWS = new Set(['', 'home', 'landing', 'overview']);

function getViewFromUrl(): ViewId {
  if (typeof window === 'undefined') return 'dashboard';
  const requested = new URLSearchParams(window.location.search).get('view');
  if (!requested) return 'dashboard';
  if (requested in VIEW_ALIASES) return VIEW_ALIASES[requested];
  return VALID_VIEWS.has(requested as ViewId) ? (requested as ViewId) : 'dashboard';
}

function getInitialPublicScreen(): 'landing' | 'auth' {
  if (typeof window === 'undefined') return 'landing';
  const params = new URLSearchParams(window.location.search);
  const requested = (params.get('view') ?? '').trim().toLowerCase();
  const modeParam = (params.get('mode') ?? '').trim().toLowerCase();
  if (
    requested === 'auth' ||
    requested === 'login' ||
    requested === 'signup' ||
    modeParam === 'login' ||
    modeParam === 'signup'
  ) {
    return 'auth';
  }
  if (!PUBLIC_LANDING_VIEWS.has(requested) && (requested in VIEW_ALIASES || VALID_VIEWS.has(requested as ViewId))) {
    return 'auth';
  }
  return 'landing';
}

function getInitialAuthMode(): 'login' | 'signup' {
  if (typeof window === 'undefined') return 'login';
  const params = new URLSearchParams(window.location.search);
  const modeParam = (params.get('mode') ?? '').trim().toLowerCase();
  const viewParam = (params.get('view') ?? '').trim().toLowerCase();
  if (modeParam === 'signup' || viewParam === 'signup') return 'signup';
  return 'login';
}

function PageLoader() {
  return (
    <div
      className="flex min-h-[45vh] flex-col items-center justify-center gap-3 text-ink-400"
      role="status"
      aria-label="Loading page"
    >
      <Loader2 className="animate-spin text-accent-400" size={28} />
      <span className="text-xs font-mono uppercase tracking-wider">Loading module…</span>
    </div>
  );
}


function runRouteTransition(update: () => void, reducedMotion: boolean) {
  if (reducedMotion || typeof document === 'undefined') {
    update();
    return;
  }

  const viewDocument = document as Document & {
    startViewTransition?: (callback: () => void) => { finished: Promise<void> };
  };
  if (typeof viewDocument.startViewTransition !== 'function') {
    update();
    return;
  }

  try {
    const transition = viewDocument.startViewTransition(() => flushSync(update));
    void transition.finished.catch(() => undefined);
  } catch {
    update();
  }
}

function AppContent() {
  const { user, loading } = useAuth();
  const { state, cloudLoaded, cloudError, retryCloudLoad, loadFromCloud, setUserId } = useStore();
  const [view, setView] = useState<ViewId>(getViewFromUrl);
  const [publicScreen, setPublicScreen] = useState<'landing' | 'auth'>(getInitialPublicScreen);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>(getInitialAuthMode);
  const [retryingCloud, setRetryingCloud] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const { isInstalled, isInstallable, promptInstall } = usePWA();

  const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const pathname = typeof window !== 'undefined' ? window.location.pathname.replace(/\/+$/, '') : '';
  const isReset = Boolean(
    pathname === '/reset-password' ||
      (searchParams && (searchParams.get('reset') === '1' || searchParams.get('view') === 'reset-password')),
  );
  const autostart = searchParams?.get('autostart');

  useEffect(() => {
    syncSoundFlag(state.soundEnabled);
  }, [state.soundEnabled]);

  useEffect(() => {
    if (loading || typeof document === 'undefined') return;
    const seo = getRouteSeoMeta({
      isAuthenticated: Boolean(user),
      isReset,
      publicScreen,
      authMode,
      view,
    });
    document.title = seo.title;
    let robotsMeta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.name = 'robots';
      document.head.appendChild(robotsMeta);
    }
    robotsMeta.content = seo.robots;
  }, [loading, user, isReset, publicScreen, authMode, view]);

  const userId = user?.id ?? null;
  const userMetadataUsername =
    typeof user?.user_metadata?.username === 'string'
      ? user.user_metadata.username
      : typeof user?.user_metadata?.name === 'string'
        ? user.user_metadata.name
        : undefined;

  useEffect(() => {
    if (!userId) {
      setUserId(null);
      return;
    }
    void loadFromCloud(userId, userMetadataUsername);
  }, [userId, userMetadataUsername, setUserId, loadFromCloud]);

  useEffect(() => {
    if (!user) return;
    const url = new URL(window.location.href);
    const paramView = (url.searchParams.get('view') ?? '').toLowerCase();
    if (paramView === 'auth' || paramView === 'login' || paramView === 'signup' || PUBLIC_LANDING_VIEWS.has(paramView)) {
      if (url.searchParams.has('view') || url.searchParams.has('mode')) {
        url.searchParams.delete('mode');
        url.searchParams.set('view', view);
        window.history.replaceState({}, '', url);
      }
    }
  }, [user, view]);

  useEffect(() => {
    const onPopState = () => {
      runRouteTransition(() => {
        setView(getViewFromUrl());
        setPublicScreen(getInitialPublicScreen());
        setAuthMode(getInitialAuthMode());
      }, Boolean(state.accessibility?.reducedMotion));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [state.accessibility?.reducedMotion]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.accessibility?.reducedMotion) root.setAttribute('data-reduced-motion', 'true');
    else root.removeAttribute('data-reduced-motion');
    if (state.accessibility?.highContrast) root.setAttribute('data-high-contrast', 'true');
    else root.removeAttribute('data-high-contrast');
    if (state.accessibility?.compactDensity) root.setAttribute('data-compact-density', 'true');
    else root.removeAttribute('data-compact-density');
    return () => {
      root.removeAttribute('data-reduced-motion');
      root.removeAttribute('data-high-contrast');
      root.removeAttribute('data-compact-density');
    };
  }, [state.accessibility]);

  const handleNavigate = (target: ViewId) => {
    runRouteTransition(() => {
      setView(target);
      const url = new URL(window.location.href);
      url.searchParams.delete('mode');
      url.searchParams.set('view', target);
      window.history.pushState({}, '', url);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }, Boolean(state.accessibility?.reducedMotion));
  };

  const handleOpenAuth = (mode: 'login' | 'signup') => {
    runRouteTransition(() => {
      setAuthMode(mode);
      setPublicScreen('auth');
      const url = new URL(window.location.href);
      url.searchParams.set('view', 'auth');
      url.searchParams.set('mode', mode);
      window.history.pushState({}, '', url);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }, Boolean(state.accessibility?.reducedMotion));
  };

  const handleBackToLanding = () => {
    runRouteTransition(() => {
      setPublicScreen('landing');
      const url = new URL(window.location.href);
      url.searchParams.delete('view');
      url.searchParams.delete('mode');
      window.history.pushState({}, '', url);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }, Boolean(state.accessibility?.reducedMotion));
  };

  const handleCompleteOnboarding = (targetView?: ViewId) => {
    if (user?.id) {
      try {
        localStorage.setItem(`stryven-onboarding-done-${user.id}`, '1');
      } catch {
        /* ignore */
      }
    }
    setOnboardingDismissed(true);
    if (targetView) handleNavigate(targetView);
  };

  if (loading) {
    return (
      <div
        className="flex min-h-[100dvh] items-center justify-center bg-ink-950 text-ink-300"
        role="status"
        aria-label="Loading session"
      >
        <Loader2 className="animate-spin text-accent-400" size={34} />
      </div>
    );
  }

  if (isReset) {
    return (
      <>
        <Background />
        <ToastContainer />
        <Suspense fallback={<PageLoader />}>
          <ResetPassword />
        </Suspense>
      </>
    );
  }

  if (!user) {
    if (publicScreen === 'auth') {
      return (
        <>
          <Background />
          <ToastContainer />
          <Suspense fallback={<PageLoader />}>
            <Auth initialMode={authMode} onBackToLanding={handleBackToLanding} />
          </Suspense>
        </>
      );
    }

    return (
      <>
        <Background />
        <ToastContainer />
        <Suspense fallback={<PageLoader />}>
          <LandingPage onStartAuth={handleOpenAuth} />
        </Suspense>
      </>
    );
  }

  const onboardingDoneFlag = (() => {
    try {
      return Boolean(localStorage.getItem(`stryven-onboarding-done-${user.id}`));
    } catch {
      return false;
    }
  })();

  const showOnboarding =
    Boolean(user) &&
    cloudLoaded &&
    !onboardingDismissed &&
    !onboardingDoneFlag &&
    autostart !== '1' &&
    state.xp === 0 &&
    state.history.length === 0 &&
    state.workoutSessions.length === 0;

  return (
    <div className="relative min-h-[100dvh] text-ink-100">
      <Background />
      <ToastContainer />
      <Confetti />
      <RankUpCelebration xp={state.xp} claimedRankIds={state.rankRewardsClaimed} reducedMotion={Boolean(state.accessibility?.reducedMotion)} />

      <AegisShell current={view} onNavigate={handleNavigate}>
        {isSupabaseConfigured() && cloudError && (
          <div
            role="alert"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger-500/40 bg-danger-500/12 px-4 py-3 text-xs text-ink-100"
          >
            <div className="min-w-0 flex-1">
              <strong className="block font-semibold text-danger-400">Cloud sync paused</strong>
              <span className="text-ink-300">{cloudError}</span>
            </div>
            <button
              type="button"
              disabled={retryingCloud}
              onClick={() => {
                setRetryingCloud(true);
                void retryCloudLoad().finally(() => setRetryingCloud(false));
              }}
              className="btn-ghost !min-h-[38px] px-3 text-xs shrink-0"
            >
              <RefreshCw size={14} className={retryingCloud ? 'animate-spin' : ''} />
              <span>{retryingCloud ? 'Retrying…' : 'Retry Sync'}</span>
            </button>
          </div>
        )}

        {showOnboarding ? (
          <OnboardingWizard onComplete={handleCompleteOnboarding} />
        ) : (
          <Suspense fallback={<PageLoader />}>
            <div key={view} className="stryven-route-stage">
              {view === 'dashboard' && (
                <section>
                  <Dashboard onNavigate={handleNavigate} />
                  {!isInstalled && (
                    <div className="mt-6 flex justify-center sm:justify-end">
                      <InstallButton isInstallable={isInstallable} isInstalled={isInstalled} onInstall={promptInstall}>
                        Install STRYVEN
                      </InstallButton>
                    </div>
                  )}
                </section>
              )}
              {view === 'quests' && <Missions />}
              {view === 'workout' && <Training />}
              {view === 'study' && <Study />}
              {view === 'leaderboard' && <Leaderboard onNavigate={handleNavigate} />}
              {view === 'profile' && <Profile />}
              {view === 'settings' && <Settings />}
            </div>
          </Suspense>
        )}
      </AegisShell>
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <StoreProvider>
          <AppContent />
        </StoreProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
