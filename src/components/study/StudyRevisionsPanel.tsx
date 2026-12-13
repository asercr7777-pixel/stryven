import { useState, type FormEvent } from 'react';
import { Pencil, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import {
  addDaysToDateKey,
  classifyStudyRevisionDueState,
  computeNextRevisionDate,
  MAX_STUDY_REVISIONS,
  type StudyRevision,
  type StudySubject,
} from '../../lib/study';
import type { StudyRevisionDraft } from '../../hooks/useStudy';
import { todayStr } from '../../store/defaults';
import { Dialog } from '../ui/Dialog';
import { EmptyState } from '../ui/EmptyState';
import { toast } from '../ui/Toast';

interface StudyRevisionsPanelProps {
  subjects: StudySubject[];
  revisions: StudyRevision[];
  onAddRevision: (draft: StudyRevisionDraft) => Promise<{ ok: boolean; error?: string }>;
  onUpdateRevision: (
    revisionId: string,
    patch: Partial<StudyRevisionDraft>,
  ) => Promise<{ ok: boolean; error?: string }>;
  onMarkReviewed: (revisionId: string, customNextDate?: string | null) => Promise<void>;
  onDeleteRevision: (revisionId: string) => Promise<void>;
}

export function StudyRevisionsPanel({
  subjects,
  revisions,
  onAddRevision,
  onUpdateRevision,
  onMarkReviewed,
  onDeleteRevision,
}: StudyRevisionsPanelProps) {
  const today = todayStr();
  const [bucketFilter, setBucketFilter] = useState<'due' | 'upcoming' | 'all'>('due');
  const [topic, setTopic] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [nextReviewDate, setNextReviewDate] = useState(addDaysToDateKey(today, 1));
  const [notes, setNotes] = useState('');
  const [editing, setEditing] = useState<{
    id: string;
    topic: string;
    subjectId: string;
    nextReviewDate: string;
    notes: string;
  } | null>(null);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const activeSubjects = subjects.filter((s) => !s.archived);

  const dueItems = revisions.filter((r) => classifyStudyRevisionDueState(r, today) !== 'upcoming');
  const upcomingItems = revisions.filter((r) => classifyStudyRevisionDueState(r, today) === 'upcoming');
  const visible = bucketFilter === 'due' ? dueItems : bucketFilter === 'upcoming' ? upcomingItems : revisions;

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const res = await onAddRevision({
      topic,
      subjectId: subjectId || null,
      nextReviewDate,
      notes,
    });
    if (!res.ok) {
      toast({ title: 'Could not add revision', message: res.error, type: 'error' });
      return;
    }
    setTopic('');
    setNotes('');
    toast({ title: 'Revision topic scheduled', type: 'success' });
  }

  async function handleSaveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const res = await onUpdateRevision(editing.id, {
      topic: editing.topic,
      subjectId: editing.subjectId || null,
      nextReviewDate: editing.nextReviewDate,
      notes: editing.notes,
    });
    if (!res.ok) {
      toast({ title: 'Update failed', message: res.error, type: 'error' });
      return;
    }
    setEditing(null);
    toast({ title: 'Revision topic updated', type: 'success' });
  }

  return (
    <section className="sv-panel overflow-hidden" aria-label="Revision queue">
      <div className="p-5 sm:p-6 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow-label text-accent-sec-400">Spaced Recall</p>
          <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Revision Queue</h2>
          <p className="text-xs text-ink-400 mt-0.5 tabular-nums">
            {dueItems.length} due or overdue · {revisions.length}/{MAX_STUDY_REVISIONS} topics tracked
          </p>
        </div>

        <div className="flex items-center border border-white/[0.1] rounded-lg overflow-hidden text-xs">
          <button
            type="button"
            onClick={() => setBucketFilter('due')}
            className={`px-3 py-1.5 font-semibold min-h-[40px] ${
              bucketFilter === 'due' ? 'bg-white/[0.08] text-ink-100' : 'text-ink-400 hover:text-ink-200'
            }`}
          >
            Due &amp; Overdue ({dueItems.length})
          </button>
          <button
            type="button"
            onClick={() => setBucketFilter('upcoming')}
            className={`px-3 py-1.5 font-semibold min-h-[40px] ${
              bucketFilter === 'upcoming' ? 'bg-white/[0.08] text-ink-100' : 'text-ink-400 hover:text-ink-200'
            }`}
          >
            Upcoming ({upcomingItems.length})
          </button>
          <button
            type="button"
            onClick={() => setBucketFilter('all')}
            className={`px-3 py-1.5 font-semibold min-h-[40px] ${
              bucketFilter === 'all' ? 'bg-white/[0.08] text-ink-100' : 'text-ink-400 hover:text-ink-200'
            }`}
          >
            All ({revisions.length})
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<RotateCcw size={19} />}
            title={bucketFilter === 'due' ? 'No revisions due right now' : 'No revision topics saved'}
            description="Add a topic below with your target review date. Marking an item reviewed advances it along a 1d -> 3d -> 7d -> 14d -> 30d schedule."
          />
        </div>
      ) : (
        <div className="divide-y divide-white/[0.08]">
          {visible.map((rev) => {
            const subj = rev.subjectId ? subjectMap.get(rev.subjectId) : null;
            const bucket = classifyStudyRevisionDueState(rev, today);
            const smartNext = computeNextRevisionDate(today, rev.reviewCount + 1);

            return (
              <div key={rev.id} className="p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-ink-100">{rev.topic}</p>
                    {subj && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-ink-300">
                        <span
                          className="h-2 w-2 rounded-[1px]"
                          style={{ backgroundColor: subj.color }}
                          aria-hidden="true"
                        />
                        {subj.title}
                      </span>
                    )}
                  </div>
                  {rev.notes && <p className="text-xs text-ink-400 mt-0.5 line-clamp-2">{rev.notes}</p>}
                  <p className="mt-1 text-[11px] font-mono tabular-nums text-ink-400 flex flex-wrap items-center gap-2">
                    <span
                      className={
                        bucket === 'overdue'
                          ? 'text-danger-400 font-semibold'
                          : bucket === 'due_today'
                            ? 'text-accent-sec-400 font-semibold'
                            : ''
                      }
                    >
                      {bucket === 'overdue'
                        ? `Overdue (${rev.nextReviewDate})`
                        : bucket === 'due_today'
                          ? 'Due today'
                          : `Scheduled ${rev.nextReviewDate}`}
                    </span>
                    <span>·</span>
                    <span>{rev.reviewCount} reviews logged</span>
                    {rev.lastReviewedAt && (
                      <>
                        <span>·</span>
                        <span>Last {new Date(rev.lastReviewedAt).toLocaleDateString()}</span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      void onMarkReviewed(rev.id);
                      toast({
                        title: 'Revision recorded',
                        message: `Next review scheduled for ${smartNext}.`,
                        type: 'success',
                      });
                    }}
                    className="btn-primary !min-h-[40px] !px-3.5 text-xs"
                  >
                    <RotateCcw size={13} />
                    <span>Mark Reviewed</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Edit ${rev.topic}`}
                    onClick={() =>
                      setEditing({
                        id: rev.id,
                        topic: rev.topic,
                        subjectId: rev.subjectId ?? '',
                        nextReviewDate: rev.nextReviewDate,
                        notes: rev.notes,
                      })
                    }
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-400 hover:bg-white/[0.06] hover:text-ink-100 transition"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${rev.topic}`}
                    onClick={() => void onDeleteRevision(rev.id)}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-400 hover:bg-danger-500/15 hover:text-danger-400 transition"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <form onSubmit={handleCreate} className="p-4 sm:p-6 border-t border-white/[0.08] bg-ink-950/60 space-y-3">
        <p className="eyebrow-label text-ink-300">Schedule Revision Topic</p>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            className="input sm:col-span-6"
            placeholder="Topic to recall (e.g., Eigenvalues & Diagonalization)…"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            maxLength={120}
            required
          />
          <select
            className="input sm:col-span-3"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            aria-label="Revision subject"
          >
            <option value="">General Study</option>
            {activeSubjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.title}
              </option>
            ))}
          </select>
          <input
            type="date"
            className="input sm:col-span-3 text-xs"
            value={nextReviewDate}
            onChange={(e) => setNextReviewDate(e.target.value)}
            aria-label="Next review date"
            required
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            className="input flex-1 text-xs"
            placeholder="Optional recall cues or formulas to check…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={1000}
          />
          <button type="submit" className="btn-primary">
            <Plus size={15} />
            <span>Add Revision</span>
          </button>
        </div>
      </form>

      <Dialog open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Revision Topic" size="md">
        {editing && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div>
              <label htmlFor="edit-rev-topic" className="eyebrow-label text-ink-300">
                Topic
              </label>
              <input
                id="edit-rev-topic"
                className="input mt-1.5"
                value={editing.topic}
                onChange={(e) => setEditing({ ...editing, topic: e.target.value })}
                maxLength={120}
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-rev-subj" className="eyebrow-label text-ink-300">
                  Subject
                </label>
                <select
                  id="edit-rev-subj"
                  className="input mt-1.5"
                  value={editing.subjectId}
                  onChange={(e) => setEditing({ ...editing, subjectId: e.target.value })}
                >
                  <option value="">General Study</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="edit-rev-date" className="eyebrow-label text-ink-300">
                  Next Review Date
                </label>
                <input
                  id="edit-rev-date"
                  type="date"
                  className="input mt-1.5 text-xs"
                  value={editing.nextReviewDate}
                  onChange={(e) => setEditing({ ...editing, nextReviewDate: e.target.value })}
                  required
                />
              </div>
            </div>
            <div>
              <label htmlFor="edit-rev-notes" className="eyebrow-label text-ink-300">
                Notes / Recall Prompts
              </label>
              <textarea
                id="edit-rev-notes"
                rows={3}
                className="input !h-auto py-2 mt-1.5 text-xs"
                value={editing.notes}
                onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="btn-ghost">
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                <Save size={15} />
                <span>Save Revision</span>
              </button>
            </div>
          </form>
        )}
      </Dialog>
    </section>
  );
}
