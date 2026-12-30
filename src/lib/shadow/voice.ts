import type { ShadowLanguage, ShadowVoicePrefs } from './types';

export interface VoicePlaybackState {
  supported: boolean;
  speaking: boolean;
  paused: boolean;
  error: string | null;
}

export interface SpeechRecognitionResultEvent {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [subIndex: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export function isTtsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function getSpeechRecognitionConstructor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSttSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

export function getSpeechLocale(language: ShadowLanguage): string {
  return language === 'ar' ? 'ar-EG' : 'en-US';
}

export function listAvailableVoices(language: ShadowLanguage): SpeechSynthesisVoice[] {
  if (!isTtsSupported()) return [];
  const voices = window.speechSynthesis.getVoices();
  const prefix = language === 'ar' ? 'ar' : 'en';
  const filtered = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  return filtered.length > 0 ? filtered : voices;
}

export function selectShadowVoice(
  voices: SpeechSynthesisVoice[],
  language: ShadowLanguage,
  preferredName: string | null,
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  if (preferredName) {
    const exact = voices.find((v) => v.name === preferredName);
    if (exact) return exact;
  }
  const prefix = language === 'ar' ? 'ar' : 'en';
  const candidates = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  const pool = candidates.length > 0 ? candidates : voices;
  // Prefer natural/local deep voices without hardcoding vendor lock-in
  const preferred = pool.find((v) => /natural|neural|google|microsoft|samantha|daniel|tarik|maged/i.test(v.name));
  return preferred ?? pool[0] ?? null;
}

/**
 * Splits long text into safe sentence chunks so mobile browsers do not
 * truncate long Web Speech API utterances mid-sentence.
 */
export function chunkSpeechText(text: string, maxChunkLen = 220): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxChunkLen) return [clean];
  const sentences = clean.split(/(?<=[.!?؟])\s+/);
  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    if ((current + ' ' + sentence).trim().length <= maxChunkLen) {
      current = (current + ' ' + sentence).trim();
    } else {
      if (current) chunks.push(current);
      if (sentence.length <= maxChunkLen) {
        current = sentence;
      } else {
        for (let i = 0; i < sentence.length; i += maxChunkLen) {
          chunks.push(sentence.slice(i, i + maxChunkLen));
        }
        current = '';
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export const SHADOW_OFFICIAL_VOICE = {
  name: 'Omar',
  provider: 'elevenlabs' as const,
  voiceId: 'erFJevGCT0rMZPhBbaep',
  accent: 'Egyptian Arabic',
  gender: 'male' as const,
  character: 'Deep & Calm',
  delivery: 'Natural & Smooth',
  modelId: 'eleven_multilingual_v2',
  testPhrase: 'أهلًا، أنا Shadow. أنا هنا علشان أساعدك تراجع تقدمك، ترتب أولوياتك، وتاخد خطوتك الجاية بثبات.',
} as const;

let activeAudioEl: HTMLAudioElement | null = null;
let lastAudioUrl: string | null = null;
let lastAudioText: string | null = null;

function revokeLastAudioUrl(): void {
  if (lastAudioUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    try {
      URL.revokeObjectURL(lastAudioUrl);
    } catch {
      /* ignore URL cleanup errors */
    }
  }
  lastAudioUrl = null;
  lastAudioText = null;
}

export function hasLastShadowAudio(): boolean {
  return Boolean(lastAudioUrl);
}

export function getLastShadowAudioText(): string | null {
  return lastAudioText;
}

export function clearLastShadowAudio(): void {
  stopShadowSpeech();
  revokeLastAudioUrl();
}

export function stopShadowSpeech(): void {
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      /* ignore audio cleanup failures */
    }
    activeAudioEl.onplay = null;
    activeAudioEl.onended = null;
    activeAudioEl.onerror = null;
    activeAudioEl = null;
  }
  if (isTtsSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore speech cleanup failures */
    }
  }
}

export function pauseShadowSpeech(): void {
  if (activeAudioEl && !activeAudioEl.paused) {
    try {
      activeAudioEl.pause();
    } catch {
      /* ignore */
    }
  }
}

