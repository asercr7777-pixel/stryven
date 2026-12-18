import { useState, type FormEvent } from 'react';
import { CalendarClock, Check, CheckSquare, Pencil, Play, Plus, Save, Trash2 } from 'lucide-react';
import {
  classifyStudyTaskDueState,
  MAX_STUDY_TASKS,
  type StudyPriority,
  type StudySubject,
  type StudyTask,
} from '../../lib/study';
import type { StudyTaskDraft } from '../../hooks/useStudy';
import { todayStr } from '../../store/defaults';
import { Dialog } from '../ui/Dialog';
import { EmptyState } from '../ui/EmptyState';
import { toast } from '../ui/Toast';

type TaskFilter = 'all' | 'today' | 'overdue' | 'upcoming' | 'completed';

interface StudyTasksPanelProps {
  subjects: StudySubject[];
  tasks: StudyTask[];
  onAddTask: (draft: StudyTaskDraft) => Promise<{ ok: boolean; error?: string }>;
  onUpdateTask: (
    taskId: string,
    patch: Partial<StudyTaskDraft> & { status?: 'pending' | 'completed' },
  ) => Promise<{ ok: boolean; error?: string }>;
  onToggleComplete: (taskId: string) => Promise<void>;
  onRescheduleOverdue: () => Promise<number>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onStartTaskFocus: (task: StudyTask) => void;
}

