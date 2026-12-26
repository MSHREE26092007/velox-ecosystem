'use client';

import { useState, useTransition } from 'react';
import { Award, Globe2, Heart, Network, Sparkles, Timer, Volume2 } from 'lucide-react';
import {
  addAchievementAction,
  addCompanyMilestoneAction,
  addGlobePinAction,
  addJourneyMilestoneAction,
  addOrgNodeAction,
  addStoryChapterAction,
  moderateAppreciationAction,
  saveExperienceSettingsAction,
} from '@/app/dashboard/experience-actions';
import { Notice } from '@/components/ui/form';
import { UNLOCKABLE_THEMES } from '@/lib/experience/gamification';
import { playSignatureSound, SIGNATURE_SOUNDS, type SignatureSoundId } from '@/lib/experience/signature-sounds';

interface Props {
  slug: string;
  xp: number;
  meta: Record<string, unknown> | null;
  pendingAppreciations: Array<{ id: string; author_name: string; author_company: string | null; message: string; status: string }>;
}

export function IdentityStudioPanel({ slug, xp, meta, pendingAppreciations }: Props) {
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const [welcomeEnabled, setWelcomeEnabled] = useState(meta?.welcome_enabled !== false);
  const [welcomeMsg, setWelcomeMsg] = useState(String(meta?.welcome_message ?? ''));
  const [sound, setSound] = useState<SignatureSoundId>((meta?.signature_sound as SignatureSoundId) ?? 'velvet_chime');
  const [avail, setAvail] = useState<'available' | 'busy' | 'in_meeting' | 'traveling' | 'offline'>((meta?.availability_status as 'available') ?? 'available');
  const [availNote, setAvailNote] = useState(String(meta?.availability_note ?? ''));
  const [thanksMsg, setThanksMsg] = useState(String(meta?.thank_you_message ?? ''));
  const [foundedOn, setFoundedOn] = useState(String(meta?.founded_on ?? ''));
  const [annivOverride, setAnnivOverride] = useState(Boolean(meta?.anniversary_override));
  const [sigText, setSigText] = useState(String(meta?.signature_text ?? ''));
  const [sigStyle, setSigStyle] = useState<'script' | 'crest' | 'monogram'>((meta?.signature_style as 'script') ?? 'script');
  const [legacyStmt, setLegacyStmt] = useState(String(meta?.legacy_statement ?? ''));
  const [successor, setSuccessor] = useState(String(meta?.successor_name ?? ''));
  const [legacyMode, setLegacyMode] = useState(Boolean(meta?.legacy_mode));
  const [theme, setTheme] = useState(String(meta?.card_theme ?? 'gold'));

  // Quick builders
  const [stTitle, setStTitle] = useState(''); const [stCap, setStCap] = useState(''); const [stMetric, setStMetric] = useState('');
  const [jmYear, setJmYear] = useState('2026'); const [jmTitle, setJmTitle] = useState(''); const [jmDesc, setJmDesc] = useState('');
  const [acTitle, setAcTitle] = useState(''); const [acVal, setAcVal] = useState('');
  const [orgName, setOrgName] = useState(''); const [orgRole, setOrgRole] = useState(''); const [orgSlug, setOrgSlug] = useState('');
  const [msTitle, setMsTitle] = useState(''); const [msAt, setMsAt] = useState('');
  const [pinLabel, setPinLabel] = useState(''); const [pinCity, setPinCity] = useState(''); const [pinKind, setPinKind] = useState<'hq' | 'client' | 'partner' | 'event'>('client');

  return (
    <div className="space-y-6 text-xs">
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

      <section className="rounded-3xl border border-amber-500/35 bg-zinc-950 p-5 space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white"><Sparkles className="h-5 w-5 text-amber-400" /> Black &amp; Gold Experience, Sound, Status &amp; Legacy</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-white"><input type="checkbox" checked={welcomeEnabled} onChange={(e) => setWelcomeEnabled(e.target.checked)} /> Enable cinematic welcome screen</label>
          <label className="flex items-center gap-2 text-white"><input type="checkbox" checked={annivOverride} onChange={(e) => setAnnivOverride(e.target.checked)} /> Trigger anniversary celebration mode</label>
          <input value={welcomeMsg} onChange={(e) => setWelcomeMsg(e.target.value)} placeholder="Custom welcome message" className="sm:col-span-2 rounded-xl border border-zinc-700 bg-black px-3 py-2 text-white" />
          <div className="flex gap-2">
            <select value={sound} onChange={(e) => setSound(e.target.value as SignatureSoundId)} className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-black px-3 py-2 text-white">
              {SIGNATURE_SOUNDS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
            <button type="button" onClick={() => playSignatureSound(sound)} className="inline-flex items-center gap-1 rounded-xl border border-amber-400/50 px-3 text-amber-200"><Volume2 className="h-4 w-4" /> Test</button>
          </div>
          <div className="flex gap-2">
            <select value={avail} onChange={(e) => setAvail(e.target.value as typeof avail)} className="rounded-xl border border-zinc-700 bg-black px-2 py-2 text-white">
              {['available', 'busy', 'in_meeting', 'traveling', 'offline'].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <input value={availNote} onChange={(e) => setAvailNote(e.target.value)} placeholder="Status note" className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-black px-2 py-2 text-white" />
          </div>
          <input value={sigText} onChange={(e) => setSigText(e.target.value)} placeholder="Animated signature text" className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-white" />
          <select value={sigStyle} onChange={(e) => setSigStyle(e.target.value as typeof sigStyle)} className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-white">
            <option value="script">Gold Script Stroke</option><option value="crest">Authorized Crest</option><option value="monogram">Monogram Seal</option>
          </select>
          <input type="date" value={foundedOn} onChange={(e) => setFoundedOn(e.target.value)} className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-white" />
          <input value={thanksMsg} onChange={(e) => setThanksMsg(e.target.value)} placeholder="Custom thank-you page note" className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-white" />
          <textarea rows={2} value={legacyStmt} onChange={(e) => setLegacyStmt(e.target.value)} placeholder="Legacy / mission tribute statement for /passport" className="sm:col-span-2 rounded-xl border border-zinc-700 bg-black px-3 py-2 text-white" />
          <input value={successor} onChange={(e) => setSuccessor(e.target.value)} placeholder="Successor / steward name (optional)" className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-white" />
          <label className="flex items-center gap-2 text-white"><input type="checkbox" checked={legacyMode} onChange={(e) => setLegacyMode(e.target.checked)} /> Enable Archival Legacy Mode on Passport</label>
        </div>

        <div className="space-y-2 border-t border-zinc-800 pt-3">
          <p className="font-bold text-amber-300">Unlockable Premium Card Themes (Your XP: {xp})</p>
          <div className="flex flex-wrap gap-2">
            {UNLOCKABLE_THEMES.map((t) => {
              const unlocked = xp >= t.requiredXp;
              return (
                <button key={t.id} type="button" disabled={!unlocked} onClick={() => setTheme(t.id)} className={`rounded-xl border px-3 py-2 ${theme === t.id ? 'border-amber-400 bg-amber-500/20 text-white' : unlocked ? 'border-zinc-700 text-zinc-300' : 'border-zinc-800 text-zinc-600 cursor-not-allowed'}`}>
                  {t.label} {!unlocked ? `(${t.requiredXp} XP)` : ''}
                </button>
              );
            })}
          </div>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() => startTransition(async () => {
            const res = await saveExperienceSettingsAction({
              welcomeEnabled, welcomeMessage: welcomeMsg, signatureSound: sound, availabilityStatus: avail,
              availabilityNote: availNote, thankYouMessage: thanksMsg, foundedOn, anniversaryOverride: annivOverride,
              signatureText: sigText, signatureStyle: sigStyle, legacyStatement: legacyStmt, successorName: successor,
              legacyMode, cardTheme: theme,
            });
            setNotice(res.ok ? { tone: 'success', text: `Saved! Check /c/${slug} and /passport/${slug}.` } : { tone: 'error', text: res.error });
          })}
          className="rounded-xl bg-amber-400 px-5 py-2.5 font-bold text-zinc-950"
        >Save experience settings</button>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-4 space-y-2">
          <p className="font-bold text-white">Add Story Chapter (#59)</p>
          <input value={stTitle} onChange={(e) => setStTitle(e.target.value)} placeholder="Title" className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-1.5 text-white" />
          <input value={stMetric} onChange={(e) => setStMetric(e.target.value)} placeholder="Metric (e.g. 500+ Clients)" className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-1.5 text-white" />
          <textarea rows={2} value={stCap} onChange={(e) => setStCap(e.target.value)} placeholder="Caption" className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-1.5 text-white" />
          <button type="button" onClick={() => startTransition(async () => { await addStoryChapterAction({ title: stTitle, caption: stCap, metricHighlight: stMetric }); setStTitle(''); setStCap(''); setNotice({ tone: 'success', text: 'Story chapter published (+15 XP)!' }); })} className="rounded-lg bg-amber-400 px-3 py-1.5 font-bold text-zinc-950">Add story</button>
        </section>

        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-4 space-y-2">
          <p className="flex items-center gap-1.5 font-bold text-white"><Globe2 className="h-4 w-4 text-amber-400" /> Pin City on 3D Globe (#87)</p>
          <input value={pinLabel} onChange={(e) => setPinLabel(e.target.value)} placeholder="Pin label (e.g. Main Studio)" className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-1.5 text-white" />
          <div className="flex gap-2">
            <input value={pinCity} onChange={(e) => setPinCity(e.target.value)} placeholder="City (Chennai, Dubai, London…)" className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-black px-3 py-1.5 text-white" />
            <select value={pinKind} onChange={(e) => setPinKind(e.target.value as typeof pinKind)} className="rounded-xl border border-zinc-700 bg-black px-2 py-1.5 text-white">
              {['hq', 'client', 'partner', 'event'].map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </div>
          <button type="button" onClick={() => startTransition(async () => { const res = await addGlobePinAction({ label: pinLabel, city: pinCity, kind: pinKind }); setNotice(res.ok ? { tone: 'success', text: 'Pinned to 3D Globe (+15 XP)!' } : { tone: 'error', text: res.error }); })} className="rounded-lg bg-amber-400 px-3 py-1.5 font-bold text-zinc-950">Add pin</button>
        </section>

        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-4 space-y-2">
          <p className="font-bold text-white">Journey Milestone (#72)</p>
          <div className="flex gap-2"><input value={jmYear} onChange={(e) => setJmYear(e.target.value)} placeholder="2026" className="w-20 rounded-xl border border-zinc-700 bg-black px-2 py-1.5 text-white" /><input value={jmTitle} onChange={(e) => setJmTitle(e.target.value)} placeholder="Milestone title" className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-black px-2 py-1.5 text-white" /></div>
          <input value={jmDesc} onChange={(e) => setJmDesc(e.target.value)} placeholder="Short note" className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-1.5 text-white" />
          <button type="button" onClick={() => startTransition(async () => { await addJourneyMilestoneAction({ yearLabel: jmYear, title: jmTitle, description: jmDesc, kind: 'milestone' }); setNotice({ tone: 'success', text: 'Added to timeline (+15 XP)!' }); })} className="rounded-lg bg-amber-400 px-3 py-1.5 font-bold text-zinc-950">Add milestone</button>
        </section>

        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-4 space-y-2">
          <p className="flex items-center gap-1.5 font-bold text-white"><Award className="h-4 w-4 text-amber-400" /> Achievement &amp; Org Tree (#74, #75)</p>
          <div className="flex gap-2"><input value={acVal} onChange={(e) => setAcVal(e.target.value)} placeholder="100+" className="w-20 rounded-xl border border-zinc-700 bg-black px-2 py-1.5 text-white" /><input value={acTitle} onChange={(e) => setAcTitle(e.target.value)} placeholder="Achievement" className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-black px-2 py-1.5 text-white" /><button type="button" onClick={() => startTransition(async () => { await addAchievementAction({ title: acTitle, metricValue: acVal }); setNotice({ tone: 'success', text: 'Achievement added!' }); })} className="rounded-lg bg-amber-400 px-3 font-bold text-zinc-950">Add</button></div>
          <div className="flex gap-2"><input value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Member" className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-black px-2 py-1.5 text-white" /><input value={orgRole} onChange={(e) => setOrgRole(e.target.value)} placeholder="Role" className="w-24 rounded-xl border border-zinc-700 bg-black px-2 py-1.5 text-white" /><input value={orgSlug} onChange={(e) => setOrgSlug(e.target.value)} placeholder="slug" className="w-20 rounded-xl border border-zinc-700 bg-black px-2 py-1.5 text-white" /><button type="button" onClick={() => startTransition(async () => { await addOrgNodeAction({ name: orgName, roleTitle: orgRole, linkedSlug: orgSlug }); setNotice({ tone: 'success', text: 'Added to family tree!' }); })} className="rounded-lg bg-cyan-500 px-3 font-bold text-zinc-950"><Network className="h-3.5 w-3.5" /></button></div>
        </section>

        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-4 space-y-2">
          <p className="flex items-center gap-1.5 font-bold text-white"><Timer className="h-4 w-4 text-amber-400" /> Company Milestone Countdown (#79)</p>
          <input value={msTitle} onChange={(e) => setMsTitle(e.target.value)} placeholder="Product v3 Launch" className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-1.5 text-white" />
          <input type="datetime-local" value={msAt} onChange={(e) => setMsAt(e.target.value)} className="w-full rounded-xl border border-zinc-700 bg-black px-3 py-1.5 text-white" />
          <button type="button" onClick={() => startTransition(async () => { await addCompanyMilestoneAction({ title: msTitle, targetAt: msAt }); setNotice({ tone: 'success', text: 'Countdown live!' }); })} className="rounded-lg bg-amber-400 px-3 py-1.5 font-bold text-zinc-950">Start countdown</button>
        </section>

        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-4 space-y-2">
          <p className="flex items-center gap-1.5 font-bold text-white"><Heart className="h-4 w-4 text-rose-400" /> Appreciation Moderation ({pendingAppreciations.length})</p>
          {pendingAppreciations.map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-black p-2">
              <div className="min-w-0 flex-1"><p className="truncate font-bold text-white">{a.author_name}: {a.message}</p><p className="text-[10px] uppercase text-amber-300">{a.status}</p></div>
              {a.status === 'pending' ? (
                <div className="flex gap-1"><button type="button" onClick={() => startTransition(async () => { await moderateAppreciationAction(a.id, 'approved'); window.location.reload(); })} className="rounded bg-emerald-500 px-2 py-1 font-bold text-zinc-950">Approve</button><button type="button" onClick={() => startTransition(async () => { await moderateAppreciationAction(a.id, 'rejected'); window.location.reload(); })} className="rounded border border-zinc-700 px-2 py-1">Hide</button></div>
              ) : null}
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
