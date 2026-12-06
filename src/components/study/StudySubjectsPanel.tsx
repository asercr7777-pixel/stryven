import { useState, type FormEvent } from 'react';
import { FolderPlus, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import {
  MAX_STUDY_SUBJECTS,
  STUDY_SUBJECT_COLORS,
  type StudySubject,
  type StudySubjectBreakdown,
} from '../../lib/study';
import type { StudySubjectDraft } from '../../hooks/useStudy';
import { ConfirmModal, Dialog } from '../ui/Dialog';
import { EmptyState } from '../ui/EmptyState';
import { ProgressBar } from '../ui/ProgressBar';
import { toast } from '../ui/Toast';

interface StudySubjectsPanelProps {
  subjects: StudySubject[];
  breakdown: StudySubjectBreakdown[];
  selectedSubjectId: string;
  onSelectSubject: (subject: StudySubject) => void;
  onAddSubject: (input: StudySubjectDraft) => Promise<{ ok: boolean; error?: string }>;
  onUpdateSubject: (id: string, input: StudySubjectDraft) => Promise<{ ok: boolean; error?: string }>;
  onDeleteSubject: (id: string) => Promise<void>;
}

export function StudySubjectsPanel({
  subjects,
  breakdown,
  selectedSubjectId,
  onSelectSubject,
  onAddSubject,
  onUpdateSubject,
  onDeleteSubject,
}: StudySubjectsPanelProps) {
  const [newTitle, setNewTitle] = useState('');
  const [newColor, setNewColor] = useState<string>(STUDY_SUBJECT_COLORS[0]);
  const [newTarget, setNewTarget] = useState('120');
  const [editing, setEditing] = useState<{
    id: string;
    title: string;
    color: string;
    weeklyTargetMinutes: string;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudySubject | null>(null);

  const statsMap = new Map(breakdown.map((b) => [b.subjectId ?? '', b]));
  const slotsFull = subjects.length >= MAX_STUDY_SUBJECTS;

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = await onAddSubject({
      title: newTitle,
      color: newColor,
      weeklyTargetMinutes: Number(newTarget),
    });
    if (!res.ok) {
      toast({ title: 'Could not add subject', message: res.error, type: 'error' });
      return;
    }
    setNewTitle('');
    toast({ title: 'Subject added', type: 'success' });
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const res = await onUpdateSubject(editing.id, {
      title: editing.title,
      color: editing.color,
      weeklyTargetMinutes: Number(editing.weeklyTargetMinutes),
    });
    if (!res.ok) {
      toast({ title: 'Update failed', message: res.error, type: 'error' });
      return;
    }
    setEditing(null);
    toast({ title: 'Subject updated', type: 'success' });
  }

  return (
    <section className="sv-panel overflow-hidden" aria-label="Study subjects">
      <div className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08]">
        <div>
          <p className="eyebrow-label text-accent-sec-400">Subject Library</p>
          <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Subjects &amp; Weekly Quotas</h2>
          <p className="text-xs text-ink-400 mt-0.5 tabular-nums">
            {subjects.length}/{MAX_STUDY_SUBJECTS} active subjects · Select a subject to bind it to your timer.
          </p>
        </div>
      </div>

      {subjects.length > 0 ? (
        <div className="divide-y divide-white/[0.08]">
          {subjects.map((subj) => {
            const metrics = statsMap.get(subj.id);
            const weeklyMins = metrics?.weeklyMinutes ?? 0;
            const totalMins = metrics?.totalMinutes ?? 0;
            const goalPct = metrics?.goalPercent ?? 0;
            const isSelected = subj.id === selectedSubjectId;

            return (
              <div
                key={subj.id}
                className={`p-4 sm:px-6 transition-colors ${
                  isSelected ? 'bg-accent-sec-500/[0.07]' : 'hover:bg-white/[0.02]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onSelectSubject(subj)}
                    className="flex items-center gap-3 text-left min-w-0 flex-1"
                  >
                    <span
                      className="h-9 w-2 shrink-0 rounded-[2px]"
                      style={{ backgroundColor: subj.color }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-sm text-ink-100 truncate">{subj.title}</p>
                        {isSelected && (
                          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-accent-sec-400 border border-accent-sec-400/35 bg-accent-sec-500/10 px-1.5 py-0.5 rounded-[3px]">
                            Selected
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-mono tabular-nums text-ink-400 mt-0.5">
                        {weeklyMins}m / {subj.weeklyTargetMinutes}m this week · {totalMins}m lifetime
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Edit ${subj.title}`}
                      onClick={() =>
                        setEditing({
                          id: subj.id,
                          title: subj.title,
                          color: subj.color,
                          weeklyTargetMinutes: String(subj.weeklyTargetMinutes),
                        })
                      }
                      className="flex h-10 w-10 items-center justify-center rounded-[4px] text-ink-400 hover:bg-white/[0.06] hover:text-ink-100 transition"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${subj.title}`}
                      onClick={() => setDeleteTarget(subj)}
                      className="flex h-10 w-10 items-center justify-center rounded-[4px] text-ink-400 hover:bg-danger-500/15 hover:text-danger-400 transition"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                {subj.weeklyTargetMinutes > 0 && (
                  <div className="mt-3 pl-5">
                    <ProgressBar value={goalPct} compact tone="accent" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-6">
          <EmptyState
            icon={<FolderPlus size={19} />}
            title="No subjects configured"
            description="Create a subject below to organize study sessions and weekly targets."
          />
        </div>
      )}

      <form
        onSubmit={handleAdd}
        className="p-4 sm:p-5 border-t border-white/[0.08] bg-ink-950/55 space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            className="input sm:col-span-6"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            maxLength={60}
            disabled={slotsFull}
            placeholder={slotsFull ? `Limit reached (${MAX_STUDY_SUBJECTS})` : 'New subject (e.g., Systems Architecture)…'}
            aria-label="New subject title"
            required
          />
          <div className="sm:col-span-3 flex items-center gap-2">
            <input
              type="number"
              min="0"
              max="2400"
              disabled={slotsFull}
              className="input tabular-nums"
              value={newTarget}
              onChange={(e) => setNewTarget(e.target.value)}
              aria-label="Weekly target minutes"
              title="Weekly target minutes"
            />
            <span className="text-xs font-mono text-ink-400 shrink-0">min/wk</span>
          </div>
          <button type="submit" disabled={slotsFull} className="btn-primary sm:col-span-3">
            <Plus size={16} />
            <span>Add Subject</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="eyebrow-label text-ink-400 mr-1">Color Tag:</span>
          {STUDY_SUBJECT_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => setNewColor(hex)}
              aria-label={`Select color ${hex}`}
              aria-pressed={newColor === hex}
              className={`h-6 w-6 rounded-[3px] border transition ${
                newColor === hex ? 'border-white scale-110' : 'border-white/20 opacity-70 hover:opacity-100'
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      </form>

      <Dialog
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Edit Study Subject"
        description="Update subject title, color swatch, or weekly target minutes."
        size="sm"
      >
        {editing && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div>
              <label htmlFor="edit-subj-title" className="eyebrow-label text-ink-300">
                Subject Title
              </label>
              <input
                id="edit-subj-title"
                className="input mt-1.5"
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                maxLength={60}
                required
              />
            </div>

            <div>
              <label htmlFor="edit-subj-target" className="eyebrow-label text-ink-300">
                Weekly Target (minutes)
              </label>
              <input
                id="edit-subj-target"
                type="number"
                min="0"
                max="2400"
                className="input mt-1.5 tabular-nums"
                value={editing.weeklyTargetMinutes}
                onChange={(e) => setEditing({ ...editing, weeklyTargetMinutes: e.target.value })}
              />
            </div>

            <div>
              <span className="eyebrow-label text-ink-300 block mb-2">Color Tag</span>
              <div className="flex flex-wrap gap-2">
                {STUDY_SUBJECT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setEditing({ ...editing, color: hex })}
                    aria-label={`Color ${hex}`}
                    className={`h-7 w-7 rounded-[3px] border transition ${
                      editing.color === hex ? 'border-white scale-110' : 'border-white/20 opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="btn-ghost">
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                <Save size={15} />
                <span>Save Subject</span>
              </button>
            </div>
          </form>
        )}
      </Dialog>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          void onDeleteSubject(deleteTarget.id);
          toast({ title: 'Subject deleted', message: `${deleteTarget.title} removed.`, type: 'info' });
          setDeleteTarget(null);
        }}
        title="Delete Subject"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.title}"? Past completed study sessions remain preserved in history.`
            : ''
        }
        confirmLabel="Delete Subject"
        danger
      />
    </section>
  );
}
