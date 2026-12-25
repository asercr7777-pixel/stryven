-- ============================================================================
-- STRYVEN 2.9.3 — Composite Foreign-Key Covering Indexes for THE RULES
-- Migration: 20261220000000_index_personal_code_foreign_keys.sql
--
-- Purpose:
--   Add covering B-tree indexes matching the exact column order of the three
--   composite ownership foreign keys defined in
--   20261218000000_create_personal_code_rules.sql:
--     1. personal_rules (element_id, user_id) -> personal_elements (id, user_id)
--     2. personal_rule_completions (rule_id, user_id) -> personal_rules (id, user_id)
--     3. personal_rule_completions (element_id, user_id) -> personal_elements (id, user_id)
--
-- Safety:
--   * Strictly additive and idempotent (IF NOT EXISTS).
--   * Zero table alterations, zero data mutations, zero RLS/grant changes.
--   * Does NOT replay or modify prior Personal Code migrations.
--
-- Pre-flight check:
--   SELECT tablename, indexname FROM pg_indexes
--   WHERE schemaname = 'public'
--     AND tablename IN ('personal_rules', 'personal_rule_completions');
--
-- Rollback (if ever required):
--   DROP INDEX IF EXISTS public.personal_rules_element_owner_fk_idx;
--   DROP INDEX IF EXISTS public.personal_rule_completions_rule_owner_fk_idx;
--   DROP INDEX IF EXISTS public.personal_rule_completions_element_owner_fk_idx;
-- ============================================================================

CREATE INDEX IF NOT EXISTS personal_rules_element_owner_fk_idx
  ON public.personal_rules (element_id, user_id);

CREATE INDEX IF NOT EXISTS personal_rule_completions_rule_owner_fk_idx
  ON public.personal_rule_completions (rule_id, user_id);

CREATE INDEX IF NOT EXISTS personal_rule_completions_element_owner_fk_idx
  ON public.personal_rule_completions (element_id, user_id);
