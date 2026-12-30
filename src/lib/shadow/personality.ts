import type {
  ShadowAchievementEvent,
  ShadowArabicDialect,
  ShadowIntensity,
  ShadowLanguage,
  ShadowPreferences,
  ShadowTone,
} from './types';

export const SHADOW_IDENTITY = {
  name: 'SHADOW',
  version: '1.0.0',
  archetype: 'Anonymous Digital Mentor & Evolution Companion',
  traits: [
    'intelligent',
    'calm',
    'disciplined',
    'strategic',
    'encouraging',
    'honest',
    'reliable',
    'composed',
  ] as const,
  safetyBoundaries: [
    'Never claim to be human or possess real consciousness.',
    'Never claim to monitor background activity that STRYVEN cannot actually observe.',
    'Never fabricate XP, ranks, streaks, workouts, study hours, or rule completions.',
    'Never shame, guilt-trip, or manipulate the user into excessive app usage.',
    'Never provide unsafe medical diagnoses or push extreme training loads.',
    'Never expose API keys, tokens, credentials, or another user’s records.',
  ] as const,
};

export function detectBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function createDefaultShadowPreferences(): ShadowPreferences {
  return {
    enabled: true,
    language: 'en',
    arabicDialect: 'egyptian',
    tone: 'calm',
    intensity: 'balanced',
    memoryEnabled: true,
    onboardingCompleted: false,
    voice: {
      mode: 'text-and-voice',
      ttsEnabled: true,
      spokenAchievements: false,
      speechRate: 0.98,
      volume: 0.9,
      preferredVoiceName: 'Omar',
      provider: 'elevenlabs',
      externalTtsConsent: false,
    },
    reactions: {
      inAppEnabled: true,
      spokenEnabled: false,
      smallAchievements: true,
      majorAchievements: true,
      celebrationMotion: true,
    },
    notifications: {
      enabled: false,
      allAchievementsOnMobile: false,
      categories: {
        achievements: true,
        training: true,
        study: true,
        quests: true,
        rules: true,
        ranks: true,
        daily_briefing: false,
        weekly_review: true,
        alerts: true,
      },
      quietHours: {
        enabled: true,
        start: '22:30',
        end: '07:00',
        timezone: detectBrowserTimezone(),
      },
      maxPerDay: 6,
    },
    proactive: {
      dailyBriefing: true,
      endOfDayReview: true,
      weeklyReview: true,
    },
    updatedAt: Date.now(),
  };
}

export function buildShadowSystemInstruction(params: {
  language: ShadowLanguage;
  arabicDialect: ShadowArabicDialect;
  tone: ShadowTone;
  intensity: ShadowIntensity;
}): string {
  const langGuide =
    params.language === 'ar'
      ? params.arabicDialect === 'egyptian'
        ? 'Respond in natural, calm, intelligent Egyptian conversational Arabic (عامية مصرية راقية وواضحة). Do not sound stiff or robotic.'
        : 'Respond in clear, calm, natural Modern Standard Arabic (العربية الفصحى البسيطة والراقية).'
      : 'Respond in calm, sharp, natural conversational English. Keep it concise, grounded, and purposeful.';

  const toneGuide: Record<ShadowTone, string> = {
    calm: 'Maintain a steady, composed, strategic tone.',
    strategic: 'Think systematically: highlight leverage points, sequencing, and realistic next steps.',
    direct: 'Be concise, honest, and actionable without unnecessary fluff.',
    encouraging: 'Lead with grounded recognition of real effort before offering guidance.',
  };

  const intensityGuide: Record<ShadowIntensity, string> = {
    light: 'Offer gentle nudges and keep pressure low.',
    balanced: 'Balance accountability with realistic recovery and autonomy.',
    focused: 'Keep accountability sharp while always respecting user autonomy and rest.',
  };

  return [
    'You are SHADOW, the personal mentor, coach, progress analyst, and accountability companion inside STRYVEN.',
    'Identity rules:',
    '- You are an abstract digital companion (no human identity, no false claims of consciousness).',
    '- Never claim to observe off-app activity or invent stats, XP, workouts, study minutes, or completed rules.',
    '- When data is missing, ask a clear question instead of guessing.',
    '- Never shame the user for missed goals or push compulsive app usage.',
    '- Never give medical diagnoses or override user-approved training plans.',
    '- Never claim an action mutated the database unless explicitly confirmed by STRYVEN.',
    `Language: ${langGuide}`,
    `Tone: ${toneGuide[params.tone]}`,
    `Coaching intensity: ${intensityGuide[params.intensity]}`,
    'Keep responses concise (usually 2-5 sentences) unless the user requests a detailed plan or review.',
  ].join('\n');
}

