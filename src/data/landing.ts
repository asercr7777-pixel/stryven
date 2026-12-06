export interface EcosystemModule {
  number: string;
  id: 'dashboard' | 'quests' | 'workout' | 'study' | 'profile' | 'settings' | 'leaderboard';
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
    headline: 'Unified Command Overview',
    description:
      'Your daily operational overview: active rank progress, today’s XP balance, daily mission checklist, physical training status, study focus targets, and verified streak state.',
    capabilities: [
      'Hunter Rank & Level progression meters',
      '10,000 Daily XP guardrail tracker',
      'Main Quests quick-confirm & reset countdown',
      'Study Focus daily minutes & weekly progress',
      '6-Day Training summary & latest session log',
      '7 / 14 / 30-day execution trajectory curve',
    ],
  },
  {
    number: '02',
    id: 'quests',
    title: 'Quests',
    headline: 'Daily Commitments Ledger',
    description:
      'Turn essential daily non-negotiables into structured Main Quests. Confirm completion once per calendar day to earn verified XP and retain streak momentum.',
    capabilities: [
      'Customizable Main Quests ledger (up to 20)',
      'Reorder priority, edit categories & configure XP (0–200)',
      'Single confirmation per quest per calendar day',
      'Verified XP & Coin rewards synced across devices',
      'Filter cleanly by All, Pending, and Completed',
    ],
  },
  {
    number: '03',
    id: 'workout',
    title: 'Training',
    headline: 'Six-Day Strength Program',
    description:
      'Execute and customize a structured six-day training split. Track exercises, sets, repetitions, active workout elapsed time, rest periods, and session history.',
    capabilities: [
      'Full 6-day training split with adjacent day navigation',
      'Editable Stretching, Main & Plyometric exercise blocks',
      'Refresh-resilient session timer & rest countdown alerts',
      'Per-set & exercise completion logging',
      'Permanent workout history with 150 XP daily bonus',
    ],
  },
  {
    number: '04',
    id: 'study',
    title: 'Study',
    headline: 'Deep Work & Learning Analytics',
    description:
      'Dedicated academic & skill acquisition workspace. Organize study subjects, run resilient focus sessions, track daily/weekly hour targets, and earn deterministic Study XP.',
    capabilities: [
      'Custom Study Subjects with color tags & weekly targets',
      'Refresh-safe Focus Timer (start, pause, resume, notes)',
      'Daily & weekly study minute goals & streaks',
      '14-day focus bar chart & subject breakdown',
      '3 XP/min after 5m (max 180 XP/session · 600 XP/day)',
    ],
  },
  {
    number: '05',
    id: 'leaderboard',
    title: 'Leaderboard',
    headline: 'Verified Global Standings',
    description:
      'Compare progression against real participating STRYVEN accounts worldwide across All-Time XP, Weekly ISO Rankings, and Streak Leaders.',
    capabilities: [
      'Real All-Time XP standings table & top-3 podium',
      'ISO-week Weekly Rankings & Streak Leaders',
      '10-row pagination & Current Hunter rank bar',
      'Canonical Hunter Rank calculation from XP',
      'Instant public row removal via Privacy settings',
    ],
  },
  {
    number: '06',
    id: 'profile',
    title: 'Hunter Profile',
    headline: 'Identity, Gear & Rank Roadmap',
    description:
      'Your Hunter dossier: portrait & banner customization, collectible gear loadout, Study & Training records, honors archive, and the complete 20-rank reward roadmap.',
    capabilities: [
      '20-Rank Roadmap showing Auras, Weapons, Shields & Titles',
      'Individual Claim & Claim All rank reward unlocking',
      'Equipped Gear Loadout & favorite collectibles vault',
      'Integrated Study hours, Training count & streak stats',
      'Achievement & Honor Badge archive',
    ],
  },
  {
    number: '07',
    id: 'settings',
    title: 'Settings',
    headline: 'Precision System Calibration',
    description:
      'Configure every visual theme, backdrop layer, alert preference, privacy boundary, accessibility option, and account data tool across seven structured sections.',
    capabilities: [
      '8 live themes (Void, Forge, Nexus, Shogun, Titan, Rogue, Eclipse, Overdrive)',
      'Custom image/video backdrop with blur, darken & brightness',
      'Account codename edits, password reset & cloud sync',
      'Leaderboard privacy toggle & visibility control',
      'Reduced Motion, High Contrast & Compact Density modes',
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
    source: 'Main Quests',
    reward: 'Up to 200 XP / quest',
    rule: 'Awarded once per calendar day upon confirming completion. Foundational defaults span 40–100 XP.',
  },
  {
    source: 'Qualifying Training Session',
    reward: '150 XP / day',
    rule: 'Granted once per calendar day for your first logged session of at least 30 seconds (or full split completion).',
  },
  {
    source: 'Deep Study Sessions',
    reward: '3 XP / min · 600 XP / day cap',
    rule: 'Sessions of 5+ minutes earn 3 XP per minute up to 180 XP per block, bounded to 600 Study XP daily.',
  },
  {
    source: 'System Daily XP Guardrail',
    reward: '10,000 XP / day max',
    rule: 'A hard daily ceiling across all activities protects leaderboard fairness and long-term rank integrity.',
  },
];

