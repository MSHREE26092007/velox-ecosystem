'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  DoorOpen,
  Download,
  Info,
  Loader2,
  Nfc,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  ScanLine,
  Search,
  Smartphone,
  Square,
  Trash2,
  UserPlus,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import {
  checkInAction,
  deleteEntryPassAction,
  listEntryLogsAction,
  saveEntryPassAction,
  setEntryPassActiveAction,
} from '@/app/checkin/actions';
import { Field, Notice, PrimaryButton, SecondaryButton, TextInput } from '@/components/ui/form';
import { formatDateTime, formatDay, formatTime, todayInIndia } from '@/lib/format';
import { isWebNfcSupported, normalizeCardUid, scanNfcTagOnce } from '@/lib/nfc/web-nfc';
import type { CheckInResult, EntryLog, EntryPass } from '@/types/velox';

// The check-in station: a phone at the door of a gym, office, club or event. Each card tapped on
// it is checked against the member's passes, shown as "let in" or "not allowed", and logged.

type Tab = 'station' | 'passes' | 'log';
type Station =
  | { kind: 'idle' }
  | { kind: 'ready' }
  | { kind: 'checking'; card: string }
  | { kind: 'result'; result: CheckInResult }
  | { kind: 'error'; message: string };

interface PassForm {
  id: string | null;
  card_uid: string;
  holder_name: string;
  holder_phone: string;
  plan: string;
  valid_until: string;
}

const EMPTY_FORM: PassForm = { id: null, card_uid: '', holder_name: '', holder_phone: '', plan: '', valid_until: '' };
const RESULT_SHOWN_MS = 6000;
const SAME_CARD_IGNORED_MS = 5000;

const REASON_TEXT: Record<EntryLog['reason'], string> = {
  ok: 'Let in',
  unknown: 'No pass for this card',
  paused: 'Pass paused',
  expired: 'Pass ended',
};

function byName(a: EntryPass, b: EntryPass) {
  return a.holder_name.localeCompare(b.holder_name, 'en', { sensitivity: 'base' });
}

