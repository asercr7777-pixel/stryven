import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Accessibility, Bell, Database, Eye, Palette, Sliders, Sparkles, User as UserIcon } from 'lucide-react';
import { useStore } from '../store/useStore';
import { useAuth } from '../lib/auth';
import { usePWA } from '../hooks/usePWA';
import { ConfirmModal, Dialog } from '../components/ui/Dialog';
import { PageHeader } from '../components/ui/PageHeader';
import { RankBadge } from '../components/ui/RankBadge';
import { AURAS } from '../data/collections';
import { getRankByXp } from '../data/ranks';
import { toast } from '../components/ui/Toast';
import { playSound } from '../lib/sound';
import { uploadBackground } from '../lib/backgroundUpload';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { useRules } from '../hooks/useRules';
import { useStudy } from '../hooks/useStudy';
import {
  buildExportFilename,
  buildRestorePreview,
  buildStryvenExportPayload,
  MAX_BACKUP_BYTES,
  validateStryvenBackup,
  type RestorePreviewSummary,
} from '../lib/dataExport';
import { loadOfflineSnapshot } from '../lib/offlineDb';
import {
  RULES_STORAGE_COMPLETIONS_PREFIX,
  RULES_STORAGE_ELEMENTS_PREFIX,
  RULES_STORAGE_LIST_PREFIX,
} from '../lib/rules';
import {
  STUDY_REVISIONS_STORAGE_KEY,
  STUDY_SUBJECTS_STORAGE_KEY,
  STUDY_TASKS_STORAGE_KEY,
} from '../lib/study';
import { AppearancePanel } from '../components/settings/AppearancePanel';
import { PersonalizationPanel } from '../components/settings/PersonalizationPanel';
import { PreferencesPanel } from '../components/settings/PreferencesPanel';
import { NotificationsPanel } from '../components/settings/NotificationsPanel';
import { PrivacyPanel } from '../components/settings/PrivacyPanel';
import { AccessibilityPanel } from '../components/settings/AccessibilityPanel';
import { DataAccountPanel } from '../components/settings/DataAccountPanel';
import { ShadowSettingsPanel } from '../components/shadow/ShadowSettingsPanel';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/ogg'];

type SettingsSection =
  | 'appearance'
  | 'personalization'
  | 'preferences'
  | 'notifications'
  | 'shadow'
  | 'privacy'
  | 'accessibility'
  | 'data-account';

const NAV_CATEGORIES: { id: SettingsSection; label: string; icon: typeof Palette }[] = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'personalization', label: 'Personalization', icon: UserIcon },
  { id: 'preferences', label: 'Preferences', icon: Sliders },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'shadow', label: 'Shadow', icon: Sparkles },
  { id: 'privacy', label: 'Privacy', icon: Eye },
  { id: 'accessibility', label: 'Accessibility', icon: Accessibility },
  { id: 'data-account', label: 'Data & Account', icon: Database },
];

