import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Brain,
  Check,
  Download,
  History,
  Mic,
  MicOff,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { ViewId } from '../../lib/navigation';
import type {
  ShadowBriefing,
  ShadowChatMessage,
  ShadowContextSnapshot,
  ShadowMemoryItem,
  ShadowPreferences,
  ShadowPresenceState,
  ShadowProposedAction,
  ShadowProviderHealth,
  ShadowReaction,
  ShadowRoadmapMilestone,
} from '../../lib/shadow/types';
import { ShadowCore } from './ShadowCore';
import { isSttSupported, isTtsSupported } from '../../lib/shadow/voice';
import type { ShadowSyncStatus } from '../../lib/shadow/sync';

type PanelTab = 'chat' | 'briefing' | 'timeline' | 'memory';

interface ShadowPanelProps {
  open: boolean;
  initialTab?: PanelTab;
  presenceState: ShadowPresenceState;
  prefs: ShadowPreferences;
  health: ShadowProviderHealth;
  syncStatus: ShadowSyncStatus;
  context: ShadowContextSnapshot;
  messages: ShadowChatMessage[];
  memories: ShadowMemoryItem[];
  reactions: ShadowReaction[];
  dailyBriefing: ShadowBriefing;
  endOfDayReview: ShadowBriefing;
  weeklyReview: ShadowBriefing;
  roadmap: ShadowRoadmapMilestone[];
  speaking: boolean;
  speechPaused: boolean;
  listening: boolean;
  voiceError: string | null;
  reducedMotion?: boolean;
  onClose: () => void;
  onSendMessage: (text: string) => void;
  onToggleListen: (currentDraft: string, onDraft: (next: string) => void) => void;
  onStopListening: () => void;
  onSpeakText: (text: string) => void;
  onPauseSpeech: () => void;
  onResumeSpeech: () => void;
  onStopSpeech: () => void;
  onApproveAction: (action: ShadowProposedAction) => void;
  onNavigate: (view: ViewId) => void;
  onAddGoalMemory: (content: string) => boolean;
  onEditMemory: (id: string, newContent: string) => boolean;
  onDeleteMemory: (id: string) => void;
  onClearMemories: () => void;
  onClearMessages: () => void;
  onToggleMemoryEnabled: (enabled: boolean) => void;
  onExportData: () => void;
  onOpenOnboarding: () => void;
  onRefreshHealth: () => void;
  onSyncNow: () => void;
}

