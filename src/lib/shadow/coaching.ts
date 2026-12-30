import type { ViewId } from '../navigation';
import type {
  ShadowBriefing,
  ShadowContextSnapshot,
  ShadowLanguage,
  ShadowMemoryItem,
  ShadowNotificationPrefs,
  ShadowPreferences,
  ShadowProposedAction,
  ShadowRoadmapMilestone,
} from './types';

const ALLOWED_ACTION_VIEWS = new Set<ViewId>([
  'dashboard',
  'quests',
  'rules',
  'workout',
  'study',
  'leaderboard',
  'profile',
  'settings',
]);

const FORBIDDEN_ACTION_PATTERN =
  /\b(modify_xp|grant_xp|set_rank|delete_user|drop_table|sql|eval|exec|fake_completion|bypass_rls|disable_privacy)\b/i;

export function validateProposedAction(action: ShadowProposedAction): {
  valid: boolean;
  reason?: string;
} {
  if (!action || typeof action.type !== 'string' || FORBIDDEN_ACTION_PATTERN.test(action.type)) {
    return { valid: false, reason: 'Action type is not permitted by Shadow safety policy.' };
  }
  if (action.targetView && !ALLOWED_ACTION_VIEWS.has(action.targetView)) {
    return { valid: false, reason: 'Target view is outside STRYVEN active modules.' };
  }
  if (action.type === 'save_goal_memory') {
    const content = typeof action.payload.content === 'string' ? action.payload.content.trim() : '';
    if (content.length < 3 || content.length > 500) {
      return { valid: false, reason: 'Memory goal text must be between 3 and 500 characters.' };
    }
    return { valid: true };
  }
  return { valid: true };
}

export function isWithinQuietHours(quiet: ShadowNotificationPrefs['quietHours'], now = new Date()): boolean {
  if (!quiet.enabled) return false;
  const parseMinutes = (hhmm: string): number | null => {
    const m = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h > 23 || min > 59) return null;
    return h * 60 + min;
  };
  const startMin = parseMinutes(quiet.start);
  const endMin = parseMinutes(quiet.end);
  if (startMin === null || endMin === null || startMin === endMin) return false;

  let curMin: number;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: quiet.timezone || 'UTC',
    }).formatToParts(now);
    const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
    const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    curMin = hh * 60 + mm;
  } catch {
    curMin = now.getUTCHours() * 60 + now.getUTCMinutes();
  }

  if (startMin < endMin) {
    return curMin >= startMin && curMin < endMin;
  }
  // Overnight range, e.g. 22:30 -> 07:00
  return curMin >= startMin || curMin < endMin;
}

export function canInitiateProactiveMessage(params: {
  prefs: ShadowPreferences;
  sentTodayCount: number;
  lastSentAt: number | null;
  minCooldownMs?: number;
  now?: number;
}): { allowed: boolean; reason: string } {
  const now = params.now ?? Date.now();
  if (!params.prefs.enabled) return { allowed: false, reason: 'shadow_disabled' };
  if (isWithinQuietHours(params.prefs.notifications.quietHours, new Date(now))) {
    return { allowed: false, reason: 'quiet_hours' };
  }
  if (params.sentTodayCount >= Math.max(1, params.prefs.notifications.maxPerDay)) {
    return { allowed: false, reason: 'daily_frequency_limit' };
  }
  const cooldown = params.minCooldownMs ?? 45 * 60 * 1000;
  if (params.lastSentAt && now - params.lastSentAt < cooldown) {
    return { allowed: false, reason: 'cooldown_active' };
  }
  return { allowed: true, reason: 'ok' };
}

