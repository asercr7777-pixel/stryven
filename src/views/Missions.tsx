import { useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Brain,
  Briefcase,
  CheckCircle2,
  Circle,
  Dumbbell,
  Flame,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Target,
  Trash2,
  Zap,
} from 'lucide-react';
import { useStore } from '../store/useStore';
import type { MainTask } from '../store/types';
import {
  capCustomTaskXp,
  isCanonicalCoreTask,
  MAX_CUSTOM_TASK_XP,
  MAX_CUSTOM_TASKS,
  MAX_MAIN_TASKS,
} from '../lib/progression';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState } from '../components/ui/EmptyState';
import { ProgressBar } from '../components/ui/ProgressBar';
import { SegmentedTabs } from '../components/ui/SegmentedTabs';
import { ConfirmModal, Dialog } from '../components/ui/Dialog';
import { toast } from '../components/ui/Toast';

type QuestFilter = 'all' | 'pending' | 'completed';
type TaskCategory = MainTask['category'];

const CATEGORY_META: Record<TaskCategory, { label: string; icon: typeof Dumbbell }> = {
  body: { label: 'Physical', icon: Dumbbell },
  mind: { label: 'Mindset', icon: Brain },
  spirit: { label: 'Discipline', icon: Flame },
  work: { label: 'Execution', icon: Briefcase },
};

