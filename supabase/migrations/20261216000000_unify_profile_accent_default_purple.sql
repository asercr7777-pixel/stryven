-- Align new Hunter profile and user_state palette defaults with the Dark Hunter OS
-- purple/blue/obsidian theme (#3975E8 avatar, #0D1222 banner, #8C5CFF name highlight).
-- Existing user-chosen colors are intentionally preserved untouched.

ALTER TABLE public.profiles
  ALTER COLUMN avatar_color SET DEFAULT '#3975E8',
  ALTER COLUMN banner_color SET DEFAULT '#0D1222',
  ALTER COLUMN name_color SET DEFAULT '#8C5CFF';

CREATE OR REPLACE FUNCTION public.stryven_build_default_state(p_today date, p_username text)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = ''
AS $function$
  SELECT jsonb_build_object(
    'username', left(coalesce(nullif(btrim(p_username), ''), 'Hunter'), 20),
    'avatar', '🐺', 'avatarColor', '#3975E8', 'bannerColor', '#0D1222',
    'nameColor', '#8C5CFF', 'theme', 'void',
    'xp', 0, 'level', 1, 'coins', 0, 'totalPoints', 0,
    'streak', 0, 'bestStreak', 0, 'lastActiveDate', NULL, 'streakShield', 0,
    'coreCompleted', '{}'::jsonb, 'customCompleted', '{}'::jsonb,
    'dailyXp', 0, 'dailyPoints', 0, 'dailyCap', 10000,
    'lastDailyResetDate', to_char(p_today, 'YYYY-MM-DD'),
    'mainTasks', jsonb_build_array(
      jsonb_build_object('id','sleep','label','Sleep','emoji','🌙','points',60,'enabled',true,'order',0),
      jsonb_build_object('id','train','label','Train','emoji','⚡','points',100,'enabled',true,'order',1),
      jsonb_build_object('id','pray','label','Pray','emoji','🕌','points',50,'enabled',true,'order',2),
      jsonb_build_object('id','work','label','Work','emoji','🎯','points',90,'enabled',true,'order',3),
      jsonb_build_object('id','eat_healthy','label','Eat Healthy','emoji','🥗','points',50,'enabled',true,'order',4),
      jsonb_build_object('id','read_quran','label','Read Quran','emoji','📖','points',50,'enabled',true,'order',5),
      jsonb_build_object('id','water','label','Drink Water','emoji','💧','points',40,'enabled',true,'order',6)
    ),
    'customTasks','[]'::jsonb, 'history','[]'::jsonb,
    'workoutSessions','[]'::jsonb, 'totalWorkoutSeconds',0,
    'studyGoals',jsonb_build_object('dailyTargetMinutes',60,'weeklyTargetMinutes',300),
    'studySessions','[]'::jsonb, 'totalStudySeconds',0,
    'studyDailyXpDate',to_char(p_today,'YYYY-MM-DD'),'dailyStudyXp',0,
    'dailyChallengeIds','[]'::jsonb,'dailyChallengeCompleted','{}'::jsonb,
    'dailyChallengeDate',to_char(p_today,'YYYY-MM-DD'),
    'weeklyMissionIds','[]'::jsonb,'weeklyMissionCompleted','{}'::jsonb,
    'weeklyMissionWeek',public.stryven_iso_week_key(p_today),
    'inventory',jsonb_build_array(jsonb_build_object('id','ember','type','aura','obtainedAt',floor(extract(epoch from now())*1000),'favorite',false)),
    'equipped',jsonb_build_object('aura','ember','weapon',NULL,'title',NULL,'shield',NULL,'frame',NULL,'background',NULL),
    'achievements','[]'::jsonb,'notes','{}'::jsonb,'soundEnabled',true,
    'notifications',jsonb_build_object('workout',true,'water',true,'sleep',true,'reading',true,'prayer',true,'tasks',true),
    'accessibility',jsonb_build_object('reducedMotion',false,'highContrast',false,'compactDensity',false),
    'privacy',jsonb_build_object('showOnLeaderboard',true),
    'rankRewardsClaimed','[]'::jsonb,'milestoneClaimed','[]'::jsonb
  );
$function$;

REVOKE ALL ON FUNCTION public.stryven_build_default_state(date, text) FROM PUBLIC, anon, authenticated;
