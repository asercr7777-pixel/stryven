import { useEffect, useState } from 'react';
import { Bell, Download, RefreshCw, Smartphone, Trash2, Volume2 } from 'lucide-react';
import { ToggleRow } from '../settings/SharedControls';
import { useShadow } from './ShadowProvider';
import {
  buildDefaultDeviceLabel,
  detectPushCapabilities,
  subscribeCurrentDeviceForPush,
  unsubscribeCurrentDeviceFromPush,
} from '../../lib/shadow/push';
import {
  removePushSubscriptionFromServer,
  syncPushSubscriptionToServer,
} from '../../lib/shadow/pushClient';
import { COMMON_TIMEZONES } from '../../lib/shadow/sync';
import { listAvailableVoices } from '../../lib/shadow/voice';
import type { ShadowNotificationCategory } from '../../lib/shadow/types';
import { toast } from '../ui/Toast';
import { useAuth } from '../../lib/auth';

const PUSH_CATEGORIES: { id: ShadowNotificationCategory; label: string; description: string }[] = [
  { id: 'achievements', label: 'Achievements', description: 'Confirmed milestone and goal completions.' },
  { id: 'quests', label: 'Quests', description: 'Main Quest completion and daily board alerts.' },
  { id: 'training', label: 'Training', description: 'Workout completion and recovery reminders.' },
  { id: 'study', label: 'Study', description: 'Focus session and due revision alerts.' },
  { id: 'rules', label: 'THE RULES', description: 'Personal rule completions and consistency milestones.' },
  { id: 'ranks', label: 'Rank Advancement', description: 'New Hunter rank confirmations.' },
  { id: 'daily_briefing', label: 'Daily Briefing', description: 'Optional morning briefing push alert.' },
  { id: 'weekly_review', label: 'Weekly Review', description: 'Weekly progress analysis summary.' },
  { id: 'alerts', label: 'Important Alerts', description: 'Personalized high-priority accountability nudges.' },
];

