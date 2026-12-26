import Link from 'next/link';
import { QuoteAcceptClient } from '@/components/experience/QuoteAcceptClient';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Accept Quotation | Velox Connect', robots: { index: false } };

export default async function PublicQuotePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { data: doc } = await getControlPlaneAdmin()
    .from('sales_documents')
    .select('doc_number, customer_name, status, items, subtotal, discount_total, cgst_total, sgst_total, igst_total, grand_total, notes, inter_state')
    .eq('public_token', token)
    .maybeSingle();

  if (!doc) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black p-6 text-zinc-200">
        <Link href="/" className="text-sm text-amber-300 underline">Quotation not found — Back Home</Link>
      </main>
    );
  }
  const items = (Array.isArray(doc.items) ? doc.items : []) as Array<{ name: string; quantity: number; unit_price: number; total: number }>;

  return (
    <main className="min-h-screen bg-black px-4 py-10 text-zinc-100">
      <div className="mx-auto max-w-2xl rounded-[2rem] border border-amber-500/40 bg-zinc-950 p-6 shadow-2xl space-y-5">
        <header className="border-b border-zinc-800 pb-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-amber-300">Velox Connect Quotation</p>
          <h1 className="mt-1 font-mono text-2xl font-extrabold text-white">{doc.doc_number as string}</h1>
          <p className="text-xs text-zinc-400">Prepared for {doc.customer_name as string}</p>
        </header>
        <div className="space-y-2 text-xs">
          {items.map((it, i) => (
            <div key={i} className="flex justify-between rounded-xl border border-zinc-800 bg-black/70 px-3 py-2">
              <span>{it.name} × {it.quantity}</span>
              <span className="font-mono font-bold text-amber-200">₹{Number(it.total).toLocaleString('en-IN')}</span>
            </div>
          ))}
        </div>
        <div className="border-t border-zinc-800 pt-3 text-right font-mono">
          <p className="text-xs text-zinc-400">Discount: −₹{Number(doc.discount_total).toFixed(2)}</p>
          <p className="text-xl font-extrabold text-amber-300">Grand Total: ₹{Number(doc.grand_total).toLocaleString('en-IN')}</p>
        </div>
        <QuoteAcceptClient token={token} alreadyAccepted={doc.status === 'accepted' || doc.status === 'paid'} />
      </div>
    </main>
  );
}
