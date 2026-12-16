import { useState, type FormEvent } from 'react';
import {
  Archive,
  ArchiveRestore,
  Calendar,
  Check,
  Clock,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  classifyStudyRevisionDueState,
  classifyStudyTaskDueState,
  formatStudyDuration,
  type StudyRevision,
  type StudySession,
  type StudySubject,
  type StudySubjectBreakdown,
  type StudyTask,
} from '../../lib/study';
import type { StudyRevisionDraft, StudyTaskDraft } from '../../hooks/useStudy';
import { todayStr } from '../../store/defaults';
import { Dialog } from '../ui/Dialog';
import { ProgressBar } from '../ui/ProgressBar';
import { toast } from '../ui/Toast';

interface SubjectDetailDrawerProps {
  subject: StudySubject | null;
  breakdownItem?: StudySubjectBreakdown;
  tasks: StudyTask[];
  revisions: StudyRevision[];
  sessions: StudySession[];
  onClose: () => void;
  onStartSubjectFocus: (subject: StudySubject) => void;
  onStartTaskFocus: (task: StudyTask) => void;
  onToggleTask: (taskId: string) => Promise<void>;
  onAddTask: (draft: StudyTaskDraft) => Promise<{ ok: boolean; error?: string }>;
  onAddRevision: (draft: StudyRevisionDraft) => Promise<{ ok: boolean; error?: string }>;
  onMarkRevisionReviewed: (revisionId: string) => Promise<void>;
  onEditSubject: (subject: StudySubject) => void;
  onToggleArchive: (subject: StudySubject) => Promise<void>;
  onDeleteSubject: (subject: StudySubject) => void;
}