export function buildDailyBriefing(ctx: ShadowContextSnapshot, language: ShadowLanguage): ShadowBriefing {
  const isAr = language === 'ar';
  const remainingQuests = Math.max(0, ctx.quests.activeCount - ctx.quests.completedToday);
  const remainingStudy = Math.max(0, ctx.study.dailyGoalMinutes - ctx.study.todayMinutes);

  const highlights: string[] = [];
  const priorities: string[] = [];

  if (isAr) {
    highlights.push(`المستوى ${ctx.level} · ${ctx.rankName} (${ctx.xp.toLocaleString()} XP إجمالي).`);
    highlights.push(`السلسلة الحالية: ${ctx.streak} يوم${ctx.streakShield > 0 ? ` · دروع الحماية: ${ctx.streakShield}` : ''}.`);
    highlights.push(`قواعد THE RULES المسجّلة اليوم: ${ctx.rules.todayCompletions}.`);
    if (remainingQuests > 0) priorities.push(`متبقي ${remainingQuests} مهمة أساسية من أصل ${ctx.quests.activeCount}.`);
    if (ctx.training.workoutsCompletedToday === 0 && ctx.training.todayExerciseCount > 0) {
      priorities.push(`تمرين اليوم (${ctx.training.todaySplitName ?? 'Training'}): ${ctx.training.todayExerciseCount} تمارين.`);
    }
    if (remainingStudy > 0) priorities.push(`متبقي ${remainingStudy} دقيقة لتحقيق هدف المذاكرة اليومي.`);
    if (ctx.study.overdueTaskCount > 0) priorities.push(`توجد ${ctx.study.overdueTaskCount} مهمة دراسة متأخرة.`);
    if (ctx.study.dueRevisionCount > 0) priorities.push(`توجد ${ctx.study.dueRevisionCount} مراجعة مستحقة.`);

    const nextStep =
      remainingQuests > 0 && ctx.quests.pendingTitles[0]
        ? `ابدأ بمهمة: "${ctx.quests.pendingTitles[0]}".`
        : remainingStudy > 0
          ? 'ابدأ جلسة تركيز قصيرة (25 دقيقة) في الدراسة.'
          : ctx.training.workoutsCompletedToday === 0
            ? 'افتح وحدة Training وابدأ جلسة اليوم.'
            : 'أنجزت الأساسيات اليوم. راجع قواعدك الشخصية أو خذ وقتك للتعافي.';

    return {
      kind: 'daily_briefing',
      generatedAt: ctx.capturedAt,
      language,
      headline: `ملخص اليوم — ${ctx.username || 'Hunter'}`,
      summary:
        remainingQuests === 0 && ctx.quests.activeCount > 0
          ? 'لوحة المهام الأساسية مكتملة بالكامل. ركّز الآن على الجودة والاستمرارية.'
          : `أمامك ${remainingQuests} مهمة أساسية، ${ctx.training.workoutsCompletedToday > 0 ? 'وتمرين اليوم مُسجّل' : 'والتمرين متاح'}، مع ${ctx.study.todayMinutes}/${ctx.study.dailyGoalMinutes} دقيقة مذاكرة.`,
      highlights,
      priorities: priorities.length ? priorities : ['حافظ على وتيرة هادئة وتابع قواعدك الشخصية.'],
      nextStep,
      dataBasis: 'مبني بالكامل على بيانات حسابك الفعلية داخل STRYVEN.',
    };
  }

  highlights.push(`Level ${ctx.level} · ${ctx.rankName} (${ctx.xp.toLocaleString()} total XP).`);
  highlights.push(`Streak: ${ctx.streak} day${ctx.streak === 1 ? '' : 's'}${ctx.streakShield > 0 ? ` · ${ctx.streakShield} shield${ctx.streakShield === 1 ? '' : 's'}` : ''}.`);
  highlights.push(`THE RULES completions today: ${ctx.rules.todayCompletions}.`);
  if (remainingQuests > 0) priorities.push(`${remainingQuests} of ${ctx.quests.activeCount} active Main Quests remaining.`);
  if (ctx.training.workoutsCompletedToday === 0 && ctx.training.todayExerciseCount > 0) {
    priorities.push(`Training ready: ${ctx.training.todaySplitName ?? 'Today'} (${ctx.training.todayExerciseCount} exercises).`);
  }
  if (remainingStudy > 0) priorities.push(`${remainingStudy} min left toward your daily Study goal (${ctx.study.todayMinutes}/${ctx.study.dailyGoalMinutes}m).`);
  if (ctx.study.overdueTaskCount > 0) priorities.push(`${ctx.study.overdueTaskCount} overdue Study task${ctx.study.overdueTaskCount === 1 ? '' : 's'} need attention.`);
  if (ctx.study.dueRevisionCount > 0) priorities.push(`${ctx.study.dueRevisionCount} revision topic${ctx.study.dueRevisionCount === 1 ? '' : 's'} due.`);

  const nextStep =
    remainingQuests > 0 && ctx.quests.pendingTitles[0]
      ? `Start with one clear win: "${ctx.quests.pendingTitles[0]}".`
      : remainingStudy > 0
        ? 'Run one 25-minute Study focus block to build momentum.'
        : ctx.training.workoutsCompletedToday === 0
          ? 'Open Training and begin today’s session.'
          : 'Core targets are on track. Review THE RULES or protect recovery tonight.';

  return {
    kind: 'daily_briefing',
    generatedAt: ctx.capturedAt,
    language,
    headline: `Daily Briefing — ${ctx.username || 'Hunter'}`,
    summary:
      remainingQuests === 0 && ctx.quests.activeCount > 0
        ? 'All active Main Quests are cleared today. Shift focus to depth, recovery, and your personal code.'
        : `${remainingQuests} Main Quest${remainingQuests === 1 ? '' : 's'} open, ${ctx.training.workoutsCompletedToday > 0 ? 'training logged' : 'training still available'}, and ${ctx.study.todayMinutes}/${ctx.study.dailyGoalMinutes} min of Study recorded.`,
    highlights,
    priorities: priorities.length ? priorities : ['Maintain calm consistency and protect recovery.'],
    nextStep,
    dataBasis: 'Derived exclusively from your actual persisted STRYVEN records.',
  };
}

