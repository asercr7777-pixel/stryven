import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getRouteSeoMeta, PUBLIC_LANDING_TITLE } from './seo';

describe('Route SEO and private-route indexability rules', () => {
  it('allows indexing only on the public landing page', () => {
    const meta = getRouteSeoMeta({
      isAuthenticated: false,
      isReset: false,
      publicScreen: 'landing',
      authMode: 'login',
      view: 'dashboard',
    });

    assert.equal(meta.robots, 'index, follow');
    assert.equal(meta.title, PUBLIC_LANDING_TITLE);
  });

  it('marks auth and password reset screens as noindex, nofollow', () => {
    const loginMeta = getRouteSeoMeta({
      isAuthenticated: false,
      isReset: false,
      publicScreen: 'auth',
      authMode: 'login',
      view: 'dashboard',
    });
    assert.equal(loginMeta.robots, 'noindex, nofollow');
    assert.equal(loginMeta.title, 'Sign In — STRYVEN');

    const signupMeta = getRouteSeoMeta({
      isAuthenticated: false,
      isReset: false,
      publicScreen: 'auth',
      authMode: 'signup',
      view: 'dashboard',
    });
    assert.equal(signupMeta.robots, 'noindex, nofollow');
    assert.equal(signupMeta.title, 'Create Account — STRYVEN');

    const resetMeta = getRouteSeoMeta({
      isAuthenticated: false,
      isReset: true,
      publicScreen: 'landing',
      authMode: 'login',
      view: 'dashboard',
    });
    assert.equal(resetMeta.robots, 'noindex, nofollow');
    assert.equal(resetMeta.title, 'Reset Password — STRYVEN');
  });

  it('marks all authenticated private application views as noindex, nofollow', () => {
    const views = ['dashboard', 'quests', 'rules', 'workout', 'study', 'leaderboard', 'profile', 'settings'] as const;
    for (const view of views) {
      const meta = getRouteSeoMeta({
        isAuthenticated: true,
        isReset: false,
        publicScreen: 'landing',
        authMode: 'login',
        view,
      });
      assert.equal(meta.robots, 'noindex, nofollow');
      assert.ok(meta.title.includes('STRYVEN'));
    }
  });
});
