import { ChevronLeft, ChevronRight, Cloud, CloudOff, Dumbbell, Pencil, Plus, RefreshCw, X } from 'lucide-react';
import { useWorkoutSplit } from '../hooks/useWorkoutSplit';
import { useStore } from '../store/useStore';
import { PageHeader } from '../components/ui/PageHeader';
import { ProgressBar } from '../components/ui/ProgressBar';
import { SessionTimerDeck } from '../components/training/SessionTimerDeck';
import { RestTimerBar } from '../components/training/RestTimerBar';
import { ExerciseRow } from '../components/training/ExerciseRow';
import { ExerciseModal } from '../components/training/ExerciseModal';
import { WorkoutHistory } from '../components/training/WorkoutHistory';
import { SECTION_LABELS, type Section } from '../components/training/types';

export function Training() {
  const { syncSnapshot, retrySyncNow } = useStore();
  const workoutSync = syncSnapshot.domains.workout;

  const {
    days,
    safeActive,
    current,
    progress,
    dayBoundary,
    dayTabRefs,
    todayHistory,
    history,
    expandedHistoryId,
    setExpandedHistoryId,
    editingDay,
    setEditingDay,
    dayName,
    setDayName,
    exerciseDraft,
    setExerciseDraft,
    focusMode,
    setFocusMode,
    running,
    elapsed,
    startedAt,
    restDuration,
    setRestDuration,
    restRemaining,
    restRunning,
    selectDay,
    goToPreviousDay,
    goToNextDay,
    toggle,
    logSet,
    updateActualReps,
    startRest,
    stopRest,
    saveDayName,
    saveExercise,
    remove,
    handleExerciseImage,
    startTimer,
    pauseTimer,
    resetTimer,
    finishTimer,
  } = useWorkoutSplit();

  const totalExercises = current.exercises.length;
  const completedExercises = current.exercises.filter((e) => e.done).length;
  const loggedSets = current.exercises.reduce((sum, e) => sum + (e.completedSets ?? 0), 0);
  const totalTargetSets = current.exercises.reduce((sum, e) => sum + e.sets, 0);

  return (
    <div className="stryven-training ascension-training space-y-7">
      {/* Header Band + 6-Day Timeline Ribbon */}
      <header className="space-y-5">
        <PageHeader
          eyebrow="Physical Split"
          title="Training"
          description="6-day progressive strength split with live session clocks, rest timers, and cross-device workout history."
          right={
            <div className="flex flex-wrap items-center gap-2.5">
              {(workoutSync.status === 'error' || workoutSync.status === 'pending' || workoutSync.status === 'offline') && (
                <button
                  type="button"
                  onClick={() => retrySyncNow()}
                  className="btn-ghost px-3 text-xs font-mono"
                  title={workoutSync.lastError || workoutSync.detail}
                >
                  {workoutSync.status === 'offline' ? (
                    <CloudOff size={14} className="text-ink-400" />
                  ) : (
                    <RefreshCw size={14} className="text-accent-400" />
                  )}
                  <span>{workoutSync.status === 'offline' ? 'Offline' : 'Retry Sync'}</span>
                </button>
              )}
              <div className="sv-panel px-4 py-2.5 flex items-center gap-2.5 text-xs font-mono tabular-nums">
                <Dumbbell size={16} className="text-accent-sec-400" />
                <span className="font-bold text-ink-100">
                  {todayHistory.length} session{todayHistory.length === 1 ? '' : 's'} today
                </span>
              </div>
            </div>
          }
        />

        {!focusMode && (
          <div className="sv-panel overflow-hidden">
            <div
              className="flex lg:grid lg:grid-cols-6 overflow-x-auto no-scrollbar snap-x snap-mandatory divide-x divide-white/[0.08]"
              role="tablist"
              aria-label="Training split days"
            >
              {days.map((d, i) => {
                const isSelected = safeActive === i;
                const dayDone = d.exercises.filter((e) => e.done).length;
                const dayTotal = d.exercises.length;
                const dayPct = dayTotal > 0 ? Math.round((dayDone / dayTotal) * 100) : 0;
                return (
                  <button
                    key={d.id}
                    ref={(el) => {
                      dayTabRefs.current[i] = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => selectDay(i)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowRight') {
                        e.preventDefault();
                        goToNextDay(true);
                      } else if (e.key === 'ArrowLeft') {
                        e.preventDefault();
                        goToPreviousDay(true);
                      } else if (e.key === 'Home') {
                        e.preventDefault();
                        selectDay(0, true);
                      } else if (e.key === 'End') {
                        e.preventDefault();
                        selectDay(days.length - 1, true);
                      }
                    }}
                    className={`relative min-w-[144px] lg:min-w-0 shrink-0 snap-start p-3.5 text-start transition-colors min-h-[78px] focus-visible:outline-offset-[-2px] ${
                      isSelected ? 'bg-accent-500/[0.15]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    {isSelected && (
                      <span
                        className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-accent-sec-400 to-accent-400"
                        aria-hidden="true"
                      />
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-mono font-semibold ${isSelected ? 'text-accent-400' : 'text-ink-400'}`}>
                        Day {i + 1}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-ink-400">
                        {dayDone}/{dayTotal}
                      </span>
                    </div>
                    <p className="font-display font-bold text-sm text-ink-100 truncate mt-1.5">{d.name}</p>
                    <div className="mt-2.5 h-1 w-full rounded-full bg-white/[0.07] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isSelected ? 'bg-gradient-to-r from-accent-sec-400 to-accent-400' : 'bg-accent-400/65'
                        }`}
                        style={{ width: `${dayPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Split Chamber: Left 5-Col Sticky Instrument Deck (Desktop) + Right 7-Col Exercise Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
          <div className="aegis-sheet divide-y divide-white/[0.08] overflow-hidden">
            <SessionTimerDeck
              dayName={current.name}
              elapsed={elapsed}
              running={running}
              startedAt={startedAt}
              focusMode={focusMode}
              onToggleFocusMode={() => setFocusMode((v) => !v)}
              onStart={startTimer}
              onPause={pauseTimer}
              onReset={resetTimer}
              onFinish={finishTimer}
            />
            <RestTimerBar
              restDuration={restDuration}
              restRemaining={restRemaining}
              restRunning={restRunning}
              onSelectDuration={setRestDuration}
              onStart={startRest}
              onStop={stopRest}
            />
          </div>

          <div className="aegis-sheet overflow-hidden">
            <div className="grid grid-cols-3 divide-x divide-white/[0.08]">
              <div className="p-3.5 text-center">
                <span className="text-xs text-ink-400 block">Exercises</span>
                <strong className="mt-1 block font-mono text-sm font-bold tabular-nums text-ink-100">
                  {completedExercises}/{totalExercises}
                </strong>
              </div>
              <div className="p-3.5 text-center">
                <span className="text-xs text-ink-400 block">Sets Logged</span>
                <strong className="mt-1 block font-mono text-sm font-bold tabular-nums text-ink-100">
                  {loggedSets}/{totalTargetSets}
                </strong>
              </div>
              <div className="p-3.5 text-center">
                <span className="text-xs text-ink-400 block">Sync State</span>
                <strong className="mt-1 inline-flex items-center gap-1 font-mono text-xs font-bold text-ink-200">
                  <Cloud size={12} className={workoutSync.status === 'saved' ? 'text-accent-sec-400' : 'text-accent-400'} />
                  <span>
                    {workoutSync.status === 'saved'
                      ? 'Synced'
                      : workoutSync.status === 'offline'
                        ? 'Offline'
                        : workoutSync.status === 'error'
                          ? 'Error'
                          : 'Pending'}
                  </span>
                </strong>
              </div>
            </div>
          </div>
        </aside>

        <div className="lg:col-span-7 space-y-6 min-w-0">
          {/* Active Day Header */}
          <section className="aegis-sheet p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                {editingDay ? (
                  <div className="flex flex-wrap gap-2">
                    <input
                      autoFocus
                      value={dayName}
                      onChange={(e) => setDayName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && saveDayName()}
                      className="input max-w-xs"
                      placeholder="Day name"
                      aria-label="Workout day name"
                    />
                    <button type="button" onClick={saveDayName} className="btn-primary">
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingDay(false)}
                      className="btn-ghost"
                      aria-label="Cancel renaming day"
                    >
                      <X size={16} />
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-2xl font-bold text-ink-100 truncate">{current.name}</h2>
                      <button
                        type="button"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink-400 hover:bg-white/[0.06] hover:text-ink-100 transition"
                        aria-label="Edit day name"
                        onClick={() => {
                          setDayName(current.name);
                          setEditingDay(true);
                        }}
                        disabled={running}
                      >
                        <Pencil size={15} />
                      </button>
                    </div>
                    <p className="text-xs font-mono tabular-nums text-ink-400">
                      Day {safeActive + 1} of {days.length} · {progress}% completed
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div
                  className="border border-white/[0.12] rounded-lg inline-flex items-stretch divide-x divide-white/[0.08] overflow-hidden bg-ink-950/70"
                  role="group"
                  aria-label="Workout day navigation"
                >
                  <button
                    type="button"
                    onClick={() => goToPreviousDay(false)}
                    disabled={!dayBoundary.hasPrevious}
                    aria-label="Previous workout day"
                    className="flex min-h-[44px] items-center gap-1.5 px-3 text-xs font-semibold text-ink-200 transition hover:bg-white/[0.05] hover:text-ink-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={15} className="rtl:rotate-180" />
                    <span>Prev</span>
                  </button>
                  <span
                    className="flex min-h-[44px] items-center px-3 font-mono text-xs font-semibold tabular-nums text-ink-300"
                    aria-live="polite"
                  >
                    {safeActive + 1}/{days.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => goToNextDay(false)}
                    disabled={!dayBoundary.hasNext}
                    aria-label="Next workout day"
                    className="flex min-h-[44px] items-center gap-1.5 px-3 text-xs font-semibold text-ink-200 transition hover:bg-white/[0.05] hover:text-ink-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span>Next</span>
                    <ChevronRight size={15} className="rtl:rotate-180" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setExerciseDraft({ name: '', sets: '3', reps: '8-12', section: 'main' })}
                  className="btn-primary text-xs"
                  disabled={running}
                >
                  <Plus size={16} />
                  <span>Add Exercise</span>
                </button>
              </div>
            </div>

            <ProgressBar value={progress} compact tone="accent" />
          </section>

          {/* 3-Phase Exercise Ledger */}
          <div className="aegis-sheet divide-y divide-white/[0.1] overflow-hidden">
            {(['stretching', 'main', 'plyometric'] as Section[]).map((section) => {
              const items = current.exercises.filter((e) => e.section === section);
              return (
                <section key={section}>
                  <div className="px-5 py-3.5 flex items-center justify-between bg-ink-950/50 border-b border-white/[0.07]">
                    <h3 className="font-display text-sm font-bold text-accent-400">
                      {SECTION_LABELS[section]}
                    </h3>
                    <span className="font-mono text-xs tabular-nums text-ink-400">
                      {items.filter((e) => e.done).length}/{items.length}
                    </span>
                  </div>

                  {items.length === 0 ? (
                    <p className="text-xs text-ink-400 px-5 py-4">
                      No exercises in {SECTION_LABELS[section].toLowerCase()} yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-white/[0.08]">
                      {items.map((ex) => (
                        <ExerciseRow
                          key={`${current.id}-${ex.id}`}
                          exercise={ex}
                          running={running}
                          sessionStarted={startedAt !== null}
                          onToggle={toggle}
                          onLogSet={(id, completedAllSets) => {
                            logSet(id);
                            if (completedAllSets) startRest();
                          }}
                          onUpdateActualReps={updateActualReps}
                          onEdit={(exercise) =>
                            setExerciseDraft({
                              id: exercise.id,
                              name: exercise.name,
                              sets: String(exercise.sets),
                              reps: exercise.reps,
                              section: exercise.section,
                              image: exercise.image,
                            })
                          }
                          onDelete={remove}
                        />
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          {!focusMode && (
            <WorkoutHistory
              history={history}
              expandedHistoryId={expandedHistoryId}
              onToggleExpand={(id) => setExpandedHistoryId(expandedHistoryId === id ? null : id)}
            />
          )}
        </div>
      </div>

      <ExerciseModal
        draft={exerciseDraft}
        onClose={() => setExerciseDraft(null)}
        onChange={setExerciseDraft}
        onSave={saveExercise}
        onUploadImage={(file) => void handleExerciseImage(file)}
      />
    </div>
  );
}

export default Training;
