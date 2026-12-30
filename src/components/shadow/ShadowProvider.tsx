import {
  Suspense,
  createContext,
  lazy,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '../../lib/auth';
import { useStore } from '../../store/useStore';
import { getNextRank, getRankByXp } from '../../data/ranks';
import type { ViewId } from '../../lib/navigation';
import type {
  ShadowAchievementEvent,
  ShadowChatMessage,
  ShadowContextSnapshot,
  ShadowDeviceSubscription,
  ShadowMemoryItem,
  ShadowPreferences,
  ShadowPresenceState,
  ShadowProposedAction,
  ShadowProviderHealth,
  ShadowReaction,
} from '../../lib/shadow/types';
import { createDefaultShadowPreferences, getShadowGreeting } from '../../lib/shadow/personality';
import {
  SHADOW_ACHIEVEMENT_DOM_EVENT,
  buildReactionFromEvent,
  emitShadowAchievement,
  shouldReactToAchievement,
} from '../../lib/shadow/events';
import {
  clearUserMemories,
  createMemoryItem,
  deleteMemoryById,
  retrieveRelevantMemories,
  upsertMemoryItem,
} from '../../lib/shadow/memory';
import {
  buildDailyBriefing,
  buildDevelopmentRoadmap,
  buildEndOfDayReview,
  buildHonestLocalCoachingReply,
  buildWeeklyReview,
  validateProposedAction,
} from '../../lib/shadow/coaching';
import {
  checkShadowAiHealth,
  requestShadowAiChat,
} from '../../lib/shadow/aiClient';
import {
  loadProcessedEventKeys,
  loadShadowDevices,
  loadShadowMemories,
  loadShadowMessages,
  loadShadowPreferences,
  loadShadowReactions,
  saveProcessedEventKeys,
  saveShadowDevices,
  saveShadowMemories,
  saveShadowMessages,
  saveShadowPreferences,
  saveShadowReactions,
  exportShadowDataPayload,
} from '../../lib/shadow/storage';
import {
  pauseShadowSpeech,
  resumeShadowSpeech,
  speakShadowText,
  startShadowListening,
  stopShadowSpeech,
  type SttController,
} from '../../lib/shadow/voice';
import { readLocalPersonalCompletions, readLocalPersonalElements, readLocalPersonalRules } from '../../lib/rules';
import { readLocalStudyRevisions, readLocalStudySubjects, readLocalStudyTasks } from '../../lib/study';
import { todayStr } from '../../store/defaults';
import { ShadowLauncher } from './ShadowLauncher';
import { ShadowToast } from './ShadowToast';
import { ShadowOnboardingModal } from './ShadowOnboardingModal';
import { toast } from '../ui/Toast';

const ShadowPanel = lazy(() => import('./ShadowPanel').then((m) => ({ default: m.ShadowPanel })));

interface ShadowContextValue {
  prefs: ShadowPreferences;
  presenceState: ShadowPresenceState;
  health: ShadowProviderHealth;
  memories: ShadowMemoryItem[];
  reactions: ShadowReaction[];
  devices: ShadowDeviceSubscription[];
  openPanel: (tab?: 'chat' | 'briefing' | 'timeline' | 'memory') => void;
  openOnboarding: () => void;
  updatePrefs: (patch: Partial<ShadowPreferences>) => void;
  registerDevice: (device: ShadowDeviceSubscription) => void;
  removeDevice: (deviceId: string) => void;
  clearMemories: () => void;
  clearMessages: () => void;
  exportData: () => void;
  speakSample: () => void;
  refreshHealth: () => void;
}

const ShadowContext = createContext<ShadowContextValue | null>(null);

export function useShadow(): ShadowContextValue {
  const ctx = useContext(ShadowContext);
  if (!ctx) {
    throw new Error('useShadow must be used inside ShadowProvider');
  }
  return ctx;
}

interface ShadowProviderProps {
  currentView: ViewId;
  onNavigate: (view: ViewId) => void;
  children: ReactNode;
}

const DEFAULT_HEALTH: ShadowProviderHealth = {
  status: 'unknown',
  provider: 'gemini',
  model: null,
  checkedAt: null,
  detail: 'Checking AI provider availability…',
};

export function ShadowProvider({ currentView, onNavigate, children }: ShadowProviderProps) {
  const { user } = useAuth();
  const { state } = useStore();
  const userId = user?.id ?? null;
  const reducedMotion = Boolean(state.accessibility?.reducedMotion);

  const [prefs, setPrefs] = useState<ShadowPreferences>(() => loadShadowPreferences(userId));
  const [messages, setMessages] = useState<ShadowChatMessage[]>(() => loadShadowMessages(userId));
  const [memories, setMemories] = useState<ShadowMemoryItem[]>(() => loadShadowMemories(userId));
  const [reactions, setReactions] = useState<ShadowReaction[]>(() => loadShadowReactions(userId));
  const [devices, setDevices] = useState<ShadowDeviceSubscription[]>(() => loadShadowDevices(userId));
  const processedKeysRef = useRef<Set<string>>(new Set(loadProcessedEventKeys(userId)));

  const [panelOpen, setPanelOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<'chat' | 'briefing' | 'timeline' | 'memory'>('chat');
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [activeToast, setActiveToast] = useState<ShadowReaction | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [presenceState, setPresenceState] = useState<ShadowPresenceState>('idle');
  const [health, setHealth] = useState<ShadowProviderHealth>(DEFAULT_HEALTH);

  const [speaking, setSpeaking] = useState(false);
  const [speechPaused, setSpeechPaused] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [rulesTick, setRulesTick] = useState(0);

  const sttRef = useRef<SttController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  // Reload strictly scoped Shadow records whenever the authenticated user changes
  useEffect(() => {
    setPrefs(userId ? loadShadowPreferences(userId) : createDefaultShadowPreferences());
    setMessages(loadShadowMessages(userId));
    setMemories(loadShadowMemories(userId));
    setReactions(loadShadowReactions(userId));
    setDevices(loadShadowDevices(userId));
    processedKeysRef.current = new Set(loadProcessedEventKeys(userId));
    setActiveToast(null);
    setUnreadCount(0);
    setPanelOpen(false);
    stopShadowSpeech();
    sttRef.current?.abort();
  }, [userId]);

  // Listen for Rules state updates so Shadow's context stays accurate without mounting duplicate hooks
  useEffect(() => {
    const onRulesUpdate = () => setRulesTick((t) => t + 1);
    window.addEventListener('stryven-rules-state-updated', onRulesUpdate);
    return () => window.removeEventListener('stryven-rules-state-updated', onRulesUpdate);
  }, []);

  // Track online/offline transitions honestly
  useEffect(() => {
    const updateNet = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setPresenceState('offline');
        setHealth((prev) => ({
          ...prev,
          status: 'offline',
          detail: 'Device is offline. Local context coaching remains available.',
        }));
      } else {
        setPresenceState((prev) => (prev === 'offline' ? 'idle' : prev));
        void checkShadowAiHealth().then(setHealth);
      }
    };
    window.addEventListener('online', updateNet);
    window.addEventListener('offline', updateNet);
    return () => {
      window.removeEventListener('online', updateNet);
      window.removeEventListener('offline', updateNet);
    };
  }, []);

  const refreshHealth = useCallback(() => {
    void checkShadowAiHealth().then(setHealth);
  }, []);

  // Lazy health check on panel open or initial sign-in
  useEffect(() => {
    if (!userId || !prefs.enabled) return;
    if (panelOpen || health.status === 'unknown') {
      refreshHealth();
    }
  }, [userId, prefs.enabled, panelOpen, health.status, refreshHealth]);

  const contextSnapshot = useMemo<ShadowContextSnapshot>(() => {
    const rank = getRankByXp(state.xp);
    const nextRank = getNextRank(state.xp);
    const today = todayStr();
    const enabledMain = state.mainTasks.filter((t) => t.enabled);
    const completedMain = enabledMain.filter((t) => Boolean(state.coreCompleted[t.id]));
    const pendingMain = enabledMain.filter((t) => !state.coreCompleted[t.id]);

    const scopeKey = userId ?? 'local';
    const elements = userId ? readLocalPersonalElements(userId) : [];
    const rulesList = userId ? readLocalPersonalRules(userId) : [];
    const completions = userId ? readLocalPersonalCompletions(userId).filter((c) => !c.reversedAt) : [];
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayRuleCount = completions.filter((c) => c.completedAt >= todayStart.getTime()).length;

    const subjects = readLocalStudySubjects(scopeKey).filter((s) => !s.archived);
    const studyTasks = readLocalStudyTasks(scopeKey);
    const revisions = readLocalStudyRevisions(scopeKey);
    const pendingStudyTasks = studyTasks.filter((t) => t.status === 'pending');
    const overdueStudyTasks = pendingStudyTasks.filter((t) => t.dueDate && t.dueDate < today);
    const dueRevisions = revisions.filter((r) => r.nextReviewDate <= today);
    const studySessions = state.studySessions ?? [];
    const todayStudySeconds = studySessions
      .filter((s) => s.dateKey === today)
      .reduce((acc, s) => acc + s.durationSeconds, 0);

    // Reference rulesTick cleanly so memo recomputes on rule completions
    void rulesTick;

    return {
      userId: userId ?? '',
      username: state.username || 'Hunter',
      currentView,
      xp: state.xp,
      level: state.level,
      rankName: rank.name,
      rankId: rank.id,
      nextRankName: nextRank?.name ?? null,
      xpToNextRank: nextRank ? Math.max(0, nextRank.xpRequired - state.xp) : 0,
      dailyXp: state.dailyXp,
      dailyCap: state.dailyCap,
      streak: state.streak,
      bestStreak: state.bestStreak,
      streakShield: state.streakShield,
      quests: {
        activeCount: enabledMain.length,
        completedToday: completedMain.length,
        pendingTitles: pendingMain.slice(0, 5).map((t) => t.label),
        completedTitles: completedMain.slice(0, 5).map((t) => t.label),
      },
      training: {
        workoutsCompletedToday: state.workoutsCompletedToday,
        totalSessions: state.workoutSessions.length,
        totalMinutes: Math.round(state.totalWorkoutSeconds / 60),
        lastWorkoutDate: state.lastWorkoutDate,
        todaySplitName: 'Training Split',
        todayExerciseCount:
          (state.workouts.push?.length ?? 0) +
          (state.workouts.pull?.length ?? 0) +
          (state.workouts.leg?.length ?? 0),
      },
      study: {
        subjectCount: subjects.length,
        pendingTaskCount: pendingStudyTasks.length,
        overdueTaskCount: overdueStudyTasks.length,
        dueRevisionCount: dueRevisions.length,
        todayMinutes: Math.round(todayStudySeconds / 60),
        dailyGoalMinutes: state.studyGoals?.dailyTargetMinutes ?? 60,
        totalSessions: studySessions.length,
        topSubjects: subjects.slice(0, 4).map((s) => s.title),
      },
      rules: {
        elementCount: elements.length,
        activeRuleCount: rulesList.filter((r) => r.status === 'active').length,
        totalCompletions: completions.length,
        todayCompletions: todayRuleCount,
        recentRuleTitles: rulesList.slice(0, 4).map((r) => r.title),
      },
      privacy: {
        showOnLeaderboard: state.privacy?.showOnLeaderboard ?? true,
      },
      capturedAt: Date.now(),
    };
  }, [state, userId, currentView, rulesTick]);

  const speakTextInternal = useCallback(
    (text: string) => {
      const currentPrefs = prefsRef.current;
      setVoiceError(null);
      const started = speakShadowText({
        text,
        language: currentPrefs.language,
        voicePrefs: currentPrefs.voice,
        onStart: () => {
          setSpeaking(true);
          setSpeechPaused(false);
          setPresenceState('speaking');
        },
        onEnd: () => {
          setSpeaking(false);
          setSpeechPaused(false);
          setPresenceState('idle');
        },
        onError: (reason) => {
          setSpeaking(false);
          setSpeechPaused(false);
          setPresenceState('idle');
          setVoiceError(reason);
        },
      });
      if (!started) {
        setSpeaking(false);
      }
    },
    [],
  );

  // Listen to verified STRYVEN achievement events & existing rank-up event
  useEffect(() => {
    if (!userId) return;

    const handleEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<ShadowAchievementEvent>).detail;
      if (!detail || detail.userId !== userId) return;
      const curPrefs = prefsRef.current;
      if (!shouldReactToAchievement(detail, curPrefs, processedKeysRef.current)) return;

      processedKeysRef.current.add(detail.idempotencyKey);
      saveProcessedEventKeys(userId, Array.from(processedKeysRef.current));

      const reaction = buildReactionFromEvent(detail, curPrefs);
      setReactions((prev) => {
        const next = [reaction, ...prev].slice(0, 200);
        saveShadowReactions(userId, next);
        return next;
      });

      const chatMsg: ShadowChatMessage = {
        id: `msg-${reaction.id}`,
        conversationId: 'main',
        userId,
        role: 'shadow',
        text: reaction.text,
        language: reaction.language,
        createdAt: reaction.createdAt,
        source: 'achievement',
        moduleContext: detail.sourceModule === 'progression' ? 'profile' : detail.sourceModule,
      };
      setMessages((prev) => {
        const next = [...prev, chatMsg].slice(-120);
        saveShadowMessages(userId, next);
        return next;
      });

      setActiveToast(reaction);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setActiveToast(null), detail.importance === 'rank_up' ? 9000 : 6000);

      setPresenceState(
        detail.importance === 'rank_up' || detail.importance === 'major' || detail.importance === 'significant'
          ? 'celebrating'
          : 'responding',
      );
      window.setTimeout(() => setPresenceState((p) => (p === 'celebrating' || p === 'responding' ? 'idle' : p)), 2800);

      if (!panelOpen) setUnreadCount((c) => c + 1);
      if (curPrefs.voice.spokenAchievements && curPrefs.voice.ttsEnabled && curPrefs.voice.mode !== 'text-only') {
        speakTextInternal(reaction.text);
      }
    };

    const handleRankUp = (ev: Event) => {
      const detail = (ev as CustomEvent<{ rank?: { id: string; name: string }; xp?: number }>).detail;
      if (!detail?.rank?.id) return;
      emitShadowAchievement({
        userId,
        eventType: 'rank_up',
        sourceModule: 'progression',
        recordId: detail.rank.id,
        title: detail.rank.name,
        deliveryStatus: 'confirmed',
        metadata: { xp: detail.xp ?? 0 },
      });
    };

    window.addEventListener(SHADOW_ACHIEVEMENT_DOM_EVENT, handleEvent);
    window.addEventListener('stryven:rank-up', handleRankUp);
    return () => {
      window.removeEventListener(SHADOW_ACHIEVEMENT_DOM_EVENT, handleEvent);
      window.removeEventListener('stryven:rank-up', handleRankUp);
    };
  }, [userId, panelOpen, speakTextInternal]);

  const updatePrefs = useCallback(
    (patch: Partial<ShadowPreferences>) => {
      setPrefs((prev) => {
        const next: ShadowPreferences = {
          ...prev,
          ...patch,
          voice: patch.voice ? { ...prev.voice, ...patch.voice } : prev.voice,
          reactions: patch.reactions ? { ...prev.reactions, ...patch.reactions } : prev.reactions,
          notifications: patch.notifications ? { ...prev.notifications, ...patch.notifications } : prev.notifications,
          proactive: patch.proactive ? { ...prev.proactive, ...patch.proactive } : prev.proactive,
          updatedAt: Date.now(),
        };
        saveShadowPreferences(userId, next);
        return next;
      });
    },
    [userId],
  );

  const openPanel = useCallback(
    (tab: 'chat' | 'briefing' | 'timeline' | 'memory' = 'chat') => {
      setPanelTab(tab);
      setPanelOpen(true);
      setUnreadCount(0);
      setActiveToast(null);
      if (messages.length === 0 && userId) {
        const greet: ShadowChatMessage = {
          id: `msg-greet-${Date.now()}`,
          conversationId: 'main',
          userId,
          role: 'shadow',
          text: getShadowGreeting({
            username: state.username || 'Hunter',
            language: prefsRef.current.language,
            arabicDialect: prefsRef.current.arabicDialect,
          }),
          language: prefsRef.current.language,
          createdAt: Date.now(),
          source: 'local_coach',
          moduleContext: currentView,
        };
        setMessages([greet]);
        saveShadowMessages(userId, [greet]);
      }
    },
    [messages.length, userId, state.username, currentView],
  );

  const handleSendMessage = useCallback(
    async (text: string) => {
      if (!userId) return;
      const curPrefs = prefsRef.current;
      const userMsg: ShadowChatMessage = {
        id: `msg-u-${Date.now()}`,
        conversationId: 'main',
        userId,
        role: 'user',
        text,
        language: curPrefs.language,
        createdAt: Date.now(),
        source: 'user',
        moduleContext: currentView,
      };
      const nextHistory = [...messages, userMsg].slice(-120);
      setMessages(nextHistory);
      saveShadowMessages(userId, nextHistory);
      setPresenceState('thinking');

      const relevantMemories = curPrefs.memoryEnabled
        ? retrieveRelevantMemories({ userId, memories, query: text, limit: 6 })
        : [];

      const aiRes = await requestShadowAiChat({
        message: text,
        history: nextHistory.filter((m) => m.role === 'user' || m.role === 'shadow').map((m) => ({
          role: m.role === 'user' ? 'user' : 'shadow',
          text: m.text,
        })),
        context: contextSnapshot,
        memories: relevantMemories,
        preferences: {
          language: curPrefs.language,
          arabicDialect: curPrefs.arabicDialect,
          tone: curPrefs.tone,
          intensity: curPrefs.intensity,
        },
      });

      let shadowReply: ShadowChatMessage;
      if (aiRes.ok && aiRes.text) {
        shadowReply = {
          id: `msg-s-${Date.now()}`,
          conversationId: 'main',
          userId,
          role: 'shadow',
          text: aiRes.text,
          language: curPrefs.language,
          createdAt: Date.now(),
          source: 'ai',
          moduleContext: currentView,
          proposedActions: aiRes.proposedActions,
        };
      } else {
        const local = buildHonestLocalCoachingReply({
          query: text,
          ctx: contextSnapshot,
          memories: relevantMemories,
          language: curPrefs.language,
          arabicDialect: curPrefs.arabicDialect,
        });
        shadowReply = {
          id: `msg-s-${Date.now()}`,
          conversationId: 'main',
          userId,
          role: 'shadow',
          text: local.text,
          language: curPrefs.language,
          createdAt: Date.now(),
          source: 'local_coach',
          moduleContext: currentView,
          proposedActions: local.proposedActions,
          errorCode: aiRes.errorCode ?? null,
        };
      }

      setMessages((prev) => {
        const updated = [...prev, shadowReply].slice(-120);
        saveShadowMessages(userId, updated);
        return updated;
      });
      setPresenceState(aiRes.source === 'offline' ? 'offline' : 'idle');

      if (curPrefs.voice.mode === 'voice-first' && curPrefs.voice.ttsEnabled) {
        speakTextInternal(shadowReply.text);
      }
    },
    [userId, messages, memories, contextSnapshot, currentView, speakTextInternal],
  );

  const handleToggleListen = useCallback(
    (currentDraft: string, onDraft: (next: string) => void) => {
      if (listening) {
        sttRef.current?.stop();
        setListening(false);
        return;
      }
      setVoiceError(null);
      setListening(true);
      sttRef.current = startShadowListening({
        language: prefsRef.current.language,
        onTranscript: (transcript) => {
          onDraft(currentDraft ? `${currentDraft} ${transcript}`.trim() : transcript);
        },
        onError: (msg) => {
          setVoiceError(msg);
          setListening(false);
        },
        onEnd: () => {
          setListening(false);
          sttRef.current = null;
        },
      });
    },
    [listening],
  );

  const handleApproveAction = useCallback(
    (action: ShadowProposedAction) => {
      const check = validateProposedAction(action);
      if (!check.valid) {
        toast({ title: 'Action blocked', message: check.reason ?? 'Not permitted.', type: 'error' });
        return;
      }
      if (action.type === 'review_daily_plan') {
        setPanelTab('briefing');
        return;
      }
      if (action.type === 'save_goal_memory' && userId && typeof action.payload.content === 'string') {
        const item = createMemoryItem({
          userId,
          layer: 'long_term',
          category: 'goal',
          key: `goal-${Date.now()}`,
          content: action.payload.content,
          importance: 5,
        });
        if (item) {
          setMemories((prev) => {
            const next = upsertMemoryItem(prev, item);
            saveShadowMemories(userId, next);
            return next;
          });
        }
        return;
      }
      if (action.targetView) {
        onNavigate(action.targetView);
        setPanelOpen(false);
      }
    },
    [userId, onNavigate],
  );

  const addGoalMemory = useCallback(
    (content: string): boolean => {
      if (!userId || !prefsRef.current.memoryEnabled) return false;
      const item = createMemoryItem({
        userId,
        layer: 'long_term',
        category: 'goal',
        key: content.toLowerCase().slice(0, 48),
        content,
        importance: 5,
      });
      if (!item) return false;
      setMemories((prev) => {
        const next = upsertMemoryItem(prev, item);
        saveShadowMemories(userId, next);
        return next;
      });
      return true;
    },
    [userId],
  );

  const handleDeleteMemory = useCallback(
    (id: string) => {
      if (!userId) return;
      setMemories((prev) => {
        const next = deleteMemoryById(userId, prev, id);
        saveShadowMemories(userId, next);
        return next;
      });
    },
    [userId],
  );

  const handleClearMemories = useCallback(() => {
    if (!userId) return;
    setMemories((prev) => {
      const next = clearUserMemories(userId, prev);
      saveShadowMemories(userId, next);
      return next;
    });
    toast({ title: 'Shadow memories cleared', type: 'info' });
  }, [userId]);

  const handleClearMessages = useCallback(() => {
    if (!userId) return;
    setMessages([]);
    saveShadowMessages(userId, []);
    toast({ title: 'Shadow conversation cleared', type: 'info' });
  }, [userId]);

  const registerDevice = useCallback(
    (device: ShadowDeviceSubscription) => {
      if (!userId) return;
      setDevices((prev) => {
        const next = [device, ...prev.filter((d) => d.endpoint !== device.endpoint)];
        saveShadowDevices(userId, next);
        return next;
      });
    },
    [userId],
  );

  const removeDevice = useCallback(
    (deviceId: string) => {
      if (!userId) return;
      setDevices((prev) => {
        const next = prev.filter((d) => d.id !== deviceId);
        saveShadowDevices(userId, next);
        return next;
      });
    },
    [userId],
  );

  const exportData = useCallback(() => {
    if (!userId) return;
    const payload = exportShadowDataPayload({ userId, prefs, memories, reactions, messages });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stryven-shadow-export-${todayStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Shadow data exported', type: 'success' });
  }, [userId, prefs, memories, reactions, messages]);

  const speakSample = useCallback(() => {
    const sample =
      prefsRef.current.language === 'ar'
        ? prefsRef.current.arabicDialect === 'egyptian'
          ? 'أنا Shadow، رفيقك الذكي داخل STRYVEN. مستعد نتابع تقدمك سوا.'
          : 'أنا Shadow، رفيقك الذكي داخل STRYVEN. مستعد لمتابعة تقدمك.'
        : 'I am Shadow, your personal companion inside STRYVEN. Ready when you are.';
    speakTextInternal(sample);
  }, [speakTextInternal]);

  const dailyBriefing = useMemo(() => buildDailyBriefing(contextSnapshot, prefs.language), [contextSnapshot, prefs.language]);
  const endOfDayReview = useMemo(() => buildEndOfDayReview(contextSnapshot, prefs.language), [contextSnapshot, prefs.language]);
  const weeklyReview = useMemo(() => buildWeeklyReview(contextSnapshot, prefs.language), [contextSnapshot, prefs.language]);
  const roadmap = useMemo(() => buildDevelopmentRoadmap(contextSnapshot, prefs.language), [contextSnapshot, prefs.language]);

  const value = useMemo<ShadowContextValue>(
    () => ({
      prefs,
      presenceState,
      health,
      memories,
      reactions,
      devices,
      openPanel,
      openOnboarding: () => setOnboardingOpen(true),
      updatePrefs,
      registerDevice,
      removeDevice,
      clearMemories: handleClearMemories,
      clearMessages: handleClearMessages,
      exportData,
      speakSample,
      refreshHealth,
    }),
    [
      prefs,
      presenceState,
      health,
      memories,
      reactions,
      devices,
      openPanel,
      updatePrefs,
      registerDevice,
      removeDevice,
      handleClearMemories,
      handleClearMessages,
      exportData,
      speakSample,
      refreshHealth,
    ],
  );

  return (
    <ShadowContext.Provider value={value}>
      {children}

      {userId && prefs.enabled && (
        <>
          <ShadowToast
            reaction={activeToast}
            reducedMotion={reducedMotion}
            ttsEnabled={prefs.voice.ttsEnabled && prefs.voice.mode !== 'text-only'}
            onSpeak={(rxn) => speakTextInternal(rxn.text)}
            onOpenPanel={() => openPanel('timeline')}
            onDismiss={() => setActiveToast(null)}
          />

          <ShadowLauncher
            state={presenceState}
            open={panelOpen}
            unreadCount={unreadCount}
            reducedMotion={reducedMotion}
            onToggle={() => (panelOpen ? setPanelOpen(false) : openPanel('chat'))}
          />

          {panelOpen && (
            <Suspense fallback={null}>
              <ShadowPanel
                open={panelOpen}
                initialTab={panelTab}
                presenceState={presenceState}
                prefs={prefs}
                health={health}
                context={contextSnapshot}
                messages={messages}
                memories={memories}
                reactions={reactions}
                dailyBriefing={dailyBriefing}
                endOfDayReview={endOfDayReview}
                weeklyReview={weeklyReview}
                roadmap={roadmap}
                speaking={speaking}
                speechPaused={speechPaused}
                listening={listening}
                voiceError={voiceError}
                reducedMotion={reducedMotion}
                onClose={() => setPanelOpen(false)}
                onSendMessage={(text) => void handleSendMessage(text)}
                onToggleListen={handleToggleListen}
                onStopListening={() => {
                  sttRef.current?.stop();
                  setListening(false);
                }}
                onSpeakText={speakTextInternal}
                onPauseSpeech={() => {
                  pauseShadowSpeech();
                  setSpeechPaused(true);
                }}
                onResumeSpeech={() => {
                  resumeShadowSpeech();
                  setSpeechPaused(false);
                }}
                onStopSpeech={() => {
                  stopShadowSpeech();
                  setSpeaking(false);
                  setSpeechPaused(false);
                  setPresenceState('idle');
                }}
                onApproveAction={handleApproveAction}
                onNavigate={onNavigate}
                onAddGoalMemory={addGoalMemory}
                onDeleteMemory={handleDeleteMemory}
                onClearMemories={handleClearMemories}
                onClearMessages={handleClearMessages}
                onToggleMemoryEnabled={(enabled) => updatePrefs({ memoryEnabled: enabled })}
                onExportData={exportData}
                onOpenOnboarding={() => setOnboardingOpen(true)}
                onRefreshHealth={refreshHealth}
              />
            </Suspense>
          )}

          <ShadowOnboardingModal
            open={onboardingOpen}
            username={state.username || 'Hunter'}
            prefs={prefs}
            reducedMotion={reducedMotion}
            onSave={(patch, goal) => {
              updatePrefs(patch);
              if (goal) addGoalMemory(goal);
              setOnboardingOpen(false);
              toast({ title: 'Shadow configured', type: 'success' });
            }}
            onSkip={() => {
              updatePrefs({ onboardingCompleted: true });
              setOnboardingOpen(false);
            }}
          />
        </>
      )}
    </ShadowContext.Provider>
  );
}