function passStatus(pass: EntryPass, today: string): { label: string; tone: 'ok' | 'warn' | 'off' } {
  if (!pass.is_active) return { label: 'Paused', tone: 'off' };
  if (pass.valid_until && pass.valid_until < today) return { label: `Ended ${formatDay(pass.valid_until)}`, tone: 'off' };
  if (pass.valid_until) {
    const daysLeft = Math.round((Date.parse(`${pass.valid_until}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
    return { label: `Till ${formatDay(pass.valid_until)}`, tone: daysLeft <= 7 ? 'warn' : 'ok' };
  }
  return { label: 'Active', tone: 'ok' };
}

const TONE_CLASS = {
  ok: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  warn: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
  off: 'border-zinc-700 bg-zinc-800 text-zinc-400',
};

function deniedText(result: CheckInResult): string {
  const name = result.pass?.holder_name;
  if (result.entry.reason === 'paused') return `${name ?? 'This'}’s pass is paused.`;
  if (result.entry.reason === 'expired') return `${name ?? 'This'}’s pass ended on ${formatDay(result.pass?.valid_until)}.`;
  return 'This card is not on your pass list.';
}

export function CheckInDesk({
  placeName,
  initialPasses,
  initialEntries,
  initialTodayCount,
}: {
  placeName: string;
  initialPasses: EntryPass[];
  initialEntries: EntryLog[];
  initialTodayCount: number;
}) {
  const [tab, setTab] = useState<Tab>('station');
  const [passes, setPasses] = useState(() => [...initialPasses].sort(byName));
  const [entries, setEntries] = useState(initialEntries);
  const [todayCount, setTodayCount] = useState(initialTodayCount);
  const [today, setToday] = useState(() => todayInIndia());
  const [nfcSupported, setNfcSupported] = useState<boolean | null>(null);

  // Station
  const [station, setStation] = useState<Station>({ kind: 'idle' });
  const [scanning, setScanning] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [typedCard, setTypedCard] = useState('');
  const readerAbort = useRef<AbortController | null>(null);
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const busy = useRef(false);
  const lastTap = useRef<{ card: string; at: number } | null>(null);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanningRef = useRef(false);
  const soundRef = useRef(true);
  soundRef.current = soundOn;

  // Passes
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<PassForm | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [readingCard, setReadingCard] = useState(false);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  // Log
  const [logFilter, setLogFilter] = useState<'all' | 'in' | 'out'>('all');
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    setNfcSupported(isWebNfcSupported());
    const timer = setInterval(() => setToday(todayInIndia()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const keepAwake = async () => {
    try {
      const wake = (navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> } })
        .wakeLock;
      if (wake && document.visibilityState === 'visible') wakeLock.current = await wake.request('screen');
    } catch {
      wakeLock.current = null;
    }
  };

  const signal = (allowed: boolean) => {
    navigator.vibrate?.(allowed ? 150 : [90, 70, 90]);
    const context = audio.current;
    if (!soundRef.current || !context) return;
    const tones: Array<[number, number]> = allowed ? [[880, 0]] : [[240, 0], [240, 0.26]];
    for (const [frequency, start] of tones) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.value = 0.18;
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(context.currentTime + start);
      oscillator.stop(context.currentTime + start + (allowed ? 0.18 : 0.2));
    }
  };

  const prepareAudio = () => {
    if (audio.current) return;
    const AudioCtor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtor) audio.current = new AudioCtor();
  };

  const showForAWhile = (next: Station) => {
    setStation(next);
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setStation(scanningRef.current ? { kind: 'ready' } : { kind: 'idle' }), RESULT_SHOWN_MS);
  };

  const checkCard = async (card: string) => {
    if (!card) {
      showForAWhile({ kind: 'error', message: 'That card gave no chip number. Hold it flat against the back of the phone.' });
      return;
    }
    const now = Date.now();
    if (busy.current) return;
    if (lastTap.current && lastTap.current.card === card && now - lastTap.current.at < SAME_CARD_IGNORED_MS) return;
    lastTap.current = { card, at: now };
    busy.current = true;
    if (resetTimer.current) clearTimeout(resetTimer.current);
    setStation({ kind: 'checking', card });
    try {
      const result = await checkInAction(card);
      if (!result.ok) {
        signal(false);
        showForAWhile({ kind: 'error', message: result.error });
        return;
      }
      setEntries((list) => [result.data.entry, ...list].slice(0, 200));
      setTodayCount(result.data.todayCount);
      signal(result.data.entry.allowed);
      showForAWhile({ kind: 'result', result: result.data });
    } catch {
      signal(false);
      showForAWhile({ kind: 'error', message: 'No connection. Check the internet on this phone and tap again.' });
    } finally {
      busy.current = false;
    }
  };
  const checkCardRef = useRef(checkCard);
  checkCardRef.current = checkCard;

  const stopScanning = (next: Station = { kind: 'idle' }) => {
    readerAbort.current?.abort();
    readerAbort.current = null;
    scanningRef.current = false;
    setScanning(false);
    void wakeLock.current?.release().catch(() => undefined);
    wakeLock.current = null;
    if (resetTimer.current) clearTimeout(resetTimer.current);
    setStation(next);
  };

  const startScanning = async () => {
    prepareAudio();
    if (!window.NDEFReader) return;
    const controller = new AbortController();
    const reader = new window.NDEFReader();
    reader.onreading = (event) => void checkCardRef.current(normalizeCardUid(event.serialNumber || ''));
    reader.onreadingerror = () =>
      showForAWhile({ kind: 'error', message: 'Could not read that card. Hold it flat against the back of the phone for a second.' });
    try {
      await reader.scan({ signal: controller.signal });
      readerAbort.current = controller;
      scanningRef.current = true;
      setScanning(true);
      setStation({ kind: 'ready' });
      await keepAwake();
    } catch (error) {
      const denied = error instanceof DOMException && error.name === 'NotAllowedError';
      setStation({
        kind: 'error',
        message: denied
          ? 'Chrome needs permission to use NFC. Allow it for this site, then press Start again.'
          : 'Could not start the card reader. Turn NFC on in the phone’s settings, then press Start again.',
      });
    }
  };

  // Keep the screen on while the station runs; stop everything when the page closes.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && scanningRef.current) void keepAwake();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      readerAbort.current?.abort();
      void wakeLock.current?.release().catch(() => undefined);
      if (resetTimer.current) clearTimeout(resetTimer.current);
      void audio.current?.close().catch(() => undefined);
    };
  }, []);

  const switchTab = (next: Tab) => {
    // Reading cards for a pass and checking people in cannot share the reader.
    if (next !== 'station' && scanningRef.current) stopScanning();
    setTab(next);
  };

  const submitTypedCard = (event: FormEvent) => {
    event.preventDefault();
    prepareAudio();
    lastTap.current = null;
    void checkCard(typedCard.trim()).then(() => setTypedCard(''));
  };

  // ---------------------------------------------------------------------------
  // Passes
  // ---------------------------------------------------------------------------
  const openForm = (values: Partial<PassForm> = {}) => {
    setForm({ ...EMPTY_FORM, ...values });
    setFormError(null);
    setFormNotice(null);
  };

  const editPass = (pass: EntryPass) =>
    openForm({
      id: pass.id,
      card_uid: pass.card_uid,
      holder_name: pass.holder_name,
      holder_phone: pass.holder_phone ?? '',
      plan: pass.plan ?? '',
      valid_until: pass.valid_until ?? '',
    });

  const addCardFromStation = (card: string) => {
    stopScanning();
    setTab('passes');
    openForm({ card_uid: card });
  };

  const readCardIntoForm = async () => {
    setReadingCard(true);
    setFormError(null);
    try {
      const { cardUid } = await scanNfcTagOnce({ timeoutMs: 30_000 });
      setForm((current) => (current ? { ...current, card_uid: cardUid } : current));
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not read the card.');
    } finally {
      setReadingCard(false);
    }
  };

  const savePass = async (event: FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setFormError(null);
    setFormNotice(null);
    try {
      const { id, ...values } = form;
      const result = await saveEntryPassAction({ id, values });
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      setPasses((list) => [...list.filter((pass) => pass.id !== result.data.id), result.data].sort(byName));
      if (id) {
        setForm(null);
      } else {
        // Ready for the next card: enrolling a whole group is quick.
        setForm({ ...EMPTY_FORM, plan: form.plan, valid_until: form.valid_until });
        setFormNotice(`Pass saved for ${result.data.holder_name}. Add the next person, or close.`);
      }
    } catch {
      setFormError('No connection. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (pass: EntryPass) => {
    setRowBusy(pass.id);
    setListError(null);
    try {
      const result = await setEntryPassActiveAction(pass.id, !pass.is_active);
      if (result.ok) setPasses((list) => list.map((item) => (item.id === pass.id ? result.data : item)));
      else setListError(result.error);
    } catch {
      setListError('No connection. Please try again.');
    } finally {
      setRowBusy(null);
    }
  };

  const removePass = async (pass: EntryPass) => {
    if (!window.confirm(`Delete ${pass.holder_name}’s pass? Their card will be turned away. Past entries stay in the log.`)) return;
    setRowBusy(pass.id);
    setListError(null);
    try {
      const result = await deleteEntryPassAction(pass.id);
      if (result.ok) setPasses((list) => list.filter((item) => item.id !== pass.id));
      else setListError(result.error);
    } catch {
      setListError('No connection. Please try again.');
    } finally {
      setRowBusy(null);
    }
  };

  const visiblePasses = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return passes;
    return passes.filter((pass) => {
      const text = [pass.holder_name, pass.holder_phone, pass.plan, pass.card_uid].filter(Boolean).join(' ').toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [passes, query]);
  const activeCount = passes.filter((pass) => passStatus(pass, today).tone !== 'off').length;

  // ---------------------------------------------------------------------------
  // Log
  // ---------------------------------------------------------------------------
  const refreshLog = async () => {
    setRefreshing(true);
    try {
      const result = await listEntryLogsAction();
      if (result.ok) {
        setEntries(result.data.entries);
        setTodayCount(result.data.todayCount);
      }
    } finally {
      setRefreshing(false);
    }
  };
  const visibleEntries = entries.filter((entry) => (logFilter === 'all' ? true : logFilter === 'in' ? entry.allowed : !entry.allowed));

  // ---------------------------------------------------------------------------
  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'station', label: 'Check in' },
    { id: 'passes', label: `Passes (${passes.length})` },
    { id: 'log', label: 'Entry log' },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" />
          Dashboard
        </Link>

        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-zinc-800 pb-5">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
              <DoorOpen className="h-4 w-4 shrink-0" />
              Entry check-in
            </p>
            <h1 className="mt-1 break-words text-2xl font-bold text-white">{placeName}</h1>
            <p className="mt-1 text-xs text-zinc-400">For a gym, office, club or event: tap each card at the door to see who to let in.</p>
          </div>
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-right">
            <p className="text-2xl font-bold text-emerald-300" data-testid="today-count">
              {todayCount}
            </p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-200/80">In today</p>
          </div>
        </header>

        <nav aria-label="Check-in sections">
          <div className="flex w-max gap-1 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-1">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => switchTab(item.id)}
                aria-current={item.id === tab ? 'page' : undefined}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  item.id === tab ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </nav>

        {tab === 'station' ? (
          <div className="space-y-5">
            <StationPanel station={station} scanning={scanning} onAddCard={addCardFromStation} />

            <div className="flex flex-wrap items-center gap-2">
              {scanning ? (
                <button
                  type="button"
                  onClick={() => stopScanning()}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-red-500/40 bg-red-500/10 px-5 py-3.5 text-sm font-bold text-red-200 transition hover:bg-red-500/20"
                >
                  <Square className="h-4 w-4" />
                  Stop check-in
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startScanning()}
                  disabled={!nfcSupported}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3.5 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Play className="h-4 w-4" />
                  Start check-in
                </button>
              )}
              <button
                type="button"
                onClick={() => setSoundOn((value) => !value)}
                aria-pressed={soundOn}
                className="inline-flex items-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-900 px-4 py-3.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-800"
              >
                {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                {soundOn ? 'Beep on' : 'Beep off'}
              </button>
            </div>

            {nfcSupported === false ? (
              <div className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-100">
                <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <p>
                  Tapping cards works in <strong>Chrome on an Android phone</strong> with NFC switched on. On this device
                  (iPhone or computer), type the card number below instead.
                </p>
              </div>
            ) : null}

            <form onSubmit={submitTypedCard} className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-4">
              <Field label="Check in by card number" hint="For a card that will not read, or on a device without NFC.">
                <div className="flex gap-2">
                  <TextInput
                    value={typedCard}
                    onChange={(event) => setTypedCard(event.target.value)}
                    placeholder="04:A2:3B:4C:5D:6E:7F"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    className="min-w-0 flex-1 font-mono"
                    aria-label="Card number"
                  />
                  <SecondaryButton type="submit" disabled={!typedCard.trim() || station.kind === 'checking'}>
                    <ScanLine className="h-3.5 w-3.5" />
                    Check card
                  </SecondaryButton>
                </div>
              </Field>
            </form>

            <section className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">Latest taps</h2>
                <button type="button" onClick={() => switchTab('log')} className="text-xs font-semibold text-emerald-300 hover:text-emerald-200">
                  Full log
                </button>
              </div>
              <EntryList entries={entries.slice(0, 5)} empty="No taps yet today. Press Start check-in and tap a card." />
            </section>

            <div className="flex items-start gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 text-xs leading-relaxed text-zinc-400">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
              <p>
                This screen tells the person at the door who to let in, and keeps the attendance record. To open a lock or a
                turnstile by itself, the door needs its own NFC reader (13.56 MHz, ISO 14443A, works with NTAG cards): give it
                each card’s number from the Passes list. Card numbers can be copied, so use them where someone is watching or
                the risk is low, not alone for high-security rooms.
              </p>
            </div>
          </div>
        ) : null}

        {tab === 'passes' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[12rem] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <TextInput
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search name, phone, plan or card"
                  className="pl-9"
                  aria-label="Search passes"
                />
              </div>
              <PrimaryButton type="button" onClick={() => openForm()}>
                <UserPlus className="h-4 w-4" />
                Add a pass
              </PrimaryButton>
            </div>
            <p className="text-xs text-zinc-500">
              {passes.length} {passes.length === 1 ? 'pass' : 'passes'}, {activeCount} let in today.
            </p>

            <AnimatePresence>
              {form ? (
                <motion.form
                  key="pass-form"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  onSubmit={savePass}
                  className="space-y-4 rounded-3xl border border-emerald-500/30 bg-zinc-900/80 p-5"
                  data-testid="pass-form"
                >
                  <h2 className="text-sm font-bold text-white">{form.id ? 'Change pass' : 'New pass'}</h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Name">
                      <TextInput
                        value={form.holder_name}
                        onChange={(event) => setForm({ ...form, holder_name: event.target.value })}
                        required
                        maxLength={120}
                        placeholder="Ravi Kumar"
                      />
                    </Field>
                    <Field label="Phone (optional)">
                      <TextInput
                        value={form.holder_phone}
                        onChange={(event) => setForm({ ...form, holder_phone: event.target.value })}
                        type="tel"
                        placeholder="+91 98765 43210"
                      />
                    </Field>
                    <Field label="Plan or role (optional)">
                      <TextInput
                        value={form.plan}
                        onChange={(event) => setForm({ ...form, plan: event.target.value })}
                        maxLength={80}
                        placeholder="Monthly member, Staff, Visitor"
                      />
                    </Field>
                    <Field label="Last day (optional)" hint="Leave empty if the pass never ends.">
                      <TextInput
                        value={form.valid_until}
                        onChange={(event) => setForm({ ...form, valid_until: event.target.value })}
                        type="date"
                        aria-label="Last day"
                      />
                    </Field>
                  </div>
                  <Field
                    label="Card number"
                    hint={nfcSupported ? 'Press “Tap card”, then hold the card to the back of this phone.' : 'Read it on an Android phone, or type it.'}
                  >
                    <div className="flex gap-2">
                      <TextInput
                        value={form.card_uid}
                        onChange={(event) => setForm({ ...form, card_uid: event.target.value })}
                        required
                        placeholder="04:A2:3B:4C:5D:6E:7F"
                        autoCapitalize="characters"
                        autoCorrect="off"
                        spellCheck={false}
                        className="min-w-0 flex-1 font-mono"
                      />
                      {nfcSupported ? (
                        <SecondaryButton type="button" pending={readingCard} onClick={() => void readCardIntoForm()}>
                          {readingCard ? null : <Nfc className="h-3.5 w-3.5" />}
                          {readingCard ? 'Hold card…' : 'Tap card'}
                        </SecondaryButton>
                      ) : null}
                    </div>
                  </Field>
                  {formError ? <Notice tone="error">{formError}</Notice> : null}
                  {formNotice ? <Notice tone="success">{formNotice}</Notice> : null}
                  <div className="flex flex-wrap gap-2">
                    <PrimaryButton type="submit" pending={saving}>
                      {form.id ? 'Save changes' : 'Save pass'}
                    </PrimaryButton>
                    <SecondaryButton type="button" onClick={() => setForm(null)}>
                      Close
                    </SecondaryButton>
                  </div>
                </motion.form>
              ) : null}
            </AnimatePresence>

            {listError ? <Notice tone="error">{listError}</Notice> : null}

            {visiblePasses.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-500">
                {passes.length === 0
                  ? 'No passes yet. Add one for each card you want to let in: members, staff or guests.'
                  : 'No pass matches your search.'}
              </div>
            ) : (
              <ul className="space-y-2.5" data-testid="pass-list">
                {visiblePasses.map((pass) => {
                  const status = passStatus(pass, today);
                  return (
                    <li key={pass.id} className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="break-words text-sm font-bold text-white">{pass.holder_name}</p>
                          <p className="mt-0.5 text-xs text-zinc-400">
                            {[pass.plan, pass.holder_phone].filter(Boolean).join(' · ') || 'No plan or phone'}
                          </p>
                          <p className="mt-1 break-all font-mono text-[11px] text-zinc-500">{pass.card_uid}</p>
                        </div>
                        <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${TONE_CLASS[status.tone]}`}>
                          {status.label}
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <SecondaryButton type="button" disabled={rowBusy === pass.id} onClick={() => editPass(pass)}>
                          <Pencil className="h-3.5 w-3.5" />
                          Change
                        </SecondaryButton>
                        <SecondaryButton type="button" pending={rowBusy === pass.id} onClick={() => void toggleActive(pass)}>
                          {rowBusy === pass.id ? null : pass.is_active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                          {pass.is_active ? 'Pause' : 'Let in again'}
                        </SecondaryButton>
                        <SecondaryButton
                          type="button"
                          disabled={rowBusy === pass.id}
                          onClick={() => void removePass(pass)}
                          className="hover:border-red-500/50 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </SecondaryButton>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}

        {tab === 'log' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-1">
                {(
                  [
                    ['all', 'All'],
                    ['in', 'Let in'],
                    ['out', 'Turned away'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLogFilter(id)}
                    aria-pressed={logFilter === id}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                      logFilter === id ? 'bg-zinc-700 text-white' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <SecondaryButton type="button" pending={refreshing} onClick={() => void refreshLog()}>
                  {refreshing ? null : <RefreshCw className="h-3.5 w-3.5" />}
                  Refresh
                </SecondaryButton>
                <a
                  href="/checkin/export"
                  className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download (CSV)
                </a>
              </div>
            </div>
            <section className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-4">
              <EntryList entries={visibleEntries} empty="No entries to show." withDate />
            </section>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function StationPanel({
  station,
  scanning,
  onAddCard,
}: {
  station: Station;
  scanning: boolean;
  onAddCard: (card: string) => void;
}) {
  const key = station.kind === 'result' ? station.result.entry.id : station.kind;
  return (
    <div className="relative min-h-[17rem]" aria-live="polite" data-testid="station-panel">
      <AnimatePresence mode="wait">
        <motion.section
          key={key}
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={{ duration: 0.15 }}
          className={`flex min-h-[17rem] flex-col items-center justify-center rounded-3xl border p-6 text-center ${
            station.kind === 'result'
              ? station.result.entry.allowed
                ? 'border-emerald-400/60 bg-emerald-500/15'
                : 'border-red-500/60 bg-red-500/15'
              : station.kind === 'error'
                ? 'border-amber-500/50 bg-amber-500/10'
                : 'border-zinc-800 bg-zinc-900/70'
          }`}
        >
          {station.kind === 'result' ? (
            station.result.entry.allowed ? (
              <>
                <CheckCircle2 className="h-16 w-16 text-emerald-300" />
                <p className="mt-3 text-xs font-bold uppercase tracking-[0.2em] text-emerald-200">Let in</p>
                <p className="mt-1 break-words text-3xl font-bold text-white">Welcome, {station.result.pass?.holder_name}</p>
                <p className="mt-2 text-sm text-emerald-100/90">
                  {[
                    station.result.pass?.plan,
                    station.result.pass?.valid_until ? `till ${formatDay(station.result.pass.valid_until)}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Pass active'}
                </p>
                <p className="mt-3 text-xs text-emerald-200/70">{formatTime(station.result.entry.created_at)}</p>
              </>
            ) : (
              <>
                <XCircle className="h-16 w-16 text-red-300" />
                <p className="mt-3 text-xs font-bold uppercase tracking-[0.2em] text-red-200">Not allowed</p>
                <p className="mt-1 break-words text-2xl font-bold text-white">{deniedText(station.result)}</p>
                <p className="mt-2 break-all font-mono text-xs text-red-100/80">{station.result.entry.card_uid}</p>
                {station.result.entry.reason === 'unknown' ? (
                  <button
                    type="button"
                    onClick={() => onAddCard(station.result.entry.card_uid)}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-zinc-900 hover:bg-zinc-200"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Give this card a pass
                  </button>
                ) : null}
              </>
            )
          ) : station.kind === 'checking' ? (
            <>
              <Loader2 className="h-12 w-12 animate-spin text-emerald-300" />
              <p className="mt-3 text-sm font-semibold text-zinc-200">Checking card…</p>
              <p className="mt-1 break-all font-mono text-xs text-zinc-500">{station.card}</p>
            </>
          ) : station.kind === 'error' ? (
            <>
              <Info className="h-12 w-12 text-amber-300" />
              <p className="mt-3 max-w-sm text-sm font-semibold text-amber-100">{station.message}</p>
            </>
          ) : scanning ? (
            <>
              <span className="relative flex h-20 w-20 items-center justify-center">
                <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/20" />
                <Nfc className="relative h-12 w-12 text-emerald-300" />
              </span>
              <p className="mt-4 text-lg font-bold text-white">Ready: tap a card</p>
              <p className="mt-1 text-xs text-zinc-400">Hold each card flat against the back of this phone.</p>
            </>
          ) : (
            <>
              <DoorOpen className="h-14 w-14 text-zinc-500" />
              <p className="mt-3 text-lg font-bold text-white">Check-in is off</p>
              <p className="mt-1 max-w-xs text-xs text-zinc-400">
                Press Start check-in, then tap each card. The screen stays on while it runs.
              </p>
            </>
          )}
        </motion.section>
      </AnimatePresence>
    </div>
  );
}

function EntryList({ entries, empty, withDate = false }: { entries: EntryLog[]; empty: string; withDate?: boolean }) {
  if (entries.length === 0) return <p className="mt-3 text-xs text-zinc-500">{empty}</p>;
  return (
    <ul className="mt-3 divide-y divide-zinc-800" data-testid="entry-list">
      {entries.map((entry) => (
        <li key={entry.id} className="flex items-center justify-between gap-3 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{entry.holder_name ?? 'Unknown card'}</p>
            <p className="truncate font-mono text-[11px] text-zinc-500">{entry.card_uid}</p>
          </div>
          <div className="shrink-0 text-right">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                entry.allowed ? TONE_CLASS.ok : 'border-red-500/40 bg-red-500/10 text-red-200'
              }`}
            >
              {entry.allowed ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
              {REASON_TEXT[entry.reason]}
            </span>
            <p className="mt-0.5 text-[11px] text-zinc-500">{withDate ? formatDateTime(entry.created_at) : formatTime(entry.created_at)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
