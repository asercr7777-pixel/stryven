import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getRouteSeoMeta, PUBLIC_LANDING_TITLE } from './seo';
import { ECOSYSTEM_MODULES } from '../data/landing';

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

  it('keeps public SEO, landing modules, and Settings panels aligned with all 8 active modules', () => {
    const root = process.cwd();
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const dataAccount = fs.readFileSync(path.join(root, 'src/components/settings/DataAccountPanel.tsx'), 'utf8');
    const notifications = fs.readFileSync(path.join(root, 'src/components/settings/NotificationsPanel.tsx'), 'utf8');
    const privacy = fs.readFileSync(path.join(root, 'src/components/settings/PrivacyPanel.tsx'), 'utf8');

    assert.equal(ECOSYSTEM_MODULES.length, 8);
    assert.ok(ECOSYSTEM_MODULES.some((m) => m.id === 'rules' && m.title === 'THE RULES'));
    assert.match(html, /All eight modules inside STRYVEN/);
    assert.match(html, /THE RULES/);
    assert.match(dataAccount, /syncSnapshot\.domains\.rules/);
    assert.match(dataAccount, /Export JSON Backup/);
    assert.match(privacy, /Personal Code \(THE RULES\)/);
    assert.equal(/push delivery depends/i.test(notifications), false);
    assert.match(notifications, /not currently sent/i);
  });
});
