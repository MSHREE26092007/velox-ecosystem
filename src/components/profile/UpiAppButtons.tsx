'use client';

import { ArrowUpRight, Smartphone } from 'lucide-react';
import type { UpiAppLinks } from '@/lib/upi-links';

/**
 * Direct one-tap launch buttons for India's major installed UPI apps plus the universal OS picker.
 */
export function UpiAppButtons({ links }: { links: UpiAppLinks }) {
  return (
    <div className="w-full max-w-sm space-y-2.5">
      <div className="grid grid-cols-2 gap-2.5 text-xs font-extrabold">
        <a
          href={links.gpay}
          className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-sky-400/40 bg-sky-500/15 px-3 py-3 text-sky-100 transition active:scale-[0.98] hover:bg-sky-500/25"
        >
          Google Pay
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
        </a>
        <a
          href={links.phonepe}
          className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-purple-400/45 bg-purple-500/15 px-3 py-3 text-purple-100 transition active:scale-[0.98] hover:bg-purple-500/25"
        >
          PhonePe
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
        </a>
        <a
          href={links.paytm}
          className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-cyan-400/45 bg-cyan-500/15 px-3 py-3 text-cyan-100 transition active:scale-[0.98] hover:bg-cyan-500/25"
        >
          Paytm
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
        </a>
        <a
          href={links.upi}
          className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-indigo-500 px-3 py-3 text-white shadow-lg shadow-indigo-500/20 transition active:scale-[0.98] hover:bg-indigo-400"
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
          Any UPI App
        </a>
      </div>
      <p className="text-center text-[10px] text-zinc-500">
        Tap the QR code above or pick an installed app (GPay, PhonePe, Paytm, BHIM).
      </p>
    </div>
  );
}
