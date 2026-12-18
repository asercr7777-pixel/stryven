import { Check, Pencil, Trash2 } from 'lucide-react';
import { sanitizeMediaUrl } from '../../lib/progression';
import type { Exercise } from './types';

interface ExerciseRowProps {
  exercise: Exercise;
  running: boolean;
  sessionStarted: boolean;
  onToggle: (id: string) => void;
  onLogSet: (id: string, completedAllSets: boolean) => void;
  onUpdateActualReps: (id: string, value: string) => void;
  onEdit: (exercise: Exercise) => void;
  onDelete: (id: string) => void;
}

export function ExerciseRow({
  exercise,
  running,
  sessionStarted,
  onToggle,
  onLogSet,
  onUpdateActualReps,
  onEdit,
  onDelete,
}: ExerciseRowProps) {
  const safeImg = sanitizeMediaUrl(exercise.image, 'image');
  const completedSets = exercise.completedSets ?? 0;

  return (
    <div
      className={`flex flex-wrap items-center gap-3 px-4 sm:px-5 py-3 transition-colors ${
        exercise.done ? 'bg-accent-sec-500/[0.07]' : 'hover:bg-white/[0.025]'
      }`}
    >
      <button
        type="button"
        onClick={() => onToggle(exercise.id)}
        className={`h-11 w-11 shrink-0 rounded-lg border flex items-center justify-center transition ${
          exercise.done ? 'bg-accent-sec-500 border-accent-sec-400 text-white' : 'border-white/20 text-ink-300 hover:border-accent-400'
        }`}
        aria-label={exercise.done ? `Mark ${exercise.name} incomplete` : `Mark ${exercise.name} complete`}
      >
        {exercise.done && <Check size={17} />}
      </button>

      <div className="flex-1 min-w-[150px] flex items-center gap-3">
        {safeImg && (
          <img
            src={safeImg}
            alt=""
            className="w-12 h-12 rounded-[4px] object-cover border border-white/[0.1] shrink-0"
          />
        )}
        <div className="min-w-0 flex-1">
          <p className={`font-semibold text-sm truncate ${exercise.done ? 'line-through text-ink-400' : 'text-ink-100'}`}>
            {exercise.name}
          </p>
          <p className="text-xs font-mono tabular-nums text-ink-400 flex items-center gap-2 mt-0.5">
            <span>
              {exercise.sets} sets × {exercise.reps} · {completedSets}/{exercise.sets}
            </span>
            {exercise.sets > 0 && exercise.sets <= 8 && (
              <span className="hidden sm:inline-flex items-center gap-1" aria-hidden="true">
                {Array.from({ length: exercise.sets }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-1.5 w-2.5 rounded-[1px] ${
                      idx < completedSets ? 'bg-accent-sec-400' : 'bg-white/[0.12]'
                    }`}
                  />
                ))}
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 ms-auto">
        <input
          type="number"
          min="0"
          max="9999"
          inputMode="numeric"
          aria-label={`Actual reps for ${exercise.name}`}
          className="input !w-[88px] !px-2.5 text-xs tabular-nums"
          placeholder="Reps"
          value={exercise.actualReps ?? ''}
          onChange={(e) => onUpdateActualReps(exercise.id, e.target.value)}
          disabled={!sessionStarted}
        />
        <button
          type="button"
          className="btn-ghost !px-3 text-xs"
          onClick={() => onLogSet(exercise.id, completedSets + 1 >= exercise.sets)}
          disabled={!sessionStarted || completedSets >= exercise.sets}
          title="Log one completed set"
        >
          + Set
        </button>
        <button
          type="button"
          className="flex h-11 w-11 items-center justify-center rounded-[4px] text-ink-400 hover:bg-white/[0.06] hover:text-ink-100 transition"
          aria-label={`Edit ${exercise.name}`}
          onClick={() => onEdit(exercise)}
          disabled={running}
        >
          <Pencil size={15} />
        </button>
        <button
          type="button"
          className="flex h-11 w-11 items-center justify-center rounded-[4px] text-ink-400 hover:bg-danger-500/15 hover:text-danger-400 transition"
          aria-label={`Delete ${exercise.name}`}
          onClick={() => onDelete(exercise.id)}
          disabled={running}
        >
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  );
}