export interface TrackedAttributeInfo {
  name: string;
  source: string;
  status: 'Tracked Live' | 'Session-Based';
}

export const TRACKED_ATTRIBUTES: TrackedAttributeInfo[] = [
  { name: 'Strength', source: 'Total logged training sessions', status: 'Tracked Live' },
  { name: 'Endurance', source: 'Cumulative training duration', status: 'Tracked Live' },
  { name: 'Intellect', source: 'Focused Study minutes & subject targets', status: 'Tracked Live' },
  { name: 'Discipline', source: 'Daily Main Quest completion rate', status: 'Tracked Live' },
  { name: 'Consistency', source: 'Active calendar streak & streak shields', status: 'Tracked Live' },
];

export interface WorkflowStep {
  step: string;
  title: string;
  description: string;
}

export const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    step: 'Phase 01',
    title: 'Lock Core Quests',
    description: 'Configure your daily non-negotiables in Quests and confirm them cleanly once each day.',
  },
  {
    step: 'Phase 02',
    title: 'Train & Study Focused',
    description: 'Execute your 6-day strength split and timed Study blocks using persistent session timers.',
  },
  {
    step: 'Phase 03',
    title: 'Climb 20 Ranks',
    description: 'Earn verified XP, preserve your calendar streak, and claim Auras, Weapons, Shields, and Titles.',
  },
];

export const VALUE_PILLARS = [
  {
    title: 'Deterministic Execution',
    detail: 'Daily work centers on repeatable Main Quests—zero clutter or inflated vanity counters.',
  },
  {
    title: 'Six-Day Strength Architecture',
    detail: 'Navigate across all six training days with editable drills, rest alerts, and refresh-safe timers.',
  },
  {
    title: 'Focused Study Telemetry',
    detail: 'Manage subjects, focus timers, notes, and weekly hour targets inside a dedicated Study workspace.',
  },
  {
    title: 'Calendar-Accurate Streaks',
    detail: 'Streaks advance solely from verified daily completion and guard single missed days via Streak Shields.',
  },
  {
    title: 'Full 20-Rank Arsenal',
    detail: 'Every rank unlocks named cosmetic gear—Weapons, Shields, Auras, and Titles—claimable directly in Profile.',
  },
  {
    title: 'Verified Global Standings',
    detail: 'Real accounts only, server-enforced rules, and one-toggle Leaderboard privacy visibility.',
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
      'STRYVEN is a structured personal operating system that unifies daily Main Quests, six-day physical training, focused study sessions, and calendar streaks into measurable XP and 20 Hunter Ranks.',
  },
  {
    question: 'Is STRYVEN free to use?',
    answer:
      'Yes. All seven modules inside STRYVEN—Dashboard, Quests, Training, Study, Leaderboard, Hunter Profile, and Settings—are included without paid tiers.',
  },
  {
    question: 'How do I create an account?',
    answer:
      'Select Enter System or Create Account, choose your Hunter Codename, email address, and an 8+ character password. You will enter your workspace with core quests, a 6-day workout split, and starter Study subjects ready.',
  },
  {
    question: 'How does the Study system calculate XP?',
    answer:
      'Focused Study sessions under 5 minutes log full duration to your analytics without XP farming. Sessions of 5 minutes or longer award 3 XP per minute, capped at 180 XP per session and 600 XP per calendar day inside the 10,000 daily system ceiling.',
  },
  {
    question: 'What are Hunter Ranks and Rank Rewards?',
    answer:
      'Hunter Ranks span 20 progressive tiers from E-Rank (0 XP) up to The System Overlord (75,000 XP). Unlocking each threshold lets you claim Weapons, Shields, Auras, and Titles directly from the Rank Roadmap in Hunter Profile.',
  },
  {
    question: 'How does the six-day Training split work?',
    answer:
      'Training provides six customizable split days organized into Stretching, Main, and Plyometric sections with Previous/Next/Direct day controls, a live session stopwatch that survives refreshes, rest timers, and full workout history.',
  },
  {
    question: 'How does the Streak System work?',
    answer:
      'Your Current Streak increments by 1 on a new calendar day when you complete a qualifying quest, training session, or study block. Simply opening the site does not advance streaks, and Streak Shields protect a single missed day automatically.',
  },
  {
    question: 'Are Leaderboard entries real?',
    answer:
      'Yes. The Global Leaderboard displays only real participating STRYVEN accounts with opt-in visibility. You can hide your account from global standings at any time in Privacy settings.',
  },
];
