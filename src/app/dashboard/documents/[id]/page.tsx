import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PrintInvoiceButton } from '@/components/dashboard/PrintInvoiceButton';
import { QrCodePanel } from '@/components/ui/QrCodePanel';
import { getSalesDocument } from '@/lib/platform/saas';
import { requireActiveTenant } from '@/lib/platform/session';
import { getTenantDb } from '@/lib/platform/tenant-db';
import { loadProfile } from '@/lib/platform/workspace';
import { buildUpiUri } from '@/lib/validators/velox';
import { formatDate } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Document | Velox Connect', robots: { index: false } };

export default async function SalesDocumentPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { tenant } = await requireActiveTenant('/dashboard?tab=quotes');
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [doc, profile] = await Promise.all([
    getSalesDocument(tenant.id, id),
    loadProfile(getTenantDb(tenant), tenant.owner_user_id).catch(() => null),
  ]);
  if (!doc) notFound();

  const upiUri = profile?.upi_id
    ? buildUpiUri({
        upiId: profile.upi_id,
        payeeName: tenant.business_name || tenant.full_name,
        amount: Number(doc.grand_total),
        note: doc.doc_number,
      })
    : null;

  return (
    <div className="min-h-screen bg-zinc-100 p-4 text-zinc-900 print:bg-white print:p-0 sm:p-8">
      <div className="mx-auto mb-4 flex max-w-3xl items-center justify-between print:hidden">
        <Link href="/dashboard?tab=quotes" className="text-xs font-semibold text-zinc-700 underline">
          ← Back to Quotes &amp; GST
        </Link>
        <PrintInvoiceButton />
      </div>

      <article className="mx-auto max-w-3xl rounded-2xl border border-zinc-300 bg-white p-6 shadow-sm print:rounded-none print:border-0 print:shadow-none sm:p-10">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-300 pb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
              {doc.doc_type === 'invoice' ? 'Tax Invoice' : 'Quotation'}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold">{tenant.business_name || tenant.full_name}</h1>
            <p className="text-xs text-zinc-600">{[tenant.full_name, tenant.owner_email, tenant.phone].filter(Boolean).join(' · ')}</p>
            {doc.seller_gstin ? <p className="mt-1 font-mono text-xs font-semibold">GSTIN: {doc.seller_gstin}</p> : null}
          </div>
          <div className="text-right text-xs">
            <p className="font-mono text-base font-extrabold">{doc.doc_number}</p>
            <p className="mt-1 uppercase text-zinc-600">Status: {doc.status}</p>
            <p className="mt-1 text-zinc-600">Date: {formatDate(doc.created_at)}</p>
            {doc.due_date ? <p className="text-zinc-600">Due / Valid: {doc.due_date}</p> : null}
          </div>
        </header>

        <section className="mt-5 grid gap-4 text-xs sm:grid-cols-2">
          <div>
            <p className="font-bold uppercase tracking-wider text-zinc-500">Billed To</p>
            <p className="mt-1 text-sm font-bold">{doc.customer_name}</p>
            {doc.customer_phone ? <p>{doc.customer_phone}</p> : null}
            {doc.customer_email ? <p>{doc.customer_email}</p> : null}
            {doc.customer_gstin ? <p className="font-mono font-semibold">GSTIN: {doc.customer_gstin}</p> : null}
          </div>
          <div className="sm:text-right">
            <p className="font-bold uppercase tracking-wider text-zinc-500">Place of Supply</p>
            <p className="mt-1">{doc.place_of_supply || 'India'}</p>
            <p className="text-zinc-600">{doc.inter_state ? 'Inter-state (IGST)' : 'Intra-state (CGST + SGST)'}</p>
          </div>
        </section>

        <table className="mt-6 w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-y border-zinc-300 bg-zinc-50">
              <th className="py-2.5 pr-2">Item</th>
              <th className="py-2.5 px-2">HSN</th>
              <th className="py-2.5 px-2 text-right">Qty</th>
              <th className="py-2.5 px-2 text-right">Rate</th>
              <th className="py-2.5 px-2 text-right">Disc%</th>
              <th className="py-2.5 px-2 text-right">GST%</th>
              <th className="py-2.5 pl-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200">
            {doc.items.map((item, idx) => (
              <tr key={idx}>
                <td className="py-2.5 pr-2 font-medium">{item.name}</td>
                <td className="py-2.5 px-2 font-mono">{item.hsn_code || '—'}</td>
                <td className="py-2.5 px-2 text-right font-mono">{item.quantity}</td>
                <td className="py-2.5 px-2 text-right font-mono">₹{Number(item.unit_price).toFixed(2)}</td>
                <td className="py-2.5 px-2 text-right font-mono">{item.discount_pct ?? 0}%</td>
                <td className="py-2.5 px-2 text-right font-mono">{item.gst_rate ?? 0}%</td>
                <td className="py-2.5 pl-2 text-right font-mono font-semibold">₹{Number(item.total).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-6 flex flex-col justify-between gap-6 border-t border-zinc-300 pt-5 sm:flex-row">
          <div className="max-w-xs space-y-3 text-xs">
            {upiUri ? (
              <div>
                <p className="mb-2 font-bold uppercase tracking-wider text-zinc-500">Scan to Pay via UPI</p>
                <QrCodePanel value={upiUri} size={150} showDownloads={false} caption={profile?.upi_id ?? ''} />
              </div>
            ) : null}
            {doc.notes ? (
              <div>
                <p className="font-bold uppercase tracking-wider text-zinc-500">Notes</p>
                <p className="mt-1 whitespace-pre-wrap text-zinc-700">{doc.notes}</p>
              </div>
            ) : null}
          </div>

          <dl className="w-full max-w-xs space-y-1.5 text-xs">
            <div className="flex justify-between"><dt>Subtotal</dt><dd className="font-mono">₹{Number(doc.subtotal).toFixed(2)}</dd></div>
            <div className="flex justify-between"><dt>Discount</dt><dd className="font-mono">−₹{Number(doc.discount_total).toFixed(2)}</dd></div>
            <div className="flex justify-between"><dt>Taxable Value</dt><dd className="font-mono">₹{Number(doc.taxable_total).toFixed(2)}</dd></div>
            {doc.inter_state ? (
              <div className="flex justify-between"><dt>IGST</dt><dd className="font-mono">₹{Number(doc.igst_total).toFixed(2)}</dd></div>
            ) : (
              <>
                <div className="flex justify-between"><dt>CGST</dt><dd className="font-mono">₹{Number(doc.cgst_total).toFixed(2)}</dd></div>
                <div className="flex justify-between"><dt>SGST</dt><dd className="font-mono">₹{Number(doc.sgst_total).toFixed(2)}</dd></div>
              </>
            )}
            <div className="flex justify-between border-t border-zinc-300 pt-2 text-base font-extrabold">
              <dt>Grand Total</dt>
              <dd className="font-mono">₹{Number(doc.grand_total).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</dd>
            </div>
          </dl>
        </div>
      </article>
    </div>
  );
}