export function Missions() {
  const {
    state,
    toggleCoreTask,
    toggleCustomTask,
    addCustomTask,
    updateCustomTask,
    deleteCustomTask,
    addMainTask,
    updateMainTask,
    deleteMainTask,
    reorderMainTask,
  } = useStore();

  const [filter, setFilter] = useState<QuestFilter>('all');
  const [essentialLabel, setEssentialLabel] = useState('');
  const [essentialXp, setEssentialXp] = useState('100');
  const [essentialCategory, setEssentialCategory] = useState<TaskCategory>('work');
  const [extraLabel, setExtraLabel] = useState('');
  const [extraXp, setExtraXp] = useState('50');

  const [editing, setEditing] = useState<{
    id: string;
    kind: 'essential' | 'extra';
    label: string;
    points: string;
    category: TaskCategory;
    description: string;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    kind: 'essential' | 'extra';
    label: string;
  } | null>(null);

  const essential = [...state.mainTasks].filter((task) => task.enabled).sort((a, b) => a.order - b.order);
  const extra = state.customTasks;
  const essentialDone = essential.filter((task) => Boolean(state.coreCompleted[task.id])).length;
  const extraDone = extra.filter((task) => Boolean(state.customCompleted[task.id])).length;
  const total = essential.length + extra.length;
  const done = essentialDone + extraDone;
  const progress = total ? Math.round((done / total) * 100) : 0;

  const filterMatch = (completed: boolean) =>
    filter === 'all' ? true : filter === 'completed' ? completed : !completed;

  const visibleEssential = essential.filter((t) => filterMatch(Boolean(state.coreCompleted[t.id])));
  const visibleExtra = extra.filter((t) => filterMatch(Boolean(state.customCompleted[t.id])));

  const mainSlotsFull = state.mainTasks.length >= MAX_MAIN_TASKS;
  const extraSlotsFull = extra.length >= MAX_CUSTOM_TASKS;

  function addEssential(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = essentialLabel.trim();
    if (!clean) return;
    if (mainSlotsFull) {
      toast({
        title: 'Main quest limit reached',
        message: `You can keep up to ${MAX_MAIN_TASKS} main quests.`,
        type: 'info',
      });
      return;
    }
    const ok = addMainTask({
      label: clean,
      emoji: '◆',
      points: capCustomTaskXp(Number(essentialXp)),
      category: essentialCategory,
    });
    if (!ok) {
      toast({
        title: 'Could not add quest',
        message: `Maximum ${MAX_MAIN_TASKS} main quests allowed.`,
        type: 'error',
      });
      return;
    }
    setEssentialLabel('');
    toast({ title: 'Main quest added', type: 'success' });
  }

  function addExtra(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = extraLabel.trim();
    if (!clean) return;
    if (extraSlotsFull) {
      toast({
        title: 'Extra quest limit reached',
        message: `You can keep up to ${MAX_CUSTOM_TASKS} extra quests.`,
        type: 'info',
      });
      return;
    }
    const ok = addCustomTask(clean, '✦', capCustomTaskXp(Number(extraXp)));
    if (!ok) {
      toast({
        title: 'Could not add quest',
        message: `Maximum ${MAX_CUSTOM_TASKS} extra quests allowed.`,
        type: 'error',
      });
      return;
    }
    setExtraLabel('');
    toast({ title: 'Extra quest added', type: 'success' });
  }

  function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || !editing.label.trim()) return;
    const isLockedCoreXp = editing.kind === 'essential' && isCanonicalCoreTask(editing.id);
    if (editing.kind === 'essential') {
      updateMainTask(editing.id, {
        label: editing.label.trim(),
        category: editing.category,
        description: editing.description.trim() || undefined,
        ...(isLockedCoreXp ? {} : { points: capCustomTaskXp(Number(editing.points)) }),
      });
    } else {
      updateCustomTask(editing.id, {
        label: editing.label.trim(),
        points: capCustomTaskXp(Number(editing.points)),
      });
    }
    toast({ title: 'Quest updated', type: 'success' });
    setEditing(null);
  }

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'essential') {
      deleteMainTask(deleteTarget.id);
    } else {
      deleteCustomTask(deleteTarget.id);
    }
    toast({ title: 'Quest removed', message: `${deleteTarget.label} deleted.`, type: 'info' });
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tactical Ledger"
        title="Quests"
        description="Confirm core daily commitments and optional personal objectives. Each quest awards verified XP once per day."
        right={
          <div className="border border-white/[0.12] rounded-md bg-ink-950/75 px-4 py-2.5 flex items-center gap-2.5 text-xs font-mono tabular-nums">
            <Zap size={16} className="text-accent-400" />
            <span className="font-bold text-ink-100">
              {done}/{total} Confirmed
            </span>
          </div>
        }
      />

      {/* Execution Telemetry Strip & Filter Controls */}
      <section className="border border-white/[0.1] rounded-md bg-elevated1/65 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="eyebrow-label text-accent-400">Daily Execution Window</span>
            <p className="mt-1 text-sm text-ink-200 tabular-nums">
              {done} of {total} active quests confirmed ({progress}%)
            </p>
          </div>
          <SegmentedTabs
            ariaLabel="Filter quests"
            value={filter}
            onChange={setFilter}
            items={[
              { id: 'all', label: 'All', badge: total },
              { id: 'pending', label: 'Pending', badge: total - done },
              { id: 'completed', label: 'Completed', badge: done },
            ]}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-white/[0.08]">
          <ProgressBar value={progress} label="Quest Completion" valueText={`${progress}%`} tone="accent" />
          <ProgressBar
            value={state.dailyXp}
            max={10000}
            label="Daily XP Cap"
            valueText={`${state.dailyXp.toLocaleString()} / 10,000 XP`}
            tone="emerald"
          />
        </div>
      </section>

      {/* Asymmetric Split Tactical Workbench (Desktop 7/5 Split, Mobile Stacked) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Main Quests Ledger (7 cols) */}
        <section className="xl:col-span-7 border border-white/[0.1] rounded-md bg-elevated1/65 overflow-hidden">
          <div className="p-5 sm:p-6 flex items-center justify-between gap-3 border-b border-white/[0.08]">
            <div>
              <p className="eyebrow-label text-accent-400">Core Protocol</p>
              <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Main Quests</h2>
              <p className="text-xs text-ink-400 mt-0.5">
                Essential daily commitments · {state.mainTasks.length}/{MAX_MAIN_TASKS} slots used.
              </p>
            </div>
            <span className="font-mono text-sm font-bold tabular-nums text-ink-200">
              {essentialDone}/{essential.length}
            </span>
          </div>

          {visibleEssential.length > 0 ? (
            <div className="divide-y divide-white/[0.08]">
              {visibleEssential.map((task) => {
                const complete = Boolean(state.coreCompleted[task.id]);
                const catMeta = CATEGORY_META[task.category] ?? CATEGORY_META.work;
                const CatIcon = catMeta.icon;
                const orderIndex = essential.findIndex((t) => t.id === task.id);
                const isFirst = orderIndex === 0;
                const isLast = orderIndex === essential.length - 1;

                return (
                  <article
                    key={task.id}
                    className={`flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-3 px-4 sm:px-5 py-3 transition-colors ${
                      complete ? 'bg-emerald-500/[0.06]' : 'hover:bg-white/[0.025]'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={complete}
                      aria-label={complete ? `${task.label} completed` : `Complete ${task.label}`}
                      onClick={() => toggleCoreTask(task.id)}
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-md transition ${
                        complete
                          ? 'text-emerald-400 cursor-default'
                          : 'text-ink-400 hover:bg-white/[0.06] hover:text-accent-400'
                      }`}
                    >
                      {complete ? <CheckCircle2 size={21} /> : <Circle size={21} />}
                    </button>

                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-ink-950/60 text-accent-sec-400">
                      <CatIcon size={16} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-medium truncate ${complete ? 'line-through text-ink-400' : 'text-ink-100'}`}>
                        {task.label}
                      </p>
                      <p className="text-xs font-mono text-ink-400 truncate">
                        {catMeta.label}
                        {task.description ? ` · ${task.description}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 ml-auto">
                      {complete && (
                        <span className="font-mono text-xs font-semibold text-emerald-400 px-2 py-0.5 rounded-md bg-emerald-500/10">
                          Claimed
                        </span>
                      )}
                      <span className="font-mono text-xs font-bold tabular-nums text-accent-400 px-1.5">
                        +{task.points} XP
                      </span>
                      <button
                        type="button"
                        disabled={isFirst}
                        aria-label={`Move ${task.label} up`}
                        onClick={() => reorderMainTask(task.id, 'up')}
                        className="flex h-11 w-11 items-center justify-center rounded-md text-ink-400 hover:bg-white/[0.06] hover:text-ink-100 disabled:opacity-30 disabled:pointer-events-none transition"
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        type="button"
                        disabled={isLast}
                        aria-label={`Move ${task.label} down`}
                        onClick={() => reorderMainTask(task.id, 'down')}
                        className="flex h-11 w-11 items-center justify-center rounded-md text-ink-400 hover:bg-white/[0.06] hover:text-ink-100 disabled:opacity-30 disabled:pointer-events-none transition"
                      >
                        <ArrowDown size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Edit ${task.label}`}
                        onClick={() =>
                          setEditing({
                            id: task.id,
                            kind: 'essential',
                            label: task.label,
                            points: String(task.points),
                            category: task.category,
                            description: task.description ?? '',
                          })
                        }
                        className="flex h-11 w-11 items-center justify-center rounded-md text-ink-400 hover:bg-white/[0.06] hover:text-ink-100 transition"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${task.label}`}
                        onClick={() => setDeleteTarget({ id: task.id, kind: 'essential', label: task.label })}
                        className="flex h-11 w-11 items-center justify-center rounded-md text-ink-400 hover:bg-danger-500/15 hover:text-danger-400 transition"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="p-6">
              <EmptyState
                icon={<Target size={19} />}
                title={essential.length ? 'No matching main quests' : 'No main quests yet'}
                description={essential.length ? 'Try switching the filter above.' : 'Add your first core daily commitment below.'}
              />
            </div>
          )}

          <form onSubmit={addEssential} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-4 sm:p-5 border-t border-white/[0.08] bg-ink-950/45">
            <input
              className="input sm:col-span-5"
              value={essentialLabel}
              onChange={(e) => setEssentialLabel(e.target.value)}
              maxLength={90}
              disabled={mainSlotsFull}
              placeholder={
                mainSlotsFull ? `Main quest limit reached (${MAX_MAIN_TASKS}/${MAX_MAIN_TASKS})` : 'Add a main daily quest…'
              }
              aria-label="New main quest name"
              required
            />
            <select
              className="input sm:col-span-3"
              aria-label="New main quest category"
              value={essentialCategory}
              disabled={mainSlotsFull}
              onChange={(e) => setEssentialCategory(e.target.value as TaskCategory)}
            >
              <option value="body">Physical</option>
              <option value="mind">Mindset</option>
              <option value="spirit">Discipline</option>
              <option value="work">Execution</option>
            </select>
            <input
              type="number"
              min="0"
              max={MAX_CUSTOM_TASK_XP}
              disabled={mainSlotsFull}
              className="input sm:col-span-2 tabular-nums"
              value={essentialXp}
              onChange={(e) => setEssentialXp(e.target.value)}
              aria-label={`Main quest XP reward (max ${MAX_CUSTOM_TASK_XP})`}
            />
            <button type="submit" disabled={mainSlotsFull} className="btn-primary sm:col-span-2">
              <Plus size={16} />
              <span>{mainSlotsFull ? 'Full' : 'Add'}</span>
            </button>
          </form>
        </section>

        {/* Right: Extra Quests Ledger (5 cols) */}
        <section className="xl:col-span-5 border border-white/[0.1] rounded-md bg-elevated1/65 overflow-hidden">
          <div className="p-5 sm:p-6 flex items-center justify-between gap-3 border-b border-white/[0.08]">
            <div>
              <p className="eyebrow-label text-accent-sec-400">Personal Protocol</p>
              <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Extra Quests</h2>
              <p className="text-xs text-ink-400 mt-0.5">
                Custom objectives · {extra.length}/{MAX_CUSTOM_TASKS} slots used.
              </p>
            </div>
            <span className="font-mono text-sm font-bold tabular-nums text-ink-200">
              {extraDone}/{extra.length}
            </span>
          </div>

          {visibleExtra.length > 0 ? (
            <div className="divide-y divide-white/[0.08]">
              {visibleExtra.map((task) => {
                const complete = Boolean(state.customCompleted[task.id]);
                return (
                  <article
                    key={task.id}
                    className={`flex flex-wrap sm:flex-nowrap items-center gap-2.5 px-4 sm:px-5 py-3 transition-colors ${
                      complete ? 'bg-emerald-500/[0.06]' : 'hover:bg-white/[0.025]'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={complete}
                      aria-label={complete ? `${task.label} completed` : `Complete ${task.label}`}
                      onClick={() => toggleCustomTask(task.id)}
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-md transition ${
                        complete
                          ? 'text-emerald-400 cursor-default'
                          : 'text-ink-400 hover:bg-white/[0.06] hover:text-accent-sec-400'
                      }`}
                    >
                      {complete ? <CheckCircle2 size={21} /> : <Circle size={21} />}
                    </button>

                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-ink-950/60 text-accent-400">
                      <Sparkles size={16} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-medium truncate ${complete ? 'line-through text-ink-400' : 'text-ink-100'}`}>
                        {task.label}
                      </p>
                      <p className="text-xs font-mono text-ink-400">Personal Objective</p>
                    </div>

                    <div className="flex items-center gap-1 ml-auto">
                      {complete && (
                        <span className="font-mono text-xs font-semibold text-emerald-400 px-2 py-0.5 rounded-md bg-emerald-500/10">
                          Claimed
                        </span>
                      )}
                      <span className="font-mono text-xs font-bold tabular-nums text-accent-sec-400 px-1.5">
                        +{task.points} XP
                      </span>
                      <button
                        type="button"
                        aria-label={`Edit ${task.label}`}
                        onClick={() =>
                          setEditing({
                            id: task.id,
                            kind: 'extra',
                            label: task.label,
                            points: String(task.points),
                            category: 'work',
                            description: '',
                          })
                        }
                        className="flex h-11 w-11 items-center justify-center rounded-md text-ink-400 hover:bg-white/[0.06] hover:text-ink-100 transition"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${task.label}`}
                        onClick={() => setDeleteTarget({ id: task.id, kind: 'extra', label: task.label })}
                        className="flex h-11 w-11 items-center justify-center rounded-md text-ink-400 hover:bg-danger-500/15 hover:text-danger-400 transition"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="p-6">
              <EmptyState
                icon={<Plus size={19} />}
                title={extra.length ? 'No matching extra quests' : 'No extra quests added'}
                description={extra.length ? 'Adjust the filter above.' : 'Add optional objectives below whenever needed.'}
              />
            </div>
          )}

          <form onSubmit={addExtra} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-4 sm:p-5 border-t border-white/[0.08] bg-ink-950/45">
            <input
              className="input sm:col-span-6"
              value={extraLabel}
              onChange={(e) => setExtraLabel(e.target.value)}
              maxLength={90}
              disabled={extraSlotsFull}
              placeholder={
                extraSlotsFull ? `Extra quest limit reached (${MAX_CUSTOM_TASKS}/${MAX_CUSTOM_TASKS})` : 'Add an extra quest…'
              }
              aria-label="New extra quest name"
              required
            />
            <input
              type="number"
              min="0"
              max={MAX_CUSTOM_TASK_XP}
              disabled={extraSlotsFull}
              className="input sm:col-span-3 tabular-nums"
              value={extraXp}
              onChange={(e) => setExtraXp(e.target.value)}
              aria-label={`Extra quest XP reward (max ${MAX_CUSTOM_TASK_XP})`}
            />
            <button type="submit" disabled={extraSlotsFull} className="btn-ghost sm:col-span-3">
              <Plus size={16} />
              <span>{extraSlotsFull ? 'Full' : 'Add'}</span>
            </button>
          </form>
        </section>
      </div>

      {/* Portal Dialog Quest Editor */}
      <Dialog
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Quest Configuration"
        description={
          editing?.kind === 'essential'
            ? 'Edit title, category, description, or XP reward.'
            : 'Update personal quest name and XP reward.'
        }
        size="md"
      >
        {editing && (() => {
          const isLockedCoreXp = editing.kind === 'essential' && isCanonicalCoreTask(editing.id);
          return (
            <form onSubmit={saveEdit} className="space-y-4">
              <div>
                <label htmlFor="edit-quest-name" className="eyebrow-label text-ink-300">
                  Quest name
                </label>
                <input
                  id="edit-quest-name"
                  className="input mt-1.5"
                  value={editing.label}
                  onChange={(e) => setEditing({ ...editing, label: e.target.value })}
                  maxLength={90}
                  required
                />
              </div>

              {editing.kind === 'essential' && (
                <>
                  <div>
                    <label htmlFor="edit-quest-category" className="eyebrow-label text-ink-300">
                      Category
                    </label>
                    <select
                      id="edit-quest-category"
                      className="input mt-1.5"
                      value={editing.category}
                      onChange={(e) => setEditing({ ...editing, category: e.target.value as TaskCategory })}
                    >
                      <option value="body">Physical</option>
                      <option value="mind">Mindset</option>
                      <option value="spirit">Discipline</option>
                      <option value="work">Execution</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="edit-quest-desc" className="eyebrow-label text-ink-300">
                      Description (optional)
                    </label>
                    <input
                      id="edit-quest-desc"
                      className="input mt-1.5"
                      maxLength={140}
                      placeholder="Short note or target standard…"
                      value={editing.description}
                      onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="edit-quest-xp" className="eyebrow-label text-ink-300">
                  {isLockedCoreXp ? 'Core Quest XP (server-locked)' : `XP reward (0 – ${MAX_CUSTOM_TASK_XP})`}
                </label>
                <input
                  id="edit-quest-xp"
                  type="number"
                  min="0"
                  max={MAX_CUSTOM_TASK_XP}
                  disabled={isLockedCoreXp}
                  className="input mt-1.5 tabular-nums disabled:opacity-60 disabled:cursor-not-allowed"
                  value={editing.points}
                  onChange={(e) => setEditing({ ...editing, points: e.target.value })}
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setEditing(null)} className="btn-ghost">
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  <Save size={15} />
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          );
        })()}
      </Dialog>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Quest"
        message={
          deleteTarget
            ? `Remove "${deleteTarget.label}" from your active quest list? Historical XP logs remain intact.`
            : ''
        }
        confirmLabel="Delete Quest"
        danger
      />
    </div>
  );
}