export function buildEndOfDayReview(ctx: ShadowContextSnapshot, language: ShadowLanguage): ShadowBriefing {
  const isAr = language === 'ar';
  const openQuests = Math.max(0, ctx.quests.activeCount - ctx.quests.completedToday);

  if (isAr) {
    return {
      kind: 'end_of_day',
      generatedAt: ctx.capturedAt,
      language,
      headline: 'مراجعة نهاية اليوم',
      summary: `أنهيت ${ctx.quests.completedToday} من ${ctx.quests.activeCount} مهام، و${ctx.study.todayMinutes} دقيقة مذاكرة، و${ctx.training.workoutsCompletedToday} جلسة تدريب، و${ctx.rules.todayCompletions} قاعدة شخصية.`,
      highlights: [
        `إجمالي XP اليوم: ${ctx.dailyXp.toLocaleString()} / ${ctx.dailyCap.toLocaleString()}.`,
        `أفضل سلسلة مسجّلة: ${ctx.bestStreak} يوم.`,
      ],
      priorities:
        openQuests > 0
          ? [`تبقّت ${openQuests} مهمة غير مكتملة — يمكنك إعادة ترتيبها غدًا بدون ضغط.`]
          : ['كل المهام الأساسية لليوم مكتملة.'],
      nextStep: 'اختر أولوية واحدة واضحة للغد، واحصل على راحة كافية.',
      dataBasis: 'مراجعة هادئة مبنية على السجلات الفعلية لليوم.',
    };
  }

  return {
    kind: 'end_of_day',
    generatedAt: ctx.capturedAt,
    language,
    headline: 'End-of-Day Review',
    summary: `Today logged: ${ctx.quests.completedToday}/${ctx.quests.activeCount} Main Quests, ${ctx.study.todayMinutes} min Study, ${ctx.training.workoutsCompletedToday} workout${ctx.training.workoutsCompletedToday === 1 ? '' : 's'}, and ${ctx.rules.todayCompletions} Personal Rule completion${ctx.rules.todayCompletions === 1 ? '' : 's'}.`,
    highlights: [
      `Daily XP earned: ${ctx.dailyXp.toLocaleString()} / ${ctx.dailyCap.toLocaleString()}.`,
      `Best streak on record: ${ctx.bestStreak} day${ctx.bestStreak === 1 ? '' : 's'}.`,
    ],
    priorities:
      openQuests > 0
        ? [`${openQuests} quest${openQuests === 1 ? '' : 's'} left open—carry forward deliberately without self-criticism.`]
        : ['Every active Main Quest closed out cleanly today.'],
    nextStep: 'Lock one clear first action for tomorrow morning, then disconnect and recover.',
    dataBasis: 'Grounded strictly in today’s verified activity records.',
  };
}

