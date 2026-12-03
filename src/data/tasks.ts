import type { AppState, DayRecord, WorkoutSessionRecord } from '../store/types';
import { getLocalDateKey, shiftCalendarDate } from '../lib/streak';

export interface CoreTask {
  id: string;
  label: string;
  emoji: string;
  points: number;
  category: 'body' | 'mind' | 'spirit' | 'work';
}

export const CORE_TASKS: CoreTask[] = [
  { id: 'sleep', label: 'Sleep 8 hours', emoji: '😴', points: 60, category: 'body' },
  { id: 'train', label: 'Train for 1 hour', emoji: '💪', points: 100, category: 'body' },
  { id: 'pray', label: 'Pray', emoji: '🕌', points: 50, category: 'spirit' },
  { id: 'work', label: 'Work', emoji: '💼', points: 90, category: 'work' },
  { id: 'eat_healthy', label: 'Eat healthy', emoji: '🥗', points: 50, category: 'body' },
  { id: 'read_quran', label: 'Read 10 pages in Quran', emoji: '📖', points: 50, category: 'spirit' },
  { id: 'water', label: 'Drink 8 glasses of water', emoji: '💧', points: 40, category: 'body' },
];

export interface WorkoutDay {
  id: 'push' | 'pull' | 'leg';
  name: string;
  emoji: string;
  description: string;
  sections: { name: string; type: 'stretching' | 'main' | 'plyometric' }[];
}

export const WORKOUT_SPLIT: WorkoutDay[] = [
  { id: 'push', name: 'Day 1 — Push', emoji: '💥', description: 'Chest, shoulders, triceps focus.', sections: [{ name: 'Stretching', type: 'stretching' }, { name: 'Push', type: 'main' }, { name: 'Plyometric', type: 'plyometric' }] },
  { id: 'pull', name: 'Day 2 — Pull', emoji: '🏋️', description: 'Back and biceps focus.', sections: [{ name: 'Stretching', type: 'stretching' }, { name: 'Pull', type: 'main' }, { name: 'Plyometric', type: 'plyometric' }] },
  { id: 'leg', name: 'Day 3 — Leg', emoji: '🦵', description: 'Quads, hamstrings, calves focus.', sections: [{ name: 'Stretching', type: 'stretching' }, { name: 'Leg', type: 'main' }, { name: 'Plyometric', type: 'plyometric' }] },
];

export interface DefaultExercise {
  name: string;
  sets: number;
  reps: string;
  section: 'stretching' | 'main' | 'plyometric';
}

export const DEFAULT_EXERCISES: Record<WorkoutDay['id'], DefaultExercise[]> = {
  push: [
    { name: 'Arm Circles', sets: 2, reps: '30s', section: 'stretching' },
    { name: 'Chest Stretch', sets: 2, reps: '30s', section: 'stretching' },
    { name: 'Push-ups', sets: 4, reps: '12-15', section: 'main' },
    { name: 'Dumbbell Press', sets: 4, reps: '10-12', section: 'main' },
    { name: 'Shoulder Press', sets: 3, reps: '10-12', section: 'main' },
    { name: 'Tricep Dips', sets: 3, reps: '12-15', section: 'main' },
    { name: 'Clap Push-ups', sets: 3, reps: '8-10', section: 'plyometric' },
  ],
  pull: [
    { name: 'Back Stretch', sets: 2, reps: '30s', section: 'stretching' },
    { name: 'Shoulder Rolls', sets: 2, reps: '30s', section: 'stretching' },
    { name: 'Pull-ups', sets: 4, reps: '8-12', section: 'main' },
    { name: 'Bent-over Rows', sets: 4, reps: '10-12', section: 'main' },
    { name: 'Bicep Curls', sets: 3, reps: '12-15', section: 'main' },
    { name: 'Face Pulls', sets: 3, reps: '15-20', section: 'main' },
    { name: 'Plyometric Rows', sets: 3, reps: '8-10', section: 'plyometric' },
  ],
  leg: [
    { name: 'Leg Swings', sets: 2, reps: '30s', section: 'stretching' },
    { name: 'Hip Openers', sets: 2, reps: '30s', section: 'stretching' },
    { name: 'Squats', sets: 4, reps: '12-15', section: 'main' },
    { name: 'Lunges', sets: 4, reps: '12 each', section: 'main' },
    { name: 'Romanian Deadlift', sets: 3, reps: '10-12', section: 'main' },
    { name: 'Calf Raises', sets: 4, reps: '15-20', section: 'main' },
    { name: 'Jump Squats', sets: 3, reps: '12-15', section: 'plyometric' },
  ],
};

