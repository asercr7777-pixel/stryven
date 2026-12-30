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

export function stopShadowSpeech(): void {
  if (!isTtsSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* ignore speech cleanup failures */
  }
}

export function pauseShadowSpeech(): void {
  if (!isTtsSupported()) return;
  try {
    if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
      window.speechSynthesis.pause();
    }
  } catch {
    /* ignore */
  }
}

export function resumeShadowSpeech(): void {
  if (!isTtsSupported()) return;
  try {
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
  } catch {
    /* ignore */
  }
}

export function speakShadowText(params: {
  text: string;
  language: ShadowLanguage;
  voicePrefs: ShadowVoicePrefs;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
}): boolean {
  if (!isTtsSupported()) {
    params.onError?.('Speech synthesis is not supported on this browser.');
    return false;
  }
  if (!params.voicePrefs.ttsEnabled || params.voicePrefs.mode === 'text-only') {
    return false;
  }
  const chunks = chunkSpeechText(params.text);
  if (chunks.length === 0) return false;

  try {
    window.speechSynthesis.cancel();
    const voices = window.speechSynthesis.getVoices();
    const selectedVoice = selectShadowVoice(voices, params.language, params.voicePrefs.preferredVoiceName);
    const rate = Math.max(0.7, Math.min(1.5, params.voicePrefs.speechRate));
    const volume = Math.max(0, Math.min(1, params.voicePrefs.volume));

    let started = false;
    chunks.forEach((chunk, index) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = getSpeechLocale(params.language);
      utterance.rate = rate;
      utterance.volume = volume;
      utterance.pitch = 0.92; // Slightly calm, composed register
      if (selectedVoice) utterance.voice = selectedVoice;
      utterance.onstart = () => {
        if (!started) {
          started = true;
          params.onStart?.();
        }
      };
      utterance.onend = () => {
        if (index === chunks.length - 1) params.onEnd?.();
      };
      utterance.onerror = () => {
        if (index === chunks.length - 1) {
          params.onError?.('Voice playback interrupted or unavailable.');
        }
      };
      window.speechSynthesis.speak(utterance);
    });
    return true;
  } catch {
    params.onError?.('Could not start voice playback.');
    return false;
  }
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
