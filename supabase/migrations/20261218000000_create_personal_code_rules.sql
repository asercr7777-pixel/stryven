-- ============================================================================
-- STRYVEN — THE RULES (Personal Code & Seven Elements Progression System)
-- Migration: 20261218000000_create_personal_code_rules.sql
--
-- Design guarantees:
--   1. Completely independent from STRYVEN XP, Hunter Rank, Streaks & Leaderboard.
--   2. Exactly 7 stable element slots per user (element_01 .. element_07).
--   3. Unlimited user-defined personal rules per user; archiving preserves history.
--   4. Event-based completion ledger (+1 point per valid event, no daily cap,
--      no forced streak, no midnight reset, no negative penalties).
--   5. Historical points stay bound to the element_id at completion time.
--   6. Idempotency key deduplicates technical retries/double-clicks without
--      blocking multiple legitimate completions on the same day.
--   7. Reversals are auditable soft-reversals via atomic RPC (never hard-deleted).
--   8. Strict RLS using (SELECT auth.uid()) = user_id and least-privilege grants.
-- ============================================================================

-- 1. PERSONAL ELEMENTS (always exactly 7 stable slots per user)
CREATE TABLE IF NOT EXISTS public.personal_elements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  element_key text NOT NULL,
  slot smallint NOT NULL,
  name text NOT NULL,
  icon text NOT NULL DEFAULT 'compass',
  accent_color text NOT NULL DEFAULT '#8B5CF6',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT personal_elements_slot_range CHECK (slot BETWEEN 1 AND 7),
  CONSTRAINT personal_elements_key_matches_slot CHECK (element_key = ('element_0' || slot::text)),
  CONSTRAINT personal_elements_name_len CHECK (char_length(btrim(name)) BETWEEN 1 AND 40),
  CONSTRAINT personal_elements_icon_len CHECK (char_length(btrim(icon)) BETWEEN 1 AND 32),
  CONSTRAINT personal_elements_color_hex CHECK (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT personal_elements_user_key_uniq UNIQUE (user_id, element_key),
  CONSTRAINT personal_elements_user_slot_uniq UNIQUE (user_id, slot),
  CONSTRAINT personal_elements_id_user_uniq UNIQUE (id, user_id)
);

CREATE INDEX IF NOT EXISTS personal_elements_user_id_slot_idx
  ON public.personal_elements(user_id, slot);

