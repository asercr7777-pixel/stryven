export interface EcosystemModule {
  number: string;
  id: 'dashboard' | 'quests' | 'workout' | 'evolution' | 'profile' | 'challenges' | 'settings' | 'leaderboard';
  title: string;
  headline: string;
  description: string;
  capabilities: string[];
}

export const ECOSYSTEM_MODULES: EcosystemModule[] = [
  {
    number: '01',
    id: 'dashboard',
    title: 'Dashboard',
    headline: 'Your Command Center',
    description:
      'Your central control panel. See your current rank, XP, daily progress, active quests, training overview, development statistics, and streak status in one place.',
    capabilities: [
      'Hunter Rank & Level progress',
      'Total XP & 10,000 Daily XP cap meter',
      'Daily Quests quick-confirm & reset countdown',
      'Training Chamber overview & latest session',
      '7 / 14 / 30-day development graph',
      'Current Streak status, active state & recent logs',
    ],
  },
  {
    number: '02',
    id: 'quests',
    title: 'Quests',
    headline: 'Turn Responsibilities Into Progress',
    description:
      'Organize your daily responsibilities through structured Main Quests and additional Extra Quests. Complete meaningful tasks and earn XP through the existing progression system.',
    capabilities: [
      'Seven foundational Main Quests plus custom tasks',
      'Extra Quests for secondary goals & projects',
      'One confirmation per quest per calendar day',
      'Capped 0–200 XP rewards with Coin drops',
      'Filter across All, Pending, and Completed states',
    ],
  },
  {
    number: '03',
    id: 'workout',
    title: 'Training',
    headline: 'Build Your Physical Strength',
    description:
      'Follow and customize a structured six-day training program. Track your exercises, sets, repetitions, workout duration, rest periods, and training history.',
    capabilities: [
      'Structured 6-day training split (Push / Pull / Legs / Custom)',
      'Editable exercises, sets, reps & stretching/main/plyo sections',
      'Live session stopwatch & adjustable rest timer',
      'Completed sets tracking & per-session duration logs',
      'Full workout history with cloud & local persistence',
    ],
  },
  {
    number: '04',
    id: 'evolution',
    title: 'Evolution',
    headline: 'See How Far You Have Come',
    description:
      'Track your personal development through progress graphs, historical statistics, and attribute progression.',
    capabilities: [
      'Multi-series charts for XP, Quests, Workouts & Minutes',
      'Date-by-date Daily Log Inspector & personal notes',
      'Real-world Attributes & unlockable Skill Tree',
      '28-Day Consistency Calendar & chronological timeline',
    ],
  },
  {
    number: '05',
    id: 'profile',
    title: 'Hunter Profile',
    headline: 'Your Identity. Your Progression.',
    description:
      'Your personal Hunter identity. Monitor your rank, progression, profile customization, achievements already supported by the application, and consistency statistics.',
    capabilities: [
      'Current Rank, Level & XP progression bar',
      'Custom banner colors & portrait image upload',
      'Equip earned Titles, Avatar Frames & Auras',
      'Rank reward claims & full honor badge archive',
      'Current Streak, Longest Streak & daily log summaries',
    ],
  },
  {
    number: '06',
    id: 'challenges',
    title: 'Challenges',
    headline: 'Push Beyond Your Limits',
    description:
      'Take on additional challenges designed to push your consistency and personal development further.',
    capabilities: [
      'Rotating 24-hour Daily Challenges',
      'Seven-day Weekly Missions grounded in real logs',
      'Multi-stage Boss Trials evaluated on live stats',
      'Career Milestones unlocking Titles, Frames & Badges',
    ],
  },
  {
    number: '07',
    id: 'settings',
    title: 'Settings',
    headline: 'Make STRYVEN Your Own',
    description:
      'Customize your application experience and manage your account and privacy preferences.',
    capabilities: [
      '8 visual themes (Void, Nexus, Eclipse, Titan, Forge, Shogun, Rogue, Overdrive)',
      'Custom image/video backdrop, blur, darken & brightness',
      'Account password recovery & manual cloud synchronization',
      'Global Leaderboard visibility privacy switch',
      'Reduced Motion, High Contrast, Compact Density & audio toggles',
    ],
  },
  {
    number: '08',
    id: 'leaderboard',
    title: 'Leaderboard',
    headline: 'Compete With Hunters Worldwide',
    description:
      'Compare your progression with other participating STRYVEN users around the world through real global rankings.',
    capabilities: [
      'Global All-Time XP rankings',
      'ISO-week Weekly Rankings & Streak Leaders',
      'Top three podium spotlight & 10-per-page table',
      'Dedicated Current Hunter standing summary',
      'Instant opt-out deletion via Privacy Settings',
    ],
  },
];

