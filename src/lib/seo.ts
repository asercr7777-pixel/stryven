import type { ViewId } from './navigation';

export interface RouteSeoMeta {
  title: string;
  robots: 'index, follow' | 'noindex, nofollow';
}

export const PUBLIC_LANDING_TITLE = 'STRYVEN — Your Personal Hunter Productivity System';

const VIEW_TITLES: Record<ViewId, string> = {
  dashboard: 'Dashboard — STRYVEN',
  quests: 'Quests — STRYVEN',
  rules: 'THE RULES — STRYVEN',
  workout: 'Training — STRYVEN',
  study: 'Study Command — STRYVEN',
  leaderboard: 'Leaderboard — STRYVEN',
  profile: 'Hunter Profile — STRYVEN',
  settings: 'Settings — STRYVEN',
};

export function getRouteSeoMeta(params: {
  isAuthenticated: boolean;
  isReset: boolean;
  publicScreen: 'landing' | 'auth';
  authMode: 'login' | 'signup';
  view: ViewId;
}): RouteSeoMeta {
  if (params.isReset) {
    return {
      title: 'Reset Password — STRYVEN',
      robots: 'noindex, nofollow',
    };
  }

  if (!params.isAuthenticated) {
    if (params.publicScreen === 'auth') {
      return {
        title: params.authMode === 'signup' ? 'Create Account — STRYVEN' : 'Sign In — STRYVEN',
        robots: 'noindex, nofollow',
      };
    }

    return {
      title: PUBLIC_LANDING_TITLE,
      robots: 'index, follow',
    };
  }

  return {
    title: VIEW_TITLES[params.view] ?? 'STRYVEN',
    robots: 'noindex, nofollow',
  };
}
