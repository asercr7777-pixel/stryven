import { useState } from 'react';
import { Bell, Download, Play, RefreshCw, RotateCcw, Smartphone, Square, Trash2, Volume2 } from 'lucide-react';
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
import { COMMON_TIMEZONES, formatShadowSyncLabel } from '../../lib/shadow/sync';
import { SHADOW_OFFICIAL_VOICE } from '../../lib/shadow/voice';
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
    voiceHealth,
    voiceLoading,
    speaking,
    voiceError,
    hasReplayAudio,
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
    stopSpeech,
    replayLastSpeech,
    openOnboarding,
    refreshHealth,
    refreshVoiceHealth,
    syncNow,
  } = useShadow();

  const [deviceLabel, setDeviceLabel] = useState(() => buildDefaultDeviceLabel());
  const [subscribing, setSubscribing] = useState(false);
  const [confirmClear, setConfirmClear] = useState<'conversations' | 'memories' | null>(null);
  const pushCaps = detectPushCapabilities();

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
              Cloud Sync: {formatShadowSyncLabel(syncStatus.state, prefs.language === 'ar')}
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

      {/* Voice — Official SHADOW Voice: Omar (ElevenLabs) */}
      <section className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-bold text-ink-100">Official Voice: {SHADOW_OFFICIAL_VOICE.name}</h3>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#C4B5FD]">
                {voiceHealth.status === 'configured'
                  ? voiceHealth.voiceAccessible === true
                    ? 'Verified Ready'
                    : 'Configured'
                  : voiceHealth.status === 'offline'
                    ? 'Offline'
                    : voiceHealth.status === 'error'
                      ? 'Access Error'
                      : 'Unavailable'}
              </span>
            </div>
            <p className="text-xs text-ink-400">
              {voiceHealth.detail} Browser system fallback voices are disabled so Shadow never switches to an unintended voice.
            </p>
          </div>
          <button
            type="button"
            onClick={() => refreshVoiceHealth(true)}
            className="btn-ghost !min-h-[34px] px-3 text-xs shrink-0"
          >
            <RefreshCw size={12} />
            <span>Check Access</span>
          </button>
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 rounded-lg border border-white/[0.08] bg-ink-950/60 p-3 text-xs">
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-wider text-ink-400">Current Voice</dt>
            <dd className="font-semibold text-ink-100">{SHADOW_OFFICIAL_VOICE.name}</dd>
          </div>
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-wider text-ink-400">Provider</dt>
            <dd className="font-semibold text-ink-100">ElevenLabs</dd>
          </div>
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-wider text-ink-400">Accent</dt>
            <dd className="font-semibold text-ink-100">{SHADOW_OFFICIAL_VOICE.accent}</dd>
          </div>
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-wider text-ink-400">Character</dt>
            <dd className="font-semibold text-ink-100">{SHADOW_OFFICIAL_VOICE.character}</dd>
          </div>
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-wider text-ink-400">Delivery</dt>
            <dd className="font-semibold text-ink-100">{SHADOW_OFFICIAL_VOICE.delivery}</dd>
          </div>
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-wider text-ink-400">Voice ID</dt>
            <dd className="font-mono text-[11px] text-[#93C5FD] truncate">{voiceHealth.voiceId}</dd>
          </div>
        </dl>

        <ToggleRow
          label="Consent to External TTS (ElevenLabs)"
          description="Required before any Shadow text is sent to ElevenLabs via our secure server proxy to generate Omar audio. Defaults to off."
          enabled={Boolean(prefs.voice.externalTtsConsent)}
          onToggle={() =>
            updatePrefs({
              voice: {
                ...prefs.voice,
                externalTtsConsent: !prefs.voice.externalTtsConsent,
                provider: 'elevenlabs',
                preferredVoiceName: SHADOW_OFFICIAL_VOICE.name,
              },
            })
          }
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={voiceLoading}
            onClick={speakSample}
            className="btn-primary !min-h-[36px] px-3.5 text-xs"
          >
            <Volume2 size={13} />
            <span>{voiceLoading ? 'Generating Omar…' : speaking ? 'Playing Omar…' : 'Test Omar Voice'}</span>
          </button>
          <button
            type="button"
            disabled={!hasReplayAudio || voiceLoading}
            onClick={replayLastSpeech}
            className="btn-ghost !min-h-[36px] px-3 text-xs disabled:opacity-40"
          >
            <RotateCcw size={13} />
            <span>Replay</span>
          </button>
          <button
            type="button"
            disabled={!speaking && !voiceLoading}
            onClick={stopSpeech}
            className="btn-ghost !min-h-[36px] px-3 text-xs disabled:opacity-40"
          >
            <Square size={12} />
            <span>Stop</span>
          </button>
          {speaking && (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#93C5FD]">
              <Play size={10} /> Playing
            </span>
          )}
        </div>

        <p dir="rtl" className="rounded-lg border border-white/[0.06] bg-ink-950/40 px-3 py-2 text-xs text-ink-300">
          {SHADOW_OFFICIAL_VOICE.testPhrase}
        </p>

        {voiceError && (
          <p role="alert" className="rounded-lg border border-danger-500/40 bg-danger-500/10 px-3 py-2 text-xs text-danger-400">
            {voiceError}
          </p>
        )}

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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor="shadow-rate" className="block text-xs text-ink-300">
              Speech Speed: <span className="font-mono">{Math.min(1.2, Math.max(0.7, prefs.voice.speechRate)).toFixed(2)}×</span>
            </label>
            <input
              id="shadow-rate"
              type="range"
              min="0.7"
              max="1.2"
              step="0.02"
              value={Math.min(1.2, Math.max(0.7, prefs.voice.speechRate))}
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
        </div>

        <ToggleRow
          label="Spoken Achievement Reactions"
          description="Play Omar audio when STRYVEN is open, consent is enabled, and an achievement is confirmed."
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
        {confirmClear && (
          <div
            role="alertdialog"
            aria-modal="true"
            className="rounded-xl border border-danger-500/40 bg-danger-500/10 p-3 space-y-2"
          >
            <p className="text-xs font-semibold text-ink-100">
              {confirmClear === 'conversations' ? 'Clear all conversations?' : 'Clear all Shadow memories?'}
            </p>
            <p className="text-[11px] text-ink-300">
              {confirmClear === 'conversations'
                ? 'Deletes chat history only. Your memories, preferences, timeline events, and STRYVEN progress remain untouched.'
                : 'Deletes saved Shadow memories only. Chat history, preferences, and STRYVEN progress remain untouched.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  if (confirmClear === 'conversations') clearMessages();
                  else clearMemories();
                  setConfirmClear(null);
                }}
                className="rounded-lg border border-danger-500/60 bg-danger-500/25 px-3 py-1.5 text-[11px] font-semibold text-danger-200 hover:bg-danger-500/35"
              >
                {confirmClear === 'conversations' ? 'Yes, Clear Conversations' : 'Yes, Clear All Memories'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(null)}
                className="btn-ghost !min-h-[30px] px-3 text-[11px]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-2 pt-2">
          <button type="button" onClick={exportData} className="btn-ghost !min-h-[36px] px-3 text-xs">
            <Download size={13} />
            <span>Export Shadow Data</span>
          </button>
          <button type="button" onClick={() => setConfirmClear('conversations')} className="btn-ghost !min-h-[36px] px-3 text-xs">
            Clear Conversations
          </button>
          <button type="button" onClick={() => setConfirmClear('memories')} className="btn-ghost !min-h-[36px] px-3 text-xs text-danger-400">
            Clear All Memories
          </button>
        </div>
      </section>
    </div>
  );
}
