import { useEffect, useState, type FormEvent } from 'react';
import {
  Archive,
  ArchiveRestore,
  ChevronRight,
  FolderPlus,
  Pencil,
  Play,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  MAX_STUDY_SUBJECTS,
  STUDY_SUBJECT_COLORS,
  type StudyPriority,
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
  onInspectSubject: (subject: StudySubject) => void;
  onStartSubjectFocus: (subject: StudySubject) => void;
  onSeedStarterSubjects: () => Promise<void>;
  onAddSubject: (input: StudySubjectDraft) => Promise<{ ok: boolean; error?: string }>;
  onUpdateSubject: (
    id: string,
    input: Partial<StudySubjectDraft> & { archived?: boolean },
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteSubject: (id: string) => Promise<void>;
  externalEditSubject?: StudySubject | null;
  onClearExternalEdit?: () => void;
}

export function StudySubjectsPanel({
  subjects,
  breakdown,
  selectedSubjectId,
  onInspectSubject,
  onStartSubjectFocus,
  onSeedStarterSubjects,
  onAddSubject,
  onUpdateSubject,
  onDeleteSubject,
  externalEditSubject,
  onClearExternalEdit,
}: StudySubjectsPanelProps) {
  const [filterView, setFilterView] = useState<'active' | 'archived'>('active');
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newPriority, setNewPriority] = useState<StudyPriority>('medium');
  const [newColor, setNewColor] = useState<string>(STUDY_SUBJECT_COLORS[0]);
  const [newTarget, setNewTarget] = useState('120');
  const [newTargetDate, setNewTargetDate] = useState('');

  const [editing, setEditing] = useState<{
    id: string;
    title: string;
    description: string;
    priority: StudyPriority;
    color: string;
    weeklyTargetMinutes: string;
    targetDate: string;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudySubject | null>(null);

  useEffect(() => {
    if (!externalEditSubject) return;
    setEditing({
      id: externalEditSubject.id,
      title: externalEditSubject.title,
      description: externalEditSubject.description ?? '',
      priority: externalEditSubject.priority ?? 'medium',
      color: externalEditSubject.color,
      weeklyTargetMinutes: String(externalEditSubject.weeklyTargetMinutes),
      targetDate: externalEditSubject.targetDate ?? '',
    });
    onClearExternalEdit?.();
  }, [externalEditSubject, onClearExternalEdit]);

  const statsMap = new Map(breakdown.map((b) => [b.subjectId ?? '', b]));
  const slotsFull = subjects.length >= MAX_STUDY_SUBJECTS;
  const activeCount = subjects.filter((s) => !s.archived).length;
  const archivedCount = subjects.filter((s) => s.archived).length;
  const visibleSubjects = subjects.filter((s) => (filterView === 'archived' ? s.archived : !s.archived));

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const res = await onAddSubject({
      title: newTitle,
      description: newDescription,
      priority: newPriority,
      color: newColor,
      weeklyTargetMinutes: Number(newTarget),
      targetDate: newTargetDate || null,
    });
    if (!res.ok) {
      toast({ title: 'Could not add subject', message: res.error, type: 'error' });
      return;
    }
    setNewTitle('');
    setNewDescription('');
    setNewTargetDate('');
    toast({ title: 'Subject added', type: 'success' });
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const res = await onUpdateSubject(editing.id, {
      title: editing.title,
      description: editing.description,
      priority: editing.priority,
      color: editing.color,
      weeklyTargetMinutes: Number(editing.weeklyTargetMinutes),
      targetDate: editing.targetDate || null,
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
          <p className="eyebrow-label text-accent-sec-400">Subject Architecture</p>
          <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Subjects &amp; Weekly Quotas</h2>
          <p className="text-xs text-ink-400 mt-0.5 tabular-nums">
            {subjects.length}/{MAX_STUDY_SUBJECTS} total · Open any subject to view tasks, revisions, and logged sessions.
          </p>
        </div>

        <div className="flex items-center border border-white/[0.1] rounded-lg overflow-hidden text-xs">
          <button
            type="button"
            onClick={() => setFilterView('active')}
            className={`px-3 py-1.5 font-semibold min-h-[40px] ${
              filterView === 'active' ? 'bg-white/[0.08] text-ink-100' : 'text-ink-400 hover:text-ink-200'
            }`}
          >
            Active ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterView('archived')}
            className={`px-3 py-1.5 font-semibold min-h-[40px] ${
              filterView === 'archived' ? 'bg-white/[0.08] text-ink-100' : 'text-ink-400 hover:text-ink-200'
            }`}
          >
            Archived ({archivedCount})
          </button>
        </div>
      </div>

      {visibleSubjects.length > 0 ? (
        <div className="divide-y divide-white/[0.08]">
          {visibleSubjects.map((subj) => {
            const metrics = statsMap.get(subj.id);
            const weeklyMins = metrics?.weeklyMinutes ?? 0;
            const totalMins = metrics?.totalMinutes ?? 0;
            const goalPct = metrics?.goalPercent ?? 0;
            const isSelected = subj.id === selectedSubjectId;

            return (
              <div
                key={subj.id}
                className={`p-4 sm:px-6 transition-colors ${
                  isSelected ? 'bg-accent-sec-500/[0.06]' : 'hover:bg-white/[0.02]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onInspectSubject(subj)}
                    className="flex items-start gap-3 text-start min-w-0 flex-1 group"
                  >
                    <span
                      className="h-10 w-2 shrink-0 rounded-[2px] mt-0.5"
                      style={{ backgroundColor: subj.color }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-sm text-ink-100 truncate group-hover:text-accent-sec-400 transition-colors">
                          {subj.title}
                        </p>
                        <span className="font-mono text-xs uppercase tracking-[0.08em] text-ink-400">
                          {subj.priority}
                        </span>
                        {subj.targetDate && (
                          <span className="font-mono text-xs text-ink-400 tabular-nums">
                            · Target {subj.targetDate}
                          </span>
                        )}
                      </div>
                      {subj.description && (
                        <p className="text-xs text-ink-400 truncate mt-0.5">{subj.description}</p>
                      )}
                      <p className="text-xs font-mono tabular-nums text-ink-300 mt-1">
                        {weeklyMins}m / {subj.weeklyTargetMinutes}m this week · {totalMins}m lifetime
                      </p>
                    </div>
                    <ChevronRight size={16} className="text-ink-400 group-hover:text-ink-200 mt-2 shrink-0 rtl:rotate-180" />
                  </button>

                  <div className="flex items-center gap-1">
                    {!subj.archived && (
                      <button
                        type="button"
                        onClick={() => onStartSubjectFocus(subj)}
                        aria-label={`Start focus on ${subj.title}`}
                        className="btn-ghost !min-h-[40px] !px-3 text-xs"
                      >
                        <Play size={13} />
                        <span>Focus</span>
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Edit ${subj.title}`}
                      onClick={() =>
                        setEditing({
                          id: subj.id,
                          title: subj.title,
                          description: subj.description ?? '',
                          priority: subj.priority ?? 'medium',
                          color: subj.color,
                          weeklyTargetMinutes: String(subj.weeklyTargetMinutes),
                          targetDate: subj.targetDate ?? '',
                        })
                      }
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-400 hover:bg-white/[0.06] hover:text-ink-100 transition"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      aria-label={subj.archived ? `Restore ${subj.title}` : `Archive ${subj.title}`}
                      onClick={() => void onUpdateSubject(subj.id, { archived: !subj.archived })}
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-400 hover:bg-white/[0.06] hover:text-ink-100 transition"
                    >
                      {subj.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${subj.title}`}
                      onClick={() => setDeleteTarget(subj)}
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-400 hover:bg-danger-500/15 hover:text-danger-400 transition"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                {subj.weeklyTargetMinutes > 0 && !subj.archived && (
                  <div className="mt-3 ps-5">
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
            title={filterView === 'archived' ? 'No archived subjects' : 'No subjects configured'}
            description={
              filterView === 'archived'
                ? 'Archived subjects appear here while keeping all historical sessions intact.'
                : 'Create your first subject below or load a starter template to organize tasks, revisions, and focus blocks.'
            }
            action={
              filterView === 'active' && subjects.length === 0 ? (
                <button
                  type="button"
                  onClick={() => void onSeedStarterSubjects()}
                  className="btn-ghost text-xs"
                >
                  <Sparkles size={14} />
                  <span>Load Starter Subjects</span>
                </button>
              ) : undefined
            }
          />
        </div>
      )}

      {/* Add Subject Form */}
      <form
        onSubmit={handleAdd}
        className="p-4 sm:p-6 border-t border-white/[0.08] bg-ink-950/60 space-y-3"
      >
        <p className="eyebrow-label text-ink-300">New Study Subject</p>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            className="input sm:col-span-5"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            maxLength={60}
            disabled={slotsFull}
            placeholder={slotsFull ? `Limit reached (${MAX_STUDY_SUBJECTS})` : 'Subject name (e.g., Linear Algebra)…'}
            aria-label="New subject title"
            required
          />
          <select
            className="input sm:col-span-3"
            value={newPriority}
            onChange={(e) => setNewPriority(e.target.value as StudyPriority)}
            disabled={slotsFull}
            aria-label="Subject priority"
          >
            <option value="high">High priority</option>
            <option value="medium">Medium priority</option>
            <option value="low">Low priority</option>
          </select>
          <div className="sm:col-span-2 flex items-center gap-1.5">
            <input
              type="number"
              min="0"
              max="2400"
              disabled={slotsFull}
              className="input tabular-nums"
              value={newTarget}
              onChange={(e) => setNewTarget(e.target.value)}
              aria-label="Weekly target minutes"
            />
            <span className="text-xs font-mono text-ink-400 shrink-0">m/wk</span>
          </div>
          <input
            type="date"
            className="input sm:col-span-2 text-xs"
            value={newTargetDate}
            onChange={(e) => setNewTargetDate(e.target.value)}
            disabled={slotsFull}
            aria-label="Optional target date"
          />
        </div>

        <input
          className="input text-xs"
          value={newDescription}
          onChange={(e) => setNewDescription(e.target.value)}
          maxLength={400}
          disabled={slotsFull}
          placeholder="Optional description or syllabus scope…"
          aria-label="Subject description"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="eyebrow-label text-ink-400 me-1">Color:</span>
            {STUDY_SUBJECT_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setNewColor(hex)}
                aria-label={`Select color ${hex}`}
                aria-pressed={newColor === hex}
                className={`h-10 w-10 rounded-md border transition ${
                  newColor === hex ? 'border-white scale-105' : 'border-white/20 opacity-75 hover:opacity-100'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
          <button type="submit" disabled={slotsFull} className="btn-primary">
            <Plus size={16} />
            <span>Add Subject</span>
          </button>
        </div>
      </form>

      <Dialog
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Edit Study Subject"
        description="Update title, syllabus description, priority, target date, or weekly minutes."
        size="md"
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
              <label htmlFor="edit-subj-desc" className="eyebrow-label text-ink-300">
                Description
              </label>
              <textarea
                id="edit-subj-desc"
                rows={2}
                maxLength={400}
                className="input !h-auto py-2 mt-1.5 text-xs"
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="edit-subj-prio" className="eyebrow-label text-ink-300">
                  Priority
                </label>
                <select
                  id="edit-subj-prio"
                  className="input mt-1.5"
                  value={editing.priority}
                  onChange={(e) => setEditing({ ...editing, priority: e.target.value as StudyPriority })}
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-subj-target" className="eyebrow-label text-ink-300">
                  Weekly Target (min)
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
                <label htmlFor="edit-subj-date" className="eyebrow-label text-ink-300">
                  Target Date
                </label>
                <input
                  id="edit-subj-date"
                  type="date"
                  className="input mt-1.5 text-xs"
                  value={editing.targetDate}
                  onChange={(e) => setEditing({ ...editing, targetDate: e.target.value })}
                />
              </div>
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
                    className={`h-10 w-10 rounded-md border transition ${
                      editing.color === hex ? 'border-white scale-105' : 'border-white/20 opacity-75 hover:opacity-100'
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
