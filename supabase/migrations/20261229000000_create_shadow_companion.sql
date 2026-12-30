-- ============================================================================
-- STRYVEN — SHADOW Companion Schema (Strictly Additive Migration)
-- File: 20261229000000_create_shadow_companion.sql
--
-- Notes:
--   * Zero destructive statements (no DROP/TRUNCATE/DELETE/ALTER existing).
--   * Does NOT touch legacy public.shadow_army_state or any existing XP/rank/
--     quest/rules/study/training tables.
--   * Every table enforces strict owner-only RLS using (SELECT auth.uid()) = user_id.
--   * Revokes all access from PUBLIC and anon; grants minimum required to authenticated.
--   * Rollback plan (manual, only if intentionally removing Shadow):
--       DROP TABLE IF EXISTS public.shadow_action_audit,
--         public.shadow_push_subscriptions, public.shadow_reactions,
--         public.shadow_achievement_events, public.shadow_memories,
--         public.shadow_messages, public.shadow_conversations,
--         public.shadow_preferences;
-- ============================================================================

CREATE OR REPLACE FUNCTION public.shadow_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.shadow_set_updated_at() FROM PUBLIC, anon, authenticated;

-- 1. shadow_preferences
CREATE TABLE IF NOT EXISTS public.shadow_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true,
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ar')),
  arabic_dialect text NOT NULL DEFAULT 'egyptian' CHECK (arabic_dialect IN ('standard', 'egyptian')),
  tone text NOT NULL DEFAULT 'supportive' CHECK (tone IN ('calm', 'direct', 'supportive', 'analytical')),
  intensity text NOT NULL DEFAULT 'balanced' CHECK (intensity IN ('minimal', 'balanced', 'proactive')),
  voice_mode text NOT NULL DEFAULT 'hybrid' CHECK (voice_mode IN ('off', 'on_demand', 'hybrid', 'voice_first')),
  voice_rate numeric(3,2) NOT NULL DEFAULT 1.00 CHECK (voice_rate >= 0.60 AND voice_rate <= 1.60),
  voice_volume numeric(3,2) NOT NULL DEFAULT 0.90 CHECK (voice_volume >= 0.00 AND voice_volume <= 1.00),
  voice_uri text,
  primary_goal text NOT NULL DEFAULT '' CHECK (char_length(primary_goal) <= 240),
  reactions jsonb NOT NULL DEFAULT '{"inAppEnabled":true,"smallAchievements":true,"majorAchievements":true,"speakMajorAchievements":false}'::jsonb,
  proactive jsonb NOT NULL DEFAULT '{"enabled":true,"dailyBriefingEnabled":true,"eveningReviewEnabled":true,"quietHoursStart":"22:30","quietHoursEnd":"07:00","cooldownMinutes":45,"maxPerDay":6}'::jsonb,
  memory_enabled boolean NOT NULL DEFAULT true,
  onboarding_completed boolean NOT NULL DEFAULT false,
  onboarding_dismissed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. shadow_conversations
CREATE TABLE IF NOT EXISTS public.shadow_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Shadow Session' CHECK (char_length(title) <= 120),
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ar')),
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. shadow_messages
CREATE TABLE IF NOT EXISTS public.shadow_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.shadow_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'shadow', 'system')),
  content text NOT NULL CHECK (char_length(content) <= 4000),
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ar')),
  source text NOT NULL DEFAULT 'local' CHECK (source IN ('ai', 'local', 'system')),
  model text CHECK (model IS NULL OR char_length(model) <= 80),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. shadow_memories
CREATE TABLE IF NOT EXISTS public.shadow_memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  layer text NOT NULL DEFAULT 'long_term' CHECK (layer IN ('short_term', 'long_term', 'preference')),
  category text NOT NULL DEFAULT 'note' CHECK (category IN ('goal', 'habit', 'preference', 'struggle', 'milestone', 'schedule', 'note')),
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 500),
  importance smallint NOT NULL DEFAULT 3 CHECK (importance BETWEEN 1 AND 5),
  source text NOT NULL DEFAULT 'user' CHECK (source IN ('user', 'ai', 'event')),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. shadow_achievement_events (idempotent event ledger)
CREATE TABLE IF NOT EXISTS public.shadow_achievement_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL CHECK (char_length(idempotency_key) BETWEEN 3 AND 220),
  event_type text NOT NULL CHECK (char_length(event_type) <= 64),
  source_module text NOT NULL CHECK (char_length(source_module) <= 32),
  record_id text CHECK (record_id IS NULL OR char_length(record_id) <= 120),
  title text NOT NULL CHECK (char_length(title) <= 160),
  importance text NOT NULL CHECK (importance IN ('small', 'regular', 'significant', 'major', 'consistency', 'rank_up')),
  delivery_status text NOT NULL DEFAULT 'confirmed' CHECK (delivery_status IN ('confirmed', 'local', 'queued')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  completed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);

-- 6. shadow_reactions
CREATE TABLE IF NOT EXISTS public.shadow_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_id uuid REFERENCES public.shadow_achievement_events(id) ON DELETE SET NULL,
  idempotency_key text NOT NULL CHECK (char_length(idempotency_key) BETWEEN 3 AND 220),
  event_type text NOT NULL CHECK (char_length(event_type) <= 64),
  source_module text NOT NULL CHECK (char_length(source_module) <= 32),
  importance text NOT NULL CHECK (importance IN ('small', 'regular', 'significant', 'major', 'consistency', 'rank_up')),
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ar')),
  reaction_text text NOT NULL CHECK (char_length(reaction_text) <= 600),
  spoken boolean NOT NULL DEFAULT false,
  dismissed boolean NOT NULL DEFAULT false,
  push_sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);