export function resumeShadowSpeech(): void {
  if (activeAudioEl && activeAudioEl.paused) {
    void activeAudioEl.play().catch(() => {
      /* ignore resume autoplay rejection */
    });
  }
}

function playAudioUrl(params: {
  url: string;
  volume: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
}): boolean {
  if (typeof Audio === 'undefined') {
    params.onError?.('Audio playback is not supported in this environment.');
    return false;
  }
  stopShadowSpeech();
  try {
    const audio = new Audio(params.url);
    audio.volume = Math.max(0, Math.min(1, params.volume));
    audio.preload = 'auto';
    activeAudioEl = audio;
    audio.onplay = () => {
      params.onStart?.();
    };
    audio.onended = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      params.onEnd?.();
    };
    audio.onerror = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      params.onError?.('Could not play Omar audio clip.');
    };
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      void playPromise.catch((err: unknown) => {
        if (activeAudioEl === audio) activeAudioEl = null;
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError') {
          params.onError?.('Browser blocked automatic audio playback. Press Replay or Speak to play Omar.');
        } else {
          params.onError?.('Could not play Omar audio clip.');
        }
      });
    }
    return true;
  } catch {
    activeAudioEl = null;
    params.onError?.('Audio playback failed to start.');
    return false;
  }
}

export function playAudioBlob(params: {
  blob: Blob;
  text: string;
  volume: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
}): boolean {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    params.onError?.('Browser audio URL API is unavailable.');
    return false;
  }
  stopShadowSpeech();
  revokeLastAudioUrl();
  const nextUrl = URL.createObjectURL(params.blob);
  lastAudioUrl = nextUrl;
  lastAudioText = params.text;
  return playAudioUrl({
    url: nextUrl,
    volume: params.volume,
    onStart: params.onStart,
    onEnd: params.onEnd,
    onError: params.onError,
  });
}

export function replayLastShadowAudio(params: {
  volume: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
}): boolean {
  if (!lastAudioUrl) {
    params.onError?.('No recent Omar audio clip is available to replay.');
    return false;
  }
  return playAudioUrl({
    url: lastAudioUrl,
    volume: params.volume,
    onStart: params.onStart,
    onEnd: params.onEnd,
    onError: params.onError,
  });
}

/**
 * Legacy stub retained to prevent silent fallback to unpredictable/feminine
 * browser system voices. Shadow speech must use ElevenLabs Omar via shadow-tts.
 */
export function speakShadowText(params: {
  text: string;
  language: ShadowLanguage;
  voicePrefs: ShadowVoicePrefs;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
}): boolean {
  void params.text;
  void params.language;
  if (!params.voicePrefs.ttsEnabled || params.voicePrefs.mode === 'text-only') {
    return false;
  }
  params.onError?.('Omar voice (ElevenLabs) is required. Browser fallback voices are disabled.');
  return false;
}

export interface SttController {
  stop: () => void;
  abort: () => void;
}

export function startShadowListening(params: {
  language: ShadowLanguage;
  onTranscript: (text: string, isFinal: boolean) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): SttController | null {
  const Ctor = getSpeechRecognitionConstructor();
  if (!Ctor) {
    params.onError('Speech recognition is not supported on this browser.');
    return null;
  }

  try {
    const recognition = new Ctor();
    recognition.lang = getSpeechLocale(params.language);
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      let full = '';
      let isFinal = false;
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        full += result[0]?.transcript ?? '';
        if (result.isFinal) isFinal = true;
      }
      params.onTranscript(full.trim(), isFinal);
    };
    recognition.onerror = (ev) => {
      const code = ev?.error ?? 'unknown';
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        params.onError('Microphone permission denied. You can continue typing or enable mic access in browser settings.');
      } else if (code === 'no-speech') {
        params.onError('No speech detected. Try again when ready.');
      } else {
        params.onError('Voice input interrupted. You can edit or type your message.');
      }
    };
    recognition.onend = () => params.onEnd();
    recognition.start();

    return {
      stop: () => {
        try {
          recognition.stop();
        } catch {
          /* ignore */
        }
      },
      abort: () => {
        try {
          recognition.abort();
        } catch {
          /* ignore */
        }
      },
    };
  } catch {
    params.onError('Unable to activate microphone right now.');
    return null;
  }
}