export interface DailyChallenge {
  id: string;
  label: string;
  description: string;
  xp: number;
  coins: number;
  check: (state: AppState) => boolean;
}

export const DAILY_CHALLENGES: DailyChallenge[] = [
  { id: 'all_main', label: 'Complete All Main Quests', description: 'Finish every core commitment enabled today.', xp: 150, coins: 25, check: (s) => Boolean(s?.coreCompleted) && s.mainTasks.filter((t) => t.enabled).every((t) => Boolean(s.coreCompleted[t.id])) },
  { id: 'workout_done', label: 'Complete a Training Session', description: 'Finish and save a timed session in Training.', xp: 120, coins: 25, check: (s) => Boolean(s) && s.workoutsCompletedToday > 0 },
  { id: 'drink_water', label: 'Hydration Target', description: 'Complete the water intake commitment.', xp: 60, coins: 25, check: (s) => Boolean(s?.coreCompleted?.water) },
  { id: 'read_20', label: 'Focused Reading', description: 'Complete your daily reading commitment.', xp: 80, coins: 25, check: (s) => Boolean(s?.coreCompleted?.read_quran) },
  { id: 'three_quests', label: 'Triple Execution', description: 'Confirm at least 3 quests completed today.', xp: 100, coins: 25, check: (s) => Boolean(s) && (Object.values(s.coreCompleted ?? {}).filter(Boolean).length + Object.values(s.customCompleted ?? {}).filter(Boolean).length) >= 3 },
];

export interface WeeklyMission {
  id: string;
  label: string;
  description: string;
  target: number;
  xp: number;
  coins: number;
  progress: (state: AppState) => number;
}
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export function recentHistory(state: Pick<AppState, 'history' | 'lastDailyResetDate'>): DayRecord[] {
  const todayKey = state.lastDailyResetDate || getLocalDateKey();
  const cutoffKey = shiftCalendarDate(todayKey, -6);
  return (state.history ?? []).filter((day) => Boolean(day?.date) && day.date >= cutoffKey && day.date <= todayKey);
}
function recentTrainingSessions(state: AppState): WorkoutSessionRecord[] {
  const cutoff = Date.now() - WEEK_MS;
  return (state.workoutSessions ?? []).filter((session) => session.completedAt >= cutoff && session.completedAt <= Date.now());
}
function recentMissionCount(state: AppState) {
  return recentHistory(state).reduce((sum: number, day: DayRecord) =>
    sum + Object.values(day.coreCompleted ?? {}).filter(Boolean).length + Object.values(day.customCompleted ?? {}).filter(Boolean).length, 0);
}
export const WEEKLY_MISSIONS: WeeklyMission[] = [
  { id: 'weekly_training_3', label: 'Training Protocol', description: 'Log three training sessions in the last seven days.', target: 3, xp: 250, coins: 150, progress: (state) => recentTrainingSessions(state).length },
  { id: 'weekly_missions_20', label: 'Objective Hunter', description: 'Confirm twenty missions across the last seven days.', target: 20, xp: 250, coins: 100, progress: (state) => recentMissionCount(state) },
  { id: 'weekly_clear_3', label: 'System Clear', description: 'Complete all main missions on three recorded days.', target: 3, xp: 300, coins: 200, progress: (state) => recentHistory(state).filter((day: DayRecord) => day.allMainDone).length },
  { id: 'weekly_streak_5', label: 'Unbroken Will', description: 'Reach a five-day current streak.', target: 5, xp: 200, coins: 100, progress: (state) => Math.max(0, state.streak ?? 0) },
  { id: 'weekly_xp_1500', label: 'Power Surge', description: 'Earn 1,500 XP across the last seven days.', target: 1500, xp: 200, coins: 150, progress: (state) => recentHistory(state).reduce((sum: number, day: DayRecord) => sum + Math.max(0, day.xpGained ?? 0), 0) },
];

