export interface XpSourceRule {
  source: string;
  reward: string;
  rule: string;
}

export const XP_RULES: XpSourceRule[] = [
  {
    source: 'Main Quests',
    reward: 'Up to 100 base XP / quest',
    rule: 'Awarded once per calendar day upon confirming completion. Core defaults span 40–100 XP.',
  },
  {
    source: 'Qualifying Training Session',
    reward: '150 XP / day',
    rule: 'Granted once per calendar day for your first logged workout session of 30+ seconds.',
  },
  {
    source: 'Deep Study Sessions',
    reward: '3 XP / min · 600 XP / day cap',
    rule: 'Pomodoro or Stopwatch blocks of 5+ minutes earn 3 XP/min up to 180 XP/session and 600 XP/day.',
  },
  {
    source: 'Daily XP Guardrail',
    reward: '10,000 XP / day max',
    rule: 'Hard daily ceiling across all modules protects progression fairness and long-term rank integrity.',
  },
];

export interface WorkflowStep {
  step: string;
  title: string;
  description: string;
  accent: string;
}

export const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    step: '01',
    title: 'Confirm Daily Quests',
    description:
      'Lock your core non-negotiables in Quests and confirm them once per calendar day to anchor consistency.',
    accent: 'text-accent-400',
  },
  {
    step: '02',
    title: 'Train or Study Focused',
    description:
      'Run your 6-day strength split with live rest timers, or focus through subjects, tasks, and spaced revisions.',
    accent: 'text-accent-sec-400',
  },
  {
    step: '03',
    title: 'Rise Across 20 Ranks',
    description:
      'Accumulate verified XP, protect calendar streaks, sync across devices, and claim rank gear from E-Rank up.',
    accent: 'text-accent-400',
  },
];

export interface FaqItem {
  question: string;
  answer: string;
}

export const LANDING_FAQS: FaqItem[] = [
  {
    question: 'What does STRYVEN unify in one account?',
    answer:
      'STRYVEN combines daily Main Quests, THE RULES personal code (7 self-defined elements), a 6-day strength split, a full Study system (subjects, Pomodoro & stopwatch timers, tasks, spaced revisions, goals), a 20-rank reward roadmap, and real-player Leaderboard standings synced across desktop and mobile.',
  },
  {
    question: 'Does THE RULES affect XP, Rank, or the Leaderboard?',
    answer:
      'No. THE RULES is a completely private, self-defined personal code where each principle records +1 permanent point toward its chosen element. It has no daily cap, no streak penalty, no midnight reset, and never affects XP, Hunter Rank, or public standings.',
  },
  {
    question: 'How does cross-device synchronization work?',
    answer:
      'Every account action syncs to Supabase in real time, queues safely offline if connectivity drops, and reconciles automatically across your laptop and phone.',
  },
  {
    question: 'How does the Study system calculate XP?',
    answer:
      'Blocks shorter than 5 minutes log full duration to your study analytics without XP farming. Sessions of 5 minutes or more award 3 XP per minute up to 180 XP per session and 600 Study XP per calendar day inside the 10,000 daily ceiling.',
  },
  {
    question: 'How do streaks and Streak Shields work?',
    answer:
      'Streaks advance by 1 on a new calendar day only when you complete a qualifying quest, training session, or study block. Streak Shields automatically protect a single missed calendar day.',
  },
  {
    question: 'Are Leaderboard standings real and private if needed?',
    answer:
      'Yes. Global, Weekly, and Streak tables show only real participating accounts with zero fabricated competitors, and you can hide your profile row at any time in Privacy settings.',
  },
];

export interface EcosystemModule {
  id: string;
  number: string;
  title: string;
  headline: string;
  description: string;
  capabilities: string[];
}

