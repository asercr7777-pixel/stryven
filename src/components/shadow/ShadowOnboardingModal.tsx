import { useState } from 'react';
import { Dialog } from '../ui/Dialog';
import type {
  ShadowArabicDialect,
  ShadowIntensity,
  ShadowLanguage,
  ShadowPreferences,
  ShadowVoiceMode,
} from '../../lib/shadow/types';
import { ShadowCore } from './ShadowCore';

interface ShadowOnboardingModalProps {
  open: boolean;
  username: string;
  prefs: ShadowPreferences;
  reducedMotion?: boolean;
  onSave: (patch: Partial<ShadowPreferences>, primaryGoal?: string) => void;
  onSkip: () => void;
}

export function ShadowOnboardingModal({
  open,
  username,
  prefs,
  reducedMotion = false,
  onSave,
  onSkip,
}: ShadowOnboardingModalProps) {
  const [language, setLanguage] = useState<ShadowLanguage>(prefs.language);
  const [arabicDialect, setArabicDialect] = useState<ShadowArabicDialect>(prefs.arabicDialect);
  const [intensity, setIntensity] = useState<ShadowIntensity>(prefs.intensity);
  const [voiceMode, setVoiceMode] = useState<ShadowVoiceMode>(prefs.voice.mode);
  const [primaryGoal, setPrimaryGoal] = useState('');

  const isAr = language === 'ar';

  return (
    <Dialog
      open={open}
      onClose={onSkip}
      title="Meet SHADOW"
      size="md"
    >
      <div className="space-y-5" dir={isAr ? 'rtl' : 'ltr'}>
        <div className="flex items-center gap-3.5 rounded-xl border border-white/[0.08] bg-ink-950/70 p-3.5">
          <ShadowCore state="coaching" size="md" reducedMotion={reducedMotion} />
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-ink-100">
              {isAr ? `أهلًا ${username || 'Hunter'}` : `Welcome, ${username || 'Hunter'}`}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-300">
              {isAr
                ? 'اضبط لغة وتفاعل Shadow حسب تفضيلك. يمكنك تخطي أي خطوة وتعديلها لاحقًا من الإعدادات.'
                : 'Configure how Shadow communicates with you. This is optional—you can adjust everything later in Settings.'}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-ink-200">
            {isAr ? 'لغة Shadow (مستقلة عن لغة التطبيق)' : 'Shadow Language (independent from app UI)'}
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(['en', 'ar'] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setLanguage(lang)}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                  language === lang
                    ? 'border-[#8C5CFF] bg-[#8C5CFF]/18 text-ink-100'
                    : 'border-white/10 bg-ink-950/50 text-ink-300 hover:border-white/20'
                }`}
              >
                {lang === 'en' ? 'English' : 'العربية (Arabic)'}
              </button>
            ))}
          </div>
        </div>

        {language === 'ar' && (
          <div className="space-y-2">
            <label className="block text-xs font-medium text-ink-200">أسلوب العربية</label>
            <div className="grid grid-cols-2 gap-2">
              {([
                { id: 'egyptian', label: 'مصرية طبيعية' },
                { id: 'standard', label: 'فصحى مبسطة' },
              ] as const).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setArabicDialect(d.id)}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                    arabicDialect === d.id
                      ? 'border-[#3975E8] bg-[#3975E8]/18 text-ink-100'
                      : 'border-white/10 bg-ink-950/50 text-ink-300 hover:border-white/20'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2">
          <label className="block text-xs font-medium text-ink-200">
            {isAr ? 'وضع الصوت' : 'Voice Mode'}
          </label>
          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'text-only', label: isAr ? 'نص فقط' : 'Text Only' },
              { id: 'text-and-voice', label: isAr ? 'نص + صوت' : 'Text + Voice' },
              { id: 'voice-first', label: isAr ? 'الصوت أولًا' : 'Voice First' },
            ] as const).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setVoiceMode(m.id)}
                className={`rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                  voiceMode === m.id
                    ? 'border-[#8C5CFF] bg-[#8C5CFF]/18 text-ink-100'
                    : 'border-white/10 bg-ink-950/50 text-ink-300 hover:border-white/20'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-ink-200">
            {isAr ? 'شدة المتابعة' : 'Coaching Intensity'}
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(['light', 'balanced', 'focused'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setIntensity(lvl)}
                className={`rounded-lg border px-2 py-2 text-xs font-semibold capitalize transition ${
                  intensity === lvl
                    ? 'border-[#3975E8] bg-[#3975E8]/18 text-ink-100'
                    : 'border-white/10 bg-ink-950/50 text-ink-300 hover:border-white/20'
                }`}
              >
                {isAr ? (lvl === 'light' ? 'خفيفة' : lvl === 'balanced' ? 'متوازنة' : 'مركّزة') : lvl}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="shadow-onboard-goal" className="block text-xs font-medium text-ink-200">
            {isAr ? 'هدفك الرئيسي الحالي (اختياري)' : 'Current Primary Goal (optional)'}
          </label>
          <input
            id="shadow-onboard-goal"
            type="text"
            value={primaryGoal}
            onChange={(e) => setPrimaryGoal(e.target.value)}
            maxLength={200}
            placeholder={
              isAr ? 'مثال: الالتزام بالتمرين 4 أيام أسبوعيًا' : 'e.g., Stay consistent with 4 workouts/week & 1h daily study'
            }
            className="w-full rounded-lg border border-white/12 bg-ink-950/80 px-3 py-2 text-xs text-ink-100 placeholder:text-ink-500 focus:border-[#8C5CFF] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button type="button" onClick={onSkip} className="btn-ghost !min-h-[38px] px-4 text-xs">
            {isAr ? 'تخطي' : 'Skip for now'}
          </button>
          <button
            type="button"
            onClick={() =>
              onSave(
                {
                  language,
                  arabicDialect,
                  intensity,
                  onboardingCompleted: true,
                  voice: { ...prefs.voice, mode: voiceMode, ttsEnabled: voiceMode !== 'text-only' },
                },
                primaryGoal.trim() || undefined,
              )
            }
            className="btn-primary !min-h-[38px] px-4 text-xs font-semibold"
          >
            {isAr ? 'حفظ والبدء' : 'Save & Activate'}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
