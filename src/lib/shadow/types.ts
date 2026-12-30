import type { ViewId } from '../navigation';

export type ShadowLanguage = 'en' | 'ar';
export type ShadowArabicDialect = 'standard' | 'egyptian';
export type ShadowVoiceMode = 'text-only' | 'text-and-voice' | 'voice-first';
export type ShadowTone = 'calm' | 'strategic' | 'direct' | 'encouraging';
export type ShadowIntensity = 'light' | 'balanced' | 'focused';

export type ShadowPresenceState =
  | 'idle'
  | 'thinking'
  | 'analyzing'
  | 'responding'
  | 'speaking'
  | 'coaching'
  | 'celebrating'
  | 'offline'
  | 'error';

export type ShadowAchievementImportance =
  | 'small'
  | 'regular'
  | 'significant'
  | 'major'
  | 'rank_up'
  | 'consistency';

export type ShadowModuleSource =
  | 'dashboard'
  | 'quests'
  | 'rules'
  | 'workout'
  | 'study'
  | 'leaderboard'
  | 'profile'
  | 'settings'
  | 'progression';

export type ShadowEventType =
  | 'quest_completed'
  | 'custom_quest_completed'
  | 'daily_board_cleared'
  | 'workout_completed'
  | 'workout_milestone'
  | 'study_session_completed'
  | 'study_task_completed'
  | 'study_revision_completed'
  | 'rule_completed'
  | 'rule_milestone'
  | 'rank_up'
  | 'rank_reward_claimed'
  | 'streak_milestone'
  | 'daily_checkin'
  | 'weekly_review';

export type ShadowNotificationCategory =
  | 'achievements'
  | 'training'
  | 'study'
  | 'quests'
  | 'rules'
  | 'ranks'
  | 'daily_briefing'
  | 'weekly_review'
  | 'alerts';

export interface ShadowQuietHours {
  enabled: boolean;
  start: string; // HH:MM
  end: string; // HH:MM
  timezone: string;
}

export interface ShadowNotificationPrefs {
  enabled: boolean;
  allAchievementsOnMobile: boolean;
  categories: Record<ShadowNotificationCategory, boolean>;
  quietHours: ShadowQuietHours;
  maxPerDay: number;
}

export interface ShadowVoicePrefs {
  mode: ShadowVoiceMode;
  ttsEnabled: boolean;
  spokenAchievements: boolean;
  speechRate: number; // 0.7 - 1.2 for ElevenLabs Omar voice
  volume: number; // 0 - 1
  preferredVoiceName: string | null;
  provider?: 'elevenlabs';
  externalTtsConsent: boolean;
}

export interface ShadowAchievementReactionPrefs {
  inAppEnabled: boolean;
  spokenEnabled: boolean;
  smallAchievements: boolean;
  majorAchievements: boolean;
  celebrationMotion: boolean;
}

export interface ShadowPreferences {
  enabled: boolean;
  language: ShadowLanguage;
  arabicDialect: ShadowArabicDialect;
  tone: ShadowTone;
  intensity: ShadowIntensity;
  memoryEnabled: boolean;
  onboardingCompleted: boolean;
  voice: ShadowVoicePrefs;
  reactions: ShadowAchievementReactionPrefs;
  notifications: ShadowNotificationPrefs;
  proactive: {
    dailyBriefing: boolean;
    endOfDayReview: boolean;
    weeklyReview: boolean;
  };
  updatedAt: number;
}

export interface ShadowAchievementEvent {
  id: string;
  idempotencyKey: string;
  userId: string;
  eventType: ShadowEventType;
  sourceModule: ShadowModuleSource;
  recordId: string | null;
  title: string;
  completedAt: number;
  importance: ShadowAchievementImportance;
  deliveryStatus: 'confirmed' | 'local' | 'queued';
  metadata: Record<string, string | number | boolean | null>;
}

