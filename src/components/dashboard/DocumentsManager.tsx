'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { FileText, Plus, Printer, Trash2 } from 'lucide-react';
import { createQuotePublicLinkAction } from '@/app/dashboard/experience-actions';
import { convertQuoteToInvoiceAction } from '@/app/dashboard/features50-actions';
import { createSalesDocumentAction, updateSalesDocumentStatusAction } from '@/app/dashboard/saas-actions';
import { Field, Notice, PrimaryButton, TextArea, TextInput } from '@/components/ui/form';
import { computeGstDocument, GST_RATES } from '@/lib/billing/gst';
import type { SalesDocumentRow } from '@/lib/platform/saas';

interface DraftItem {
  name: string;
  hsn_code: string;
  quantity: number;
  unit_price: number;
  discount_pct: number;
  gst_rate: number;
}

export function DocumentsManager({
  initialDocs,
  sellerGstinDefault = '',
}: {
  initialDocs: SalesDocumentRow[];
  sellerGstinDefault?: string;
}) {
  const [docs, setDocs] = useState(initialDocs);
  const [docType, setDocType] = useState<'quotation' | 'invoice'>('quotation');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [sellerGstin, setSellerGstin] = useState(sellerGstinDefault);
  const [placeOfSupply, setPlaceOfSupply] = useState('Tamil Nadu');
  const [interState, setInterState] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<DraftItem[]>([
    { name: 'Velox Smart NFC Card', hsn_code: '8523', quantity: 10, unit_price: 499, discount_pct: 0, gst_rate: 18 },
  ]);
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const preview = computeGstDocument({ items, interState });

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white">
          <FileText className="h-5 w-5 text-emerald-400" />
          Create GST Quotation / Tax Invoice
        </h2>
        <p className="mt-0.5 text-xs text-zinc-400">
          Automatic CGST + SGST (intra-state) or IGST (inter-state) math with line discounts and printable A4 PDF view.
        </p>

        <div className="mt-4 flex gap-2">
          {(['quotation', 'invoice'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setDocType(t)}
              className={`rounded-xl border px-4 py-2 text-xs font-bold capitalize transition ${
                docType === t ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200' : 'border-zinc-800 bg-zinc-950 text-zinc-400'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Customer / Company *">
            <TextInput value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Acme India Pvt Ltd" />
          </Field>
          <Field label="Customer Phone">
            <TextInput value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="+91 98765 43210" />
          </Field>
          <Field label="Customer Email">
            <TextInput value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} placeholder="accounts@acme.in" />
          </Field>
          <Field label="Customer GSTIN (optional)">
            <TextInput value={customerGstin} onChange={(e) => setCustomerGstin(e.target.value)} placeholder="33AABCU9603R1ZM" className="font-mono text-xs" />
          </Field>
          <Field label="Your GSTIN (optional)">
            <TextInput value={sellerGstin} onChange={(e) => setSellerGstin(e.target.value)} placeholder="33AABCU9603R1ZM" className="font-mono text-xs" />
          </Field>
          <Field label="Place of supply">
            <TextInput value={placeOfSupply} onChange={(e) => setPlaceOfSupply(e.target.value)} placeholder="Tamil Nadu" />
          </Field>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-200">
            <input type="checkbox" checked={interState} onChange={(e) => setInterState(e.target.checked)} />
            Inter-state supply (apply IGST instead of CGST + SGST)
          </label>
          <div className="flex items-center gap-2 text-xs text-zinc-300">
            <span>Due / Valid until:</span>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
            />
          </div>
        </div>

        <div className="mt-5 space-y-2.5">
          {items.map((item, idx) => (
            <div key={idx} className="grid gap-2 rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3 sm:grid-cols-12 sm:items-end">
              <div className="sm:col-span-4">
                <span className="text-[10px] font-semibold uppercase text-zinc-500">Item</span>
                <input
                  value={item.name}
                  onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)))}
                  className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <span className="text-[10px] font-semibold uppercase text-zinc-500">HSN</span>
                <input
                  value={item.hsn_code}
                  onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, hsn_code: e.target.value } : r)))}
                  className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 font-mono text-xs text-white"
                />
              </div>
              <div className="sm:col-span-1">
                <span className="text-[10px] font-semibold uppercase text-zinc-500">Qty</span>
                <input
                  type="number"
                  min={1}
                  value={item.quantity}
                  onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: Number(e.target.value) } : r)))}
                  className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-2 font-mono text-xs text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <span className="text-[10px] font-semibold uppercase text-zinc-500">Rate ₹</span>
                <input
                  type="number"
                  min={0}
                  value={item.unit_price}
                  onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, unit_price: Number(e.target.value) } : r)))}
                  className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 font-mono text-xs text-white"
                />
              </div>
              <div className="sm:col-span-1">
                <span className="text-[10px] font-semibold uppercase text-zinc-500">Disc%</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={item.discount_pct}
                  onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, discount_pct: Number(e.target.value) } : r)))}
                  className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-2 font-mono text-xs text-white"
                />
              </div>
              <div className="flex items-end gap-1 sm:col-span-2">
                <div className="flex-1">
                  <span className="text-[10px] font-semibold uppercase text-zinc-500">GST%</span>
                  <select
                    value={item.gst_rate}
                    onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, gst_rate: Number(e.target.value) } : r)))}
                    className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-2 font-mono text-xs text-white"
                  >
                    {GST_RATES.map((r) => (
                      <option key={r} value={r}>{r}%</option>
                    ))}
                  </select>
                </div>
                {items.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 p-2 text-zinc-400 hover:text-red-300"
                    aria-label="Remove line"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setItems((prev) => [...prev, { name: '', hsn_code: '', quantity: 1, unit_price: 0, discount_pct: 0, gst_rate: 18 }])}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
          >
            <Plus className="h-3.5 w-3.5" /> Add line item
          </button>
        </div>

        <div className="mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-xs">
          <div className="flex flex-wrap justify-between gap-2 text-zinc-300">
            <span>Subtotal: ₹{preview.subtotal.toFixed(2)}</span>
            <span>Discount: −₹{preview.discount_total.toFixed(2)}</span>
            <span>Taxable: ₹{preview.taxable_total.toFixed(2)}</span>
            {interState ? (
              <span>IGST: ₹{preview.igst_total.toFixed(2)}</span>
            ) : (
              <span>CGST: ₹{preview.cgst_total.toFixed(2)} · SGST: ₹{preview.sgst_total.toFixed(2)}</span>
            )}
            <span className="font-mono text-sm font-extrabold text-emerald-300">
              Grand Total: ₹{preview.grand_total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        <div className="mt-3">
          <Field label="Terms / Payment notes">
            <TextArea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="50% advance, balance on NFC card handover." />
          </Field>
        </div>

        {notice ? <div className="mt-3"><Notice tone={notice.tone}>{notice.text}</Notice></div> : null}

        <div className="mt-4">
          <PrimaryButton
            type="button"
            pending={pending}
            onClick={() => {
              setNotice(null);
              startTransition(async () => {
                const res = await createSalesDocumentAction({
                  docType,
                  customerName,
                  customerPhone,
                  customerEmail,
                  customerGstin,
                  placeOfSupply,
                  interState,
                  sellerGstin,
                  items,
                  notes,
                  dueDate,
                });
                if (!res.ok) {
                  setNotice({ tone: 'error', text: res.error });
                  return;
                }
                setNotice({ tone: 'success', text: `Created ${res.data.docNumber}! Refreshing list…` });
                window.location.reload();
              });
            }}
          >
            Save {docType}
          </PrimaryButton>
        </div>
      </section>

      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl sm:p-6">
        <h3 className="text-base font-bold text-white">Saved Quotations &amp; Invoices ({docs.length})</h3>
        {docs.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-400">No quotations or invoices saved yet.</p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {docs.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3.5 text-xs">
                <div>
                  <p className="font-mono font-bold text-white">
                    {doc.doc_number}{' '}
                    <span className="ml-1 rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-sans text-[10px] uppercase text-emerald-300">
                      {doc.status}
                    </span>
                  </p>
                  <p className="mt-0.5 text-zinc-300">{doc.customer_name} · ₹{Number(doc.grand_total).toLocaleString('en-IN')}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={doc.status}
                    onChange={(e) => {
                      const next = e.target.value as SalesDocumentRow['status'];
                      startTransition(async () => {
                        const res = await updateSalesDocumentStatusAction(doc.id, next);
                        if (res.ok) setDocs((prev) => prev.map((d) => (d.id === doc.id ? { ...d, status: next } : d)));
                      });
                    }}
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs text-white"
                  >
                    {['draft', 'sent', 'accepted', 'paid', 'cancelled'].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  {doc.doc_type === 'quotation' ? (
                    <>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => {
                          startTransition(async () => {
                            const res = await createQuotePublicLinkAction(doc.id);
                            if (res.ok) {
                              const url = `${window.location.origin}/q/${res.data.token}`;
                              await navigator.clipboard.writeText(url).catch(() => undefined);
                              setNotice({ tone: 'success', text: `Accept link copied: ${url}` });
                            } else setNotice({ tone: 'error', text: res.error });
                          });
                        }}
                        className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 font-bold text-amber-200 hover:bg-amber-500/20"
                      >
                        Share Quote
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => {
                          startTransition(async () => {
                            const res = await convertQuoteToInvoiceAction(doc.id);
                            if (!res.ok) setNotice({ tone: 'error', text: res.error });
                            else {
                              setNotice({ tone: 'success', text: `Converted to invoice ${res.data.docNumber}!` });
                              window.location.reload();
                            }
                          });
                        }}
                        className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1.5 font-bold text-cyan-200 hover:bg-cyan-500/20"
                      >
                        Convert → Invoice
                      </button>
                    </>
                  ) : null}
                  <Link
                    href={`/dashboard/documents/${doc.id}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-zinc-950"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print / PDF
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
