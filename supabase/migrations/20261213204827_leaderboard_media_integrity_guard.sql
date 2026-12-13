-- STRYVEN forward-only leaderboard media and progression integrity guard.
-- Applies the reviewed guard from the security convergence work without replaying
-- older migrations that would overwrite the newer live progression RPC.
CREATE OR REPLACE FUNCTION public.enforce_leaderboard_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_xp bigint;
BEGIN
  v_xp := GREATEST(0::bigint, LEAST(100000000::bigint, COALESCE(NEW.xp, 0)));
  NEW.xp := v_xp;
  NEW.weekly_xp := GREATEST(0::bigint, LEAST(v_xp, LEAST(70000::bigint, COALESCE(NEW.weekly_xp, 0))));
  NEW.total_points := GREATEST(0::bigint, LEAST(100000000::bigint, COALESCE(NEW.total_points, 0)));
  NEW.streak := GREATEST(0, COALESCE(NEW.streak, 0));
  NEW.best_streak := GREATEST(NEW.streak, GREATEST(0, COALESCE(NEW.best_streak, 0)));
  NEW.discipline_score := GREATEST(0, LEAST(100, COALESCE(NEW.discipline_score, 0)));
  NEW.tasks_completed := GREATEST(0, COALESCE(NEW.tasks_completed, 0));
  NEW.level := public.stryven_level_from_xp(v_xp);
  NEW.username := COALESCE(NULLIF(LEFT(BTRIM(NEW.username), 24), ''), 'Hunter');
  NEW.week_key := COALESCE(LEFT(BTRIM(NEW.week_key), 12), '');

  IF NEW.avatar IS NULL OR BTRIM(NEW.avatar) = '' THEN
    NEW.avatar := '🐺';
  ELSIF NEW.avatar ~* '/storage/v1/object/sign/backgrounds/' THEN
    NEW.avatar := '🐺';
  ELSIF NEW.avatar ~* '^(https?:|data:|blob:|javascript:)' THEN
    IF NOT (
      NEW.avatar ~* '^https://[^\s"''()<>\\]+$'
      OR NEW.avatar ~* '^data:image/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$'
    ) THEN
      NEW.avatar := '🐺';
    END IF;
  END IF;

  IF NEW.background_type = 'animated' AND NEW.background_value ~ '^[A-Za-z0-9_-]{1,64}$' THEN
    NEW.background_value := BTRIM(NEW.background_value);
  ELSE
    NEW.background_type := 'default';
    NEW.background_value := NULL;
  END IF;

  IF v_xp >= 75000 THEN
    NEW.rank_id := 'SYSTEM_OVERLORD'; NEW.rank_name := 'The System Overlord'; NEW.rank_emoji := '◉';
  ELSIF v_xp >= 70500 THEN
    NEW.rank_id := 'SHADOW_KING'; NEW.rank_name := 'Shadow King'; NEW.rank_emoji := '♜';
  ELSIF v_xp >= 65500 THEN
    NEW.rank_id := 'IMMORTAL_WARRIOR'; NEW.rank_name := 'Immortal Warrior'; NEW.rank_emoji := '∞';
  ELSIF v_xp >= 60500 THEN
    NEW.rank_id := 'MYTHIC_ONE'; NEW.rank_name := 'Mythic One'; NEW.rank_emoji := '✺';
  ELSIF v_xp >= 53500 THEN
    NEW.rank_id := 'EXECUTIONER'; NEW.rank_name := 'Executioner'; NEW.rank_emoji := '†';
  ELSIF v_xp >= 46500 THEN
    NEW.rank_id := 'DOOM_BRINGER'; NEW.rank_name := 'Doom Bringer'; NEW.rank_emoji := '✹';
  ELSIF v_xp >= 40000 THEN
    NEW.rank_id := 'NIGHTMARE_BRINGER'; NEW.rank_name := 'Nightmare Bringer'; NEW.rank_emoji := '☾';
  ELSIF v_xp >= 34000 THEN
    NEW.rank_id := 'ELITE_SLAYER'; NEW.rank_name := 'Elite Slayer'; NEW.rank_emoji := '✠';
  ELSIF v_xp >= 28500 THEN
    NEW.rank_id := 'SHADOW_MONARCH'; NEW.rank_name := 'Shadow Monarch'; NEW.rank_emoji := '♛';
  ELSIF v_xp >= 23500 THEN
    NEW.rank_id := 'SHADOW_HUNTER'; NEW.rank_name := 'Shadow Hunter'; NEW.rank_emoji := '⟐';
  ELSIF v_xp >= 19000 THEN
    NEW.rank_id := 'SS_SHADOW_DARK'; NEW.rank_name := 'SS Shadow Dark'; NEW.rank_emoji := '◐';
  ELSIF v_xp >= 15000 THEN
    NEW.rank_id := 'SS_DARK'; NEW.rank_name := 'SS Dark'; NEW.rank_emoji := '◉';
  ELSIF v_xp >= 11500 THEN
    NEW.rank_id := 'SS'; NEW.rank_name := 'SS-Rank'; NEW.rank_emoji := 'ϟ';
  ELSIF v_xp >= 8500 THEN
    NEW.rank_id := 'S'; NEW.rank_name := 'S-Rank'; NEW.rank_emoji := '⚔';
  ELSIF v_xp >= 6000 THEN
    NEW.rank_id := 'A'; NEW.rank_name := 'A-Rank'; NEW.rank_emoji := '✪';
  ELSIF v_xp >= 4000 THEN
    NEW.rank_id := 'B'; NEW.rank_name := 'B-Rank'; NEW.rank_emoji := '✧';
  ELSIF v_xp >= 2400 THEN
    NEW.rank_id := 'C'; NEW.rank_name := 'C-Rank'; NEW.rank_emoji := '✦';
  ELSIF v_xp >= 1200 THEN
    NEW.rank_id := 'D'; NEW.rank_name := 'D-Rank'; NEW.rank_emoji := '⬢';
  ELSIF v_xp >= 400 THEN
    NEW.rank_id := 'F'; NEW.rank_name := 'F-Rank'; NEW.rank_emoji := '◆';
  ELSE
    NEW.rank_id := 'E'; NEW.rank_name := 'E-Rank'; NEW.rank_emoji := '◈';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_leaderboard_integrity() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_enforce_leaderboard_integrity ON public.leaderboard;