export interface ShadowReaction {
  id: string;
  eventId: string;
  idempotencyKey: string;
  userId: string;
  eventType: ShadowEventType;
  sourceModule: ShadowModuleSource;
  importance: ShadowAchievementImportance;
  language: ShadowLanguage;
  text: string;
  createdAt: number;
  spoken: boolean;
  dismissed: boolean;
}

export interface ShadowMemoryItem {
  id: string;
  userId: string;
  layer: 'short_term' | 'long_term' | 'preference';
  category: 'goal' | 'milestone' | 'obstacle' | 'routine' | 'coaching' | 'preference' | 'summary';
  key: string;
  content: string;
  importance: number; // 1..5
  createdAt: number;
  updatedAt: number;
}

export interface ShadowProposedAction {
  id: string;
  type:
    | 'navigate'
    | 'open_quest'
    | 'open_training'
    | 'open_study'
    | 'show_achievement'
    | 'review_daily_plan'
    | 'save_goal_memory';
  label: string;
  description: string;
  targetView?: ViewId;
  requiresApproval: boolean;
  payload: Record<string, string | number | boolean | null>;
  status: 'pending' | 'approved' | 'rejected' | 'executed' | 'failed';
}

export interface ShadowChatMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: 'user' | 'shadow' | 'system';
  text: string;
  language: ShadowLanguage;
  createdAt: number;
  source: 'ai' | 'local_coach' | 'achievement' | 'fallback' | 'user';
  moduleContext?: ViewId;
  proposedActions?: ShadowProposedAction[];
  errorCode?: string | null;
}

export interface ShadowConversation {
  id: string;
  userId: string;
  title: string;
  createdAt: number;
  updatedAt: number;
}

export interface ShadowProviderHealth {
  status: 'configured' | 'connecting' | 'unconfigured' | 'offline' | 'error' | 'unknown';
  provider: string;
  model: string | null;
  checkedAt: number | null;
  detail: string;
}

export interface ShadowDeviceSubscription {
  id: string;
  userId: string;
  deviceLabel: string;
  platform: 'android' | 'ios' | 'desktop' | 'unknown';
  endpoint: string;
  keys?: { p256dh: string; auth: string };
  enabled: boolean;
  categories: Record<ShadowNotificationCategory, boolean>;
  createdAt: number;
  lastSeenAt: number;
}

export interface ShadowContextSnapshot {
  userId: string;
  username: string;
  currentView: ViewId;
  xp: number;
  level: number;
  rankName: string;
  rankId: string;
  nextRankName: string | null;
  xpToNextRank: number;
  dailyXp: number;
  dailyCap: number;
  streak: number;
  bestStreak: number;
  streakShield: number;
  quests: {
    activeCount: number;
    completedToday: number;
    pendingTitles: string[];
    completedTitles: string[];
  };
  training: {
    workoutsCompletedToday: number;
    totalSessions: number;
    totalMinutes: number;
    lastWorkoutDate: string | null;
    todaySplitName: string | null;
    todayExerciseCount: number;
  };
  study: {
    subjectCount: number;
    pendingTaskCount: number;
    overdueTaskCount: number;
    dueRevisionCount: number;
    todayMinutes: number;
    dailyGoalMinutes: number;
    totalSessions: number;
    topSubjects: string[];
  };
  rules: {
    elementCount: number;
    activeRuleCount: number;
    totalCompletions: number;
    todayCompletions: number;
    recentRuleTitles: string[];
  };
  privacy: {
    showOnLeaderboard: boolean;
  };
  capturedAt: number;
}

export interface ShadowBriefing {
  kind: 'daily_briefing' | 'end_of_day' | 'weekly_review';
  generatedAt: number;
  language: ShadowLanguage;
  headline: string;
  summary: string;
  highlights: string[];
  priorities: string[];
  nextStep: string;
  dataBasis: string;
}

export interface ShadowRoadmapMilestone {
  id: string;
  stage: 'foundation' | 'momentum' | 'mastery';
  title: string;
  detail: string;
  status: 'completed' | 'active' | 'upcoming';
  progressPct: number;
  targetView: ViewId;
}
