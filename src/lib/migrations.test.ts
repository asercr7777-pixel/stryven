import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'supabase/migrations');

function readMigration(filename: string): string {
  return fs.readFileSync(path.join(MIGRATIONS_DIR, filename), 'utf8');
}

test('20261217 forward migration aligns save_user_preferences palette fallbacks safely', () => {
  const sql = readMigration('20261217000000_align_save_user_preferences_palette_fallbacks.sql');

  // Legacy orange/light-blue fallback colors must not remain inside save_user_preferences
  assert.equal(/#ff7a18/i.test(sql), false);
  assert.equal(/#5b9be6/i.test(sql), false);
  assert.equal(/#10233b/i.test(sql), false);

  // Unified Dark Hunter OS defaults must be used cleanly for missing profile/friend fallback paths
  assert.match(sql, /'#3975E8'/);
  assert.match(sql, /'#0D1222'/);
  assert.match(sql, /'#8C5CFF'/);

  // Unlimited Main Quests preserved; daily/XP caps & security invariants preserved
  assert.match(sql, /Main Quests are unlimited/);
  assert.match(sql, /LEAST\(100::bigint/);
  assert.match(sql, /SET search_path TO ''/);
  assert.match(sql, /SECURITY DEFINER/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.save_user_preferences\(jsonb, text\) FROM PUBLIC, anon;/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.save_user_preferences\(jsonb, text\) TO authenticated;/);

  // Must NEVER perform blanket overwrites of existing user profile colors
  assert.equal(/UPDATE public\.profiles\s+SET[\s\S]*?(?<!WHERE id = v_uid)/i.test(sql.replace(/UPDATE public\.profiles[\s\S]*?WHERE id = v_uid;/g, '')), false);
  assert.equal(/\bDROP\s+TABLE\b/i.test(sql), false);
  assert.equal(/\bDISABLE\s+ROW\s+LEVEL\s+SECURITY\b/i.test(sql), false);
});

test('20261216 palette default migration preserves existing user choices and least-privilege grants', () => {
  const sql = readMigration('20261216000000_unify_profile_accent_default_purple.sql');

  assert.match(sql, /ALTER COLUMN avatar_color SET DEFAULT '#3975E8'/);
  assert.match(sql, /ALTER COLUMN banner_color SET DEFAULT '#0D1222'/);
  assert.match(sql, /ALTER COLUMN name_color SET DEFAULT '#8C5CFF'/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.stryven_build_default_state\(date, text\) FROM PUBLIC, anon, authenticated;/);
  assert.equal(/\bUPDATE\s+public\.profiles\b/i.test(sql), false);
  assert.equal(/\bUPDATE\s+public\.user_state\b/i.test(sql), false);
});

test('landing copy stays aligned with MAX_CUSTOM_TASK_XP = 100 and dead legacy images are absent', () => {
  const landingView = fs.readFileSync(path.resolve(process.cwd(), 'src/views/LandingPage.tsx'), 'utf8');
  const landingData = fs.readFileSync(path.resolve(process.cwd(), 'src/data/landing.ts'), 'utf8');
  const preview = fs.readFileSync(path.resolve(process.cwd(), 'src/components/landing/AegisSystemPreview.tsx'), 'utf8');

  assert.equal(/200\s*(base\s*)?XP\s*\/\s*quest/i.test(landingView), false);
  assert.equal(/200\s*(base\s*)?XP/i.test(landingData), false);
  assert.equal(/up to 200 per quest/i.test(preview), false);

  const imagesDir = path.resolve(process.cwd(), 'src/assets/images');
  const files = fs.readdirSync(imagesDir);
  assert.equal(files.includes('aegis_auth_panel_1796765925185.jpg'), false);
  assert.equal(files.includes('aegis_hero_chamber_1796765925805.jpg'), false);
  assert.equal(files.includes('stryven_hero_hunter.webp'), true);
});
