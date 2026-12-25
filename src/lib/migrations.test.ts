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

test('20261218 personal code migration enforces 7 slots, +1 ledger integrity, RLS, and least-privilege RPCs', () => {
  const sql = readMigration('20261218000000_create_personal_code_rules.sql');

  // Three additive tables with strict domain constraints
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.personal_elements/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.personal_rules/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.personal_rule_completions/);
  assert.match(sql, /CHECK \(slot BETWEEN 1 AND 7\)/);
  assert.match(sql, /CHECK \(points = 1\)/);
  assert.match(sql, /UNIQUE \(user_id, idempotency_key\)/);
  assert.match(sql, /FOREIGN KEY \(element_id, user_id\)[\s\S]*?REFERENCES public\.personal_elements\s*\(id, user_id\)/);

  // RLS enabled on all three tables with initplan-optimized auth.uid()
  assert.match(sql, /ALTER TABLE public\.personal_elements ENABLE ROW LEVEL SECURITY;/);
  assert.match(sql, /ALTER TABLE public\.personal_rules ENABLE ROW LEVEL SECURITY;/);
  assert.match(sql, /ALTER TABLE public\.personal_rule_completions ENABLE ROW LEVEL SECURITY;/);
  assert.match(sql, /\(SELECT auth\.uid\(\)\) = user_id/);

  // Atomic SECURITY DEFINER RPCs with empty search_path and authenticated-only execute
  for (const fnSig of [
    'public.ensure_personal_elements()',
    'public.record_personal_rule_completion(uuid, text, timestamptz)',
    'public.reverse_personal_rule_completion(uuid, text, text)',
  ]) {
    assert.ok(sql.includes(`REVOKE ALL ON FUNCTION ${fnSig} FROM PUBLIC, anon;`), `Missing REVOKE for ${fnSig}`);
    assert.ok(sql.includes(`GRANT EXECUTE ON FUNCTION ${fnSig} TO authenticated;`), `Missing GRANT for ${fnSig}`);
  }
  assert.match(sql, /SET search_path TO ''/);
  assert.match(sql, /SECURITY DEFINER/);

  // Zero destructive SQL or direct deletion grants on completion history
  assert.equal(/\bDROP\s+TABLE\b/i.test(sql), false);
  assert.equal(/\bDISABLE\s+ROW\s+LEVEL\s+SECURITY\b/i.test(sql), false);
  assert.match(sql, /REVOKE ALL ON TABLE public\.personal_rule_completions FROM PUBLIC, anon;/);
});

test('20261220 personal code FK index migration covers all three composite ownership foreign keys safely', () => {
  const sql = readMigration('20261220000000_index_personal_code_foreign_keys.sql');

  assert.match(sql, /CREATE INDEX IF NOT EXISTS personal_rules_element_owner_fk_idx\s+ON public\.personal_rules \(element_id, user_id\);/);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS personal_rule_completions_rule_owner_fk_idx\s+ON public\.personal_rule_completions \(rule_id, user_id\);/);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS personal_rule_completions_element_owner_fk_idx\s+ON public\.personal_rule_completions \(element_id, user_id\);/);

  // Ensure comments-only rollback doesn't mask executable destructive statements
  const executableSql = sql
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');
  assert.equal(/\bDROP\s+/i.test(executableSql), false);
  assert.equal(/\bDELETE\s+FROM\b/i.test(executableSql), false);
  assert.equal(/\bUPDATE\s+/i.test(executableSql), false);
  assert.equal(/\bALTER\s+TABLE\b/i.test(executableSql), false);
});
