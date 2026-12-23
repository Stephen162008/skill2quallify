import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';

export const VOICE_LANGUAGES: { code: string; label: string }[] = [
  { code: 'en-IN', label: 'English (India)' },
  { code: 'te-IN', label: 'Telugu' },
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'ta-IN', label: 'Tamil' },
  { code: 'kn-IN', label: 'Kannada' },
  { code: 'mr-IN', label: 'Marathi' },
  { code: 'bn-IN', label: 'Bengali' },
];

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

// Ensures only one microphone dictation session is active at a time across the page
let stopCurrentlyActiveRecognition: (() => void) | null = null;

function mapSpeechError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission denied. Allow mic access in your browser bar.';
    case 'audio-capture':
      return 'No microphone detected on this device.';
    case 'no-speech':
      return 'No speech detected. Try speaking closer to the microphone.';
    case 'network':
      return 'Browser speech recognition requires an internet connection.';
    case 'aborted':
      return '';
    default:
      return `Voice input stopped (${code}).`;
  }
}

export function appendSpokenText(existing: string, spoken: string): string {
  const cleanSpoken = spoken.trim();
  if (!cleanSpoken) return existing;
  const trimmedExisting = existing.trimEnd();
  if (!trimmedExisting) return cleanSpoken;
  const needsSpace = !/[\s\n]$/.test(existing);
  return `${trimmedExisting}${needsSpace ? ' ' : ''}${cleanSpoken}`;
}

export function VoiceDictationButton({
  onTranscript,
  lang = 'en-IN',
  disabled = false,
  compact = false,
}: {
  onTranscript: (finalText: string) => void;
  lang?: string;
  disabled?: boolean;
  compact?: boolean;
}) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  const supported = isSpeechRecognitionSupported();

  const stopListening = () => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.onend = null;
        rec.onerror = null;
        rec.onresult = null;
        rec.stop();
      } catch {
        // Ignore stop errors if already ended
      }
    }
    setListening(false);
    setInterim('');
  };

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        stopListening();
      }
    };
  }, []);

  const handleToggle = () => {
    if (disabled) return;
    if (!supported) {
      setError('Voice input requires Chrome or Edge.');
      return;
    }

    if (listening) {
      stopListening();
      if (stopCurrentlyActiveRecognition === stopListening) {
        stopCurrentlyActiveRecognition = null;
      }
      return;
    }

    // Stop any other active mic button on the page first
    if (stopCurrentlyActiveRecognition) {
      stopCurrentlyActiveRecognition();
      stopCurrentlyActiveRecognition = null;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    setError(null);
    setInterim('');

    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;

    rec.onstart = () => {
      setListening(true);
    };

    rec.onresult = (event) => {
      let finalChunk = '';
      let interimChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const transcript = result[0]?.transcript || '';
        if (result.isFinal) {
          finalChunk += transcript;
        } else {
          interimChunk += transcript;
        }
      }
      if (finalChunk.trim()) {
        onTranscriptRef.current(finalChunk.trim());
      }
      setInterim(interimChunk.trim());
    };

    rec.onerror = (event) => {
      const msg = mapSpeechError(event.error);
      if (msg) setError(msg);
      setListening(false);
      setInterim('');
      recognitionRef.current = null;
      if (stopCurrentlyActiveRecognition === stopListening) {
        stopCurrentlyActiveRecognition = null;
      }
    };

    rec.onend = () => {
      setListening(false);
      setInterim('');
      recognitionRef.current = null;
      if (stopCurrentlyActiveRecognition === stopListening) {
        stopCurrentlyActiveRecognition = null;
      }
    };

    recognitionRef.current = rec;
    stopCurrentlyActiveRecognition = stopListening;

    try {
      rec.start();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start voice recognition.');
      setListening(false);
      recognitionRef.current = null;
    }
  };

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <div className="inline-flex items-center gap-1.5">
        {listening && interim && (
          <span className="max-w-[220px] truncate px-2 py-0.5 rounded-[6px] bg-[#FEF2F2] border border-[#FECACA] text-[11px] text-[#991B1B]">
            {interim}
          </span>
        )}
        <button
          type="button"
          disabled={disabled || !supported}
          onClick={handleToggle}
          title={
            !supported
              ? 'Voice input requires Chrome or Edge'
              : listening
              ? 'Stop voice recording'
              : `Speak answer (${lang})`
          }
          aria-label={listening ? 'Stop voice recording' : 'Start voice dictation'}
          className={`h-8 ${compact ? 'px-2.5' : 'px-3'} rounded-[6px] text-[12px] font-medium inline-flex items-center gap-1.5 border transition-colors disabled:opacity-45 ${
            listening
              ? 'bg-[#DC2626] hover:bg-[#B91C1C] border-[#DC2626] text-white'
              : 'bg-white hover:bg-[#F4F6F9] border-[#111827]/15 text-[#111827]'
          }`}
        >
          {listening ? (
            <>
              <Square className="w-3 h-3 fill-current" strokeWidth={1.75} />
              <span>Stop</span>
            </>
          ) : (
            <>
              <Mic className="w-3.5 h-3.5 text-[#1D5FA7]" strokeWidth={1.75} />
              <span>{compact ? 'Speak' : 'Voice input'}</span>
            </>
          )}
        </button>
      </div>
      {error && (
        <span className="text-[11px] text-[#B91C1C] bg-white/95 px-1.5 py-0.5 rounded border border-[#FECACA]">
          {error}
        </span>
      )}
    </div>
  );
}