export function buildWeeklyReview(ctx: ShadowContextSnapshot, language: ShadowLanguage): ShadowBriefing {
  const isAr = language === 'ar';
  if (isAr) {
    return {
      kind: 'weekly_review',
      generatedAt: ctx.capturedAt,
      language,
      headline: 'المراجعة الأسبوعية والتقدم',
      summary: `تواصل التقدم عند رتبة ${ctx.rankName} (المستوى ${ctx.level}) بإجمالي ${ctx.training.totalSessions} جلسة تدريب و${ctx.study.totalSessions} جلسة مذاكرة و${ctx.rules.totalCompletions} التزام بقواعدك الشخصية.`,
      highlights: [
        `المتبقي للرتبة التالية${ctx.nextRankName ? ` (${ctx.nextRankName})` : ''}: ${ctx.xpToNextRank.toLocaleString()} XP.`,
        `مجموع وقت التدريب المسجّل: ${ctx.training.totalMinutes} دقيقة.`,
        `قواعد شخصية نشطة: ${ctx.rules.activeRuleCount} ضمن ${ctx.rules.elementCount} عناصر.`,
      ],
      priorities: [
        ctx.study.overdueTaskCount > 0
          ? `قلّص عدد المهام المتأخرة في الدراسة (${ctx.study.overdueTaskCount}).`
          : 'مهام الدراسة منظمة بدون تراكم متأخر.',
        ctx.streak >= 7
          ? 'حافظ على استمرارية السلسلة الحالية مع تخصيص وقت للتعافي.'
          : 'اربط عادة يومية صغيرة لتعزيز سلسلة الاستمرارية.',
      ],
      nextStep: 'حدّد هدفًا واحدًا قابلًا للقياس لهذا الأسبوع واحفظه في ذاكرة Shadow.',
      dataBasis: 'تحليل تراكمي من بيانات التدريب والدراسة والمهام وقواعدك الشخصية.',
    };
  }

  return {
    kind: 'weekly_review',
    generatedAt: ctx.capturedAt,
    language,
    headline: 'Weekly Progress Review',
    summary: `Holding steady at ${ctx.rankName} (LV.${ctx.level}) with ${ctx.training.totalSessions} total workouts, ${ctx.study.totalSessions} Study sessions, and ${ctx.rules.totalCompletions} recorded Personal Rule completions.`,
    highlights: [
      ctx.nextRankName
        ? `${ctx.xpToNextRank.toLocaleString()} XP remaining until ${ctx.nextRankName}.`
        : 'Highest Hunter rank achieved.',
      `Total training volume on record: ${ctx.training.totalMinutes} min.`,
      `Active Personal Code: ${ctx.rules.activeRuleCount} rules across ${ctx.rules.elementCount} elements.`,
    ],
    priorities: [
      ctx.study.overdueTaskCount > 0
        ? `Clear or reschedule ${ctx.study.overdueTaskCount} overdue Study task${ctx.study.overdueTaskCount === 1 ? '' : 's'}.`
        : 'Study task backlog is clear.',
      ctx.streak >= 7
        ? 'Protect your active streak rhythm without sacrificing sleep or recovery.'
        : 'Anchor one small daily habit to cross the 7-day consistency mark.',
    ],
    nextStep: 'Pick one measurable focus for next week and save it as a goal in Shadow Memory.',
    dataBasis: 'Computed from persisted cross-module progression, training, study, and Personal Code data.',
  };
}