export interface XpSourceRule {
  source: string;
  reward: string;
  rule: string;
}

export const XP_RULES: XpSourceRule[] = [
  {
    source: 'Main & Extra Quests',
    reward: 'Up to 200 XP / quest',
    rule: 'Awarded once per day upon confirming completion. Core defaults span 40–100 XP.',
  },
  {
    source: 'Qualifying Training Session',
    reward: '150 XP / day',
    rule: 'Granted once per calendar day for your first logged session of at least 30 seconds (or completing a full split day).',
  },
  {
    source: 'Daily & Weekly Challenges',
    reward: '60 – 300 XP',
    rule: 'Claimable once real conditions are satisfied (e.g., all main quests cleared, 3 training sessions in 7 days).',
  },
  {
    source: 'Boss Trials & Daily Cap',
    reward: '10,000 XP / day max',
    rule: 'Boss Trials & Milestones award larger verified payouts while a strict 10,000 daily XP cap protects ranking integrity.',
  },
];

export interface TrackedAttributeInfo {
  name: string;
  source: string;
  status: 'Tracked Live' | 'Session-Based';
}

export const TRACKED_ATTRIBUTES: TrackedAttributeInfo[] = [
  { name: 'Strength', source: 'Total logged workout sessions', status: 'Tracked Live' },
  { name: 'Endurance', source: 'Cumulative recorded training duration', status: 'Tracked Live' },
  { name: 'Discipline', source: 'Daily quest completion percentage across history', status: 'Tracked Live' },
  { name: 'Consistency', source: 'Active streak days & 28-day activity calendar', status: 'Tracked Live' },
  { name: 'Mobility & Focus', source: 'Honored explicitly as Untracked until dedicated drills are logged', status: 'Session-Based' },
];

export interface WorkflowStep {
  step: string;
  title: string;
  description: string;
}

export const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    step: 'Step 01',
    title: 'Take Action',
    description: 'Start with your daily responsibilities, quests, and training inside your command center.',
  },
  {
    step: 'Step 02',
    title: 'Build Consistency',
    description: 'Complete meaningful activities, develop stronger habits, and maintain your daily streak.',
  },
  {
    step: 'Step 03',
    title: 'Track Your Evolution',
    description: 'Earn XP, progress through Hunter Ranks, review your development, and challenge yourself further.',
  },
];

export const VALUE_PILLARS = [
  {
    title: 'Structured Daily Progression',
    detail: 'Daily quests separate essential Main Quests from Extra Quests so priorities stay unmistakable.',
  },
  {
    title: 'Physical Training Organization',
    detail: 'Manage a customizable six-day workout split with built-in timers, rest periods, and set tracking.',
  },
  {
    title: 'Measurable Personal Development',
    detail: 'Inspect 7, 14, and 30-day charts alongside daily notes without inflated vanity metrics.',
  },
  {
    title: 'Real Activity History',
    detail: 'Every XP gain, completed quest, and timed workout writes to your chronological history log.',
  },
  {
    title: 'Consistency Tracking',
    detail: 'Calendar-accurate streak rules paired with optional Streak Shields and a 28-day visual calendar.',
  },
  {
    title: 'Competitive Global Rankings',
    detail: 'Opt in to share verified All-Time XP, Weekly XP, and Streak standings with participating Hunters.',
  },
];

