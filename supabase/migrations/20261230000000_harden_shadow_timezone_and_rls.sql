-- ============================================================================
-- STRYVEN — SHADOW Timezone, Schema Alignment & RLS Hardening
-- File: 20261230000000_harden_shadow_timezone_and_rls.sql
--
-- Notes:
--   * Strictly additive & forward-safe (must run after 20261229000000).
--   * Zero DROP TABLE / TRUNCATE / DELETE statements; never touches legacy
--     public.shadow_army_state or any existing XP/rank/quest/study/training data.
--   * Aligns CHECK constraints with src/lib/shadow/types.ts while remaining
--     backward-compatible with any prior seed values.
--   * Adds explicit IANA timezone column to public.shadow_preferences so
--     server-side quiet hours use the user's real local timezone instead of UTC.
--   * Tightens RLS on shadow_messages and shadow_reactions so parent
--     conversation_id / event_id ownership is enforced on INSERT/UPDATE.
--   * Adds missing covering FK indexes for shadow_messages and shadow_reactions.
--
-- Rollback plan (manual):
--   ALTER TABLE public.shadow_preferences DROP COLUMN IF EXISTS timezone;
-- ============================================================================

-- 1. Persist explicit IANA timezone identifier for authoritative quiet hours
ALTER TABLE public.shadow_preferences
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'UTC';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'shadow_preferences_timezone_format_chk'
      AND conrelid = 'public.shadow_preferences'::regclass
  ) THEN
    ALTER TABLE public.shadow_preferences
      ADD CONSTRAINT shadow_preferences_timezone_format_chk
      CHECK (char_length(timezone) BETWEEN 1 AND 64 AND timezone ~ '^[A-Za-z0-9_/+.-]+$');
  END IF;
END
$$;

-- 2. Align preference, memory, message, and audit CHECK constraints with client types
DO $$
BEGIN
  ALTER TABLE public.shadow_preferences
    DROP CONSTRAINT IF EXISTS shadow_preferences_tone_check;
  ALTER TABLE public.shadow_preferences
    ADD CONSTRAINT shadow_preferences_tone_check
    CHECK (tone IN ('calm', 'strategic', 'direct', 'encouraging', 'supportive', 'analytical'));

  ALTER TABLE public.shadow_preferences
    DROP CONSTRAINT IF EXISTS shadow_preferences_intensity_check;
  ALTER TABLE public.shadow_preferences
    ADD CONSTRAINT shadow_preferences_intensity_check
    CHECK (intensity IN ('light', 'balanced', 'focused', 'minimal', 'proactive'));

  ALTER TABLE public.shadow_preferences
    DROP CONSTRAINT IF EXISTS shadow_preferences_voice_mode_check;
  ALTER TABLE public.shadow_preferences
    ADD CONSTRAINT shadow_preferences_voice_mode_check
    CHECK (voice_mode IN ('text-only', 'text-and-voice', 'voice-first', 'off', 'on_demand', 'hybrid', 'voice_first'));

  ALTER TABLE public.shadow_memories
    DROP CONSTRAINT IF EXISTS shadow_memories_category_check;
  ALTER TABLE public.shadow_memories
    ADD CONSTRAINT shadow_memories_category_check
    CHECK (category IN ('goal', 'milestone', 'obstacle', 'routine', 'coaching', 'preference', 'summary', 'habit', 'struggle', 'schedule', 'note'));

  ALTER TABLE public.shadow_messages
    DROP CONSTRAINT IF EXISTS shadow_messages_source_check;
  ALTER TABLE public.shadow_messages
    ADD CONSTRAINT shadow_messages_source_check
    CHECK (source IN ('ai', 'local_coach', 'achievement', 'fallback', 'user', 'local', 'system'));

  ALTER TABLE public.shadow_action_audit
    DROP CONSTRAINT IF EXISTS shadow_action_audit_action_type_check;
  ALTER TABLE public.shadow_action_audit
    ADD CONSTRAINT shadow_action_audit_action_type_check
    CHECK (action_type IN ('navigate', 'open_quest', 'open_training', 'open_study', 'show_achievement', 'review_daily_plan', 'save_goal_memory', 'save_memory', 'open_briefing', 'speak_summary'));
END
$$;

-- 3. Add optional memory_key column for deterministic cross-device deduplication
ALTER TABLE public.shadow_memories
  ADD COLUMN IF NOT EXISTS memory_key text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'shadow_memories_key_length_chk'
      AND conrelid = 'public.shadow_memories'::regclass
  ) THEN
    ALTER TABLE public.shadow_memories
      ADD CONSTRAINT shadow_memories_key_length_chk
      CHECK (memory_key IS NULL OR char_length(memory_key) BETWEEN 1 AND 80);
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_shadow_memories_user_layer_key
  ON public.shadow_memories (user_id, layer, memory_key)
  WHERE memory_key IS NOT NULL;

-- 4. Covering indexes for ownership-scoped foreign key checks
CREATE INDEX IF NOT EXISTS idx_shadow_messages_conv_owner_fk
  ON public.shadow_messages (conversation_id, user_id);

CREATE INDEX IF NOT EXISTS idx_shadow_reactions_event_owner_fk
  ON public.shadow_reactions (event_id, user_id)
  WHERE event_id IS NOT NULL;

-- 5. Harden cross-table ownership checks in RLS for messages & reactions
DROP POLICY IF EXISTS shadow_messages_owner ON public.shadow_messages;
CREATE POLICY shadow_messages_owner ON public.shadow_messages
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1
      FROM public.shadow_conversations AS c
      WHERE c.id = conversation_id
        AND c.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS shadow_reactions_owner ON public.shadow_reactions;
CREATE POLICY shadow_reactions_owner ON public.shadow_reactions
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (
      event_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.shadow_achievement_events AS e
        WHERE e.id = event_id
          AND e.user_id = (SELECT auth.uid())
      )
    )
  );

-- 6. Re-assert strict least-privilege grants (zero anon / PUBLIC access)
REVOKE ALL ON public.shadow_preferences, public.shadow_conversations, public.shadow_messages,
  public.shadow_memories, public.shadow_achievement_events, public.shadow_reactions,
  public.shadow_push_subscriptions, public.shadow_action_audit FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.shadow_preferences, public.shadow_conversations,
  public.shadow_messages, public.shadow_memories, public.shadow_achievement_events,
  public.shadow_reactions, public.shadow_push_subscriptions, public.shadow_action_audit TO authenticated;