export function buildDevelopmentRoadmap(ctx: ShadowContextSnapshot, language: ShadowLanguage): ShadowRoadmapMilestone[] {
  const isAr = language === 'ar';
  const streakPct = Math.min(100, Math.round((ctx.streak / 7) * 100));
  const rulesPct = Math.min(100, Math.round((ctx.rules.totalCompletions / 10) * 100));
  const studyPct = Math.min(100, Math.round((ctx.study.totalSessions / 5) * 100));
  const trainingPct = Math.min(100, Math.round((ctx.training.totalSessions / 6) * 100));

  return [
    {
      id: 'rm-streak-7',
      stage: 'foundation',
      title: isAr ? 'ثبات 7 أيام متتالية' : '7-Day Consistency Rhythm',
      detail: isAr ? `${ctx.streak} / 7 أيام حالياً` : `${ctx.streak} / 7 days active`,
      status: ctx.streak >= 7 ? 'completed' : ctx.streak > 0 ? 'active' : 'upcoming',
      progressPct: streakPct,
      targetView: 'dashboard',
    },
    {
      id: 'rm-rules-10',
      stage: 'foundation',
      title: isAr ? '10 التزامات في THE RULES' : '10 Personal Code Completions',
      detail: isAr ? `${ctx.rules.totalCompletions} / 10 التزام مسجّل` : `${ctx.rules.totalCompletions} / 10 upheld`,
      status: ctx.rules.totalCompletions >= 10 ? 'completed' : ctx.rules.totalCompletions > 0 ? 'active' : 'upcoming',
      progressPct: rulesPct,
      targetView: 'rules',
    },
    {
      id: 'rm-study-5',
      stage: 'momentum',
      title: isAr ? '5 جلسات مذاكرة مركّزة' : '5 Focused Study Sessions',
      detail: isAr ? `${ctx.study.totalSessions} / 5 جلسة` : `${ctx.study.totalSessions} / 5 sessions logged`,
      status: ctx.study.totalSessions >= 5 ? 'completed' : ctx.study.totalSessions > 0 ? 'active' : 'upcoming',
      progressPct: studyPct,
      targetView: 'study',
    },
    {
      id: 'rm-train-6',
      stage: 'momentum',
      title: isAr ? 'إكمال دورة تدريب كاملة (6 جلسات)' : 'Full 6-Session Training Cycle',
      detail: isAr ? `${ctx.training.totalSessions} / 6 جلسة تدريب` : `${ctx.training.totalSessions} / 6 workouts logged`,
      status: ctx.training.totalSessions >= 6 ? 'completed' : ctx.training.totalSessions > 0 ? 'active' : 'upcoming',
      progressPct: trainingPct,
      targetView: 'workout',
    },
    {
      id: 'rm-next-rank',
      stage: 'mastery',
      title: isAr
        ? ctx.nextRankName ? `الوصول إلى ${ctx.nextRankName}` : 'الوصول للقمة'
        : ctx.nextRankName ? `Advance to ${ctx.nextRankName}` : 'Apex Rank Reached',
      detail: isAr
        ? ctx.nextRankName ? `متبقي ${ctx.xpToNextRank.toLocaleString()} XP` : 'أعلى رتبة'
        : ctx.nextRankName ? `${ctx.xpToNextRank.toLocaleString()} XP left` : 'Highest tier reached',
      status: ctx.nextRankName ? 'active' : 'completed',
      progressPct: ctx.nextRankName ? Math.max(5, Math.min(95, Math.round((ctx.xp / Math.max(1, ctx.xp + ctx.xpToNextRank)) * 100))) : 100,
      targetView: 'profile',
    },
  ];
}