export function ShadowPanel({
  open,
  initialTab = 'chat',
  presenceState,
  prefs,
  health,
  syncStatus,
  context,
  messages,
  memories,
  reactions,
  dailyBriefing,
  endOfDayReview,
  weeklyReview,
  roadmap,
  speaking,
  speechPaused,
  listening,
  voiceError,
  reducedMotion = false,
  onClose,
  onSendMessage,
  onToggleListen,
  onStopListening,
  onSpeakText,
  onPauseSpeech,
  onResumeSpeech,
  onStopSpeech,
  onApproveAction,
  onNavigate,
  onAddGoalMemory,
  onEditMemory,
  onDeleteMemory,
  onClearMemories,
  onClearMessages,
  onToggleMemoryEnabled,
  onExportData,
  onOpenOnboarding,
  onRefreshHealth,
  onSyncNow,
}: ShadowPanelProps) {
  const [tab, setTab] = useState<PanelTab>(initialTab);
  const [draft, setDraft] = useState('');
  const [goalDraft, setGoalDraft] = useState('');
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [editingMemoryDraft, setEditingMemoryDraft] = useState('');
  const [goalFeedback, setGoalFeedback] = useState<string | null>(null);
  const [reviewKind, setReviewKind] = useState<'daily' | 'eod' | 'weekly'>('daily');
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const isAr = prefs.language === 'ar';

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (open && tab === 'chat') {
      scrollEndRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  }, [open, tab, messages.length, reducedMotion]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const activeBriefing = reviewKind === 'daily' ? dailyBriefing : reviewKind === 'eod' ? endOfDayReview : weeklyReview;
  const sttAvailable = isSttSupported();
  const ttsAvailable = isTtsSupported() && prefs.voice.ttsEnabled && prefs.voice.mode !== 'text-only';

  const healthLabel =
    health.status === 'configured'
      ? isAr ? 'ذكاء متصل' : 'AI Online'
      : health.status === 'offline'
        ? isAr ? 'غير متصل' : 'Offline'
        : isAr ? 'وضع محلي' : 'Local Coach';

  const healthTone =
    health.status === 'configured'
      ? 'border-[#3975E8]/50 bg-[#3975E8]/15 text-[#93C5FD]'
      : health.status === 'offline'
        ? 'border-white/15 bg-white/5 text-ink-300'
        : 'border-[#8C5CFF]/40 bg-[#8C5CFF]/12 text-[#C4B5FD]';

  const quickPrompts = isAr
    ? ['إيه أهم أولوية النهارده؟', 'راجع تدريبي', 'لخّص مذاكرتي', 'وضع قواعدي في THE RULES']
    : ['What should I focus on next?', 'Review my training', 'Summarize my study', 'Check THE RULES'];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    onStopListening();
    onSendMessage(clean);
    setDraft('');
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = goalDraft.trim();
    if (!clean) return;
    const ok = onAddGoalMemory(clean);
    if (ok) {
      setGoalDraft('');
      setGoalFeedback(isAr ? 'تم حفظ الهدف في الذاكرة.' : 'Goal saved to Shadow Memory.');
    } else {
      setGoalFeedback(isAr ? 'تعذر الحفظ — تجنب إدخال كلمات مرور أو أسرار.' : 'Could not save—avoid sensitive credentials or text under 3 chars.');
    }
    setTimeout(() => setGoalFeedback(null), 3000);
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-end sm:p-4 pointer-events-none"
      role="presentation"
    >
      <div
        className="pointer-events-auto fixed inset-0 bg-black/50 backdrop-blur-[2px] sm:hidden"
        onClick={onClose}
        aria-hidden="true"
      />
      <section
        role="dialog"
        aria-modal="false"
        aria-label="SHADOW Personal Companion"
        dir={isAr ? 'rtl' : 'ltr'}
        data-testid="shadow-panel"
        className="pointer-events-auto relative flex h-[86dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-[#8C5CFF]/35 bg-[#070B16]/98 text-ink-100 shadow-[0_24px_80px_rgba(0,0,0,0.72)] sm:h-[min(720px,calc(100dvh-2rem))] sm:max-w-[440px] sm:rounded-2xl"
      >
        {/* Top Accent Line */}
        <div className="h-[2px] w-full bg-gradient-to-r from-[#3975E8] via-[#8C5CFF] to-transparent" />

        {/* Header */}
        <header className="flex items-center justify-between gap-2.5 border-b border-white/[0.08] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <ShadowCore state={presenceState} size="sm" reducedMotion={reducedMotion} />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-bold tracking-[0.16em] text-ink-100">SHADOW</h2>
                <button
                  type="button"
                  onClick={onRefreshHealth}
                  title={health.detail}
                  className={`rounded-full border px-2 py-0.5 font-mono text-[10px] tracking-wide transition hover:opacity-90 ${healthTone}`}
                >
                  {healthLabel}
                </button>
              </div>
              <p className="truncate text-[11px] text-ink-400">
                {isAr
                  ? `${context.rankName} · السلسلة ${context.streak} يوم · ${context.currentView}`
                  : `${context.rankName} · ${context.streak}d streak · ${context.currentView}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {speaking && (
              <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-1.5 py-1">
                <button
                  type="button"
                  onClick={speechPaused ? onResumeSpeech : onPauseSpeech}
                  aria-label={speechPaused ? 'Resume speech' : 'Pause speech'}
                  className="rounded p-1 text-ink-200 hover:bg-white/10"
                >
                  {speechPaused ? <Play size={13} /> : <Pause size={13} />}
                </button>
                <button
                  type="button"
                  onClick={onStopSpeech}
                  aria-label="Stop speech"
                  className="rounded p-1 text-danger-400 hover:bg-white/10"
                >
                  <Square size={12} />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Shadow companion"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-ink-300 hover:border-white/25 hover:text-ink-100 transition"
            >
              <X size={16} />
            </button>
          </div>
        </header>

        {/* Sub-navigation */}
        <nav aria-label="Shadow workspace tabs" className="grid grid-cols-4 border-b border-white/[0.08] bg-ink-950/50 px-2 pt-1.5">
          {([
            { id: 'chat', label: isAr ? 'محادثة' : 'Chat', icon: Sparkles },
            { id: 'briefing', label: isAr ? 'الملخص' : 'Briefing', icon: Activity },
            { id: 'timeline', label: isAr ? 'الإنجازات' : 'Timeline', icon: History },
            { id: 'memory', label: isAr ? 'الذاكرة' : 'Memory', icon: Brain },
          ] as const).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center justify-center gap-1.5 border-b-2 px-1 py-2 text-[11px] font-semibold transition ${
                  active
                    ? 'border-[#8C5CFF] text-ink-100'
                    : 'border-transparent text-ink-400 hover:text-ink-200'
                }`}
              >
                <Icon size={13} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
          {tab === 'chat' && (
            <>
              {health.status !== 'configured' && (
                <div dir="ltr" className="rounded-xl border border-[#8C5CFF]/30 bg-[#8C5CFF]/10 px-3 py-2 text-left text-[11px] leading-relaxed text-ink-200">
                  {health.detail}
                </div>
              )}

              {messages.length === 0 ? (
                <div className="space-y-3 py-4 text-center">
                  <ShadowCore state={presenceState} size="lg" reducedMotion={reducedMotion} className="mx-auto" />
                  <p className="font-display text-base font-bold text-ink-100">
                    {isAr ? 'مستعد لمرافقتك.' : 'Ready when you are.'}
                  </p>
                  <p className="mx-auto max-w-xs text-xs leading-relaxed text-ink-400">
                    {isAr
                      ? 'اسألني عن مهامك، تدريبك، مذاكرتك، أو قواعدك الشخصية في THE RULES.'
                      : 'Ask about your quests, 6-day training, Study plan, or THE RULES. Every figure comes strictly from your actual records.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    return (
                      <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                        <div
                          dir={msg.language === 'ar' ? 'rtl' : 'ltr'}
                          className={`max-w-[88%] rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${
                            isUser
                              ? 'border-[#3975E8]/40 bg-[#3975E8]/15 text-ink-100'
                              : 'border-white/[0.08] bg-[#101627] text-ink-200'
                          }`}
                        >
                          <p className="whitespace-pre-wrap">{msg.text}</p>

                          {!isUser && msg.proposedActions && msg.proposedActions.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {msg.proposedActions.map((act) => (
                                <button
                                  key={act.id}
                                  type="button"
                                  onClick={() => onApproveAction(act)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#8C5CFF]/45 bg-[#8C5CFF]/15 px-2.5 py-1 text-[11px] font-medium text-[#D8CCFF] hover:bg-[#8C5CFF]/25 transition"
                                >
                                  <span>{act.label}</span>
                                  <ArrowUpRight size={12} />
                                </button>
                              ))}
                            </div>
                          )}

                          {!isUser && (
                            <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] font-mono text-ink-500">
                              <span>
                                {msg.source === 'ai'
                                  ? 'AI'
                                  : msg.source === 'achievement'
                                    ? isAr ? 'إنجاز' : 'EVENT'
                                    : isAr ? 'تحليل محلي' : 'LOCAL COACH'}
                              </span>
                              {ttsAvailable && (
                                <button
                                  type="button"
                                  onClick={() => onSpeakText(msg.text)}
                                  className="inline-flex items-center gap-1 text-ink-400 hover:text-ink-100 transition"
                                >
                                  <Volume2 size={11} />
                                  <span>{isAr ? 'استمع' : 'Speak'}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={scrollEndRef} />
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 pt-1">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => onSendMessage(prompt)}
                    className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-ink-300 hover:border-[#8C5CFF]/50 hover:text-ink-100 transition"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </>
          )}

          {tab === 'briefing' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-white/[0.08] bg-ink-950/70 p-1">
                {([
                  { id: 'daily', label: isAr ? 'اليومي' : 'Daily' },
                  { id: 'eod', label: isAr ? 'نهاية اليوم' : 'Evening' },
                  { id: 'weekly', label: isAr ? 'الأسبوعي' : 'Weekly' },
                ] as const).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setReviewKind(item.id)}
                    className={`rounded-md py-1.5 text-[11px] font-semibold transition ${
                      reviewKind === item.id ? 'bg-[#8C5CFF]/25 text-ink-100' : 'text-ink-400 hover:text-ink-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0D1322] p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-ink-100">{activeBriefing.headline}</h3>
                  {ttsAvailable && (
                    <button
                      type="button"
                      onClick={() => onSpeakText(`${activeBriefing.summary} ${activeBriefing.nextStep}`)}
                      className="rounded-lg border border-white/10 p-1.5 text-ink-300 hover:text-ink-100"
                      aria-label="Read briefing aloud"
                    >
                      <Volume2 size={13} />
                    </button>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-ink-200">{activeBriefing.summary}</p>
                <div className="space-y-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-ink-400">
                    {isAr ? 'مؤشرات فعلية' : 'Verified Signals'}
                  </span>
                  <ul className="space-y-1 text-xs text-ink-300">
                    {activeBriefing.highlights.map((h) => (
                      <li key={h}>• {h}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#8C5CFF]">
                    {isAr ? 'الأولويات' : 'Priorities'}
                  </span>
                  <ul className="space-y-1 text-xs text-ink-200">
                    {activeBriefing.priorities.map((p) => (
                      <li key={p}>→ {p}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg border border-[#3975E8]/35 bg-[#3975E8]/10 px-3 py-2 text-xs text-ink-100">
                  <strong className="font-semibold">{isAr ? 'الخطوة التالية: ' : 'Next step: '}</strong>
                  {activeBriefing.nextStep}
                </div>
                <p className="text-[10px] text-ink-500">{activeBriefing.dataBasis}</p>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="font-mono text-[11px] uppercase tracking-wider text-ink-300">
                    {isAr ? 'خارطة التطور' : 'Development Roadmap'}
                  </h4>
                  <button
                    type="button"
                    onClick={onOpenOnboarding}
                    className="text-[11px] font-medium text-[#8C5CFF] hover:text-[#C4B5FD]"
                  >
                    {isAr ? 'تخصيص الأهداف' : 'Adjust setup'}
                  </button>
                </div>
                {roadmap.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onNavigate(m.targetView);
                      onClose();
                    }}
                    className="block w-full rounded-xl border border-white/[0.08] bg-ink-950/60 p-3 text-start hover:border-[#8C5CFF]/40 transition"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-ink-100 flex items-center gap-1.5">
                        {m.status === 'completed' && <Check size={13} className="text-[#8C5CFF]" />}
                        {m.title}
                      </span>
                      <span className="font-mono text-[10px] text-ink-400 tabular-nums">{m.progressPct}%</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-400">{m.detail}</p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#3975E8] to-[#8C5CFF]"
                        style={{ width: `${Math.max(m.progressPct, 3)}%` }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'timeline' && (
            <div className="space-y-2.5">
              {reactions.length === 0 ? (
                <div className="rounded-xl border border-white/[0.08] bg-ink-950/60 p-5 text-center space-y-2">
                  <p className="text-xs font-semibold text-ink-200">
                    {isAr ? 'لا توجد إنجازات مسجّلة بعد.' : 'No reactions recorded yet.'}
                  </p>
                  <p className="text-[11px] text-ink-400">
                    {isAr
                      ? 'بمجرد إكمال مهمة أو تمرين أو جلسة مذاكرة أو قاعدة شخصية، سيظهر رد Shadow هنا فورًا.'
                      : 'Complete a quest, workout, study session, or Personal Rule—Shadow logs verified reactions here immediately.'}
                  </p>
                </div>
              ) : (
                reactions.map((rxn) => (
                  <article
                    key={rxn.id}
                    dir={rxn.language === 'ar' ? 'rtl' : 'ltr'}
                    className="rounded-xl border border-white/[0.08] bg-[#0D1322] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-ink-400">
                      <span className="uppercase text-[#8C5CFF]">
                        {rxn.sourceModule} · {rxn.importance.replace('_', ' ')}
                      </span>
                      <span>{new Date(rxn.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-ink-200">{rxn.text}</p>
                    {ttsAvailable && (
                      <button
                        type="button"
                        onClick={() => onSpeakText(rxn.text)}
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-ink-400 hover:text-ink-100"
                      >
                        <Volume2 size={11} />
                        <span>{isAr ? 'استمع' : 'Speak'}</span>
                      </button>
                    )}
                  </article>
                ))
              )}
            </div>
          )}

          {tab === 'memory' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-ink-950/60 p-3">
                <div>
                  <p className="text-xs font-semibold text-ink-100">
                    {isAr ? 'الذاكرة طويلة المدى' : 'Long-Term Memory'}
                  </p>
                  <p className="text-[11px] text-ink-400">
                    {isAr ? 'تحفظ أهدافك وتفضيلاتك بدون تخزين أسرار.' : 'Stores goals & coaching context (never passwords or keys).'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.memoryEnabled}
                  onClick={() => onToggleMemoryEnabled(!prefs.memoryEnabled)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                    prefs.memoryEnabled ? 'bg-[#8C5CFF] text-white' : 'bg-white/10 text-ink-400'
                  }`}
                >
                  {prefs.memoryEnabled ? (isAr ? 'مفعّل' : 'On') : isAr ? 'متوقف' : 'Off'}
                </button>
              </div>

              <form onSubmit={handleSaveGoal} className="space-y-1.5">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={goalDraft}
                    onChange={(e) => setGoalDraft(e.target.value)}
                    maxLength={240}
                    placeholder={isAr ? 'أضف هدفًا شخصيًا للذاكرة…' : 'Add a personal goal for Shadow…'}
                    className="min-w-0 flex-1 rounded-lg border border-white/12 bg-ink-950/80 px-3 py-2 text-xs text-ink-100 placeholder:text-ink-500 focus:border-[#8C5CFF] focus:outline-none"
                  />
                  <button type="submit" className="btn-primary !min-h-[36px] px-3 text-xs shrink-0">
                    {isAr ? 'حفظ' : 'Save'}
                  </button>
                </div>
                {goalFeedback && <p className="text-[11px] text-accent-400">{goalFeedback}</p>}
              </form>

              <div dir="ltr" className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-ink-950/60 px-3 py-2 text-[11px]">
                <span className="min-w-0 truncate text-ink-300">
                  Sync:{' '}
                  <strong className="font-mono text-[#C4B5FD]">
                    {syncStatus.state.replace('_', ' ')}
                    {syncStatus.pendingCount > 0 ? ` (${syncStatus.pendingCount})` : ''}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={onSyncNow}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/10 px-2 py-1 text-[10px] font-medium text-ink-200 hover:border-[#8C5CFF]/50"
                >
                  <RefreshCw size={11} className={syncStatus.state === 'syncing' ? 'animate-spin' : ''} />
                  <span>Sync</span>
                </button>
              </div>

              <div className="space-y-2">
                {memories.length === 0 ? (
                  <p className="rounded-xl border border-white/[0.08] bg-ink-950/50 p-4 text-center text-xs text-ink-400">
                    {isAr ? 'لا توجد ذكريات محفوظة حاليًا.' : 'No memories saved yet.'}
                  </p>
                ) : (
                  memories.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl border border-white/[0.08] bg-[#0D1322] p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-[#3975E8]">
                            {m.layer.replace('_', ' ')} · {m.category}
                          </span>
                          {editingMemoryId === m.id ? (
                            <div className="mt-1.5 space-y-2">
                              <textarea
                                rows={2}
                                maxLength={500}
                                value={editingMemoryDraft}
                                onChange={(e) => setEditingMemoryDraft(e.target.value)}
                                aria-label="Edit memory content"
                                className="w-full rounded-lg border border-[#8C5CFF]/50 bg-ink-950 px-2.5 py-1.5 text-xs text-ink-100 focus:outline-none"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const ok = onEditMemory(m.id, editingMemoryDraft);
                                    if (ok) {
                                      setEditingMemoryId(null);
                                      setEditingMemoryDraft('');
                                      setGoalFeedback(isAr ? 'تم تحديث الذاكرة.' : 'Memory updated.');
                                    } else {
                                      setGoalFeedback(isAr ? 'تعذر التحديث — تجنب كلمات المرور أو الأسرار.' : 'Update rejected—avoid sensitive credentials or text under 3 chars.');
                                    }
                                    setTimeout(() => setGoalFeedback(null), 3000);
                                  }}
                                  className="btn-primary !min-h-[30px] px-2.5 text-[11px]"
                                >
                                  {isAr ? 'حفظ' : 'Save'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMemoryId(null);
                                    setEditingMemoryDraft('');
                                  }}
                                  className="btn-ghost !min-h-[30px] px-2.5 text-[11px]"
                                >
                                  {isAr ? 'إلغاء' : 'Cancel'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="mt-0.5 text-xs text-ink-200">{m.content}</p>
                          )}
                        </div>
                        {editingMemoryId !== m.id && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMemoryId(m.id);
                                setEditingMemoryDraft(m.content);
                              }}
                              aria-label="Edit memory"
                              className="rounded p-1 text-ink-400 hover:bg-white/10 hover:text-ink-100"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteMemory(m.id)}
                              aria-label="Delete memory"
                              className="rounded p-1 text-ink-400 hover:bg-white/10 hover:text-danger-400"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={onExportData}
                  className="btn-ghost !min-h-[34px] px-3 text-[11px]"
                >
                  <Download size={12} />
                  <span>{isAr ? 'تصدير' : 'Export'}</span>
                </button>
                <button
                  type="button"
                  onClick={onClearMessages}
                  className="btn-ghost !min-h-[34px] px-3 text-[11px]"
                >
                  {isAr ? 'مسح المحادثة' : 'Clear Chat'}
                </button>
                <button
                  type="button"
                  onClick={onClearMemories}
                  className="btn-ghost !min-h-[34px] px-3 text-[11px] text-danger-400 hover:border-danger-500/40"
                >
                  {isAr ? 'مسح الذاكرة' : 'Clear Memories'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Chat Composer */}
        {tab === 'chat' && (
          <form onSubmit={handleSubmit} className="border-t border-white/[0.08] bg-[#060912] p-3 space-y-1.5">
            {voiceError && (
              <p className="text-[11px] text-danger-400" role="alert">
                {voiceError}
              </p>
            )}
            <div className="flex items-end gap-2">
              {sttAvailable && (
                <button
                  type="button"
                  onClick={() => onToggleListen(draft, setDraft)}
                  aria-label={listening ? 'Stop voice recording' : 'Start voice input'}
                  aria-pressed={listening}
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition ${
                    listening
                      ? 'border-danger-500 bg-danger-500/20 text-danger-300'
                      : 'border-white/12 bg-ink-950 text-ink-300 hover:border-[#8C5CFF]/60 hover:text-ink-100'
                  }`}
                >
                  {listening ? <MicOff size={16} /> : <Mic size={16} />}
                </button>
              )}
              <textarea
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit(e);
                  }
                }}
                placeholder={
                  listening
                    ? isAr ? 'جارٍ الاستماع… يمكنك التعديل قبل الإرسال' : 'Listening… edit before sending'
                    : isAr ? 'اكتب رسالتك إلى Shadow…' : 'Message Shadow…'
                }
                maxLength={1500}
                className="min-h-[40px] max-h-28 flex-1 resize-none rounded-xl border border-white/12 bg-ink-950/90 px-3 py-2.5 text-xs text-ink-100 placeholder:text-ink-500 focus:border-[#8C5CFF] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                aria-label="Send message to Shadow"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#8C5CFF] text-white transition hover:bg-[#7A49F0] disabled:opacity-40"
              >
                <Send size={15} />
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