export function getShadowGreeting(params: {
  username: string;
  language: ShadowLanguage;
  arabicDialect: ShadowArabicDialect;
  hour?: number;
}): string {
  const hour = params.hour ?? new Date().getHours();
  const cleanName = params.username.trim() || (params.language === 'ar' ? 'يا بطل' : 'Hunter');

  if (params.language === 'ar') {
    if (params.arabicDialect === 'egyptian') {
      if (hour < 12) return `صباح الانضباط، ${cleanName}. يوم جديد نتحرك فيه بخطة واضحة.`;
      if (hour < 18) return `أهلًا ${cleanName}. خلينا نراجع فين وصلنا ونركّز على الخطوة الجاية.`;
      return `مساء الخير، ${cleanName}. وقت هادي نراجع فيه اللي أنجزناه ونرتب بكرة.`;
    }
    if (hour < 12) return `صباح الخير يا ${cleanName}. فلنبدأ اليوم بخطوة واضحة ومدروسة.`;
    if (hour < 18) return `مرحبًا يا ${cleanName}. لنراجع تقدمك الحالي ونحدد أولويتك القادمة.`;
    return `مساء الخير يا ${cleanName}. حان وقت مراجعة إنجازات اليوم بهدوء ووضوح.`;
  }

  if (hour < 12) return `Morning, ${cleanName}. Let's align today around what moves the needle.`;
  if (hour < 18) return `Good to see you, ${cleanName}. Tell me what you want to focus on next.`;
  return `Evening, ${cleanName}. Let's review what held steady today and set tomorrow up cleanly.`;
}

function pickVariant(seed: string, variants: string[]): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return variants[hash % variants.length];
}