// The store currently converts the old "shards" reward type into Coins because
// there is no persistent shard balance in AppState. Keep these rewards honest
// and consistent with what the player actually receives.
export const DAILY_LOGIN_REWARDS = [
  { day: 1, type: 'coins', amount: 50, label: '50 Coins' },
  { day: 2, type: 'xp', amount: 100, label: '100 XP' },
  { day: 3, type: 'coins', amount: 100, label: '100 Coins' },
  { day: 4, type: 'coins', amount: 50, label: '50 Coins' },
  { day: 5, type: 'xp', amount: 200, label: '200 XP' },
  { day: 6, type: 'chest', amount: 1, label: 'Mystery Chest' },
  { day: 7, type: 'coins', amount: 250, label: '250 Coins + Streak Shield', shield: true },
  { day: 8, type: 'coins', amount: 100, label: '100 Coins' },
  { day: 9, type: 'xp', amount: 200, label: '200 XP' },
  { day: 10, type: 'coins', amount: 100, label: '100 Coins' },
  { day: 11, type: 'coins', amount: 150, label: '150 Coins' },
  { day: 12, type: 'xp', amount: 300, label: '300 XP' },
  { day: 13, type: 'chest', amount: 1, label: 'Mystery Chest' },
  { day: 14, type: 'coins', amount: 300, label: '300 Coins + Rare Aura Roll', aura: 'rare' },
  { day: 15, type: 'coins', amount: 150, label: '150 Coins' },
  { day: 16, type: 'xp', amount: 300, label: '300 XP' },
  { day: 17, type: 'coins', amount: 150, label: '150 Coins' },
  { day: 18, type: 'coins', amount: 200, label: '200 Coins' },
  { day: 19, type: 'chest', amount: 1, label: 'Mystery Chest' },
  { day: 20, type: 'xp', amount: 500, label: '500 XP' },
  { day: 21, type: 'coins', amount: 400, label: '400 Coins + Epic Aura Roll', aura: 'epic' },
  { day: 22, type: 'coins', amount: 200, label: '200 Coins' },
  { day: 23, type: 'xp', amount: 400, label: '400 XP' },
  { day: 24, type: 'chest', amount: 2, label: '2 Mystery Chests' },
  { day: 25, type: 'coins', amount: 500, label: '500 Coins' },
  { day: 26, type: 'xp', amount: 600, label: '600 XP' },
  { day: 27, type: 'coins', amount: 250, label: '250 Coins' },
  { day: 28, type: 'chest', amount: 2, label: '2 Mystery Chests' },
  { day: 29, type: 'xp', amount: 800, label: '800 XP' },
  { day: 30, type: 'aura', amount: 1, label: 'Legendary Aura Roll', aura: 'legendary' },
];

export const SPIN_REWARDS = [
  { id: 'coins_50', label: '50 Coins', type: 'coins', amount: 50, weight: 25, color: '#f59e0b' },
  { id: 'xp_100', label: '100 XP', type: 'xp', amount: 100, weight: 20, color: '#ff7a18' },
  { id: 'coins_100', label: '100 Coins', type: 'coins', amount: 100, weight: 18, color: '#fbbf24' },
  { id: 'double_xp', label: 'Double XP (1h)', type: 'double_xp', amount: 1, weight: 10, color: '#a855f7' },
  { id: 'shards_10', label: '10 Aura Shards', type: 'shards', amount: 10, weight: 12, color: '#06b6d4' },
  { id: 'chest', label: 'Mystery Chest', type: 'chest', amount: 1, weight: 8, color: '#10b981' },
  { id: 'weapon', label: 'Random Weapon', type: 'weapon', amount: 1, weight: 5, color: '#3b82f6' },
  { id: 'aura', label: 'Random Aura', type: 'aura', amount: 1, weight: 2, color: '#ec4899' },
];

export const AI_SUGGESTIONS = [
  "You're building real momentum. Don't stop now — the next rank is closer than it feels.",
  "Discipline is a muscle. Today's workout is tomorrow's strength.",
  "Missed yesterday? Good. The comeback is where champions are forged.",
  "Your streak is your shield. Protect it with today's actions.",
  "Small wins compound. Complete one task and watch the rest follow.",
  "The shadow grows stronger with every task. Keep feeding it.",
  "Rest is part of training. Sleep well tonight, hunter.",
  "Water, prayer, reading — the foundation is simple. Execute.",
  "You don't rise to the level of your goals. You fall to the level of your systems.",
  "The dungeon resets at midnight. Don't waste the opportunity.",
];