export function Settings() {
  const {
    state,
    cloudLoaded,
    cloudError,
    syncSnapshot,
    retryCloudLoad,
    retrySyncNow,
    updateProfile,
    updateMainTask,
    setCustomBackground,
    setBackgroundVideo,
    setBackgroundType,
    setBackgroundBlur,
    setBackgroundDarken,
    setBackgroundBrightness,
    setSelectedBackground,
    toggleSound,
    updateNotifications,
    updateAccessibility,
    updatePrivacy,
    resetAll,
    saveToCloud,
    syncLeaderboard,
  } = useStore();
  const { signOut, removeLocalAccountData, user } = useAuth();
  const { elements: ruleElements, rules: personalRules, updateElement, createRule, refresh: refreshRules } = useRules();
  const {
    subjects: studySubjectsList,
    tasks: studyTasksList,
    revisions: studyRevisionsList,
    addSubject,
    addTask,
    addRevision,
  } = useStudy();
  const { isInstalled, isInstallable, promptInstall } = usePWA();

  const [section, setSection] = useState<SettingsSection>('appearance');
  const [resetOpen, setResetOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [removeLocalOpen, setRemoveLocalOpen] = useState(false);
  const [removingLocal, setRemovingLocal] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [exportingData, setExportingData] = useState(false);
  const [importingData, setImportingData] = useState(false);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [restorePreview, setRestorePreview] = useState<RestorePreviewSummary | null>(null);
  const [codenameDraft, setCodenameDraft] = useState(state.username);
  const [codenameError, setCodenameError] = useState<string | null>(null);
  const [savingCodename, setSavingCodename] = useState(false);

  const mounted = useRef(true);
  const cloudConfigured = isSupabaseConfigured();
  const rank = getRankByXp(state.xp);
  const aura = state.equipped.aura ? AURAS.find((a) => a.id === state.equipped.aura) : null;
  const a11y = state.accessibility ?? { reducedMotion: false, highContrast: false, compactDensity: false };
  const privacy = state.privacy ?? { showOnLeaderboard: true };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    setCodenameDraft(state.username);
    setCodenameError(null);
  }, [state.username]);

  const commitCodename = async () => {
    if (savingCodename) return;
    const normalized = codenameDraft.trim().replace(/\s+/g, ' ').slice(0, 20);
    if (normalized.length < 3) {
      setCodenameError('Codename must be at least 3 characters.');
      return;
    }
    setCodenameError(null);
    setCodenameDraft(normalized);
    if (normalized !== state.username) {
      setSavingCodename(true);
      try {
        const ok = await updateProfile({ username: normalized });
        if (ok && mounted.current) {
          toast({ title: 'Codename saved', message: `Active Hunter codename: ${normalized}`, type: 'success' });
        } else if (!ok && mounted.current) {
          setCodenameError('Could not save that codename right now. Try another codename or verify your connection.');
        }
      } finally {
        if (mounted.current) setSavingCodename(false);
      }
    }
  };

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>, kind: 'image' | 'video') => {
    const file = event.target.files?.[0];
    if (!file) return;
    const max = kind === 'image' ? 10 : 50;
    const allowed = kind === 'image' ? ALLOWED_IMAGE_TYPES : ALLOWED_VIDEO_TYPES;
    if (file.size > max * 1024 * 1024) {
      toast({ title: 'File too large', message: `Maximum ${max}MB.`, type: 'error' });
      event.target.value = '';
      return;
    }
    if (!allowed.includes(file.type)) {
      toast({
        title: 'Invalid file type',
        message: kind === 'image' ? 'Use JPG, PNG, WebP, or GIF.' : 'Use MP4, WebM, or OGG.',
        type: 'error',
      });
      event.target.value = '';
      return;
    }

    setUploading(true);
    try {
      const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
      if (user && cloudConfigured && isOnline) {
        const { path, error } = await uploadBackground(user.id, file, kind);
        if (error || !path) throw new Error(error || 'Upload failed');
        if (!mounted.current) return;
        if (kind === 'image') setCustomBackground(path);
        else setBackgroundVideo(path);
        setBackgroundType(kind);
        toast({ title: `${kind === 'image' ? 'Image' : 'Video'} background applied`, type: 'success' });
      } else {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Could not read selected file.'));
          reader.readAsDataURL(file);
        });
        if (!mounted.current) return;
        if (kind === 'image') setCustomBackground(dataUrl);
        else setBackgroundVideo(dataUrl);
        setBackgroundType(kind);
        toast({
          title: `${kind === 'image' ? 'Image' : 'Video'} background applied`,
          message:
            user && cloudConfigured && !isOnline
              ? 'Saved locally — upload when back online to sync across devices.'
              : undefined,
          type: user && cloudConfigured && !isOnline ? 'info' : 'success',
        });
      }
    } catch (error) {
      toast({ title: 'Upload failed', message: error instanceof Error ? error.message : 'Unknown error', type: 'error' });
    } finally {
      if (mounted.current) setUploading(false);
      event.target.value = '';
    }
  };

  const selectPreset = (id: string) => {
    const selected = state.selectedBackgroundId === id;
    setSelectedBackground(selected ? null : id);
    setBackgroundType(selected ? 'default' : 'animated');
    setCustomBackground(null);
    setBackgroundVideo(null);
  };

  const syncCloudNow = async () => {
    if (!cloudConfigured) {
      toast({ title: 'Offline local mode', message: 'Cloud sync requires Supabase configuration.', type: 'info' });
      return;
    }
    if (!user?.id) {
      toast({ title: 'No active account', message: 'Sign in before syncing cloud data.', type: 'error' });
      return;
    }
    setSyncingCloud(true);
    try {
      const saved = await saveToCloud(user.id);
      if (!saved) throw new Error('Cloud storage did not confirm the save.');
      const leaderboardSaved = await syncLeaderboard();
      toast({
        title: 'Cloud data saved',
        message: leaderboardSaved
          ? 'Your STRYVEN progress is synchronized.'
          : 'Progress saved. Leaderboard visibility is either disabled or unavailable.',
        type: 'success',
      });
    } catch (error) {
      toast({ title: 'Cloud sync failed', message: error instanceof Error ? error.message : 'Please try again.', type: 'error' });
    } finally {
      setSyncingCloud(false);
    }
  };

  const sendPasswordReset = async () => {
    if (!cloudConfigured || !user?.email) {
      toast({ title: 'Unavailable', message: 'Password reset emails require an active Supabase email session.', type: 'info' });
      return;
    }
    setSendingReset(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: `${window.location.origin}/?view=auth&reset=1`,
      });
      if (error) throw error;
      toast({ title: 'Password reset email sent', message: 'Check your inbox for the reset link.', type: 'success' });
    } catch (error) {
      toast({
        title: 'Could not send reset email',
        message: error instanceof Error ? error.message : 'Please try again.',
        type: 'error',
      });
    } finally {
      setSendingReset(false);
    }
  };

  const signOutNow = async () => {
    playSound('click');
    setSigningOut(true);
    try {
      await signOut();
      setLogoutOpen(false);
    } catch (error) {
      toast({ title: 'Could not sign out', message: error instanceof Error ? error.message : 'Please try again.', type: 'error' });
    } finally {
      setSigningOut(false);
    }
  };

  const handleResetProgress = () => {
    setResetOpen(false);
    window.requestAnimationFrame(() => {
      resetAll();
      toast({ title: 'Progress state reset', message: 'Your STRYVEN progression state has been reset.', type: 'success' });
    });
  };

  const handleRemoveLocalData = async () => {
    setRemovingLocal(true);
    try {
      await removeLocalAccountData(user?.id);
      setRemoveLocalOpen(false);
      toast({
        title: 'Local device data removed',
        message: 'Cached offline records and pending changes were cleared from this device.',
        type: 'info',
      });
    } catch (error) {
      toast({
        title: 'Could not remove local data',
        message: error instanceof Error ? error.message : 'Please try again.',
        type: 'error',
      });
    } finally {
      if (mounted.current) setRemovingLocal(false);
    }
  };

  const handleClearCache = async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      toast({
        title: 'Cannot clear cache offline',
        message: 'Reconnect to the internet first so STRYVEN can safely reload the app shell.',
        type: 'error',
      });
      return;
    }
    setClearingCache(true);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        reg?.active?.postMessage({ type: 'CLEAR_CACHE' });
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      toast({ title: 'Offline cache cleared', message: 'Reloading STRYVEN cleanly…', type: 'success' });
      window.setTimeout(() => window.location.reload(), 600);
    } catch {
      toast({ title: 'Cache clear failed', message: 'Try refreshing the browser manually.', type: 'error' });
      setClearingCache(false);
    }
  };

  const readJsonArray = (key: string): unknown[] => {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const handleExportData = async () => {
    setExportingData(true);
    try {
      const uid = user?.id ?? 'local';
      let elements = readJsonArray(`${RULES_STORAGE_ELEMENTS_PREFIX}:${uid}`);
      let rules = readJsonArray(`${RULES_STORAGE_LIST_PREFIX}:${uid}`);
      let completions = readJsonArray(`${RULES_STORAGE_COMPLETIONS_PREFIX}:${uid}`);
      let studySubjects = readJsonArray(`${STUDY_SUBJECTS_STORAGE_KEY}:${uid}`);
      let studyTasks = readJsonArray(`${STUDY_TASKS_STORAGE_KEY}:${uid}`);
      let studyRevisions = readJsonArray(`${STUDY_REVISIONS_STORAGE_KEY}:${uid}`);
      let studySessions: unknown[] = [];
      let trainingPlan: unknown | null = null;
      let trainingSessions: unknown[] = [];
      let source: 'cloud-reconciled' | 'local-offline' = 'local-offline';

      if (user?.id) {
        const [rulesSnap, studySnap, workoutSnap] = await Promise.all([
          loadOfflineSnapshot<{ elements?: unknown[]; rules?: unknown[]; completions?: unknown[] }>(user.id, 'rules'),
          loadOfflineSnapshot<{ subjects?: unknown[]; tasks?: unknown[]; revisions?: unknown[] }>(user.id, 'study'),
          loadOfflineSnapshot<{ days?: unknown; history?: unknown[] }>(user.id, 'workout'),
        ]);
        if (rulesSnap?.data) {
          if (elements.length === 0 && Array.isArray(rulesSnap.data.elements)) elements = rulesSnap.data.elements;
          if (rules.length === 0 && Array.isArray(rulesSnap.data.rules)) rules = rulesSnap.data.rules;
          if (completions.length === 0 && Array.isArray(rulesSnap.data.completions)) completions = rulesSnap.data.completions;
        }
        if (studySnap?.data) {
          if (studySubjects.length === 0 && Array.isArray(studySnap.data.subjects)) studySubjects = studySnap.data.subjects;
          if (studyTasks.length === 0 && Array.isArray(studySnap.data.tasks)) studyTasks = studySnap.data.tasks;
          if (studyRevisions.length === 0 && Array.isArray(studySnap.data.revisions)) studyRevisions = studySnap.data.revisions;
        }
        if (workoutSnap?.data) {
          if (!trainingPlan && workoutSnap.data.days) trainingPlan = workoutSnap.data.days;
          if (trainingSessions.length === 0 && Array.isArray(workoutSnap.data.history)) trainingSessions = workoutSnap.data.history;
        }
      }

      if (cloudConfigured && user?.id && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        try {
          const [elRes, ruRes, coRes, subRes, taskRes, revRes, sessRes, planRes, wsRes] = await Promise.all([
            supabase.from('personal_elements').select('*').eq('user_id', user.id).order('slot', { ascending: true }),
            supabase.from('personal_rules').select('*').eq('user_id', user.id),
            supabase.from('personal_rule_completions').select('*').eq('user_id', user.id).order('completed_at', { ascending: false }),
            supabase.from('study_subjects').select('*').eq('user_id', user.id),
            supabase.from('study_tasks').select('*').eq('user_id', user.id),
            supabase.from('study_revisions').select('*').eq('user_id', user.id),
            supabase.from('study_sessions').select('*').eq('user_id', user.id).order('started_at', { ascending: false }),
            supabase.from('workout_plans').select('*').eq('user_id', user.id).maybeSingle(),
            supabase.from('workout_sessions').select('*').eq('user_id', user.id).order('completed_at', { ascending: false }),
          ]);

          if (!elRes.error && Array.isArray(elRes.data)) elements = elRes.data;
          if (!ruRes.error && Array.isArray(ruRes.data)) rules = ruRes.data;
          if (!coRes.error && Array.isArray(coRes.data)) completions = coRes.data;
          if (!subRes.error && Array.isArray(subRes.data)) studySubjects = subRes.data;
          if (!taskRes.error && Array.isArray(taskRes.data)) studyTasks = taskRes.data;
          if (!revRes.error && Array.isArray(revRes.data)) studyRevisions = revRes.data;
          if (!sessRes.error && Array.isArray(sessRes.data)) studySessions = sessRes.data;
          if (!planRes.error && planRes.data) trainingPlan = planRes.data;
          if (!wsRes.error && Array.isArray(wsRes.data)) trainingSessions = wsRes.data;
          source = 'cloud-reconciled';
        } catch {
          /* keep local/IndexedDB snapshots if live fetch fails */
        }
      }

      const payload = buildStryvenExportPayload({
        email: user?.email ?? null,
        state: state as unknown as Record<string, unknown>,
        source,
        pendingQueueCount: syncSnapshot.pendingCount,
        training: {
          plan: trainingPlan,
          sessions: trainingSessions,
        },
        personalCode: { elements, rules, completions },
        study: {
          subjects: studySubjects.length > 0 ? studySubjects : readJsonArray(STUDY_SUBJECTS_STORAGE_KEY),
          tasks: studyTasks.length > 0 ? studyTasks : readJsonArray(STUDY_TASKS_STORAGE_KEY),
          revisions: studyRevisions.length > 0 ? studyRevisions : readJsonArray(STUDY_REVISIONS_STORAGE_KEY),
          sessions: studySessions,
        },
      });

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = buildExportFilename();
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      toast({
        title: 'Backup downloaded',
        message:
          source === 'cloud-reconciled'
            ? 'Secret-redacted backup synced with your latest cloud records.'
            : 'Saved local backup from this device.',
        type: 'success',
      });
    } catch (error) {
      toast({
        title: 'Export failed',
        message: error instanceof Error ? error.message : 'Could not build JSON backup.',
        type: 'error',
      });
    } finally {
      if (mounted.current) setExportingData(false);
    }
  };

  const handleSelectRestoreFile = async (file: File) => {
    if (file.size > MAX_BACKUP_BYTES) {
      toast({ title: 'Backup file too large', message: 'Maximum backup file size is 10MB.', type: 'error' });
      return;
    }
    setImportingData(true);
    try {
      const text = await file.text();
      const validated = validateStryvenBackup(text);
      if (!validated.ok) {
        toast({ title: 'Invalid backup file', message: validated.error, type: 'error' });
        return;
      }
      const preview = buildRestorePreview({
        backup: validated.backup,
        currentEmail: user?.email ?? null,
        existingElements: ruleElements,
        existingRules: personalRules,
        existingStudySubjects: studySubjectsList,
        existingStudyTasks: studyTasksList,
        existingStudyRevisions: studyRevisionsList,
      });
      setRestorePreview(preview);
    } catch {
      toast({ title: 'Could not read backup', message: 'Select a readable STRYVEN JSON file.', type: 'error' });
    } finally {
      if (mounted.current) setImportingData(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restorePreview || restoringBackup) return;
    setRestoringBackup(true);
    let updatedEls = 0;
    let createdRules = 0;
    let createdSubjects = 0;
    let createdTasks = 0;
    let createdRevisions = 0;
    let failedCount = 0;

    try {
      for (const elPatch of restorePreview.elementsToUpdate) {
        const currentEl = ruleElements.find((e) => e.elementKey === elPatch.elementKey);
        if (!currentEl) continue;
        const res = await updateElement(currentEl.id, {
          name: elPatch.name,
          icon: elPatch.icon,
          accentColor: elPatch.accentColor,
        });
        if (res.ok) updatedEls += 1;
        else failedCount += 1;
      }

      for (const ruleItem of restorePreview.rulesToCreate) {
        const targetEl =
          ruleElements.find((e) => e.elementKey === ruleItem.elementKey) ??
          ruleElements.find((e) => e.id === ruleItem.elementId) ??
          ruleElements[0];
        if (!targetEl) {
          failedCount += 1;
          continue;
        }
        const res = await createRule({
          title: ruleItem.title,
          description: ruleItem.description,
          elementId: targetEl.id,
        });
        if (res.ok) createdRules += 1;
        else failedCount += 1;
      }

      // Restore Study subjects first and map legacy backup IDs -> new IDs
      const legacySubjectMap = new Map<string, string>();
      for (const subj of restorePreview.studySubjectsToCreate) {
        const res = await addSubject({
          title: subj.title,
          description: subj.description,
          priority: subj.priority,
          color: subj.color,
          weeklyTargetMinutes: subj.weeklyTargetMinutes,
          targetDate: subj.targetDate,
        });
        if (res.ok && res.subject) {
          createdSubjects += 1;
          if (subj.legacyId) legacySubjectMap.set(subj.legacyId, res.subject.id);
        } else {
          failedCount += 1;
        }
      }

      for (const task of restorePreview.studyTasksToCreate) {
        const mappedSubjectId = task.subjectLegacyId
          ? legacySubjectMap.get(task.subjectLegacyId) ??
            (studySubjectsList.some((s) => s.id === task.subjectLegacyId) ? task.subjectLegacyId : null)
          : null;
        const res = await addTask({
          title: task.title,
          description: task.description,
          subjectId: mappedSubjectId,
          priority: task.priority,
          dueDate: task.dueDate,
          estimatedMinutes: task.estimatedMinutes,
        });
        if (res.ok) createdTasks += 1;
        else failedCount += 1;
      }

      for (const rev of restorePreview.studyRevisionsToCreate) {
        const mappedSubjectId = rev.subjectLegacyId
          ? legacySubjectMap.get(rev.subjectLegacyId) ??
            (studySubjectsList.some((s) => s.id === rev.subjectLegacyId) ? rev.subjectLegacyId : null)
          : null;
        const res = await addRevision({
          topic: rev.topic,
          notes: rev.notes,
          subjectId: mappedSubjectId,
          nextReviewDate: rev.nextReviewDate,
        });
        if (res.ok) createdRevisions += 1;
        else failedCount += 1;
      }

      await refreshRules();
      setRestorePreview(null);
      const parts = [
        updatedEls ? `${updatedEls} element(s)` : null,
        createdRules ? `${createdRules} rule(s)` : null,
        createdSubjects ? `${createdSubjects} subject(s)` : null,
        createdTasks ? `${createdTasks} task(s)` : null,
        createdRevisions ? `${createdRevisions} revision(s)` : null,
      ].filter(Boolean);
      toast({
        title: failedCount > 0 ? 'Restore completed with notices' : 'Backup restored safely',
        message: `${parts.length > 0 ? parts.join(', ') : 'No new items required'}${failedCount > 0 ? ` · ${failedCount} failed` : ''}.`,
        type: failedCount > 0 ? 'info' : 'success',
      });
    } finally {
      if (mounted.current) setRestoringBackup(false);
    }
  };

  return (
    <div className="stryven-settings ascension-settings space-y-6">
      <PageHeader
        eyebrow="System Control"
        title="Settings"
        description="Configure your Dark Hunter OS atmosphere, Hunter identity, core routine, reminder flags, privacy, ergonomics, and account storage."
        right={
          <div className="inline-flex items-center gap-3 rounded-[6px] border border-[#273252] bg-[#0B1020] px-4 py-2">
            <RankBadge rank={rank} size="sm" auraColor={aura?.color} />
            <div>
              <span className="eyebrow-label block">Rank</span>
              <strong className="text-xs font-bold text-accent-400">
                {rank.name}
              </strong>
            </div>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
        <nav
          aria-label="Settings categories"
          className="lg:col-span-3 lg:sticky lg:top-20 sv-panel overflow-hidden grid grid-cols-2 lg:flex lg:flex-col lg:p-1.5 lg:gap-1"
        >
          {NAV_CATEGORIES.map((item, idx) => {
            const Icon = item.icon;
            const active = section === item.id;
            const isLastOdd = idx === NAV_CATEGORIES.length - 1 && NAV_CATEGORIES.length % 2 === 1;
            const hasRightBorder = !isLastOdd && idx % 2 === 0;
            const hasBottomBorder = idx < NAV_CATEGORIES.length - 1;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  playSound('click');
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative flex items-center gap-2.5 px-3.5 py-3 lg:rounded-[4px] min-h-[48px] lg:min-h-[44px] w-full text-start text-xs font-semibold transition-colors border-white/[0.08] ${
                  isLastOdd ? 'col-span-2 lg:col-span-1' : ''
                } ${hasRightBorder ? 'border-e lg:border-e-0' : ''} ${
                  hasBottomBorder ? 'border-b lg:border-b-0' : ''
                } ${
                  active
                    ? 'bg-accent-500/[0.14] lg:bg-[#192341] text-ink-100'
                    : 'text-ink-400 hover:bg-white/[0.04] hover:text-ink-100'
                }`}
              >
                {active && (
                  <span
                    className="hidden lg:block absolute start-0 top-2 bottom-2 w-[2px] bg-accent-400"
                    aria-hidden="true"
                  />
                )}
                {active && (
                  <span
                    className="lg:hidden absolute start-0 top-1.5 bottom-1.5 w-[2px] bg-accent-400"
                    aria-hidden="true"
                  />
                )}
                <Icon size={15} className={`shrink-0 ${active ? 'text-accent-400' : ''}`} />
                <span className="leading-tight">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="lg:col-span-9 sv-panel overflow-hidden">
          {section === 'appearance' && (
            <AppearancePanel
              backgroundType={state.backgroundType}
              customBackground={state.customBackground}
              backgroundVideo={state.backgroundVideo}
              selectedBackgroundId={state.selectedBackgroundId}
              backgroundBrightness={state.backgroundBrightness}
              backgroundBlur={state.backgroundBlur}
              backgroundDarken={state.backgroundDarken}
              uploading={uploading}
              onSetBackgroundType={setBackgroundType}
              onClearBackgroundImage={() => {
                setCustomBackground(null);
                setBackgroundType('default');
              }}
              onClearBackgroundVideo={() => {
                setBackgroundVideo(null);
                setBackgroundType('default');
              }}
              onUploadMedia={handleUpload}
              onSelectPreset={selectPreset}
              onSetBrightness={setBackgroundBrightness}
              onSetBlur={(val) => setBackgroundBlur(Math.min(4, Math.max(0, val)))}
              onSetDarken={setBackgroundDarken}
            />
          )}

          {section === 'personalization' && (
            <PersonalizationPanel
              username={state.username}
              avatar={state.avatar}
              nameColor={state.nameColor}
              bannerColor={state.bannerColor}
              codenameDraft={codenameDraft}
              codenameError={codenameError}
              savingCodename={savingCodename}
              onCodenameDraftChange={(val) => {
                setCodenameDraft(val);
                if (codenameError) setCodenameError(null);
              }}
              onCommitCodename={() => void commitCodename()}
              saveCodenameLabel="Save Codename"
              onSelectAvatar={(avatar) => {
                updateProfile({ avatar });
                playSound('click');
              }}
              onSelectNameColor={(color) => updateProfile({ nameColor: color })}
              onSelectBannerColor={(color) => updateProfile({ bannerColor: color })}
            />
          )}

          {section === 'preferences' && (
            <PreferencesPanel
              soundEnabled={state.soundEnabled}
              mainTasks={state.mainTasks}
              onToggleSound={toggleSound}
              onToggleMainTask={(id, enabled) => {
                updateMainTask(id, { enabled });
                playSound('click');
              }}
            />
          )}

          {section === 'notifications' && (
            <NotificationsPanel
              notifications={state.notifications}
              onUpdateNotification={(key, value) => updateNotifications({ [key]: value })}
            />
          )}

          {section === 'shadow' && <ShadowSettingsPanel />}

          {section === 'privacy' && (
            <PrivacyPanel
              showOnLeaderboard={privacy.showOnLeaderboard}
              onToggleLeaderboard={() => {
                const nextVisible = !privacy.showOnLeaderboard;
                void updatePrivacy({ showOnLeaderboard: nextVisible }).then((ok) => {
                  if (!ok && cloudConfigured) {
                    toast({
                      title: 'Preference saved locally',
                      message: 'Could not sync leaderboard visibility with cloud right now.',
                      type: 'error',
                    });
                  } else {
                    toast({
                      title: nextVisible ? 'Public leaderboard sync enabled' : 'Hidden from public leaderboard',
                      type: 'info',
                    });
                  }
                });
              }}
            />
          )}

          {section === 'accessibility' && (
            <AccessibilityPanel accessibility={a11y} onUpdate={updateAccessibility} />
          )}

          {section === 'data-account' && (
            <DataAccountPanel
              cloudConfigured={cloudConfigured}
              userEmail={user?.email ?? null}
              cloudLoaded={cloudLoaded}
              cloudError={cloudError}
              syncSnapshot={syncSnapshot}
              syncingCloud={syncingCloud}
              sendingReset={sendingReset}
              signingOut={signingOut}
              isInstalled={isInstalled}
              isInstallable={isInstallable}
              clearingCache={clearingCache}
              exportingData={exportingData}
              importingData={importingData}
              onRetryCloudLoad={() => void retryCloudLoad()}
              onRetrySyncNow={() => void retrySyncNow()}
              onSyncCloudNow={() => void syncCloudNow()}
              onExportData={() => void handleExportData()}
              onSelectRestoreFile={(file) => void handleSelectRestoreFile(file)}
              onSendPasswordReset={() => void sendPasswordReset()}
              onInstall={promptInstall}
              onClearCache={() => void handleClearCache()}
              onRequestSignOut={() => setLogoutOpen(true)}
              onRequestRemoveLocalData={() => setRemoveLocalOpen(true)}
              onRequestReset={() => setResetOpen(true)}
            />
          )}
        </div>
      </div>

      <ConfirmModal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={handleResetProgress}
        title="Reset Progress State"
        message="This clears XP, quests, rank progression, workout session logs, and unlocked honors back to Level 1. Your account and 6-day training plan template are preserved."
        confirmLabel="Reset Progress"
        danger
      />

      <ConfirmModal
        open={logoutOpen}
        onClose={() => {
          if (!signingOut) setLogoutOpen(false);
        }}
        onConfirm={() => void signOutNow()}
        title="Sign Out"
        message="You will be signed out of this device. Your saved progress and any pending offline changes remain intact."
        confirmLabel={signingOut ? 'Signing out…' : 'Sign Out'}
        closeOnConfirm={false}
      />

      <ConfirmModal
        open={removeLocalOpen}
        onClose={() => {
          if (!removingLocal) setRemoveLocalOpen(false);
        }}
        onConfirm={() => void handleRemoveLocalData()}
        title="Remove Local Device Data"
        message="This permanently removes cached offline snapshots, local backups, and any unsynced pending changes for your account on this device. Your cloud data on Supabase is untouched."
        confirmLabel={removingLocal ? 'Removing…' : 'Remove Local Data'}
        danger
        closeOnConfirm={false}
      />

      <Dialog
        open={restorePreview !== null}
        onClose={() => {
          if (!restoringBackup) setRestorePreview(null);
        }}
        title="Restore Preview"
        description="Inspect what can be safely restored to your account before confirming."
        size="md"
      >
        {restorePreview && (
          <div className="space-y-4 text-xs sm:text-sm">
            <div className="grid grid-cols-2 gap-2 rounded-md border border-white/[0.08] bg-ink-950/60 p-3 font-mono text-xs">
              <div>
                <span className="text-ink-400 block">Backup Schema</span>
                <strong className="text-ink-100">v{restorePreview.schemaVersion} (app {restorePreview.appVersion})</strong>
              </div>
              <div>
                <span className="text-ink-400 block">Exported</span>
                <strong className="text-ink-100">
                  {restorePreview.exportedAt ? new Date(restorePreview.exportedAt).toLocaleDateString() : 'Unknown'}
                </strong>
              </div>
            </div>

            {restorePreview.accountMismatch && (
              <div className="rounded-md border border-danger-500/40 bg-danger-500/10 p-3 text-xs text-danger-300">
                This backup was exported from <strong>{restorePreview.backupEmail}</strong>, which differs from your signed-in account. Restored records will belong strictly to your current account.
              </div>
            )}

            <div className="divide-y divide-white/[0.08] border-y border-white/[0.08] text-xs">
              <div className="py-2 flex justify-between gap-2">
                <span className="text-ink-300">THE RULES elements to update</span>
                <strong className="font-mono text-ink-100">{restorePreview.elementsToUpdate.length}</strong>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <span className="text-ink-300">Missing personal rules to restore</span>
                <strong className="font-mono text-accent-sec-400">{restorePreview.rulesToCreate.length}</strong>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <span className="text-ink-300">Study subjects to restore</span>
                <strong className="font-mono text-accent-sec-400">{restorePreview.studySubjectsToCreate.length}</strong>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <span className="text-ink-300">Study tasks to restore</span>
                <strong className="font-mono text-accent-sec-400">{restorePreview.studyTasksToCreate.length}</strong>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <span className="text-ink-300">Study revisions to restore</span>
                <strong className="font-mono text-accent-sec-400">{restorePreview.studyRevisionsToCreate.length}</strong>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <span className="text-ink-400">Duplicates skipped (rules / study)</span>
                <strong className="font-mono text-ink-300">
                  {restorePreview.duplicateRuleCount} / {restorePreview.duplicateStudyCount}
                </strong>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <span className="text-ink-400">History logs (reference only — not overwritten)</span>
                <strong className="font-mono text-ink-400">
                  {restorePreview.completionRecordCount + restorePreview.studySessionCount + restorePreview.trainingSessionCount}
                </strong>
              </div>
            </div>

            <p className="text-xs text-ink-400 leading-relaxed">
              For security and anti-cheat integrity, server-authoritative values ({restorePreview.skippedAuthoritativeDomains.join(', ')}) are never overwritten from client backup files.
            </p>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={restoringBackup}
                onClick={() => setRestorePreview(null)}
                className="btn-ghost text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  restoringBackup ||
                  (restorePreview.elementsToUpdate.length === 0 &&
                    restorePreview.rulesToCreate.length === 0 &&
                    restorePreview.studySubjectsToCreate.length === 0 &&
                    restorePreview.studyTasksToCreate.length === 0 &&
                    restorePreview.studyRevisionsToCreate.length === 0)
                }
                onClick={() => void handleConfirmRestore()}
                className="btn-primary text-xs"
              >
                {restoringBackup ? 'Restoring…' : 'Confirm Safe Restore'}
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}