'use client';

import { useState } from 'react';
import { Bot, Send, Square, Volume2 } from 'lucide-react';

interface CardAiVoiceWidgetProps {
  slug: string;
  ownerName: string;
  voiceText: string;
  aiConfigured: boolean;
  googleWalletConfigured: boolean;
}

const LANGS = [
  { code: 'en-IN', label: 'English' },
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'ta-IN', label: 'Tamil' },
  { code: 'te-IN', label: 'Telugu' },
  { code: 'kn-IN', label: 'Kannada' },
  { code: 'ml-IN', label: 'Malayalam' },
];

export function CardAiVoiceWidget({
  slug,
  ownerName,
  voiceText,
  aiConfigured,
  googleWalletConfigured,
}: CardAiVoiceWidgetProps) {
  const [speaking, setSpeaking] = useState(false);
  const [lang, setLang] = useState('en-IN');
  const [chatOpen, setChatOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleSpeak = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(voiceText);
    utter.lang = lang;
    utter.rate = 0.98;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const askTwin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || loading) return;
    const msg = question.trim();
    setQuestion('');
    setError(null);
    setMessages((prev) => [...prev, { role: 'user', text: msg }]);
    setLoading(true);
    try {
      const res = await fetch('/api/ai/digital-twin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, message: msg, language: lang.split('-')[0] }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Could not reach AI Digital Twin.');
      } else {
        setMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
      }
    } catch {
      setError('Network error reaching AI Digital Twin.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="rounded-[2rem] border border-zinc-800/90 bg-zinc-900/75 p-4 shadow-xl backdrop-blur-md sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleSpeak}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
          >
            {speaking ? <Square className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            {speaking ? 'Stop voice intro' : 'Listen to intro'}
          </button>
          <select
            aria-label="Voice language"
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-200"
          >
            {LANGS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {googleWalletConfigured ? (
            <a
              href={`/api/wallet/google/${encodeURIComponent(slug)}?redirect=1`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-semibold text-white hover:border-emerald-400"
            >
              Google Wallet
            </a>
          ) : null}
          {aiConfigured ? (
            <button
              type="button"
              onClick={() => setChatOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-cyan-400"
            >
              <Bot className="h-3.5 w-3.5" />
              Ask {ownerName.split(' ')[0]}&apos;s AI
            </button>
          ) : null}
        </div>
      </div>

      {aiConfigured && chatOpen ? (
        <div className="mt-4 space-y-3 border-t border-zinc-800 pt-4">
          <div className="max-h-56 space-y-2 overflow-y-auto pr-1 text-xs">
            {messages.length === 0 ? (
              <p className="text-zinc-400">
                Ask about services, prices, availability, or how to work with {ownerName}.
              </p>
            ) : (
              messages.map((m, i) => (
                <div
                  key={i}
                  className={`rounded-2xl px-3.5 py-2.5 ${
                    m.role === 'user'
                      ? 'ml-8 bg-emerald-500/20 text-emerald-100'
                      : 'mr-8 border border-zinc-800 bg-zinc-950 text-zinc-200'
                  }`}
                >
                  {m.text}
                </div>
              ))
            )}
          </div>
          {error ? <p className="text-xs text-red-300">{error}</p> : null}
          <form onSubmit={askTwin} className="flex gap-2">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question…"
              className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              disabled={loading || !question.trim()}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {loading ? '…' : 'Ask'}
            </button>
          </form>
        </div>
      ) : null}
    </section>
  );
}