export const ECOSYSTEM_MODULES: EcosystemModule[] = [
  {
    id: 'dashboard',
    number: '01',
    title: 'Dashboard',
    headline: 'Daily Command Overview & Live Trajectory',
    description:
      'See active rank progress, remaining daily XP budget, qualifying streak protection, and priority tasks at a glance.',
    capabilities: [
      'Live rank tier & XP progress meter',
      'Pending daily quest quick-confirmation',
      'Today’s training & study focus summaries',
      'Streak Shield status & milestone roadmap',
    ],
  },
  {
    id: 'quests',
    number: '02',
    title: 'Quests',
    headline: 'Unlimited Main Quests & Calendar Locks',
    description:
      'Define your daily non-negotiables across core habits and unlimited custom quests, locked cleanly once completed per calendar day.',
    capabilities: [
      'Unlimited custom daily Main Quests',
      'Configurable base XP up to 100 XP',
      'Category filters & priority ordering',
      'Midnight calendar reset protection',
    ],
  },
  {
    id: 'rules',
    number: '03',
    title: 'THE RULES',
    headline: 'Personal Code & Seven Self-Defined Elements',
    description:
      'Define your own principles, assign each to one of seven custom elements, and record +1 permanent point whenever you live by your code.',
    capabilities: [
      '7 customizable personal elements',
      'Event-based +1 completion ledger',
      'No daily cap, reset, or streak penalty',
      'Private & independent from XP or Rank',
    ],
  },
  {
    id: 'training',
    number: '04',
    title: 'Training',
    headline: '6-Day Strength Split & Rest Timers',
    description:
      'Execute structured stretching, main compound lifts, and plyometric finishers with per-set rep logging and permanent session history.',
    capabilities: [
      '6 customizable split days & exercises',
      'Live session stopwatch & Focus Mode',
      'Automated rest countdown bar',
      '150 XP / day for 30s+ sessions',
    ],
  },
  {
    id: 'study',
    number: '05',
    title: 'Study',
    headline: 'Deep Focus, Subjects & Spaced Revisions',
    description:
      'Organize study subjects with weekly budgets, run refresh-safe Pomodoro or Stopwatch blocks, manage tasks, and review spaced topics.',
    capabilities: [
      'Pomodoro & Stopwatch focus engine',
      'Subjects, target dates & task linking',
      'Automated 1d → 30d spaced revisions',
      '14-day analytics & 600 XP / day cap',
    ],
  },
  {
    id: 'leaderboard',
    number: '06',
    title: 'Leaderboard',
    headline: 'Real Accounts Across Three Standings',
    description:
      'Compare verified progress on Global XP, ISO Weekly XP, and Streak ladders with zero fabricated competitors.',
    capabilities: [
      'All-Time XP global standings',
      'ISO Weekly momentum table',
      'Longest & current streak rankings',
      'One-click privacy visibility toggle',
    ],
  },
  {
    id: 'profile',
    number: '07',
    title: 'Profile',
    headline: '20 Hunter Ranks & Collectible Gear',
    description:
      'Unlock Weapons, Shields, Auras, and Titles from E-Rank to System Overlord alongside permanent lifetime performance records.',
    capabilities: [
      '20-tier canonical Hunter progression',
      'Equipable Weapons, Shields & Auras',
      'Lifetime training & study hour totals',
      'Personal Code progression overview',
    ],
  },
  {
    id: 'settings',
    number: '08',
    title: 'Settings',
    headline: 'Atmosphere, Sync Ledger & Accessibility',
    description:
      'Calibrate Dark Hunter OS backdrop atmosphere, privacy controls, accessibility modes, account security, JSON backups, and live sync diagnostics.',
    capabilities: [
      'Obsidian atmosphere & custom backdrops',
      'Offline queue & cloud sync status',
      'Reduced motion & high-contrast toggles',
      'JSON backup export & PWA controls',
    ],
  },
];

export interface ValuePillar {
  title: string;
  detail: string;
}

export const VALUE_PILLARS: ValuePillar[] = [
  {
    title: 'Deterministic Rules',
    detail:
      'Every XP grant, daily ceiling, and rank threshold follows transparent server-verified math with zero arbitrary inflation.',
  },
  {
    title: 'Offline Resilient Sync',
    detail:
      'Work uninterrupted on mobile or desktop—actions queue safely offline and converge automatically across devices on reconnect.',
  },
  {
    title: 'Unified Execution',
    detail:
      'Replace disconnected habit apps, gym spreadsheets, and Pomodoro timers with a single cohesive daily operating system.',
  },
];

export interface TrackedAttribute {
  name: string;
  status: string;
  source: string;
}

export const TRACKED_ATTRIBUTES: TrackedAttribute[] = [
  {
    name: 'Strength',
    status: '6-Day Split',
    source: 'Completed workouts, sets logged, and qualifying training sessions.',
  },
  {
    name: 'Focus',
    status: '3 XP / min',
    source: 'Timed Pomodoro & Stopwatch blocks logged across active Study subjects.',
  },
  {
    name: 'Discipline',
    status: 'Daily Lock',
    source: 'Recurring Main Quests confirmed once per calendar day.',
  },
  {
    name: 'Retention',
    status: '1d–30d Loop',
    source: 'Spaced revision intervals and completed subject study tasks.',
  },
  {
    name: 'Continuity',
    status: 'Calendar Sync',
    source: 'Active calendar streaks safeguarded automatically by Streak Shields.',
  },
];