CREATE TRIGGER trg_enforce_leaderboard_integrity
BEFORE INSERT OR UPDATE ON public.leaderboard
FOR EACH ROW EXECUTE FUNCTION public.enforce_leaderboard_integrity();

-- Do not expose private/signed storage URLs or arbitrary custom media through the public leaderboard.
UPDATE public.leaderboard
SET background_type = 'default',
    background_value = NULL
WHERE background_type IS DISTINCT FROM 'animated'
   OR background_value IS NULL
   OR background_value !~ '^[A-Za-z0-9_-]{1,64}$';

UPDATE public.leaderboard
SET avatar = '🐺'
WHERE avatar ~* '/storage/v1/object/sign/backgrounds/';

-- Harden internal SECURITY DEFINER helpers: all object references are schema-qualified.
ALTER FUNCTION public.sync_leaderboard_from_state(uuid) SET search_path = '';
ALTER FUNCTION public.sync_leaderboard_user_state_trigger() SET search_path = '';
ALTER FUNCTION public.sync_leaderboard_row(uuid) SET search_path = '';

REVOKE ALL ON FUNCTION public.sync_leaderboard_from_state(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_leaderboard_user_state_trigger() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_leaderboard_row(uuid) FROM PUBLIC, anon, authenticated;

-- Remove duplicate legacy workout-plan policies; the four current owner-scoped policies remain.
DROP POLICY IF EXISTS "Users can view own workout plan" ON public.workout_plans;
DROP POLICY IF EXISTS "Users can insert own workout plan" ON public.workout_plans;
DROP POLICY IF EXISTS "Users can update own workout plan" ON public.workout_plans;
DROP POLICY IF EXISTS "Users can delete own workout plan" ON public.workout_plans;

NOTIFY pgrst, 'reload schema';
