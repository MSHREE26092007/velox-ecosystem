import { formatRupees } from '@/lib/validators/shop';

/** The lines and totals of an order (or of a checkout before it is placed). */
export function OrderSummary({
  items,
  subtotal,
  deliveryFee,
  total,
}: {
  items: Array<{ name: string; quantity: number; unit_price: number; line_total: number }>;
  subtotal: number;
  deliveryFee: number;
  total: number;
}) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4 text-sm">
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item.name} className="flex justify-between gap-3">
            <span className="text-zinc-300">
              {item.name} × {item.quantity}
            </span>
            <span className="whitespace-nowrap text-white">{formatRupees(item.line_total)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-3 space-y-1 border-t border-zinc-800 pt-3 text-xs">
        <div className="flex justify-between text-zinc-400">
          <dt>Items</dt>
          <dd>{formatRupees(subtotal)}</dd>
        </div>
        <div className="flex justify-between text-zinc-400">
          <dt>Delivery</dt>
          <dd>{deliveryFee > 0 ? formatRupees(deliveryFee) : 'Free'}</dd>
        </div>
        <div className="flex justify-between pt-1 text-sm font-bold text-white">
          <dt>Total</dt>
          <dd>{formatRupees(total)}</dd>
        </div>
      </dl>
    </div>
  );
}
