import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Check,
  CloudOff,
  History,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useRules } from '../hooks/useRules';
import {
  filterPersonalRuleHistory,
  formatRulesDate,
  formatRulesTimestamp,
  type PersonalElement,
  type PersonalRule,
  type PersonalRuleCompletion,
  type PersonalRuleStatus,
} from '../lib/rules';
import { playSound } from '../lib/sound';
import { toast } from '../components/ui/Toast';
import { PersonalCodeWheel } from '../components/rules/PersonalCodeWheel';
import { RulesIcon } from '../components/rules/RulesIcon';
import { RulesModal } from '../components/rules/RulesModal';
import { RuleEditorModal } from '../components/rules/RuleEditorModal';
import { ElementEditorModal } from '../components/rules/ElementEditorModal';
import { ReverseCompletionModal } from '../components/rules/ReverseCompletionModal';

type RulesTabId = 'command' | 'rules' | 'history';

export function Rules() {
  const {
    elements,
    rules,
    completions,
    summary,
    loading,
    syncing,
    cloudError,
    missingMigration,
    cloudConfigured,
    pendingCount,
    refresh,
    updateElement,
    createRule,
    updateRule,
    setRuleStatus,
    recordCompletion,
    reverseCompletion,
  } = useRules();

  const [tab, setTab] = useState<RulesTabId>('command');
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [createDefaultElementId, setCreateDefaultElementId] = useState<string | null>(null);
  const [editingRule, setEditingRule] = useState<PersonalRule | null>(null);
  const [editingElement, setEditingElement] = useState<PersonalElement | null>(null);
  const [archivingRule, setArchivingRule] = useState<PersonalRule | null>(null);
  const [viewingRuleId, setViewingRuleId] = useState<string | null>(null);
  const [reversingCompletion, setReversingCompletion] = useState<PersonalRuleCompletion | null>(null);

  // Rules tab filters
  const [ruleSearch, setRuleSearch] = useState('');
  const [ruleElementFilter, setRuleElementFilter] = useState<string>('all');
  const [ruleStatusFilter, setRuleStatusFilter] = useState<'all' | PersonalRuleStatus>('active');

  // History tab filters
  const [historyQuery, setHistoryQuery] = useState('');
  const [historyElementFilter, setHistoryElementFilter] = useState<string>('all');
  const [historyRuleFilter, setHistoryRuleFilter] = useState<string>('all');
  const [historyRuleStatus, setHistoryRuleStatus] = useState<'all' | PersonalRuleStatus>('all');
  const [includeReversed, setIncludeReversed] = useState(true);
  const [historySort, setHistorySort] = useState<'newest' | 'oldest' | 'rule_asc'>('newest');

  // Lightweight tactile feedback tokens (+1 POINT)
  const [busyRuleIds, setBusyRuleIds] = useState<Record<string, boolean>>({});
  const [popTokens, setPopTokens] = useState<Record<string, number>>({});
  const lastTapRef = useRef<Record<string, number>>({});

  const elementById = useMemo(() => {
    const map = new Map<string, PersonalElement>();
    for (const el of elements) map.set(el.id, el);
    return map;
  }, [elements]);

  // Keep selected element pointing at a real slot (defaults to Element 01)
  const activeElementId = useMemo(() => {
    if (selectedElementId && elementById.has(selectedElementId)) return selectedElementId;
    return elements[0]?.id ?? null;
  }, [selectedElementId, elementById, elements]);

  const activeElementStats = useMemo(
    () => summary.elements.find((e) => e.element.id === activeElementId) ?? summary.elements[0] ?? null,
    [summary.elements, activeElementId],
  );

  const selectedElementRules = useMemo(() => {
    if (!activeElementStats) return [];
    return summary.rules.filter((rs) => rs.rule.elementId === activeElementStats.element.id);
  }, [summary.rules, activeElementStats]);

  const filteredRules = useMemo(() => {
    const q = ruleSearch.trim().toLowerCase();
    return summary.rules.filter(({ rule, element }) => {
      if (ruleStatusFilter !== 'all' && rule.status !== ruleStatusFilter) return false;
      if (ruleElementFilter !== 'all' && rule.elementId !== ruleElementFilter) return false;
      if (q) {
        const hay = `${rule.title} ${rule.description} ${element?.name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [summary.rules, ruleSearch, ruleElementFilter, ruleStatusFilter]);

  const filteredHistory = useMemo(
    () =>
      filterPersonalRuleHistory(completions, rules, elements, {
        query: historyQuery,
        elementId: historyElementFilter,
        ruleId: historyRuleFilter,
        ruleStatus: historyRuleStatus,
        includeReversed,
        sort: historySort,
      }),
    [completions, rules, elements, historyQuery, historyElementFilter, historyRuleFilter, historyRuleStatus, includeReversed, historySort],
  );

  const viewingRuleStats = useMemo(
    () => (viewingRuleId ? summary.rules.find((r) => r.rule.id === viewingRuleId) ?? null : null),
    [viewingRuleId, summary.rules],
  );

  const viewingRuleHistory = useMemo(() => {
    if (!viewingRuleId) return [];
    return completions
      .filter((c) => c.ruleId === viewingRuleId)
      .sort((a, b) => b.completedAt - a.completedAt);
  }, [viewingRuleId, completions]);

  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  const syncStatusLabel = isOffline
    ? pendingCount > 0
      ? `WAITING FOR SYNC (${pendingCount})`
      : 'SAVED LOCALLY'
    : missingMigration
      ? 'MIGRATION NEEDED'
      : cloudError
        ? 'SYNC NOTICE'
        : pendingCount > 0
          ? `WAITING FOR SYNC (${pendingCount})`
          : syncing
            ? 'SYNCING…'
            : cloudConfigured
              ? 'SYNCED'
              : 'SAVED LOCALLY';

  const openCreateRule = (defaultElementId?: string | null) => {
    setCreateDefaultElementId(defaultElementId ?? activeElementId ?? null);
    setCreateOpen(true);
  };

  const handleFollowRule = async (rule: PersonalRule) => {
    const now = Date.now();
    // Guard against accidental sub-320ms hardware double-clicks only — legitimate repeated completions always pass
    if (busyRuleIds[rule.id] || (lastTapRef.current[rule.id] && now - lastTapRef.current[rule.id] < 320)) {
      return;
    }
    lastTapRef.current[rule.id] = now;
    setBusyRuleIds((prev) => ({ ...prev, [rule.id]: true }));
    try {
      const res = await recordCompletion(rule.id);
      if (!res.ok) {
        toast({ title: 'Could not record completion', message: res.error, type: 'error' });
        return;
      }
      if (!res.data?.alreadyRecorded) {
        playSound('reward');
        setPopTokens((prev) => ({ ...prev, [rule.id]: Date.now() }));
        const el = elementById.get(rule.elementId);
        toast({
          title: '+1 POINT recorded',
          message: res.synced
            ? `${rule.title} → ${el?.name ?? 'Element'}`
            : `${rule.title} → ${el?.name ?? 'Element'} (saved locally — waiting for sync)`,
          type: 'success',
        });
      }
    } finally {
      setBusyRuleIds((prev) => ({ ...prev, [rule.id]: false }));
    }
  };

  const handleCreateRule = async (payload: { title: string; description: string; elementId: string }) => {
    const res = await createRule(payload);
    if (!res.ok) {
      toast({ title: 'Could not create rule', message: res.error, type: 'error' });
      return false;
    }
    setSelectedElementId(payload.elementId);
    toast({
      title: 'Rule created',
      message: res.synced ? 'Saved to your Personal Code.' : 'Saved locally — will sync when connected.',
      type: 'success',
    });
    return true;
  };

  const handleEditRule = async (payload: { title: string; description: string; elementId: string }) => {
    if (!editingRule) return false;
    const res = await updateRule(editingRule.id, payload);
    if (!res.ok) {
      toast({ title: 'Could not update rule', message: res.error, type: 'error' });
      return false;
    }
    toast({
      title: 'Rule updated',
      message:
        payload.elementId !== editingRule.elementId
          ? 'Reassigned for future completions only. Past points remain intact.'
          : 'Saved to your Personal Code.',
      type: 'success',
    });
    return true;
  };

  const handleSaveElement = async (
    elementId: string,
    patch: { name: string; icon: string; accentColor: string },
  ) => {
    const res = await updateElement(elementId, patch);
    if (!res.ok) {
      toast({ title: 'Could not save element', message: res.error, type: 'error' });
      return false;
    }
    toast({
      title: 'Element updated',
      message: res.synced ? `${patch.name} synced.` : `${patch.name} saved locally.`,
      type: 'success',
    });
    return true;
  };

  const handleConfirmArchiveToggle = async () => {
    if (!archivingRule) return;
    const nextStatus = archivingRule.status === 'active' ? 'archived' : 'active';
    const res = await setRuleStatus(archivingRule.id, nextStatus);
    if (!res.ok) {
      toast({ title: 'Action failed', message: res.error, type: 'error' });
      return;
    }
    toast({
      title: nextStatus === 'archived' ? 'Rule archived' : 'Rule reactivated',
      message:
        nextStatus === 'archived'
          ? 'All historical points and records are preserved.'
          : 'Rule is active again and ready to record completions.',
      type: 'info',
    });
    setArchivingRule(null);
  };

  const handleConfirmReverse = async (completionId: string, reason: string) => {
    const res = await reverseCompletion(completionId, reason);
    if (!res.ok) {
      toast({ title: 'Could not reverse entry', message: res.error, type: 'error' });
      return false;
    }
    toast({
      title: 'Completion reversed (-1 pt)',
      message: 'The original entry remains visible in your audit history.',
      type: 'info',
    });
    return true;
  };

  return (
    <div className="rules-page-root max-w-[1280px] mx-auto space-y-7">
      {/* ==================== SECTION 1: COMMAND HEADER ==================== */}
      <header className="rules-command-header flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-3 text-xs rules-font-mono text-[#A69BB8]">
            <span className="tracking-[0.18em] uppercase text-[#C9B7F2]">PERSONAL CODE // 07</span>
            <span className="text-[rgba(201,183,242,0.3)]" aria-hidden="true">|</span>
            <span
              className={`inline-flex items-center gap-1.5 ${
                isOffline
                  ? 'text-[#C9B7F2]'
                  : missingMigration
                    ? 'text-amber-300'
                    : pendingCount > 0
                      ? 'text-[#A970FF]'
                      : 'text-[#A69BB8]'
              }`}
            >
              {isOffline && <CloudOff size={12} />}
              <span>{syncStatusLabel}</span>
            </span>
          </div>

          <h1 className="rules-font-display text-3xl sm:text-4xl font-bold tracking-[0.06em] uppercase text-[#F4EFFB] leading-tight">
            THE RULES
          </h1>
          <p className="text-sm text-[#A69BB8]">
            Your principles. Your discipline. Your evolution.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {cloudConfigured && (
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={syncing || loading}
              className="rules-btn-secondary"
              title="Refresh Personal Code sync"
              aria-label="Sync Personal Code now"
            >
              <RefreshCw size={14} className={syncing || loading ? 'animate-spin' : ''} />
              <span>Sync</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openCreateRule(activeElementId)}
            className="rules-btn-primary"
          >
            <Plus size={15} />
            <span>Create Rule</span>
          </button>
        </div>
      </header>

      {/* Honest Supabase Migration / Sync Warning */}
      {(missingMigration || (cloudError && !isOffline)) && (
        <div
          role="alert"
          className="rules-surface border-[rgba(251,191,36,0.38)] bg-[rgba(120,53,15,0.16)] p-4 flex items-start gap-3"
        >
          <AlertTriangle size={18} className="text-amber-300 shrink-0 mt-0.5" />
          <div className="min-w-0 space-y-1 text-xs sm:text-sm">
            <p className="font-semibold text-[#F4EFFB]">
              {missingMigration ? 'Supabase migration pending' : 'Cloud sync notice'}
            </p>
            <p className="text-[#D4CBE4] leading-relaxed">{cloudError}</p>
          </div>
        </div>
      )}

      {/* ==================== SECTION 2: PERSONAL CODE OVERVIEW ==================== */}
      <section aria-label="Personal Code Overview" className="rules-overview-strip">
        <div className="rules-overview-cell">
          <span className="block text-xs tracking-wider uppercase text-[#A69BB8]">Total Rules</span>
          <strong className="block rules-font-mono text-2xl sm:text-3xl font-bold text-[#F4EFFB] mt-1">
            {summary.totalRules.toLocaleString()}
          </strong>
        </div>
        <div className="rules-overview-cell">
          <span className="block text-xs tracking-wider uppercase text-[#A69BB8]">Active Rules</span>
          <strong className="block rules-font-mono text-2xl sm:text-3xl font-bold text-[#C9B7F2] mt-1">
            {summary.activeRules.toLocaleString()}
          </strong>
        </div>
        <div className="rules-overview-cell">
          <span className="block text-xs tracking-wider uppercase text-[#A69BB8]">Lifetime Personal Points</span>
          <strong className="block rules-font-mono text-2xl sm:text-3xl font-bold text-[#A970FF] mt-1">
            {summary.totalPoints.toLocaleString()}
          </strong>
        </div>
        <div className="rules-overview-cell">
          <span className="block text-xs tracking-wider uppercase text-[#A69BB8]">Recorded Completions</span>
          <strong className="block rules-font-mono text-2xl sm:text-3xl font-bold text-[#F4EFFB] mt-1">
            {summary.totalCompletions.toLocaleString()}
          </strong>
        </div>
      </section>

      {/* Clean Chamber Navigation Tabs */}
      <nav className="rules-tab-bar" role="tablist" aria-label="THE RULES sections">
        {(
          [
            { id: 'command', label: 'The Seven Elements' },
            { id: 'rules', label: `Personal Rules (${summary.totalRules})` },
            { id: 'history', label: `Completion History (${summary.totalCompletions})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`rules-tab ${tab === item.id ? 'is-active' : ''}`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* ==================== COMMAND VIEW: RADIAL WHEEL + SELECTED ELEMENT ==================== */}
      {tab === 'command' && (
        <div className="space-y-0">
          {/* SECTION 3: SEVEN-ELEMENT RADIAL WHEEL */}
          <section className="rules-wheel-chamber" aria-labelledby="wheel-heading">
            <div className="rules-divider max-w-xl mx-auto mb-3 sm:mb-6">
              <span className="rules-diamond" aria-hidden="true" />
              <h2
                id="wheel-heading"
                className="rules-font-display text-xs sm:text-sm font-bold tracking-[0.18em] uppercase text-[#C9B7F2] whitespace-nowrap"
              >
                Seven-Element System
              </h2>
              <span className="rules-diamond" aria-hidden="true" />
            </div>

            <PersonalCodeWheel
              elements={summary.elements}
              selectedElementId={activeElementId}
              onSelectElement={setSelectedElementId}
              totalPoints={summary.totalPoints}
              totalRules={summary.totalRules}
              totalCompletions={summary.totalCompletions}
            />

            <p className="text-center text-xs text-[#7D7294] mt-4">
              Select any node on the wheel to inspect its rules, record completions, or customize its identity.
            </p>
          </section>

          {/* SECTION 4: SELECTED ELEMENT DETAILS (visually tethered to the wheel) */}
          {activeElementStats && (
            <div>
              <div
                className="rules-conduit-stem"
                style={{ '--rc-conduit-accent': activeElementStats.element.accentColor } as React.CSSProperties}
                aria-hidden="true"
              />
              <section
                aria-label={`Selected element: ${activeElementStats.element.name}`}
                className="rules-selected-panel p-5 sm:p-7 space-y-6"
                style={{ '--rc-panel-accent': activeElementStats.element.accentColor } as React.CSSProperties}
              >
                <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-start gap-4 min-w-0">
                    <span
                      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border"
                      style={{
                        color: activeElementStats.element.accentColor,
                        borderColor: `${activeElementStats.element.accentColor}70`,
                        backgroundColor: `${activeElementStats.element.accentColor}16`,
                      }}
                    >
                      <RulesIcon icon={activeElementStats.element.icon} size={24} />
                    </span>
                    <div className="min-w-0 space-y-1">
                      <span className="block text-xs rules-font-mono tracking-[0.14em] uppercase text-[#A69BB8]">
                        ELEMENT 0{activeElementStats.element.slot} · {activeElementStats.sharePercent}% OF CODE
                      </span>
                      <h2 className="rules-font-display text-2xl sm:text-3xl font-bold text-[#F4EFFB] break-words">
                        {activeElementStats.element.name}
                      </h2>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs rules-font-mono text-[#A69BB8]">
                        <span>
                          <b className="text-[#F4EFFB]">{activeElementStats.points.toLocaleString()}</b>{' '}
                          {activeElementStats.points === 1 ? 'point' : 'points'}
                        </span>
                        <span>
                          <b className="text-[#F4EFFB]">{activeElementStats.ruleCount}</b>{' '}
                          {activeElementStats.ruleCount === 1 ? 'rule' : 'rules'}
                        </span>
                        <span>
                          <b className="text-[#F4EFFB]">{activeElementStats.completionCount}</b> completions
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingElement(activeElementStats.element)}
                      className="rules-btn-secondary"
                    >
                      <SlidersHorizontal size={14} />
                      <span>Customize Element</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openCreateRule(activeElementStats.element.id)}
                      className="rules-btn-primary"
                    >
                      <Plus size={14} />
                      <span>New Rule</span>
                    </button>
                  </div>
                </div>

                {/* Progress bar in element color */}
                <div className="h-1.5 w-full rounded-sm bg-[rgba(244,239,251,0.06)] overflow-hidden">
                  <div
                    className="h-full rounded-sm transition-all duration-300"
                    style={{
                      width: `${activeElementStats.sharePercent > 0 ? Math.max(4, activeElementStats.sharePercent) : 0}%`,
                      backgroundColor: activeElementStats.element.accentColor,
                    }}
                  />
                </div>

                {/* Rules assigned directly to this element */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="rules-font-display text-sm font-bold tracking-[0.12em] uppercase text-[#C9B7F2]">
                      Assigned Rules ({selectedElementRules.length})
                    </h3>
                    {summary.rules.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setTab('rules')}
                        className="text-xs font-semibold text-[#A970FF] hover:text-[#C9B7F2] transition"
                      >
                        Manage All Rules →
                      </button>
                    )}
                  </div>

                  {selectedElementRules.length === 0 ? (
                    <div className="border border-dashed border-[rgba(201,183,242,0.18)] rounded-[4px] bg-[rgba(7,6,11,0.45)] p-6 text-center space-y-3">
                      <p className="text-sm text-[#A69BB8]">
                        No rules are assigned to <span className="text-[#F4EFFB] font-semibold">{activeElementStats.element.name}</span> yet.
                      </p>
                      <button
                        type="button"
                        onClick={() => openCreateRule(activeElementStats.element.id)}
                        className="rules-btn-secondary mx-auto"
                      >
                        <Plus size={14} />
                        <span>Add first rule to {activeElementStats.element.name}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {selectedElementRules.map(({ rule, completionCount, pointsEarned, lastCompletedAt }) => {
                        const isActive = rule.status === 'active';
                        const isBusy = Boolean(busyRuleIds[rule.id]);
                        const popToken = popTokens[rule.id];
                        return (
                          <article
                            key={rule.id}
                            className={`rules-rule-row p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between ${
                              isActive ? '' : 'opacity-70'
                            }`}
                            style={{ '--rc-rule-accent': activeElementStats.element.accentColor } as React.CSSProperties}
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-[#A69BB8] rules-font-mono">
                                <span>{completionCount} recorded</span>
                                <span aria-hidden="true">·</span>
                                <span>{pointsEarned} pts</span>
                                {lastCompletedAt && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>Last {formatRulesDate(lastCompletedAt)}</span>
                                  </>
                                )}
                                {!isActive && (
                                  <span className="text-[#7D7294] uppercase">Archived</span>
                                )}
                              </div>
                              <h4 className="text-base font-bold text-[#F4EFFB] leading-snug">{rule.title}</h4>
                              {rule.description && (
                                <p className="text-xs sm:text-sm text-[#A69BB8] line-clamp-2">{rule.description}</p>
                              )}
                            </div>

                            <div className="relative flex flex-wrap items-center gap-2 shrink-0">
                              {popToken && (
                                <span key={popToken} className="rules-point-pop" aria-live="polite">
                                  +1 POINT
                                </span>
                              )}
                              {isActive && (
                                <button
                                  type="button"
                                  onClick={() => void handleFollowRule(rule)}
                                  disabled={isBusy}
                                  className="rules-btn-follow flex-1 md:flex-none"
                                >
                                  <Check size={14} />
                                  <span>{isBusy ? 'Recording…' : 'I FOLLOWED THIS RULE'}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setViewingRuleId(rule.id)}
                                aria-label={`View details and history for ${rule.title}`}
                                className="rules-btn-secondary !px-3"
                              >
                                <History size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingRule(rule)}
                                aria-label={`Edit ${rule.title}`}
                                className="rules-btn-secondary !px-3"
                              >
                                <Pencil size={14} />
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {/* ==================== SECTION 5: PERSONAL RULES ==================== */}
      {tab === 'rules' && (
        <section className="space-y-5" aria-label="Personal rules management">
          <div className="rules-surface p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-5 relative">
              <Search size={16} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[#7D7294]" />
              <input
                type="search"
                className="rules-input rules-input-with-icon"
                placeholder="Search rules by title, description, or element…"
                value={ruleSearch}
                onChange={(e) => setRuleSearch(e.target.value)}
                aria-label="Search rules"
              />
            </div>

            <div className="md:col-span-3">
              <select
                className="rules-input"
                value={ruleElementFilter}
                onChange={(e) => setRuleElementFilter(e.target.value)}
                aria-label="Filter rules by element"
              >
                <option value="all">All Seven Elements</option>
                {elements.map((el) => (
                  <option key={el.id} value={el.id}>
                    {el.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4 flex items-center gap-1.5" role="group" aria-label="Filter by rule status">
              {(['active', 'archived', 'all'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setRuleStatusFilter(status)}
                  className={`flex-1 min-h-[44px] px-3 rounded-[3px] border text-xs font-semibold uppercase tracking-wider transition ${
                    ruleStatusFilter === status
                      ? 'border-[#A970FF] bg-[rgba(137,86,232,0.22)] text-[#F4EFFB]'
                      : 'border-[rgba(201,183,242,0.14)] bg-[rgba(7,6,11,0.55)] text-[#A69BB8] hover:text-[#F4EFFB]'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {filteredRules.length === 0 ? (
            <div className="rules-surface p-10 text-center space-y-4">
              <p className="rules-font-display text-lg font-bold text-[#F4EFFB]">
                {rules.length === 0 ? 'No personal rules defined yet' : 'No rules match the current filters'}
              </p>
              <p className="text-sm text-[#A69BB8] max-w-md mx-auto">
                {rules.length === 0
                  ? 'Every rule is bound to one of your seven elements. There are no daily requirements, resets, or penalties.'
                  : 'Clear your search or switch status filter to see more rules.'}
              </p>
              {rules.length === 0 ? (
                <button type="button" onClick={() => openCreateRule(activeElementId)} className="rules-btn-primary mx-auto">
                  <Plus size={15} />
                  <span>Create Your First Rule</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setRuleSearch('');
                    setRuleElementFilter('all');
                    setRuleStatusFilter('all');
                  }}
                  className="rules-btn-secondary mx-auto"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRules.map(({ rule, element, completionCount, pointsEarned, lastCompletedAt }) => {
                const accent = element?.accentColor ?? '#8956E8';
                const isActive = rule.status === 'active';
                const isBusy = Boolean(busyRuleIds[rule.id]);
                const popToken = popTokens[rule.id];
                return (
                  <article
                    key={rule.id}
                    className={`rules-rule-row p-5 space-y-4 ${isActive ? '' : 'opacity-75'}`}
                    style={{ '--rc-rule-accent': accent } as React.CSSProperties}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className="inline-flex items-center gap-1.5 font-semibold"
                            style={{ color: accent }}
                          >
                            <RulesIcon icon={element?.icon ?? 'compass'} size={13} />
                            <span>{element?.name ?? 'Unknown Element'}</span>
                          </span>
                          <span className="text-[rgba(201,183,242,0.28)]" aria-hidden="true">·</span>
                          <span className={`rules-font-mono uppercase ${isActive ? 'text-[#C9B7F2]' : 'text-[#7D7294]'}`}>
                            {isActive ? 'Active' : 'Archived'}
                          </span>
                        </div>
                        <h3 className="text-lg font-bold text-[#F4EFFB] leading-snug">{rule.title}</h3>
                        {rule.description && (
                          <p className="text-sm text-[#A69BB8] leading-relaxed">{rule.description}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-4 shrink-0 text-xs rules-font-mono text-[#A69BB8]">
                        <div>
                          <span className="block text-[#7D7294] uppercase">Points</span>
                          <b className="text-base text-[#F4EFFB]">{pointsEarned}</b>
                        </div>
                        <div>
                          <span className="block text-[#7D7294] uppercase">Logged</span>
                          <b className="text-base text-[#F4EFFB]">{completionCount}</b>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3 pt-3 border-t border-[rgba(201,183,242,0.1)] md:flex-row md:items-center md:justify-between">
                      <span className="text-xs text-[#7D7294]">
                        {lastCompletedAt ? `Last followed ${formatRulesTimestamp(lastCompletedAt)}` : 'Never recorded yet'}
                      </span>

                      <div className="relative flex flex-wrap items-center gap-2">
                        {popToken && (
                          <span key={popToken} className="rules-point-pop" aria-live="polite">
                            +1 POINT
                          </span>
                        )}
                        {isActive && (
                          <button
                            type="button"
                            onClick={() => void handleFollowRule(rule)}
                            disabled={isBusy}
                            className="rules-btn-follow"
                          >
                            <Check size={14} />
                            <span>{isBusy ? 'Recording…' : 'I FOLLOWED THIS RULE'}</span>
                          </button>
                        )}
                        <button type="button" onClick={() => setViewingRuleId(rule.id)} className="rules-btn-secondary">
                          <History size={14} />
                          <span>History</span>
                        </button>
                        <button type="button" onClick={() => setEditingRule(rule)} className="rules-btn-secondary">
                          <Pencil size={14} />
                          <span>Edit</span>
                        </button>
                        <button type="button" onClick={() => setArchivingRule(rule)} className="rules-btn-secondary">
                          {isActive ? <Archive size={14} /> : <ArchiveRestore size={14} />}
                          <span>{isActive ? 'Archive' : 'Reactivate'}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ==================== SECTION 6: COMPLETION HISTORY ==================== */}
      {tab === 'history' && (
        <section className="space-y-5" aria-label="Completion audit history">
          <div className="rules-surface p-4 sm:p-5 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-4 relative">
                <Search size={16} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[#7D7294]" />
                <input
                  type="search"
                  className="rules-input rules-input-with-icon"
                  placeholder="Search completion log…"
                  value={historyQuery}
                  onChange={(e) => setHistoryQuery(e.target.value)}
                  aria-label="Search history"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  className="rules-input"
                  value={historyElementFilter}
                  onChange={(e) => setHistoryElementFilter(e.target.value)}
                  aria-label="Filter history by element"
                >
                  <option value="all">All Elements</option>
                  {elements.map((el) => (
                    <option key={el.id} value={el.id}>
                      {el.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  className="rules-input"
                  value={historyRuleFilter}
                  onChange={(e) => setHistoryRuleFilter(e.target.value)}
                  aria-label="Filter history by rule"
                >
                  <option value="all">All Rules</option>
                  {rules.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  className="rules-input"
                  value={historySort}
                  onChange={(e) => setHistorySort(e.target.value as 'newest' | 'oldest' | 'rule_asc')}
                  aria-label="Sort history"
                >
                  <option value="newest">Newest</option>
                  <option value="oldest">Oldest</option>
                  <option value="rule_asc">Rule A–Z</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[rgba(201,183,242,0.1)] text-xs text-[#A69BB8]">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  className="rules-input rules-input-auto"
                  value={historyRuleStatus}
                  onChange={(e) => setHistoryRuleStatus(e.target.value as 'all' | PersonalRuleStatus)}
                  aria-label="Filter history by rule status"
                >
                  <option value="all">Active &amp; Archived</option>
                  <option value="active">Active Rules Only</option>
                  <option value="archived">Archived Rules Only</option>
                </select>

                <label className="inline-flex items-center gap-2 min-h-[38px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeReversed}
                    onChange={(e) => setIncludeReversed(e.target.checked)}
                    className="h-4 w-4 accent-[#8956E8]"
                  />
                  <span>Show reversed entries ({summary.totalReversedCompletions})</span>
                </label>
              </div>

              <span className="rules-font-mono">
                {filteredHistory.length} {filteredHistory.length === 1 ? 'record' : 'records'}
              </span>
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="rules-surface p-10 text-center space-y-2">
              <p className="rules-font-display text-lg font-bold text-[#F4EFFB]">No completion records yet</p>
              <p className="text-sm text-[#A69BB8]">
                Every time you follow a rule, a permanent timestamped +1 point entry is recorded here.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredHistory.map((entry) => {
                const el = elementById.get(entry.elementId);
                const rule = rules.find((r) => r.id === entry.ruleId);
                const isReversed = entry.reversedAt !== null;
                return (
                  <article
                    key={entry.id}
                    className={`rules-rule-row p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
                      isReversed ? 'opacity-65' : ''
                    }`}
                    style={{ '--rc-rule-accent': el?.accentColor ?? '#8956E8' } as React.CSSProperties}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className="inline-flex items-center gap-1.5 font-semibold"
                          style={{ color: el?.accentColor ?? '#C9B7F2' }}
                        >
                          <RulesIcon icon={el?.icon ?? 'compass'} size={13} />
                          <span>{el?.name ?? 'Element'}</span>
                        </span>
                        <span className="text-[rgba(201,183,242,0.28)]" aria-hidden="true">·</span>
                        <span className="rules-font-mono text-[#A69BB8]">
                          {formatRulesTimestamp(entry.completedAt)}
                        </span>
                        {rule?.status === 'archived' && (
                          <span className="text-[#7D7294] rules-font-mono">Archived rule</span>
                        )}
                      </div>

                      <p className={`text-sm font-semibold text-[#F4EFFB] ${isReversed ? 'line-through text-[#A69BB8]' : ''}`}>
                        {entry.ruleTitleSnapshot}
                      </p>

                      {isReversed && (
                        <p className="text-xs text-red-300/90">
                          Reversed {formatRulesTimestamp(entry.reversedAt!)}
                          {entry.reversalReason ? ` — ${entry.reversalReason}` : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`rules-font-mono text-sm font-bold ${
                          isReversed ? 'text-[#7D7294] line-through' : 'text-[#C9B7F2]'
                        }`}
                      >
                        +1 pt
                      </span>
                      {!isReversed && (
                        <button
                          type="button"
                          onClick={() => setReversingCompletion(entry)}
                          className="rules-btn-secondary !min-h-[38px] !px-3"
                          aria-label={`Reverse completion of ${entry.ruleTitleSnapshot}`}
                        >
                          <RotateCcw size={13} />
                          <span>Reverse</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ==================== MODALS ==================== */}
      <RuleEditorModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        elements={elements}
        defaultElementId={createDefaultElementId ?? undefined}
        onSave={handleCreateRule}
      />

      <RuleEditorModal
        open={Boolean(editingRule)}
        onClose={() => setEditingRule(null)}
        elements={elements}
        initialRule={editingRule}
        onSave={handleEditRule}
      />

      <ElementEditorModal
        open={Boolean(editingElement)}
        onClose={() => setEditingElement(null)}
        element={editingElement}
        currentPoints={
          editingElement
            ? summary.elements.find((e) => e.element.id === editingElement.id)?.points ?? 0
            : 0
        }
        ruleCount={
          editingElement
            ? summary.elements.find((e) => e.element.id === editingElement.id)?.ruleCount ?? 0
            : 0
        }
        onSave={handleSaveElement}
      />

      <ReverseCompletionModal
        open={Boolean(reversingCompletion)}
        onClose={() => setReversingCompletion(null)}
        completion={reversingCompletion}
        element={reversingCompletion ? elementById.get(reversingCompletion.elementId) : undefined}
        onConfirm={handleConfirmReverse}
      />

      <RulesModal
        open={Boolean(archivingRule)}
        onClose={() => setArchivingRule(null)}
        title={archivingRule?.status === 'active' ? 'Archive Personal Rule' : 'Reactivate Personal Rule'}
        subtitle={
          archivingRule?.status === 'active'
            ? 'Archiving stops new completions while keeping 100% of past points and completion history intact.'
            : 'Reactivating returns this rule to active status so you can record new completions.'
        }
        size="sm"
      >
        {archivingRule && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-[3px] border border-[rgba(201,183,242,0.16)] bg-[rgba(7,6,11,0.68)] text-sm font-semibold text-[#F4EFFB]">
              {archivingRule.title}
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
              <button type="button" onClick={() => setArchivingRule(null)} className="rules-btn-secondary">
                Cancel
              </button>
              <button type="button" onClick={() => void handleConfirmArchiveToggle()} className="rules-btn-primary">
                {archivingRule.status === 'active' ? 'Confirm Archive' : 'Confirm Reactivation'}
              </button>
            </div>
          </div>
        )}
      </RulesModal>

      <RulesModal
        open={Boolean(viewingRuleStats)}
        onClose={() => setViewingRuleId(null)}
        title={viewingRuleStats?.rule.title ?? 'Rule Details'}
        subtitle={
          viewingRuleStats?.element
            ? `Assigned to ${viewingRuleStats.element.name} · Created ${formatRulesDate(viewingRuleStats.rule.createdAt)}`
            : undefined
        }
        size="lg"
      >
        {viewingRuleStats && (
          <div className="space-y-5">
            {viewingRuleStats.rule.description && (
              <p className="text-sm text-[#D4CBE4] leading-relaxed">{viewingRuleStats.rule.description}</p>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-[3px] border border-[rgba(201,183,242,0.14)] bg-[rgba(7,6,11,0.6)]">
                <span className="block text-xs text-[#A69BB8]">Points</span>
                <strong className="rules-font-mono text-xl font-bold text-[#F4EFFB]">
                  {viewingRuleStats.pointsEarned}
                </strong>
              </div>
              <div className="p-3 rounded-[3px] border border-[rgba(201,183,242,0.14)] bg-[rgba(7,6,11,0.6)]">
                <span className="block text-xs text-[#A69BB8]">Completions</span>
                <strong className="rules-font-mono text-xl font-bold text-[#C9B7F2]">
                  {viewingRuleStats.completionCount}
                </strong>
              </div>
              <div className="p-3 rounded-[3px] border border-[rgba(201,183,242,0.14)] bg-[rgba(7,6,11,0.6)]">
                <span className="block text-xs text-[#A69BB8]">Status</span>
                <strong className="rules-font-mono text-base font-bold text-[#F4EFFB] capitalize">
                  {viewingRuleStats.rule.status}
                </strong>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold tracking-wider uppercase text-[#C9B7F2]">
                Recorded History ({viewingRuleHistory.length})
              </h3>
              {viewingRuleHistory.length === 0 ? (
                <p className="text-xs text-[#A69BB8] py-4">No completions recorded for this rule yet.</p>
              ) : (
                <ul className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                  {viewingRuleHistory.map((item) => {
                    const el = elementById.get(item.elementId);
                    const isRev = item.reversedAt !== null;
                    return (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 p-3 rounded-[3px] border border-[rgba(201,183,242,0.12)] bg-[rgba(7,6,11,0.55)] text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="rules-font-mono text-[#F4EFFB]">
                            {formatRulesTimestamp(item.completedAt)}
                          </p>
                          <p className="text-[#A69BB8]">
                            Credited to{' '}
                            <span style={{ color: el?.accentColor ?? '#C9B7F2' }}>{el?.name ?? 'Element'}</span>
                            {isRev ? ` · Reversed (${item.reversalReason ?? 'user'})` : ''}
                          </p>
                        </div>
                        <span className={`rules-font-mono font-bold shrink-0 ${isRev ? 'line-through text-[#7D7294]' : 'text-[#C9B7F2]'}`}>
                          +1 pt
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </RulesModal>
    </div>
  );
}
