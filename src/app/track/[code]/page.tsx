import Link from 'next/link';
import { CheckCircle2, Package } from 'lucide-react';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Track Order | Velox Connect' };

const STAGES = ['received', 'design', 'encoding', 'shipped', 'delivered'];

export default async function TrackOrderPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const { data: order } = await getControlPlaneAdmin()
    .from('customer_orders')
    .select('tracking_code, customer_name, item_summary, stage, eta_note, updated_at')
    .eq('tracking_code', code.trim().toUpperCase())
    .maybeSingle();

  if (!order) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black p-6 text-zinc-200">
        <div className="max-w-md rounded-3xl border border-zinc-800 bg-zinc-950 p-6 text-center">
          <h1 className="text-lg font-bold text-white">Order {code.toUpperCase()} not found</h1>
          <Link href="/" className="mt-3 inline-block text-xs text-amber-300 underline">Back to Velox Connect</Link>
        </div>
      </main>
    );
  }
  const idx = STAGES.indexOf(order.stage as string);

  return (
    <main className="flex min-h-screen items-center justify-center bg-black p-4 text-zinc-100">
      <div className="w-full max-w-lg rounded-[2rem] border border-amber-500/40 bg-zinc-950 p-6 shadow-2xl space-y-5">
        <div className="flex items-center gap-3">
          <Package className="h-7 w-7 text-amber-400" />
          <div>
            <p className="font-mono text-xs text-amber-300">{order.tracking_code as string}</p>
            <h1 className="text-xl font-extrabold text-white">{order.item_summary as string}</h1>
            <p className="text-xs text-zinc-400">For {order.customer_name as string}{order.eta_note ? ` · ETA: ${order.eta_note}` : ''}</p>
          </div>
        </div>
        <ol className="space-y-2.5 text-xs">
          {STAGES.map((stage, i) => (
            <li key={stage} className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${i <= idx ? 'border-amber-500/50 bg-amber-500/10 text-amber-100' : 'border-zinc-800 bg-black text-zinc-500'}`}>
              <CheckCircle2 className={`h-4 w-4 ${i <= idx ? 'text-amber-400' : 'text-zinc-700'}`} />
              <span className="font-bold uppercase tracking-wider">{stage}</span>
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