export function ShadowSettingsPanel() {
  const { user } = useAuth();
  const {
    prefs,
    health,
    syncStatus,
    devices,
    memories,
    updatePrefs,
    registerDevice,
    removeDevice,
    clearMemories,
    clearMessages,
    exportData,
    speakSample,
    openOnboarding,
    refreshHealth,
    syncNow,
  } = useShadow();

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [deviceLabel, setDeviceLabel] = useState(() => buildDefaultDeviceLabel());
  const [subscribing, setSubscribing] = useState(false);
  const pushCaps = detectPushCapabilities();

  useEffect(() => {
    setVoices(listAvailableVoices(prefs.language));
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const handler = () => setVoices(listAvailableVoices(prefs.language));
      window.speechSynthesis.addEventListener?.('voiceschanged', handler);
      return () => window.speechSynthesis.removeEventListener?.('voiceschanged', handler);
    }
    return undefined;
  }, [prefs.language]);

  const handleEnableDevicePush = async () => {
    if (!user?.id) {
      toast({ title: 'Sign in required', message: 'Sign in before registering a device.', type: 'error' });
      return;
    }
    setSubscribing(true);
    try {
      const result = await subscribeCurrentDeviceForPush({
        userId: user.id,
        deviceLabel,
        categories: prefs.notifications.categories,
      });
      if (!result.ok) {
        toast({ title: 'Push not enabled', message: result.error, type: 'info' });
        return;
      }
      const syncResult = await syncPushSubscriptionToServer(result.subscription);
      registerDevice(result.subscription);
      updatePrefs({ notifications: { ...prefs.notifications, enabled: true } });
      if (syncResult.synced) {
        toast({
          title: 'Device subscribed',
          message: `${result.subscription.deviceLabel} registered and synced for Web Push.`,
          type: 'success',
        });
      } else {
        toast({
          title: 'Subscribed locally',
          message: syncResult.reason ?? 'Browser subscription created; awaiting shadow-push backend.',
          type: 'info',
        });
      }
    } finally {
      setSubscribing(false);
    }
  };

  const handleDisableDevicePush = async (deviceId: string) => {
    const existing = devices.find((d) => d.id === deviceId);
    const { endpoint } = await unsubscribeCurrentDeviceFromPush();
    const targetEndpoint = endpoint ?? existing?.endpoint ?? null;
    if (targetEndpoint) {
      await removePushSubscriptionFromServer(targetEndpoint);
    }
    removeDevice(deviceId);
    toast({ title: 'Device removed', message: 'Push subscription removed from this device.', type: 'info' });
  };

  return (
    <div className="divide-y divide-white/[0.08]">
      {/* Identity & AI Status */}
      <section className="p-4 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <span className="eyebrow-label text-accent-400">Personal Companion</span>
            <h2 className="mt-1 font-display text-xl font-bold text-ink-100">SHADOW</h2>
          </div>
          <button
            type="button"
            onClick={refreshHealth}
            className="font-mono text-xs text-[#C4B5FD] hover:underline"
          >
            AI: {health.status}
          </button>
        </div>
        <p className="text-xs leading-relaxed text-ink-400 max-w-2xl">
          {health.detail} Shadow never stores passwords, API keys, or fabricated progress records.
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-ink-950/60 px-3 py-2 text-xs">
          <div className="min-w-0">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#C4B5FD]">
              Cloud Sync: {syncStatus.state.replace('_', ' ')}
              {syncStatus.pendingCount > 0 ? ` (${syncStatus.pendingCount} pending)` : ''}
            </span>
            <p className="text-[11px] text-ink-400">{syncStatus.detail}</p>
          </div>
          <button
            type="button"
            onClick={syncNow}
            className="btn-ghost !min-h-[32px] px-2.5 text-[11px] shrink-0"
          >
            <RefreshCw size={12} className={syncStatus.state === 'syncing' ? 'animate-spin' : ''} />
            <span>Sync Now</span>
          </button>
        </div>
        <div className="pt-1 flex flex-wrap gap-2">
          <button type="button" onClick={openOnboarding} className="btn-ghost !min-h-[36px] px-3 text-xs">
            Run Optional Shadow Setup
          </button>
        </div>
      </section>

      {/* Core Presence & Tone */}
      <section className="px-4 sm:px-6 py-2 divide-y divide-white/[0.08]">
        <ToggleRow
          label="Enable SHADOW Companion"
          description="Show the floating launcher and verified achievement reactions across STRYVEN."
          enabled={prefs.enabled}
          onToggle={() => updatePrefs({ enabled: !prefs.enabled })}
        />

        <div className="py-4 space-y-3">
          <div>
            <p className="text-sm font-medium text-ink-100">Shadow Language (Independent)</p>
            <p className="text-xs text-ink-400">Changes Shadow text, coaching, speech recognition, and TTS without altering STRYVEN&apos;s interface language.</p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {([
              { id: 'en', label: 'English' },
              { id: 'ar', label: 'العربية (Arabic)' },
            ] as const).map((lang) => (
              <button
                key={lang.id}
                type="button"
                onClick={() => updatePrefs({ language: lang.id })}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                  prefs.language === lang.id
                    ? 'border-[#8C5CFF] bg-[#8C5CFF]/18 text-ink-100'
                    : 'border-white/10 bg-ink-950/60 text-ink-300 hover:border-white/25'
                }`}
              >
                {lang.label}
              </button>
            ))}
            {prefs.language === 'ar' && (
              <>
                <button
                  type="button"
                  onClick={() => updatePrefs({ arabicDialect: 'egyptian' })}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                    prefs.arabicDialect === 'egyptian'
                      ? 'border-[#3975E8] bg-[#3975E8]/18 text-ink-100'
                      : 'border-white/10 bg-ink-950/60 text-ink-300'
                  }`}
                >
                  مصرية طبيعية
                </button>
                <button
                  type="button"
                  onClick={() => updatePrefs({ arabicDialect: 'standard' })}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                    prefs.arabicDialect === 'standard'
                      ? 'border-[#3975E8] bg-[#3975E8]/18 text-ink-100'
                      : 'border-white/10 bg-ink-950/60 text-ink-300'
                  }`}
                >
                  فصحى مبسطة
                </button>
              </>
            )}
          </div>
        </div>

        <div className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="shadow-tone" className="block text-xs font-medium text-ink-200">Communication Tone</label>
            <select
              id="shadow-tone"
              value={prefs.tone}
              onChange={(e) => updatePrefs({ tone: e.target.value as typeof prefs.tone })}
              className="w-full rounded-lg border border-white/12 bg-ink-950 px-3 py-2 text-xs text-ink-100"
            >
              <option value="calm">Calm &amp; Composed</option>
              <option value="strategic">Strategic &amp; Analytical</option>
              <option value="direct">Direct &amp; Concise</option>
              <option value="encouraging">Encouraging &amp; Grounded</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="shadow-intensity" className="block text-xs font-medium text-ink-200">Coaching Intensity</label>
            <select
              id="shadow-intensity"
              value={prefs.intensity}
              onChange={(e) => updatePrefs({ intensity: e.target.value as typeof prefs.intensity })}
              className="w-full rounded-lg border border-white/12 bg-ink-950 px-3 py-2 text-xs text-ink-100"
            >
              <option value="light">Light</option>
              <option value="balanced">Balanced</option>
              <option value="focused">Focused</option>
            </select>
          </div>
        </div>
      </section>

      {/* Voice */}
      <section className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-ink-100">Voice &amp; Speech</h3>
            <p className="text-xs text-ink-400">Browser-native TTS/STT fallback active. Server neural voices require external provider configuration.</p>
          </div>
          <button
            type="button"
            onClick={speakSample}
            className="btn-ghost !min-h-[34px] px-3 text-xs"
          >
            <Volume2 size={13} />
            <span>Test Voice</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {([
            { id: 'text-only', label: 'Text Only' },
            { id: 'text-and-voice', label: 'Text + Voice' },
            { id: 'voice-first', label: 'Voice First' },
          ] as const).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => updatePrefs({ voice: { ...prefs.voice, mode: m.id, ttsEnabled: m.id !== 'text-only' } })}
              className={`rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                prefs.voice.mode === m.id
                  ? 'border-[#8C5CFF] bg-[#8C5CFF]/18 text-ink-100'
                  : 'border-white/10 bg-ink-950/60 text-ink-300'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1">
            <label htmlFor="shadow-rate" className="block text-xs text-ink-300">
              Speech Speed: <span className="font-mono">{prefs.voice.speechRate.toFixed(2)}×</span>
            </label>
            <input
              id="shadow-rate"
              type="range"
              min="0.7"
              max="1.4"
              step="0.05"
              value={prefs.voice.speechRate}
              onChange={(e) => updatePrefs({ voice: { ...prefs.voice, speechRate: Number(e.target.value) } })}
              className="w-full accent-[#8C5CFF]"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="shadow-vol" className="block text-xs text-ink-300">
              Volume: <span className="font-mono">{Math.round(prefs.voice.volume * 100)}%</span>
            </label>
            <input
              id="shadow-vol"
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={prefs.voice.volume}
              onChange={(e) => updatePrefs({ voice: { ...prefs.voice, volume: Number(e.target.value) } })}
              className="w-full accent-[#3975E8]"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="shadow-voice" className="block text-xs text-ink-300">Voice</label>
            <select
              id="shadow-voice"
              value={prefs.voice.preferredVoiceName ?? ''}
              onChange={(e) => updatePrefs({ voice: { ...prefs.voice, preferredVoiceName: e.target.value || null } })}
              className="w-full rounded-lg border border-white/12 bg-ink-950 px-2.5 py-1.5 text-xs text-ink-100"
            >
              <option value="">Auto-select best voice</option>
              {voices.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </div>
        </div>

        <ToggleRow
          label="Spoken Achievement Reactions"
          description="Speak congratulations aloud when STRYVEN is open and an achievement is confirmed."
          enabled={prefs.voice.spokenAchievements}
          onToggle={() =>
            updatePrefs({
              voice: { ...prefs.voice, spokenAchievements: !prefs.voice.spokenAchievements },
              reactions: { ...prefs.reactions, spokenEnabled: !prefs.voice.spokenAchievements },
            })
          }
        />
      </section>

      {/* Achievement Reactions */}
      <section className="px-4 sm:px-6 py-2 divide-y divide-white/[0.08]">
        <ToggleRow
          label="In-App Achievement Reactions"
          description="Show immediate Shadow reactions when quests, workouts, study sessions, or rules complete."
          enabled={prefs.reactions.inAppEnabled}
          onToggle={() => updatePrefs({ reactions: { ...prefs.reactions, inAppEnabled: !prefs.reactions.inAppEnabled } })}
        />
        <ToggleRow
          label="Small Achievement Reactions"
          description="Concise recognition for individual quests, tasks, and Personal Rule completions."
          enabled={prefs.reactions.smallAchievements}
          onToggle={() => updatePrefs({ reactions: { ...prefs.reactions, smallAchievements: !prefs.reactions.smallAchievements } })}
        />
        <ToggleRow
          label="Major Milestone Celebrations"
          description="Highlight rank-ups, daily board clears, and streak/workout/rule milestones."
          enabled={prefs.reactions.majorAchievements}
          onToggle={() => updatePrefs({ reactions: { ...prefs.reactions, majorAchievements: !prefs.reactions.majorAchievements } })}
        />
      </section>

      {/* Mobile PWA & Device-Specific Web Push */}
      <section className="p-4 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <Smartphone size={18} className="mt-0.5 text-[#3975E8] shrink-0" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-bold text-ink-100">Mobile PWA &amp; Device Push</h3>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#C4B5FD]">
                VAPID: {pushCaps.vapidConfigured ? 'Public Key Set' : 'Missing'}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-ink-400">{pushCaps.note}</p>
            <p className="text-[11px] text-ink-500">
              Closed browser/PWA sessions cannot run autonomous background speech; mobile notifications use Web Push only when server secrets are configured.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[180px] flex-1 space-y-1">
            <label htmlFor="shadow-device-label" className="block text-xs text-ink-300">This Device Label</label>
            <input
              id="shadow-device-label"
              type="text"
              maxLength={48}
              value={deviceLabel}
              onChange={(e) => setDeviceLabel(e.target.value)}
              className="w-full rounded-lg border border-white/12 bg-ink-950 px-3 py-2 text-xs text-ink-100"
            />
          </div>
          <button
            type="button"
            disabled={subscribing}
            onClick={() => void handleEnableDevicePush()}
            className="btn-primary !min-h-[38px] px-4 text-xs"
          >
            <Bell size={13} />
            <span>{subscribing ? 'Registering…' : 'Enable Push on This Device'}</span>
          </button>
        </div>

        {devices.length > 0 && (
          <div className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink-400">Registered Devices ({devices.length})</p>
            {devices.map((dev) => (
              <div
                key={dev.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-ink-950/60 px-3 py-2 text-xs"
              >
                <div>
                  <strong className="text-ink-100">{dev.deviceLabel}</strong>
                  <span className="ml-2 font-mono text-[10px] uppercase text-ink-400">{dev.platform}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDisableDevicePush(dev.id)}
                  className="inline-flex items-center gap-1 text-[11px] text-danger-400 hover:underline"
                >
                  <Trash2 size={12} />
                  <span>Remove</span>
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-white/[0.08]">
          <div className="space-y-1">
            <label htmlFor="shadow-quiet-start" className="block text-xs text-ink-300">Quiet Hours Start</label>
            <input
              id="shadow-quiet-start"
              type="time"
              value={prefs.notifications.quietHours.start}
              onChange={(e) =>
                updatePrefs({
                  notifications: {
                    ...prefs.notifications,
                    quietHours: { ...prefs.notifications.quietHours, start: e.target.value },
                  },
                })
              }
              className="w-full rounded-lg border border-white/12 bg-ink-950 px-3 py-1.5 text-xs text-ink-100"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="shadow-quiet-end" className="block text-xs text-ink-300">Quiet Hours End</label>
            <input
              id="shadow-quiet-end"
              type="time"
              value={prefs.notifications.quietHours.end}
              onChange={(e) =>
                updatePrefs({
                  notifications: {
                    ...prefs.notifications,
                    quietHours: { ...prefs.notifications.quietHours, end: e.target.value },
                  },
                })
              }
              className="w-full rounded-lg border border-white/12 bg-ink-950 px-3 py-1.5 text-xs text-ink-100"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="shadow-quiet-tz" className="block text-xs text-ink-300">Timezone (IANA)</label>
            <select
              id="shadow-quiet-tz"
              value={prefs.notifications.quietHours.timezone}
              onChange={(e) =>
                updatePrefs({
                  notifications: {
                    ...prefs.notifications,
                    quietHours: { ...prefs.notifications.quietHours, timezone: e.target.value },
                  },
                })
              }
              className="w-full rounded-lg border border-white/12 bg-ink-950 px-2.5 py-1.5 text-xs text-ink-100"
            >
              {Array.from(new Set([prefs.notifications.quietHours.timezone, ...COMMON_TIMEZONES])).map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
        </div>

        <ToggleRow
          label="Enforce Quiet Hours"
          description={`Timezone: ${prefs.notifications.quietHours.timezone}. Suppress proactive alerts during rest windows on both client and server.`}
          enabled={prefs.notifications.quietHours.enabled}
          onToggle={() =>
            updatePrefs({
              notifications: {
                ...prefs.notifications,
                quietHours: { ...prefs.notifications.quietHours, enabled: !prefs.notifications.quietHours.enabled },
              },
            })
          }
        />

        <div className="divide-y divide-white/[0.06] pt-1">
          {PUSH_CATEGORIES.map((cat) => (
            <ToggleRow
              key={cat.id}
              label={cat.label}
              description={cat.description}
              enabled={Boolean(prefs.notifications.categories[cat.id])}
              onToggle={() =>
                updatePrefs({
                  notifications: {
                    ...prefs.notifications,
                    categories: {
                      ...prefs.notifications.categories,
                      [cat.id]: !prefs.notifications.categories[cat.id],
                    },
                  },
                })
              }
            />
          ))}
        </div>
      </section>

      {/* Memory & Privacy Controls */}
      <section className="p-4 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-base font-bold text-ink-100">Memory &amp; Privacy</h3>
          <span className="font-mono text-xs text-ink-400">{memories.length} memories stored</span>
        </div>
        <ToggleRow
          label="Enable Long-Term Memory"
          description="Keep approved goals, milestones, and preferences scoped strictly to your account."
          enabled={prefs.memoryEnabled}
          onToggle={() => updatePrefs({ memoryEnabled: !prefs.memoryEnabled })}
        />
        <div className="flex flex-wrap gap-2 pt-2">
          <button type="button" onClick={exportData} className="btn-ghost !min-h-[36px] px-3 text-xs">
            <Download size={13} />
            <span>Export Shadow Data</span>
          </button>
          <button type="button" onClick={clearMessages} className="btn-ghost !min-h-[36px] px-3 text-xs">
            Clear Conversations
          </button>
          <button type="button" onClick={clearMemories} className="btn-ghost !min-h-[36px] px-3 text-xs text-danger-400">
            Clear All Memories
          </button>
        </div>
      </section>
    </div>
  );
}
