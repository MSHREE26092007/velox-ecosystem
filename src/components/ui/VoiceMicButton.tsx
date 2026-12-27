'use client';

import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { VOICE_LANGUAGES } from '@/lib/security/id-vault';

interface SpeechResultItem {
  0: { transcript: string };
  isFinal: boolean;
}
interface SpeechEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechResultItem>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechCtor = new () => SpeechRecognitionLike;

function getSpeechCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Reusable browser Web Speech API voice typing button (zero API keys, supports Indian English + regional languages).
 * Calls `onTranscript(finalChunk)` whenever the user finishes speaking a phrase.
 */
export function VoiceMicButton({
  onTranscript,
  compact = false,
  showLangPicker = true,
  label = 'Voice Type',
}: {
  onTranscript: (text: string) => void;
  compact?: boolean;
  showLangPicker?: boolean;
  label?: string;
}) {
  const [supported, setSupported] = useState(true);
  const [listening, setListening] = useState(false);
  const [lang, setLang] = useState<string>('en-IN');
  const [error, setError] = useState<string | null>(null);
  const recogRef = useRef<SpeechRecognitionLike | null>(null);
  const cbRef = useRef(onTranscript);
  cbRef.current = onTranscript;

  useEffect(() => {
    setSupported(Boolean(getSpeechCtor()));
    return () => {
      try {
        recogRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const toggle = () => {
    setError(null);
    if (listening) {
      try {
        recogRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setSupported(false);
      setError('Use Chrome/Edge/Safari for voice typing.');
      return;
    }

    try {
      const recog = new Ctor();
      recog.lang = lang;
      recog.continuous = true;
      recog.interimResults = false;
      recog.onresult = (ev: SpeechEventLike) => {
        let finalText = '';
        for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
          const item = ev.results[i];
          if (item?.isFinal && item[0]?.transcript) {
            finalText += item[0].transcript;
          }
        }
        const clean = finalText.trim();
        if (clean) cbRef.current(clean);
      };
      recog.onerror = (ev) => {
        setListening(false);
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setError('Microphone permission denied.');
        } else if (ev.error && ev.error !== 'no-speech' && ev.error !== 'aborted') {
          setError('Voice capture stopped. Try again.');
        }
      };
      recog.onend = () => {
        setListening(false);
      };
      recogRef.current = recog;
      recog.start();
      setListening(true);
    } catch {
      setListening(false);
      setError('Could not start microphone.');
    }
  };

  if (!supported) {
    return (
      <span className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-950 px-2 py-1 text-[10px] text-zinc-500" title="Voice typing requires Chrome, Edge, or Safari">
        <MicOff className="h-3 w-3" /> {compact ? '' : 'Voice N/A'}
      </span>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      {showLangPicker && !compact ? (
        <select
          value={lang}
          onChange={(e) => setLang(e.target.value)}
          disabled={listening}
          aria-label="Voice typing language"
          className="rounded-xl border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-[11px] font-medium text-zinc-200 outline-none focus:border-amber-400"
        >
          {VOICE_LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
      ) : null}
      <button
        type="button"
        onClick={toggle}
        aria-label={listening ? 'Stop voice typing' : label}
        title={listening ? 'Listening — tap to stop' : `${label} (${lang})`}
        className={`inline-flex items-center gap-1.5 rounded-xl border font-bold transition ${
          compact ? 'px-2.5 py-2 text-xs' : 'px-3 py-1.5 text-[11px]'
        } ${
          listening
            ? 'animate-pulse border-rose-400 bg-rose-500/20 text-rose-200'
            : 'border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
        }`}
      >
        {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
        {compact ? null : listening ? 'Listening… Stop' : label}
      </button>
      {error ? <span className="text-[10px] font-semibold text-rose-300">{error}</span> : null}
    </div>
  );
}
