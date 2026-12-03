export type QuotePillar = 'Discipline' | 'Training' | 'Consistency' | 'Focus' | 'Progression';

export interface HunterQuote {
  id: string;
  text: string;
  author: string;
  pillar: QuotePillar;
}

export const HUNTER_QUOTES: readonly HunterQuote[] = [
  {
    id: 'system-over-mood',
    text: 'Motivation visits when the room is quiet; discipline shows up when the work is heavy.',
    author: 'STRYVEN Field Manual',
    pillar: 'Discipline',
  },
  {
    id: 'one-confirmed-day',
    text: 'Every rank begins with one confirmed day that nobody else applauded.',
    author: 'STRYVEN Field Manual',
    pillar: 'Consistency',
  },
  {
    id: 'iron-ledger',
    text: 'Strength is built in the sets you finish after comfort asks you to stop.',
    author: 'Training Chamber Doctrine',
    pillar: 'Training',
  },
  {
    id: 'floor-not-ceiling',
    text: 'You do not rise to the intensity of a single good week; you settle at the standard of your daily floor.',
    author: 'System Archive',
    pillar: 'Discipline',
  },
  {
    id: 'quiet-compounding',
    text: 'Small actions logged honestly compound faster than grand plans left untouched.',
    author: 'Evolution Principle',
    pillar: 'Progression',
  },
  {
    id: 'attention-edge',
    text: 'Protect the first hour of focus as fiercely as your longest active streak.',
    author: 'Hunter Creed',
    pillar: 'Focus',
  },
  {
    id: 'earned-momentum',
    text: 'Momentum is not found by waiting for clarity. It is forged by clearing the next quest in front of you.',
    author: 'STRYVEN Field Manual',
    pillar: 'Progression',
  },
  {
    id: 'recovery-respect',
    text: 'Real endurance honors both the heavy training session and the eight hours of recovery that rebuild you.',
    author: 'Training Chamber Doctrine',
    pillar: 'Training',
  },
  {
    id: 'zero-excuse-streak',
    text: 'Missing one session is an interruption. Refusing to let a second day slip is how streaks survive.',
    author: 'Streak Protocol',
    pillar: 'Consistency',
  },
  {
    id: 'private-standard',
    text: 'Public ranks follow private standards. Win the checklist before the day tests your willpower.',
    author: 'Hunter Creed',
    pillar: 'Discipline',
  },
  {
    id: 'measured-growth',
    text: 'Track what actually happened, not what you meant to do. Honest logs turn effort into evidence.',
    author: 'Evolution Principle',
    pillar: 'Progression',
  },
  {
    id: 'single-target',
    text: 'Scattered energy feels busy; undivided focus moves the needle.',
    author: 'System Archive',
    pillar: 'Focus',
  },
  {
    id: 'next-rep',
    text: 'Do not negotiate with the middle of the workout. Finish the rep, log the time, move forward.',
    author: 'Training Chamber Doctrine',
    pillar: 'Training',
  },
  {
    id: 'midnight-reset',
    text: 'Every midnight reset offers a clean slate—carry the lessons, leave yesterday’s hesitation behind.',
    author: 'Streak Protocol',
    pillar: 'Consistency',
  },
];

function hashDateKey(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getDailyQuoteIndex(dateKey: string, poolLength: number, offset = 0): number {
  if (poolLength <= 0) return 0;
  const base = hashDateKey(dateKey || 'default') % poolLength;
  const shift = Number.isFinite(offset) ? Math.trunc(offset) : 0;
  return (((base + shift) % poolLength) + poolLength) % poolLength;
}

export function getDailyQuote(
  dateKey: string,
  offset = 0,
): { quote: HunterQuote; index: number; total: number } {
  const index = getDailyQuoteIndex(dateKey, HUNTER_QUOTES.length, offset);
  return {
    quote: HUNTER_QUOTES[index],
    index,
    total: HUNTER_QUOTES.length,
  };
}