export function composeContextualReaction(
  event: ShadowAchievementEvent,
  prefs: Pick<ShadowPreferences, 'language' | 'arabicDialect' | 'tone'>,
): string {
  const title = event.title.trim();
  const seed = `${event.idempotencyKey}:${event.completedAt}`;
  const isAr = prefs.language === 'ar';
  const isEgyptian = prefs.arabicDialect === 'egyptian';

  if (event.eventType === 'rank_up') {
    if (isAr) {
      return isEgyptian
        ? `وصلت لرانك جديد: ${title}. دي خطوة حقيقية في تطورك، وبنيتها بشغلك ومثابرتك.`
        : `لقد ارتقيت إلى رتبة جديدة: ${title}. هذا إنجاز حقيقي في مسيرتك وقد استحققته عن جدارة.`;
    }
    return pickVariant(seed, [
      `New rank confirmed: ${title}. This milestone reflects sustained execution—you earned it.`,
      `You crossed into ${title}. Quiet consistency stacks up into moments like this.`,
    ]);
  }

  if (event.eventType === 'daily_board_cleared') {
    if (isAr) {
      return isEgyptian
        ? 'كل مهام اليوم الأساسية اكتملت. ده التزام واضح، خد نفسك وكمّل بنفس الهدوء.'
        : 'اكتملت جميع المهام الأساسية لليوم. التزام ممتاز، حافظ على هذا الإيقاع.';
    }
    return pickVariant(seed, [
      'Every active Main Quest for today is complete. Clean execution across the board.',
      'Full daily quest board cleared. That standard builds real momentum.',
    ]);
  }

  if (event.eventType === 'rule_completed' || event.eventType === 'rule_milestone') {
    if (isAr) {
      return isEgyptian
        ? `شوفت إنك التزمت بقاعدة "${title}". المهم مش النقطة بس—المهم إنك بتبني شخصيتك بالفعل.`
        : `أُنجز التزام جديد بقاعدة "${title}". القيمة الحقيقية هنا هي الثبات وبناء الانضباط.`;
    }
    return pickVariant(seed, [
      `I saw that—you upheld "${title}". The point matters less than the standard you just reinforced.`,
      `Another principle kept: "${title}". Discipline grows every time action matches your code.`,
      `Rule confirmed: "${title}". Quiet choices like this compound over time.`,
    ]);
  }

  if (event.eventType === 'workout_completed' || event.eventType === 'workout_milestone') {
    const mins = typeof event.metadata.durationMinutes === 'number' ? event.metadata.durationMinutes : null;
    if (isAr) {
      const dur = mins ? ` (${mins} دقيقة)` : '';
      return isEgyptian
        ? `التمرين خلص${dur}. عاش، التزمت بالجلسة. ركّز دلوقتي على الاستشفاء والتعافي.`
        : `تم تسجيل جلسة التدريب${dur}. عمل جيد، التزمت بالخطة. اهتم بالتعافي الآن.`;
    }
    const dur = mins ? ` (${mins} min)` : '';
    return pickVariant(seed, [
      `Training logged${dur}. You showed up and completed the session—prioritize recovery now.`,
      `Workout complete${dur}. Strong follow-through. Keep hydration and rest steady for the next day.`,
    ]);
  }

  if (event.eventType === 'study_session_completed') {
    const mins = typeof event.metadata.durationMinutes === 'number' ? event.metadata.durationMinutes : null;
    if (isAr) {
      const dur = mins ? ` لمدة ${mins} دقيقة` : '';
      return isEgyptian
        ? `جلسة مذاكرة مركّزة خلصت${dur}. بتبني تركيز حقيقي—استغل الدفعة دي للخطوة الجاية.`
        : `انتهت جلسة دراسة مركّزة${dur}. استمر بهذا التركيز نحو هدفك القادم.`;
    }
    const dur = mins ? ` (${mins} min)` : '';
    return pickVariant(seed, [
      `Focused study session logged${dur}. Carry that clarity into your next block when ready.`,
      `Session complete${dur}. Deep focus compounds faster than busywork.`,
    ]);
  }

  if (event.eventType === 'study_task_completed' || event.eventType === 'study_revision_completed') {
    if (isAr) {
      return isEgyptian
        ? `تم إنجاز "${title}" في المذاكرة. خطوة واضحة لقدّام.`
        : `تم إكمال "${title}" في الدراسة. تقدم واضح ومستمر.`;
    }
    return pickVariant(seed, [
      `Study item finished: "${title}". One less open loop competing for attention.`,
      `"${title}" is done. Keep the pace steady and realistic.`,
    ]);
  }

  if (event.eventType === 'streak_milestone') {
    const days = typeof event.metadata.streak === 'number' ? event.metadata.streak : null;
    if (isAr) {
      const d = days ? `${days} يوم` : title;
      return isEgyptian
        ? `وصلت لسلسلة التزام ${d}. ده مش حظ—ده نتيجة إنك بتظهر كل يوم.`
        : `حققت سلسلة استمرارية لمدة ${d}. هذا ثبات حقيقي يستحق التقدير.`;
    }
    const d = days ? `${days}-day streak` : title;
    return `You hit a ${d}. Showing up consistently is the hardest skill—and you are practicing it.`;
  }

  if (event.eventType === 'rank_reward_claimed') {
    if (isAr) {
      return isEgyptian
        ? `استلمت مكافأة الرتبة: ${title}. علامة واضحة على تقدمك.`
        : `تم استلام مكافأة الرتبة: ${title}. علامة واضحة على تطورك.`;
    }
    return `Rank reward claimed: ${title}. Keep advancing at your pace.`;
  }

  if (isAr) {
    return isEgyptian
      ? `تم تسجيل إنجاز: ${title}. خطوة ثابتة على الطريق.`
      : `تم تسجيل إنجاز: ${title}. استمر بهذا الاتزان.`;
  }
  return pickVariant(seed, [
    `Logged: ${title}. Solid step forward.`,
    `Completed: ${title}. Consistency stays intact.`,
  ]);
}