export interface FaqItem {
  question: string;
  answer: string;
}

export const LANDING_FAQS: FaqItem[] = [
  {
    question: 'What is STRYVEN?',
    answer:
      'STRYVEN is a structured personal operating system that turns daily responsibilities, six-day physical training, consistency streaks, and challenges into measurable XP and Hunter Rank progression.',
  },
  {
    question: 'Is STRYVEN free to use?',
    answer:
      'Yes. All eight modules inside STRYVEN—including Quests, Six-Day Training, Evolution Analytics, Challenges, Hunter Profile customization, and Global Leaderboard access—are available without paid subscription tiers.',
  },
  {
    question: 'How do I get started?',
    answer:
      'Select Get Started or Start Your Journey, create an account with a Hunter Codename, email, and password (or Google sign-in where enabled), and you will enter your Dashboard with default Main Quests and a customizable 6-day training split ready.',
  },
  {
    question: 'How does the XP system work?',
    answer:
      'You earn XP once per day when you confirm a Main or Extra Quest (capped at 0–200 XP per task), log your first qualifying training session of at least 30 seconds (150 XP), or claim verified Daily Challenges, Weekly Missions, Boss Trials, and Milestones—bounded by a 10,000 daily XP cap.',
  },
  {
    question: 'What are Hunter Ranks?',
    answer:
      'Hunter Ranks are 20 progression tiers from E-Rank (0 XP) through S-Rank (8,500 XP), Shadow Hunter (23,500 XP), Shadow Monarch (28,500 XP), and The System Overlord (75,000 XP). Reaching new ranks unlocks matching collectible Auras, Titles, Weapons, and Shields.',
  },
  {
    question: 'What are Main and Extra Quests?',
    answer:
      'Main Quests represent your core daily non-negotiables (such as sleep, training, hydration, focused work, prayer, and reading—all editable or toggleable). Extra Quests let you add custom secondary objectives without cluttering your core routine.',
  },
  {
    question: 'How does the six-day Training System work?',
    answer:
      'Training organizes your week into six distinct workout days divided into Stretching, Main, and Plyometric sections. During a session, you run the live workout timer, trigger rest countdowns, check off exercises and sets, and save the finished session directly to your workout history.',
  },
  {
    question: 'Can I customize my training program?',
    answer:
      'Yes. You can rename any of the six training days, add new exercises with custom sets and repetition targets, edit existing drills, reorder or remove exercises, and save notes across sessions.',
  },
  {
    question: 'How does the Streak System work?',
    answer:
      'Your Current Streak increases by 1 when you complete at least one qualifying activity (confirming a quest, saving a workout, or claiming a challenge) on a new calendar day. Merely opening the application does not extend your streak. Holding a Streak Shield automatically protects a single missed calendar day.',
  },
  {
    question: 'What is the Global Leaderboard?',
    answer:
      'The Global Leaderboard ranks participating STRYVEN accounts across three views: Global All-Time XP, Weekly Rankings (resetting by ISO calendar week), and Streak Leaders. Ranks are displayed 10 per page alongside your personal standing.',
  },
  {
    question: 'Is my progress saved?',
    answer:
      'Yes. When connected to Supabase cloud sync, your progression, quests, workout sessions, notes, and leaderboard profile persist across sessions and devices. In offline browser mode, progress is preserved locally in your browser storage.',
  },
  {
    question: 'Can I customize my profile?',
    answer:
      'Yes. You can choose from eight themes (including Void, Nexus, Eclipse, Titan, Forge, Shogun, Rogue, and Overdrive), upload a custom portrait and background image/video, set banner colors, and equip earned Titles, Frames, and Auras.',
  },
  {
    question: 'Can I control my privacy settings?',
    answer:
      'Yes. Inside Settings (Privacy & Security) or directly on the Leaderboard page, you can turn Leaderboard visibility on or off at any time. Hiding your profile removes your public ranking row from the leaderboard.',
  },
];
