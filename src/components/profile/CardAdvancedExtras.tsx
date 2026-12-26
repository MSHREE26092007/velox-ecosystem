'use client';

import { useState } from 'react';
import { ClipboardList, Layers, Sparkles } from 'lucide-react';
import { configureNfcOrder, MATERIAL_PRICES_INR, type CardFinish, type CardMaterial } from '@/lib/billing/discounts';

export function CardAdvancedExtras({ slug, ownerName }: { slug: string; ownerName: string }) {
  // Guided Requirement Intake (#40)
  const [reqOpen, setReqOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [goal, setGoal] = useState('');
  const [budget, setBudget] = useState('');
  const [details, setDetails] = useState('');
  const [reqDone, setReqDone] = useState<string | null>(null);
  const [reqErr, setReqErr] = useState<string | null>(null);

  // Digital NFC Card Configurator (#33)
  const [cfgOpen, setCfgOpen] = useState(false);
  const [material, setMaterial] = useState<CardMaterial>('pvc');
  const [finish, setFinish] = useState<CardFinish>('matte');
  const [qty, setQty] = useState(10);
  const [qrPrint, setQrPrint] = useState(true);
  const [express, setExpress] = useState(false);
  const cfg = configureNfcOrder({ material, finish, quantity: qty, customQrPrinted: qrPrint, expressDelivery: express });

  const submitReq = async (e: React.FormEvent) => {
    e.preventDefault();
    setReqErr(null);
    const res = await fetch('/api/ai/requirements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug, name, phone, email, goal, budget, details }),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) setReqErr(data?.error || 'Could not submit requirement.');
    else setReqDone(data.summary || `Saved! ${ownerName} received your structured requirement.`);
  };

  return (
    <section className="rounded-[2rem] border border-zinc-800/90 bg-zinc-900/75 p-4 shadow-xl backdrop-blur-md sm:p-5 space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => { setReqOpen((v) => !v); setCfgOpen(false); }}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 py-2.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
        >
          <ClipboardList className="h-4 w-4" />
          Share Requirements
        </button>
        <button
          type="button"
          onClick={() => { setCfgOpen((v) => !v); setReqOpen(false); }}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
        >
          <Layers className="h-4 w-4" />
          Price Configurator
        </button>
      </div>

      {reqOpen ? (
        reqDone ? (
          <p className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            <Sparkles className="mr-1 inline h-3.5 w-3.5" />
            {reqDone}
          </p>
        ) : (
          <form onSubmit={submitReq} className="space-y-2 border-t border-zinc-800 pt-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white" />
              <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone / WhatsApp" className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white" />
              <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email (optional)" className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white" />
              <input value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Budget (e.g. ₹25,000)" className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white" />
            </div>
            <input required value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="What do you need?" className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white" />
            <textarea required rows={2} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Project scope, quantity, or timeline…" className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white" />
            {reqErr ? <p className="text-red-300">{reqErr}</p> : null}
            <button type="submit" className="w-full rounded-xl bg-cyan-500 py-2.5 font-bold text-zinc-950">
              Submit requirement brief
            </button>
          </form>
        )
      ) : null}

      {cfgOpen ? (
        <div className="space-y-3 border-t border-zinc-800 pt-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <select value={material} onChange={(e) => setMaterial(e.target.value as CardMaterial)} className="rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-white">
              {Object.entries(MATERIAL_PRICES_INR).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
            <select value={finish} onChange={(e) => setFinish(e.target.value as CardFinish)} className="rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-white">
              <option value="matte">Matte</option>
              <option value="gloss">Gloss (+₹50)</option>
              <option value="brushed">Brushed (+₹150)</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-zinc-300">
              Qty:
              <input type="number" min={1} max={1000} value={qty} onChange={(e) => setQty(Number(e.target.value) || 1)} className="w-20 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-white" />
            </label>
            <label className="flex items-center gap-1 text-zinc-300"><input type="checkbox" checked={qrPrint} onChange={(e) => setQrPrint(e.target.checked)} /> Engraved QR</label>
            <label className="flex items-center gap-1 text-zinc-300"><input type="checkbox" checked={express} onChange={(e) => setExpress(e.target.checked)} /> Express (+₹199)</label>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-3 font-mono space-y-1">
            <div className="flex justify-between text-zinc-400"><span>Unit × {cfg.quantity}</span><span>₹{cfg.subtotal.toLocaleString('en-IN')}</span></div>
            <div className="flex justify-between text-emerald-300"><span>Volume discount ({cfg.tierDiscountPct}%)</span><span>−₹{cfg.discount.toLocaleString('en-IN')}</span></div>
            <div className="flex justify-between text-zinc-400"><span>GST (18%)</span><span>₹{cfg.gst.toLocaleString('en-IN')}</span></div>
            <div className="flex justify-between border-t border-zinc-800 pt-1 text-sm font-extrabold text-white"><span>Total</span><span>₹{cfg.totalInr.toLocaleString('en-IN')}</span></div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
