export type Section = 'stretching' | 'main' | 'plyometric';

export interface Exercise {
  id: string;
  name: string;
  sets: number;
  reps: string;
  section: Section;
  done: boolean;
  image?: string;
  completedSets?: number;
  actualReps?: string;
}

export interface Day {
  id: string;
  name: string;
  exercises: Exercise[];
}

export interface ExerciseResult {
  id: string;
  name: string;
  sets: number;
  reps: string;
  completedSets: number;
  actualReps: string;
  done: boolean;
}

export interface WorkoutHistoryEntry {
  id: string;
  dayId: string;
  dayName: string;
  startedAt: number;
  completedAt: number;
  durationSeconds: number;
  completedExercises?: number;
  totalExercises?: number;
  exerciseResults?: ExerciseResult[];
}

export interface ExerciseDraft {
  id?: string;
  name: string;
  sets: string;
  reps: string;
  section: Section;
  image?: string;
}

export const SECTION_LABELS: Record<Section, string> = {
  stretching: 'Stretching',
  main: 'Main Training',
  plyometric: 'Plyometric',
};