-- 2. PERSONAL RULES (unlimited per user; archiving preserves history)
CREATE TABLE IF NOT EXISTS public.personal_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  element_id uuid NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active',
  archived_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT personal_rules_title_len CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  CONSTRAINT personal_rules_desc_len CHECK (char_length(description) <= 1000),
  CONSTRAINT personal_rules_status_check CHECK (status IN ('active', 'archived')),
  CONSTRAINT personal_rules_id_user_uniq UNIQUE (id, user_id),
  CONSTRAINT personal_rules_element_owner_fk
    FOREIGN KEY (element_id, user_id)
    REFERENCES public.personal_elements(id, user_id)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS personal_rules_user_status_idx
  ON public.personal_rules(user_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS personal_rules_element_id_idx
  ON public.personal_rules(element_id);

-- 3. PERSONAL RULE COMPLETIONS (immutable auditable +1 point ledger)
CREATE TABLE IF NOT EXISTS public.personal_rule_completions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rule_id uuid NOT NULL,
  element_id uuid NOT NULL,
  rule_title_snapshot text NOT NULL,
  points smallint NOT NULL DEFAULT 1,
  idempotency_key text NOT NULL,
  completed_at timestamptz NOT NULL DEFAULT now(),
  reversed_at timestamptz NULL,
  reversal_reason text NULL,
  reversal_idempotency_key text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT personal_rule_completions_points_eq_one CHECK (points = 1),
  CONSTRAINT personal_rule_completions_title_len CHECK (char_length(btrim(rule_title_snapshot)) BETWEEN 1 AND 120),
  CONSTRAINT personal_rule_completions_idem_len CHECK (char_length(btrim(idempotency_key)) BETWEEN 8 AND 128),
  CONSTRAINT personal_rule_completions_reason_len CHECK (reversal_reason IS NULL OR char_length(reversal_reason) <= 300),
  CONSTRAINT personal_rule_completions_user_idem_uniq UNIQUE (user_id, idempotency_key),
  CONSTRAINT personal_rule_completions_rule_owner_fk
    FOREIGN KEY (rule_id, user_id)
    REFERENCES public.personal_rules(id, user_id)
    ON DELETE RESTRICT,
  CONSTRAINT personal_rule_completions_element_owner_fk
    FOREIGN KEY (element_id, user_id)
    REFERENCES public.personal_elements(id, user_id)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS personal_rule_completions_user_completed_idx
  ON public.personal_rule_completions(user_id, completed_at DESC);

CREATE INDEX IF NOT EXISTS personal_rule_completions_rule_completed_idx
  ON public.personal_rule_completions(rule_id, completed_at DESC);

CREATE INDEX IF NOT EXISTS personal_rule_completions_element_active_idx
  ON public.personal_rule_completions(user_id, element_id)
  WHERE reversed_at IS NULL;

-- 4. Updated-at touch helper (isolated to Personal Code tables)
CREATE OR REPLACE FUNCTION public.personal_code_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_personal_elements_updated_at ON public.personal_elements;
CREATE TRIGGER trg_personal_elements_updated_at
  BEFORE UPDATE ON public.personal_elements
  FOR EACH ROW
  EXECUTE FUNCTION public.personal_code_set_updated_at();

DROP TRIGGER IF EXISTS trg_personal_rules_updated_at ON public.personal_rules;
CREATE TRIGGER trg_personal_rules_updated_at
  BEFORE UPDATE ON public.personal_rules
  FOR EACH ROW
  EXECUTE FUNCTION public.personal_code_set_updated_at();

-- 5. Enable Row Level Security & Revoke public/anon privileges
ALTER TABLE public.personal_elements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personal_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personal_rule_completions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.personal_elements FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.personal_rules FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.personal_rule_completions FROM PUBLIC, anon;

-- Elements: users may select, insert (slots 1..7 only), and update their own 7 slots. No delete.
GRANT SELECT, INSERT, UPDATE ON TABLE public.personal_elements TO authenticated;

DROP POLICY IF EXISTS select_own_personal_elements ON public.personal_elements;
CREATE POLICY select_own_personal_elements ON public.personal_elements
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS insert_own_personal_elements ON public.personal_elements;
CREATE POLICY insert_own_personal_elements ON public.personal_elements
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS update_own_personal_elements ON public.personal_elements;
CREATE POLICY update_own_personal_elements ON public.personal_elements
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- Rules: users may select, insert, and update (edit / archive / reactivate) their own rules. No hard delete.
GRANT SELECT, INSERT, UPDATE ON TABLE public.personal_rules TO authenticated;

DROP POLICY IF EXISTS select_own_personal_rules ON public.personal_rules;
CREATE POLICY select_own_personal_rules ON public.personal_rules
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS insert_own_personal_rules ON public.personal_rules;
CREATE POLICY insert_own_personal_rules ON public.personal_rules
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS update_own_personal_rules ON public.personal_rules;
CREATE POLICY update_own_personal_rules ON public.personal_rules
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- Completions ledger: SELECT only for authenticated clients.
-- All writes and auditable reversals go strictly through atomic SECURITY DEFINER RPCs.
GRANT SELECT ON TABLE public.personal_rule_completions TO authenticated;

DROP POLICY IF EXISTS select_own_personal_rule_completions ON public.personal_rule_completions;
CREATE POLICY select_own_personal_rule_completions ON public.personal_rule_completions
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 6. RPC: Idempotently provision exactly 7 neutral elements for the signed-in user
CREATE OR REPLACE FUNCTION public.ensure_personal_elements()
RETURNS SETOF public.personal_elements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_colors constant text[] := ARRAY[
    '#8B5CF6',
    '#A855F7',
    '#60A5FA',
    '#9F7AEA',
    '#7C3AED',
    '#818CF8',
    '#C4B5FD'
  ];
  v_icons constant text[] := ARRAY[
    'compass',
    'shield',
    'flame',
    'eye',
    'scale',
    'anchor',
    'sparkles'
  ];
  v_slot smallint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  FOR v_slot IN 1..7 LOOP
    INSERT INTO public.personal_elements (user_id, element_key, slot, name, icon, accent_color)
    VALUES (
      v_uid,
      'element_0' || v_slot::text,
      v_slot,
      'ELEMENT 0' || v_slot::text,
      v_icons[v_slot],
      v_colors[v_slot]
    )
    ON CONFLICT (user_id, element_key) DO NOTHING;
  END LOOP;

  RETURN QUERY
    SELECT e.*
    FROM public.personal_elements e
    WHERE e.user_id = v_uid
    ORDER BY e.slot ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_personal_elements() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_personal_elements() TO authenticated;

-- 7. RPC: Atomically record +1 point rule completion (idempotent by idempotency_key)
CREATE OR REPLACE FUNCTION public.record_personal_rule_completion(
  p_rule_id uuid,
  p_idempotency_key text,
  p_completed_at timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_key text := btrim(COALESCE(p_idempotency_key, ''));
  v_rule public.personal_rules%ROWTYPE;
  v_completion public.personal_rule_completions%ROWTYPE;
  v_already_recorded boolean := false;
  v_element_points bigint := 0;
  v_total_points bigint := 0;
  v_completed_at timestamptz := COALESCE(p_completed_at, now());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_rule_id IS NULL THEN
    RAISE EXCEPTION 'rule_id is required' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_key) < 8 OR char_length(v_key) > 128 THEN
    RAISE EXCEPTION 'idempotency_key must be between 8 and 128 characters' USING ERRCODE = '22023';
  END IF;

  -- Prevent absurd future timestamps from client clock skew while preserving legitimate offline sync times
  IF v_completed_at > now() + interval '10 minutes' THEN
    v_completed_at := now();
  END IF;

  -- Fast idempotency check
  SELECT * INTO v_completion
  FROM public.personal_rule_completions
  WHERE user_id = v_uid AND idempotency_key = v_key;

  IF FOUND THEN
    v_already_recorded := true;
  ELSE
    SELECT * INTO v_rule
    FROM public.personal_rules
    WHERE id = p_rule_id AND user_id = v_uid
    FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Rule not found or access denied' USING ERRCODE = 'P0002';
    END IF;

    IF v_rule.status <> 'active' THEN
      RAISE EXCEPTION 'Archived rules cannot record new completions. Reactivate this rule first.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.personal_rule_completions (
      user_id,
      rule_id,
      element_id,
      rule_title_snapshot,
      points,
      idempotency_key,
      completed_at
    )
    VALUES (
      v_uid,
      v_rule.id,
      v_rule.element_id,
      v_rule.title,
      1,
      v_key,
      v_completed_at
    )
    ON CONFLICT (user_id, idempotency_key) DO NOTHING
    RETURNING * INTO v_completion;

    IF NOT FOUND THEN
      v_already_recorded := true;
      SELECT * INTO v_completion
      FROM public.personal_rule_completions
      WHERE user_id = v_uid AND idempotency_key = v_key;
    END IF;
  END IF;

  SELECT COALESCE(SUM(points), 0) INTO v_element_points
  FROM public.personal_rule_completions
  WHERE user_id = v_uid
    AND element_id = v_completion.element_id
    AND reversed_at IS NULL;

  SELECT COALESCE(SUM(points), 0) INTO v_total_points
  FROM public.personal_rule_completions
  WHERE user_id = v_uid
    AND reversed_at IS NULL;

  RETURN jsonb_build_object(
    'completion', to_jsonb(v_completion),
    'already_recorded', v_already_recorded,
    'element_points', v_element_points,
    'total_points', v_total_points
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_personal_rule_completion(uuid, text, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_personal_rule_completion(uuid, text, timestamptz) TO authenticated;

-- 8. RPC: Atomically reverse an accidental completion (auditable, preserves ledger row)
CREATE OR REPLACE FUNCTION public.reverse_personal_rule_completion(
  p_completion_id uuid,
  p_reason text DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_completion public.personal_rule_completions%ROWTYPE;
  v_clean_reason text := NULLIF(btrim(COALESCE(p_reason, '')), '');
  v_clean_idem text := NULLIF(btrim(COALESCE(p_idempotency_key, '')), '');
  v_already_reversed boolean := false;
  v_element_points bigint := 0;
  v_total_points bigint := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_completion_id IS NULL THEN
    RAISE EXCEPTION 'completion_id is required' USING ERRCODE = '22023';
  END IF;

  IF v_clean_reason IS NOT NULL AND char_length(v_clean_reason) > 300 THEN
    v_clean_reason := left(v_clean_reason, 300);
  END IF;

  SELECT * INTO v_completion
  FROM public.personal_rule_completions
  WHERE id = p_completion_id AND user_id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Completion record not found or access denied' USING ERRCODE = 'P0002';
  END IF;

  IF v_completion.reversed_at IS NOT NULL THEN
    v_already_reversed := true;
  ELSE
    UPDATE public.personal_rule_completions
    SET reversed_at = now(),
        reversal_reason = COALESCE(v_clean_reason, 'Reversed by user'),
        reversal_idempotency_key = v_clean_idem
    WHERE id = v_completion.id AND user_id = v_uid
    RETURNING * INTO v_completion;
  END IF;

  SELECT COALESCE(SUM(points), 0) INTO v_element_points
  FROM public.personal_rule_completions
  WHERE user_id = v_uid
    AND element_id = v_completion.element_id
    AND reversed_at IS NULL;

  SELECT COALESCE(SUM(points), 0) INTO v_total_points
  FROM public.personal_rule_completions
  WHERE user_id = v_uid
    AND reversed_at IS NULL;

  RETURN jsonb_build_object(
    'completion', to_jsonb(v_completion),
    'already_reversed', v_already_reversed,
    'element_points', v_element_points,
    'total_points', v_total_points
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reverse_personal_rule_completion(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reverse_personal_rule_completion(uuid, text, text) TO authenticated;

-- 9. Optional Realtime publication registration for live cross-device sync
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.personal_elements;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.personal_rules;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.personal_rule_completions;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
