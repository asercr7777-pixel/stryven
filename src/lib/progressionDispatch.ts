import { isNetworkSyncError } from './sync';

export type ProgressionDispatchStatus = 'confirmed' | 'local' | 'queued' | 'rejected' | 'failed';

export interface ProgressionDispatchResult {
  status: ProgressionDispatchStatus;
  queued: boolean;
  reason?: string;
}

export interface ProgressionToastFeedback {
  showConfetti: boolean;
  confettiCount: number;
  title: string;
  message: string;
  type: 'reward' | 'success' | 'info' | 'error';
  icon?: string;
}

export function isTransientProgressionError(error: unknown): boolean {
  if (isNetworkSyncError(error)) return true;
  if (!error || typeof error !== 'object') return false;
  const value = error as { code?: unknown; message?: unknown; status?: unknown };
  const code = typeof value.code === 'string' ? value.code.toUpperCase() : '';
  const message = typeof value.message === 'string' ? value.message.toLowerCase() : '';
  const status = typeof value.status === 'number' ? value.status : 0;
  return (
    status >= 500 ||
    code.startsWith('08') ||
    ['PGRST000', 'PGRST001', 'PGRST002', 'PGRST003', '57014'].includes(code) ||
    /network|fetch failed|failed to fetch|timeout|timed out|connection reset|temporarily unavailable|offline/.test(
      message,
    )
  );
}

export function getCoreTaskDispatchFeedback(
  outcome: ProgressionDispatchResult,
  params: { label: string; awardedXp: number; clearedDailyBoard: boolean },
): ProgressionToastFeedback | null {
  if (outcome.status === 'confirmed') {
    return {
      showConfetti: true,
      confettiCount: params.clearedDailyBoard ? 68 : 26,
      title: params.clearedDailyBoard ? 'Daily quest board cleared!' : 'Quest completed',
      message:
        (params.clearedDailyBoard
          ? 'Every active Main Quest is complete. '
          : `${params.label} confirmed. `) +
        `+${params.awardedXp} XP secured.`,
      type: 'reward',
      icon: params.clearedDailyBoard ? '🏆' : '⚡',
    };
  }
  if (outcome.status === 'local') {
    return {
      showConfetti: true,
      confettiCount: params.clearedDailyBoard ? 68 : 26,
      title: params.clearedDailyBoard ? 'Daily quest board cleared!' : 'Quest completed',
      message:
        (params.clearedDailyBoard
          ? 'Every active Main Quest is complete. '
          : `${params.label} recorded locally. `) +
        `+${params.awardedXp} XP.`,
      type: 'reward',
      icon: params.clearedDailyBoard ? '🏆' : '⚡',
    };
  }
  if (outcome.status === 'queued') {
    return {
      showConfetti: false,
      confettiCount: 0,
      title: 'Saved locally',
      message: `${params.label} saved locally — waiting for cloud synchronization.`,
      type: 'info',
    };
  }
  return null;
}

export function getStudySessionDispatchFeedback(
  outcome: ProgressionDispatchResult,
  params: { durationLabel: string; xpAwarded: number },
): ProgressionToastFeedback | null {
  if (outcome.status === 'confirmed') {
    return {
      showConfetti: true,
      confettiCount: params.xpAwarded > 0 ? 38 : 20,
      title: 'Study session logged',
      message:
        `Saved ${params.durationLabel}` +
        (params.xpAwarded > 0 ? ` · +${params.xpAwarded} XP awarded.` : ' · Time confirmed.'),
      type: params.xpAwarded > 0 ? 'reward' : 'success',
    };
  }
  if (outcome.status === 'local') {
    return {
      showConfetti: true,
      confettiCount: params.xpAwarded > 0 ? 38 : 20,
      title: 'Study session logged',
      message:
        `Saved ${params.durationLabel}` +
        (params.xpAwarded > 0 ? ` · +${params.xpAwarded} XP recorded locally.` : ' · Time recorded locally.'),
      type: params.xpAwarded > 0 ? 'reward' : 'success',
    };
  }
  if (outcome.status === 'queued') {
    return {
      showConfetti: false,
      confettiCount: 0,
      title: 'Study session saved locally',
      message: `Saved ${params.durationLabel} locally — waiting for cloud synchronization.`,
      type: 'info',
    };
  }
  return null;
}

export function getWorkoutSessionDispatchFeedback(
  outcome: ProgressionDispatchResult,
  params: { dayName: string; durationLabel: string },
): ProgressionToastFeedback | null {
  if (outcome.status === 'confirmed') {
    return {
      showConfetti: false,
      confettiCount: 0,
      title: 'Training session logged',
      message: `${params.dayName} (${params.durationLabel}) confirmed.`,
      type: 'success',
    };
  }
  if (outcome.status === 'local') {
    return {
      showConfetti: false,
      confettiCount: 0,
      title: 'Training session logged',
      message: `${params.dayName} (${params.durationLabel}) recorded locally.`,
      type: 'success',
    };
  }
  if (outcome.status === 'queued') {
    return {
      showConfetti: false,
      confettiCount: 0,
      title: 'Training session saved locally',
      message: `${params.dayName} (${params.durationLabel}) saved locally — waiting for cloud synchronization.`,
      type: 'info',
    };
  }
  return null;
}