/**
 * Generates an honest, strictly data-grounded local response when the remote AI provider
 * is offline or unconfigured. Never pretends to be a live LLM output.
 */
export function buildHonestLocalCoachingReply(params: {
  query: string;
  ctx: ShadowContextSnapshot;
  memories: ReadonlyArray<ShadowMemoryItem>;
  language: ShadowLanguage;
  arabicDialect: 'standard' | 'egyptian';
}): { text: string; proposedActions: ShadowProposedAction[] } {
  const q = params.query.toLowerCase();
  const { ctx, language, arabicDialect } = params;
  const isAr = language === 'ar';
  const isEg = arabicDialect === 'egyptian';
  const actions: ShadowProposedAction[] = [];

  if (/train|workout|gym|exercise|تمرين|تدريب|جيم/.test(q)) {
    actions.push({
      id: `act-train-${Date.now()}`,
      type: 'open_training',
      label: isAr ? 'افتح التدريب' : 'Open Training',
      description: isAr ? 'الانتقال مباشرة إلى خطة التدريب.' : 'Navigate to your 6-day Training workspace.',
      targetView: 'workout',
      requiresApproval: false,
      payload: {},
      status: 'pending',
    });
    const text = isAr
      ? isEg
        ? `عندك ${ctx.training.totalSessions} جلسة تدريب مسجّلة (${ctx.training.totalMinutes} دقيقة)، واليوم ${ctx.training.workoutsCompletedToday > 0 ? 'تمرينك متسجّل بالفعل' : `جاهز تبدأ ${ctx.training.todaySplitName ?? 'جلسة اليوم'}`}.`
        : `لديك ${ctx.training.totalSessions} جلسة تدريب مسجّلة (${ctx.training.totalMinutes} دقيقة). اليوم: ${ctx.training.workoutsCompletedToday > 0 ? 'تم تسجيل التمرين' : 'جاهز لبدء الجلسة'}.`
      : `You have ${ctx.training.totalSessions} logged workouts (${ctx.training.totalMinutes} min total). Today: ${ctx.training.workoutsCompletedToday > 0 ? 'training is already logged—protect recovery' : `${ctx.training.todaySplitName ?? 'today’s split'} (${ctx.training.todayExerciseCount} exercises) is ready`}.`;
    return { text, proposedActions: actions };
  }

  const asksGeneralPriority = /what should i focus|focus on (today|next|first)|priorit|النهارده|اليوم/.test(q);
  if (
    /study|pomodoro|revision|exam|subject|مذاكرة|دراسة|مراجعة/.test(q) ||
    (!asksGeneralPriority && /\bfocus\b|تركيز/.test(q))
  ) {
    actions.push({
      id: `act-study-${Date.now()}`,
      type: 'open_study',
      label: isAr ? 'افتح الدراسة' : 'Open Study',
      description: isAr ? 'الانتقال إلى وحدة Study Command.' : 'Jump to Study Command and focus timer.',
      targetView: 'study',
      requiresApproval: false,
      payload: {},
      status: 'pending',
    });
    const text = isAr
      ? isEg
        ? `مذاكرة النهارده: ${ctx.study.todayMinutes}/${ctx.study.dailyGoalMinutes} دقيقة، وعندك ${ctx.study.pendingTaskCount} مهمة مفتوحة و${ctx.study.dueRevisionCount} مراجعة مستحقة.`
        : `الدراسة اليوم: ${ctx.study.todayMinutes}/${ctx.study.dailyGoalMinutes} دقيقة، لديك ${ctx.study.pendingTaskCount} مهمة متبقية و${ctx.study.dueRevisionCount} مراجعة مستحقة.`
      : `Study today: ${ctx.study.todayMinutes}/${ctx.study.dailyGoalMinutes} min. You have ${ctx.study.pendingTaskCount} pending tasks (${ctx.study.overdueTaskCount} overdue) and ${ctx.study.dueRevisionCount} due revisions across ${ctx.study.subjectCount} subjects.`;
    return { text, proposedActions: actions };
  }

  if (/rule|code|principle|قاعدة|قواعد|مبدأ/.test(q)) {
    actions.push({
      id: `act-rules-${Date.now()}`,
      type: 'navigate',
      label: isAr ? 'افتح THE RULES' : 'Open THE RULES',
      description: isAr ? 'مراجعة قواعدك الشخصية السبعة.' : 'Open your private Personal Code.',
      targetView: 'rules',
      requiresApproval: false,
      payload: {},
      status: 'pending',
    });
    const text = isAr
      ? isEg
        ? `عندك ${ctx.rules.activeRuleCount} قاعدة نشطة ومسجّل ${ctx.rules.totalCompletions} التزام (${ctx.rules.todayCompletions} النهارده). كل التزام بيبني شخصيتك بغض النظر عن الـ XP.`
        : `لديك ${ctx.rules.activeRuleCount} قاعدة نشطة وإجمالي ${ctx.rules.totalCompletions} التزام (${ctx.rules.todayCompletions} اليوم) بشكل مستقل عن الـ XP والرتبة.`
      : `Your Personal Code has ${ctx.rules.activeRuleCount} active rules across ${ctx.rules.elementCount} elements, with ${ctx.rules.totalCompletions} lifetime completions (${ctx.rules.todayCompletions} today), independent from XP and rank.`;
    return { text, proposedActions: actions };
  }

  if (/quest|mission|task|مهمة|مهام|كويست/.test(q)) {
    actions.push({
      id: `act-quests-${Date.now()}`,
      type: 'open_quest',
      label: isAr ? 'افتح المهام' : 'Open Quests',
      description: isAr ? 'عرض مهام اليوم.' : 'View your active Main Quests.',
      targetView: 'quests',
      requiresApproval: false,
      payload: {},
      status: 'pending',
    });
    const open = Math.max(0, ctx.quests.activeCount - ctx.quests.completedToday);
    const nextTitle = ctx.quests.pendingTitles[0];
    const text = isAr
      ? isEg
        ? `خلصت ${ctx.quests.completedToday} من ${ctx.quests.activeCount} مهام أساسية النهارده.${nextTitle ? ` أول خطوة مقترحة: "${nextTitle}".` : ''}`
        : `أكملت ${ctx.quests.completedToday} من ${ctx.quests.activeCount} مهام أساسية اليوم.${nextTitle ? ` الأولوية التالية: "${nextTitle}".` : ''}`
      : `Main Quests today: ${ctx.quests.completedToday}/${ctx.quests.activeCount} done (${open} remaining).${nextTitle ? ` Next suggested action: "${nextTitle}".` : ' Your daily board is clear.'}`;
    return { text, proposedActions: actions };
  }

  const goalHint = params.memories.find((m) => m.category === 'goal')?.content;
  const briefing = buildDailyBriefing(ctx, language);
  const goalSuffix = goalHint
    ? isAr
      ? ` هدفك المحفوظ: "${goalHint}".`
      : ` Saved goal in focus: "${goalHint}".`
    : '';

  return {
    text: `${briefing.summary} ${briefing.nextStep}${goalSuffix}`,
    proposedActions: [
      {
        id: `act-dash-${Date.now()}`,
        type: 'review_daily_plan',
        label: isAr ? 'اعرض الملخص' : 'Open Daily Briefing',
        description: isAr ? 'مراجعة أولويات اليوم الكاملة.' : 'Inspect your full cross-module briefing.',
        targetView: ctx.currentView,
        requiresApproval: false,
        payload: { tab: 'briefing' },
        status: 'pending',
      },
    ],
  };
}