-- 7. shadow_push_subscriptions (device-specific Web Push endpoints)
CREATE TABLE IF NOT EXISTS public.shadow_push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL CHECK (char_length(endpoint) <= 2048 AND endpoint LIKE 'https://%'),
  p256dh_key text NOT NULL CHECK (char_length(p256dh_key) <= 512),
  auth_key text NOT NULL CHECK (char_length(auth_key) <= 256),
  device_label text NOT NULL DEFAULT 'STRYVEN Device' CHECK (char_length(device_label) <= 80),
  platform text NOT NULL DEFAULT 'unknown' CHECK (platform IN ('android', 'ios', 'desktop', 'unknown')),
  categories jsonb NOT NULL DEFAULT '{"achievements":true,"quests":true,"training":true,"study":true,"rules":true,"ranks":true,"daily_briefing":true,"weekly_review":true,"alerts":true}'::jsonb,
  enabled boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, endpoint)
);

-- 8. shadow_action_audit (controlled approval log)
CREATE TABLE IF NOT EXISTS public.shadow_action_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_type text NOT NULL CHECK (action_type IN ('navigate', 'save_memory', 'open_briefing', 'speak_summary')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'approved', 'rejected', 'executed', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

-- Covering indexes for owner-scoped queries
CREATE INDEX IF NOT EXISTS idx_shadow_conversations_user_updated ON public.shadow_conversations (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_shadow_messages_conv_created ON public.shadow_messages (conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_shadow_messages_user_created ON public.shadow_messages (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shadow_memories_user_layer ON public.shadow_memories (user_id, layer, importance DESC);
CREATE INDEX IF NOT EXISTS idx_shadow_events_user_completed ON public.shadow_achievement_events (user_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_shadow_reactions_user_created ON public.shadow_reactions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shadow_push_subs_user_enabled ON public.shadow_push_subscriptions (user_id, enabled);
CREATE INDEX IF NOT EXISTS idx_shadow_action_audit_user_created ON public.shadow_action_audit (user_id, created_at DESC);

-- Updated-at triggers
DROP TRIGGER IF EXISTS trg_shadow_preferences_updated_at ON public.shadow_preferences;
CREATE TRIGGER trg_shadow_preferences_updated_at
  BEFORE UPDATE ON public.shadow_preferences
  FOR EACH ROW EXECUTE FUNCTION public.shadow_set_updated_at();

DROP TRIGGER IF EXISTS trg_shadow_conversations_updated_at ON public.shadow_conversations;
CREATE TRIGGER trg_shadow_conversations_updated_at
  BEFORE UPDATE ON public.shadow_conversations
  FOR EACH ROW EXECUTE FUNCTION public.shadow_set_updated_at();

DROP TRIGGER IF EXISTS trg_shadow_memories_updated_at ON public.shadow_memories;
CREATE TRIGGER trg_shadow_memories_updated_at
  BEFORE UPDATE ON public.shadow_memories
  FOR EACH ROW EXECUTE FUNCTION public.shadow_set_updated_at();

DROP TRIGGER IF EXISTS trg_shadow_push_subs_updated_at ON public.shadow_push_subscriptions;
CREATE TRIGGER trg_shadow_push_subs_updated_at
  BEFORE UPDATE ON public.shadow_push_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.shadow_set_updated_at();

-- Enable Row Level Security on every Shadow table
ALTER TABLE public.shadow_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shadow_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shadow_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shadow_memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shadow_achievement_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shadow_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shadow_push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shadow_action_audit ENABLE ROW LEVEL SECURITY;

-- Strict table grants (no anon / public access)
REVOKE ALL ON public.shadow_preferences, public.shadow_conversations, public.shadow_messages,
  public.shadow_memories, public.shadow_achievement_events, public.shadow_reactions,
  public.shadow_push_subscriptions, public.shadow_action_audit FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.shadow_preferences, public.shadow_conversations,
  public.shadow_messages, public.shadow_memories, public.shadow_achievement_events,
  public.shadow_reactions, public.shadow_push_subscriptions, public.shadow_action_audit TO authenticated;

-- Owner-only RLS policies
DROP POLICY IF EXISTS shadow_preferences_owner ON public.shadow_preferences;
CREATE POLICY shadow_preferences_owner ON public.shadow_preferences
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS shadow_conversations_owner ON public.shadow_conversations;
CREATE POLICY shadow_conversations_owner ON public.shadow_conversations
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS shadow_messages_owner ON public.shadow_messages;
CREATE POLICY shadow_messages_owner ON public.shadow_messages
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS shadow_memories_owner ON public.shadow_memories;
CREATE POLICY shadow_memories_owner ON public.shadow_memories
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS shadow_events_owner ON public.shadow_achievement_events;
CREATE POLICY shadow_events_owner ON public.shadow_achievement_events
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS shadow_reactions_owner ON public.shadow_reactions;
CREATE POLICY shadow_reactions_owner ON public.shadow_reactions
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS shadow_push_subs_owner ON public.shadow_push_subscriptions;
CREATE POLICY shadow_push_subs_owner ON public.shadow_push_subscriptions
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS shadow_action_audit_owner ON public.shadow_action_audit;
CREATE POLICY shadow_action_audit_owner ON public.shadow_action_audit
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