export function StudyTasksPanel({
  subjects,
  tasks,
  onAddTask,
  onUpdateTask,
  onToggleComplete,
  onRescheduleOverdue,
  onDeleteTask,
  onStartTaskFocus,
}: StudyTasksPanelProps) {
  const today = todayStr();
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subjectId, setSubjectId] = useState<string>('');
  const [priority, setPriority] = useState<StudyPriority>('medium');
  const [dueDate, setDueDate] = useState(today);
  const [estimatedMinutes, setEstimatedMinutes] = useState('30');

  const [editing, setEditing] = useState<{
    id: string;
    title: string;
    description: string;
    subjectId: string;
    priority: StudyPriority;
    dueDate: string;
    estimatedMinutes: string;
  } | null>(null);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const activeSubjects = subjects.filter((s) => !s.archived);
  const overdueCount = tasks.filter((t) => classifyStudyTaskDueState(t, today) === 'overdue').length;

  const filteredTasks = tasks.filter((t) => {
    if (subjectFilter !== 'all' && (t.subjectId ?? '') !== subjectFilter) return false;
    const bucket = classifyStudyTaskDueState(t, today);
    if (filter === 'today') return bucket === 'due_today';
    if (filter === 'overdue') return bucket === 'overdue';
    if (filter === 'upcoming') return bucket === 'upcoming' || bucket === 'unscheduled';
    if (filter === 'completed') return bucket === 'completed';
    return true;
  });

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const res = await onAddTask({
      title,
      description,
      subjectId: subjectId || null,
      priority,
      dueDate: dueDate || null,
      estimatedMinutes: Number(estimatedMinutes),
    });
    if (!res.ok) {
      toast({ title: 'Could not add study task', message: res.error, type: 'error' });
      return;
    }
    setTitle('');
    setDescription('');
    toast({ title: 'Study task added', type: 'success' });
  }

  async function handleSaveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const res = await onUpdateTask(editing.id, {
      title: editing.title,
      description: editing.description,
      subjectId: editing.subjectId || null,
      priority: editing.priority,
      dueDate: editing.dueDate || null,
      estimatedMinutes: Number(editing.estimatedMinutes),
    });
    if (!res.ok) {
      toast({ title: 'Could not update task', message: res.error, type: 'error' });
      return;
    }
    setEditing(null);
    toast({ title: 'Study task updated', type: 'success' });
  }

  return (
    <section className="sv-panel overflow-hidden" aria-label="Study task planner">
      <div className="p-5 sm:p-6 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow-label text-accent-sec-400">Execution Queue</p>
          <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Study Tasks</h2>
          <p className="text-xs text-ink-400 mt-0.5 tabular-nums">
            {tasks.filter((t) => t.status === 'pending').length} pending · {tasks.length}/{MAX_STUDY_TASKS} capacity
          </p>
        </div>

        {overdueCount > 0 && (
          <button
            type="button"
            onClick={async () => {
              const count = await onRescheduleOverdue();
              toast({ title: 'Overdue tasks rescheduled', message: `${count} moved to today.`, type: 'success' });
            }}
            className="btn-ghost !min-h-[40px] text-xs text-accent-400 border-accent-400/35"
          >
            <CalendarClock size={14} />
            <span>Move {overdueCount} Overdue to Today</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="px-4 sm:px-6 py-3 border-b border-white/[0.08] bg-ink-950/45 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex max-w-full items-center gap-1 overflow-x-auto no-scrollbar" role="group" aria-label="Task status filter">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'today', label: 'Today' },
              { id: 'overdue', label: `Overdue (${overdueCount})` },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md min-h-[40px] transition ${
                filter === item.id
                  ? 'bg-accent-500/20 text-ink-100 border border-accent-400/45'
                  : 'text-ink-400 hover:text-ink-200 border border-transparent'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <select
          className="input !w-auto !min-h-[40px] py-1 text-xs"
          aria-label="Filter tasks by subject"
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
        >
          <option value="all">All subjects</option>
          {subjects.map((sub) => (
            <option key={sub.id} value={sub.id}>
              {sub.title}
            </option>
          ))}
        </select>
      </div>

      {/* Task List */}
      {filteredTasks.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<CheckSquare size={19} />}
            title="No matching study tasks"
            description="Add a concrete reading, problem set, or lab task below to bind your next focus session."
          />
        </div>
      ) : (
        <div className="divide-y divide-white/[0.08]">
          {filteredTasks.map((task) => {
            const subj = task.subjectId ? subjectMap.get(task.subjectId) : null;
            const bucket = classifyStudyTaskDueState(task, today);
            return (
              <div key={task.id} className="p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 hover:bg-white/[0.015]">
                <button
                  type="button"
                  onClick={() => void onToggleComplete(task.id)}
                  className="flex items-start gap-3 text-start min-w-0 flex-1"
                >
                  <span
                    className={`mt-0.5 h-5 w-5 shrink-0 rounded-[3px] border flex items-center justify-center transition ${
                      task.status === 'completed'
                        ? 'bg-accent-sec-500/20 border-accent-sec-400 text-accent-sec-400'
                        : 'border-white/25 text-transparent hover:border-accent-400'
                    }`}
                  >
                    <Check size={12} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-sm font-semibold ${
                          task.status === 'completed' ? 'line-through text-ink-400' : 'text-ink-100'
                        }`}
                      >
                        {task.title}
                      </span>
                      {subj && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-mono text-ink-300">
                          <span
                            className="h-2 w-2 rounded-[1px]"
                            style={{ backgroundColor: subj.color }}
                            aria-hidden="true"
                          />
                          {subj.title}
                        </span>
                      )}
                    </div>
                    {task.description && (
                      <p className="text-xs text-ink-400 mt-0.5 line-clamp-2">{task.description}</p>
                    )}
                    <p className="mt-1 text-xs font-mono tabular-nums text-ink-400 flex flex-wrap items-center gap-2">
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
                          ? `Overdue (${task.dueDate})`
                          : bucket === 'due_today'
                            ? 'Due today'
                            : task.dueDate
                              ? `Due ${task.dueDate}`
                              : 'Unscheduled'}
                      </span>
                      <span>·</span>
                      <span className="uppercase">{task.priority}</span>
                      <span>·</span>
                      <span>{task.estimatedMinutes}m est.</span>
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  {task.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => onStartTaskFocus(task)}
                      className="btn-ghost !min-h-[40px] !px-3 text-xs"
                    >
                      <Play size={12} />
                      <span>Focus</span>
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`Edit ${task.title}`}
                    onClick={() =>
                      setEditing({
                        id: task.id,
                        title: task.title,
                        description: task.description,
                        subjectId: task.subjectId ?? '',
                        priority: task.priority,
                        dueDate: task.dueDate ?? '',
                        estimatedMinutes: String(task.estimatedMinutes),
                      })
                    }
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-400 hover:bg-white/[0.06] hover:text-ink-100 transition"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${task.title}`}
                    onClick={() => void onDeleteTask(task.id)}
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

      {/* Add Task Form */}
      <form onSubmit={handleCreate} className="p-4 sm:p-6 border-t border-white/[0.08] bg-ink-950/60 space-y-3">
        <p className="eyebrow-label text-ink-300">Add Study Task</p>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            className="input sm:col-span-5"
            placeholder="Task title (e.g., Solve Chapter 4 problem set)…"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            required
          />
          <select
            className="input sm:col-span-3"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            aria-label="Task subject"
          >
            <option value="">General Study</option>
            {activeSubjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.title}
              </option>
            ))}
          </select>
          <select
            className="input sm:col-span-2"
            value={priority}
            onChange={(e) => setPriority(e.target.value as StudyPriority)}
            aria-label="Task priority"
          >
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <input
            type="date"
            className="input sm:col-span-2 text-xs"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            aria-label="Task due date"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            className="input flex-1 text-xs"
            placeholder="Optional task notes or page range…"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={1000}
          />
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={5}
              max={600}
              className="input !w-20 tabular-nums text-xs"
              value={estimatedMinutes}
              onChange={(e) => setEstimatedMinutes(e.target.value)}
              aria-label="Estimated minutes"
            />
            <span className="text-xs font-mono text-ink-400">min</span>
          </div>
          <button type="submit" className="btn-primary">
            <Plus size={15} />
            <span>Add Task</span>
          </button>
        </div>
      </form>

      <Dialog open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Study Task" size="md">
        {editing && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div>
              <label htmlFor="edit-stask-title" className="eyebrow-label text-ink-300">
                Task Title
              </label>
              <input
                id="edit-stask-title"
                className="input mt-1.5"
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                maxLength={120}
                required
              />
            </div>
            <div>
              <label htmlFor="edit-stask-desc" className="eyebrow-label text-ink-300">
                Notes
              </label>
              <textarea
                id="edit-stask-desc"
                rows={2}
                className="input !h-auto py-2 mt-1.5 text-xs"
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-stask-subj" className="eyebrow-label text-ink-300">
                  Subject
                </label>
                <select
                  id="edit-stask-subj"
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
                <label htmlFor="edit-stask-prio" className="eyebrow-label text-ink-300">
                  Priority
                </label>
                <select
                  id="edit-stask-prio"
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
                <label htmlFor="edit-stask-date" className="eyebrow-label text-ink-300">
                  Due Date
                </label>
                <input
                  id="edit-stask-date"
                  type="date"
                  className="input mt-1.5 text-xs"
                  value={editing.dueDate}
                  onChange={(e) => setEditing({ ...editing, dueDate: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="edit-stask-est" className="eyebrow-label text-ink-300">
                  Estimate (min)
                </label>
                <input
                  id="edit-stask-est"
                  type="number"
                  min={5}
                  max={600}
                  className="input mt-1.5 tabular-nums"
                  value={editing.estimatedMinutes}
                  onChange={(e) => setEditing({ ...editing, estimatedMinutes: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="btn-ghost">
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                <Save size={15} />
                <span>Save Task</span>
              </button>
            </div>
          </form>
        )}
      </Dialog>
    </section>
  );
}
