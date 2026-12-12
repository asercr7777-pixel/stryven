export interface WorkoutPlanFreshness {
  cloudHasRecord: boolean;
  localHasContent: boolean;
  cloudUpdatedAt: number;
  localUpdatedAt: number;
}

/**
 * Cloud is authoritative when a plan exists and either this device has no
 * meaningful local plan or the cloud copy is demonstrably at least as new.
 * Untimestamped local plans are treated as legacy cache, not as newer data.
 */
export function shouldPreferCloudWorkoutPlan({
  cloudHasRecord,
  localHasContent,
  cloudUpdatedAt,
  localUpdatedAt,
}: WorkoutPlanFreshness): boolean {
  if (!cloudHasRecord) return false;
  if (!localHasContent) return true;
  return cloudUpdatedAt > 0 && (!localUpdatedAt || cloudUpdatedAt >= localUpdatedAt);
}
