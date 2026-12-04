import { X } from 'lucide-react';
import { sanitizeMediaUrl } from '../../lib/progression';
import { Dialog } from '../ui/Dialog';
import type { ExerciseDraft, Section } from './types';

interface ExerciseModalProps {
  draft: ExerciseDraft | null;
  onClose: () => void;
  onChange: (next: ExerciseDraft) => void;
  onSave: () => void;
  onUploadImage: (file?: File) => void;
}

export function ExerciseModal({
  draft,
  onClose,
  onChange,
  onSave,
  onUploadImage,
}: ExerciseModalProps) {
  const safeImage = draft?.image ? sanitizeMediaUrl(draft.image, 'image') : null;

  return (
    <Dialog
      open={Boolean(draft)}
      onClose={onClose}
      title={draft?.id ? 'Edit Exercise' : 'Add Exercise'}
      size="md"
    >
      {draft && (
        <div className="space-y-4">
          <div>
            <label htmlFor="exercise-name-input" className="eyebrow-label text-ink-300">
              Exercise name
            </label>
            <input
              id="exercise-name-input"
              className="input mt-1.5"
              placeholder="e.g. Barbell Back Squat"
              value={draft.name}
              onChange={(e) => onChange({ ...draft, name: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="exercise-sets-input" className="eyebrow-label text-ink-300">
                Sets
              </label>
              <input
                id="exercise-sets-input"
                className="input mt-1.5 tabular-nums"
                type="number"
                min="1"
                max="50"
                value={draft.sets}
                onChange={(e) =>
                  onChange({ ...draft, sets: e.target.value.replace(/[^0-9]/g, '').slice(0, 2) })
                }
              />
            </div>
            <div>
              <label htmlFor="exercise-reps-input" className="eyebrow-label text-ink-300">
                Reps / Time
              </label>
              <input
                id="exercise-reps-input"
                className="input mt-1.5"
                placeholder="8-12"
                value={draft.reps}
                onChange={(e) => onChange({ ...draft, reps: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label htmlFor="exercise-section-select" className="eyebrow-label text-ink-300">
              Training section
            </label>
            <select
              id="exercise-section-select"
              className="input mt-1.5"
              value={draft.section}
              onChange={(e) => onChange({ ...draft, section: e.target.value as Section })}
            >
              <option value="stretching">Stretching</option>
              <option value="main">Main Training</option>
              <option value="plyometric">Plyometric</option>
            </select>
          </div>

          <div className="space-y-2">
            <label htmlFor="exercise-image-input" className="eyebrow-label text-ink-300 block">
              Exercise reference image
            </label>
            <input
              id="exercise-image-input"
              className="input"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={(e) => {
                onUploadImage(e.target.files?.[0]);
                e.currentTarget.value = '';
              }}
            />
            {safeImage && (
              <div className="relative overflow-hidden rounded-xl border border-white/[0.1] bg-ink-950/60">
                <img src={safeImage} alt="Exercise preview" className="w-full max-h-48 object-contain" />
                <button
                  type="button"
                  className="btn-ghost absolute right-2 top-2 !min-h-[38px] p-2"
                  onClick={() => onChange({ ...draft, image: undefined })}
                  aria-label="Remove exercise image"
                >
                  <X size={16} />
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            className="btn-primary w-full"
            onClick={onSave}
            disabled={!draft.name.trim() || !draft.reps.trim()}
          >
            Save Exercise
          </button>
        </div>
      )}
    </Dialog>
  );
}
