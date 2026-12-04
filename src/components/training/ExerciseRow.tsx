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
      className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 transition ${
        exercise.done ? 'border-emerald-500/35 bg-emerald-500/10' : 'border-white/[0.1] bg-ink-950/60'
      }`}
    >
      <button
        type="button"
        onClick={() => onToggle(exercise.id)}
        className={`h-11 w-11 shrink-0 rounded-xl border flex items-center justify-center transition ${
          exercise.done ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-white/20 text-ink-300 hover:border-accent-400'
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
            className="w-12 h-12 rounded-lg object-cover border border-white/[0.1] shrink-0"
          />
        )}
        <div className="min-w-0 flex-1">
          <p className={`font-semibold text-sm truncate ${exercise.done ? 'line-through text-ink-400' : 'text-ink-100'}`}>
            {exercise.name}
          </p>
          <p className="text-xs font-mono tabular-nums text-ink-400">
            {exercise.sets} sets × {exercise.reps} · {completedSets}/{exercise.sets} sets logged
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 ml-auto">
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
          className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-400 hover:bg-white/[0.05] hover:text-ink-100 transition"
          aria-label={`Edit ${exercise.name}`}
          onClick={() => onEdit(exercise)}
          disabled={running}
        >
          <Pencil size={15} />
        </button>
        <button
          type="button"
          className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-400 hover:bg-danger-500/15 hover:text-danger-400 transition"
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
