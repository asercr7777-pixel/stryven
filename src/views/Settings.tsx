import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Accessibility, Bell, Database, Eye, Palette, Sliders, User as UserIcon } from 'lucide-react';
import { useStore } from '../store/useStore';
import { useAuth } from '../lib/auth';
import { usePWA } from '../hooks/usePWA';
import { ConfirmModal } from '../components/ui/Dialog';
import { PageHeader } from '../components/ui/PageHeader';
import { RankBadge } from '../components/ui/RankBadge';
import { AURAS } from '../data/collections';
import { getRankByXp } from '../data/ranks';
import { toast } from '../components/ui/Toast';
import { playSound } from '../lib/sound';
import { uploadBackground } from '../lib/backgroundUpload';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { buildExportFilename, buildStryvenExportPayload } from '../lib/dataExport';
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

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/ogg'];

type SettingsSection =
  | 'appearance'
  | 'personalization'
  | 'preferences'
  | 'notifications'
  | 'privacy'
  | 'accessibility'
  | 'data-account';

const NAV_CATEGORIES: { id: SettingsSection; label: string; icon: typeof Palette }[] = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'personalization', label: 'Personalization', icon: UserIcon },
  { id: 'preferences', label: 'Preferences', icon: Sliders },
  { id: 'notifications', label: 'Notifications', icon: Bell },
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
  const { signOut, user } = useAuth();
  const { isInstalled, isInstallable, promptInstall } = usePWA();

  const [section, setSection] = useState<SettingsSection>('appearance');
  const [resetOpen, setResetOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [exportingData, setExportingData] = useState(false);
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
      if (user && cloudConfigured) {
        const { url, error } = await uploadBackground(user.id, file, kind);
        if (error || !url) throw new Error(error || 'Upload failed');
        if (!mounted.current) return;
        if (kind === 'image') setCustomBackground(url);
        else setBackgroundVideo(url);
        setBackgroundType(kind);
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
      }
      toast({ title: `${kind === 'image' ? 'Image' : 'Video'} background applied`, type: 'success' });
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

  const handleClearCache = async () => {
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

      if (user?.id) {
        const snapshot = await loadOfflineSnapshot<{
          elements?: unknown[];
          rules?: unknown[];
          completions?: unknown[];
        }>(user.id, 'rules');
        if (snapshot?.data) {
          if (elements.length === 0 && Array.isArray(snapshot.data.elements)) elements = snapshot.data.elements;
          if (rules.length === 0 && Array.isArray(snapshot.data.rules)) rules = snapshot.data.rules;
          if (completions.length === 0 && Array.isArray(snapshot.data.completions)) completions = snapshot.data.completions;
        }
      }

      const studySubjects = readJsonArray(`${STUDY_SUBJECTS_STORAGE_KEY}:${uid}`);
      const studyTasks = readJsonArray(`${STUDY_TASKS_STORAGE_KEY}:${uid}`);
      const studyRevisions = readJsonArray(`${STUDY_REVISIONS_STORAGE_KEY}:${uid}`);

      const payload = buildStryvenExportPayload({
        email: user?.email ?? null,
        state: state as unknown as Record<string, unknown>,
        personalCode: { elements, rules, completions },
        study: {
          subjects: studySubjects.length > 0 ? studySubjects : readJsonArray(STUDY_SUBJECTS_STORAGE_KEY),
          tasks: studyTasks.length > 0 ? studyTasks : readJsonArray(STUDY_TASKS_STORAGE_KEY),
          revisions: studyRevisions.length > 0 ? studyRevisions : readJsonArray(STUDY_REVISIONS_STORAGE_KEY),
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

      toast({ title: 'Data export downloaded', message: 'Your JSON backup is saved on this device.', type: 'success' });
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
              onRetryCloudLoad={() => void retryCloudLoad()}
              onRetrySyncNow={() => void retrySyncNow()}
              onSyncCloudNow={() => void syncCloudNow()}
              onExportData={() => void handleExportData()}
              onSendPasswordReset={() => void sendPasswordReset()}
              onInstall={promptInstall}
              onClearCache={() => void handleClearCache()}
              onRequestSignOut={() => setLogoutOpen(true)}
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
        message="You will be signed out of this device. Your saved progress remains intact."
        confirmLabel={signingOut ? 'Signing out…' : 'Sign Out'}
        closeOnConfirm={false}
      />
    </div>
  );
}