export function SubjectDetailDrawer({
  subject,
  breakdownItem,
  tasks,
  revisions,
  sessions,
  onClose,
  onStartSubjectFocus,
  onStartTaskFocus,
  onToggleTask,
  onAddTask,
  onAddRevision,
  onMarkRevisionReviewed,
  onEditSubject,
  onToggleArchive,
  onDeleteSubject,
}: SubjectDetailDrawerProps) {
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickRevTopic, setQuickRevTopic] = useState('');
  const [section, setSection] = useState<'tasks' | 'revisions' | 'sessions'>('tasks');

  if (!subject) return null;

  const today = todayStr();
  const subjectTasks = tasks.filter((t) => t.subjectId === subject.id);
  const subjectRevisions = revisions.filter((r) => r.subjectId === subject.id);
  const subjectSessions = sessions.filter((s) => s.subjectId === subject.id).slice(0, 12);

  const weeklyMins = breakdownItem?.weeklyMinutes ?? 0;
  const totalMins = breakdownItem?.totalMinutes ?? 0;
  const goalPct = breakdownItem?.goalPercent ?? 0;

  async function handleQuickTask(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!subject) return;
    const res = await onAddTask({
      title: quickTaskTitle,
      subjectId: subject.id,
      priority: subject.priority,
      dueDate: today,
    });
    if (!res.ok) {
      toast({ title: 'Could not add task', message: res.error, type: 'error' });
      return;
    }
    setQuickTaskTitle('');
    toast({ title: 'Study task added', type: 'success' });
  }

  async function handleQuickRevision(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!subject) return;
    const res = await onAddRevision({
      topic: quickRevTopic,
      subjectId: subject.id,
      nextReviewDate: today,
    });
    if (!res.ok) {
      toast({ title: 'Could not add revision topic', message: res.error, type: 'error' });
      return;
    }
    setQuickRevTopic('');
    toast({ title: 'Revision topic added', type: 'success' });
  }

  return (
    <Dialog
      open={Boolean(subject)}
      onClose={onClose}
      title={subject.title}
      description={subject.description || 'Subject workspace: linked tasks, revisions, and logged focus blocks.'}
      size="lg"
    >
      <div className="space-y-5">
        {/* Subject Meta & Actions */}
        <div className="border border-white/[0.1] rounded-lg bg-ink-950/65 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-ink-300 tabular-nums">
              <span className="inline-flex items-center gap-2">
                <span
                  className="h-3.5 w-3.5 rounded-sm"
                  style={{ backgroundColor: subject.color }}
                  aria-hidden="true"
                />
                <span className="uppercase">{subject.priority} priority</span>
              </span>
              {subject.targetDate && (
                <span className="inline-flex items-center gap-1.5 text-ink-400">
                  <Calendar size={12} />
                  <span>Target {subject.targetDate}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 text-ink-400">
                <Clock size={12} />
                <span>{totalMins}m lifetime</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!subject.archived && (
                <button
                  type="button"
                  onClick={() => {
                    onStartSubjectFocus(subject);
                    onClose();
                  }}
                  className="btn-primary !min-h-[40px] !px-3.5 text-xs"
                >
                  <Play size={13} />
                  <span>Start Focus</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onEditSubject(subject)}
                className="btn-ghost !min-h-[40px] !px-3.5 text-xs"
              >
                <Pencil size={13} />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => void onToggleArchive(subject)}
                className="btn-ghost !min-h-[40px] !px-3.5 text-xs"
              >
                {subject.archived ? <ArchiveRestore size={13} /> : <Archive size={13} />}
                <span>{subject.archived ? 'Restore' : 'Archive'}</span>
              </button>
              <button
                type="button"
                onClick={() => onDeleteSubject(subject)}
                className="btn-ghost !min-h-[40px] !px-3.5 text-xs text-danger-400 hover:bg-danger-500/15"
              >
                <Trash2 size={13} />
                <span>Delete</span>
              </button>
            </div>
          </div>

          {subject.weeklyTargetMinutes > 0 && (
            <ProgressBar
              value={goalPct}
              label="Weekly Quota"
              valueText={`${weeklyMins} / ${subject.weeklyTargetMinutes} min (${goalPct}%)`}
              tone="accent"
            />
          )}
        </div>

        {/* Workspace Section Switch */}
        <div className="flex items-center border-b border-white/[0.1] gap-2">
          {[
            { id: 'tasks' as const, label: `Tasks (${subjectTasks.length})` },
            { id: 'revisions' as const, label: `Revisions (${subjectRevisions.length})` },
            { id: 'sessions' as const, label: `Sessions (${subjectSessions.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`relative px-3.5 py-2 text-xs font-semibold min-h-[40px] transition ${
                section === tab.id ? 'text-ink-100' : 'text-ink-400 hover:text-ink-200'
              }`}
            >
              {section === tab.id && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-accent-400" aria-hidden="true" />
              )}
              {tab.label}
            </button>
          ))}
        </div>

        {/* Linked Tasks */}
        {section === 'tasks' && (
          <div className="space-y-3">
            <form onSubmit={handleQuickTask} className="flex gap-2">
              <input
                className="input flex-1"
                placeholder={`Add task under ${subject.title}…`}
                value={quickTaskTitle}
                onChange={(e) => setQuickTaskTitle(e.target.value)}
                maxLength={120}
                required
              />
              <button type="submit" className="btn-primary shrink-0">
                <Plus size={15} />
                <span>Add Task</span>
              </button>
            </form>

            {subjectTasks.length === 0 ? (
              <p className="text-xs text-ink-400 py-4 text-center border border-dashed border-white/[0.1] rounded-lg">
                No tasks linked to this subject yet.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.08] border border-white/[0.08] rounded-lg">
                {subjectTasks.map((task) => {
                  const bucket = classifyStudyTaskDueState(task, today);
                  return (
                    <div key={task.id} className="p-3 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => void onToggleTask(task.id)}
                        className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                      >
                        <span
                          className={`h-5 w-5 shrink-0 rounded-sm border flex items-center justify-center ${
                            task.status === 'completed'
                              ? 'bg-accent-sec-500/20 border-accent-sec-400 text-accent-sec-400'
                              : 'border-white/25 text-transparent'
                          }`}
                        >
                          <Check size={12} />
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-medium truncate ${
                              task.status === 'completed' ? 'line-through text-ink-500' : 'text-ink-100'
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="text-[11px] font-mono text-ink-400 tabular-nums">
                            {bucket === 'overdue'
                              ? `Overdue (${task.dueDate})`
                              : task.dueDate
                                ? `Due ${task.dueDate}`
                                : 'No due date'}
                            {` · ${task.estimatedMinutes}m`}
                          </p>
                        </div>
                      </button>
                      {task.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => {
                            onStartTaskFocus(task);
                            onClose();
                          }}
                          className="btn-ghost !min-h-[40px] !px-3 text-xs shrink-0"
                        >
                          <Play size={12} />
                          <span>Focus</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Linked Revisions */}
        {section === 'revisions' && (
          <div className="space-y-3">
            <form onSubmit={handleQuickRevision} className="flex gap-2">
              <input
                className="input flex-1"
                placeholder={`Add revision topic under ${subject.title}…`}
                value={quickRevTopic}
                onChange={(e) => setQuickRevTopic(e.target.value)}
                maxLength={120}
                required
              />
              <button type="submit" className="btn-primary shrink-0">
                <Plus size={15} />
                <span>Add Topic</span>
              </button>
            </form>

            {subjectRevisions.length === 0 ? (
              <p className="text-xs text-ink-400 py-4 text-center border border-dashed border-white/[0.1] rounded-lg">
                No revision topics scheduled for this subject yet.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.08] border border-white/[0.08] rounded-lg">
                {subjectRevisions.map((rev) => {
                  const bucket = classifyStudyRevisionDueState(rev, today);
                  return (
                    <div key={rev.id} className="p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink-100 truncate">{rev.topic}</p>
                        <p className="text-[11px] font-mono text-ink-400 tabular-nums">
                          {bucket === 'overdue'
                            ? `Overdue (${rev.nextReviewDate})`
                            : bucket === 'due_today'
                              ? 'Due today'
                              : `Next ${rev.nextReviewDate}`}{' '}
                          · {rev.reviewCount} reviews
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void onMarkRevisionReviewed(rev.id);
                          toast({ title: 'Revision logged', message: 'Next review date updated.', type: 'success' });
                        }}
                        className="btn-ghost !min-h-[40px] !px-3 text-xs shrink-0"
                      >
                        <RotateCcw size={13} />
                        <span>Mark Reviewed</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Linked Sessions */}
        {section === 'sessions' && (
          <div>
            {subjectSessions.length === 0 ? (
              <p className="text-xs text-ink-400 py-4 text-center border border-dashed border-white/[0.1] rounded-lg">
                No study sessions logged under this subject yet.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.08] border border-white/[0.08] rounded-lg">
                {subjectSessions.map((sess) => (
                  <div key={sess.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-mono text-ink-300 tabular-nums">{sess.dateKey}</p>
                      {sess.notes && <p className="text-ink-400 truncate mt-0.5">{sess.notes}</p>}
                    </div>
                    <div className="font-mono tabular-nums flex items-center gap-3 shrink-0">
                      {sess.xpAwarded > 0 && <span className="text-accent-400">+{sess.xpAwarded} XP</span>}
                      <strong className="text-ink-100">{formatStudyDuration(sess.durationSeconds)}</strong>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
