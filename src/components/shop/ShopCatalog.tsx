'use client';

import { useMemo, useRef, useState } from 'react';
import { ContactForm } from '@/components/policy/ContactForm';
import { CardIllustration } from '@/components/shop/CardIllustration';
import Link from 'next/link';
import { Minus, Plus, Truck } from 'lucide-react';
import { formatRupees, MAX_ORDER_LINES, MAX_QUANTITY } from '@/lib/validators/shop';

interface CatalogItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
}

/** Products with quantity pickers; Checkout carries the choice in the address (no cart storage needed). */
export function ShopCatalog({ products, deliveryFee, checkout }: {
  products: CatalogItem[];
  deliveryFee: number;
  checkout: boolean;
}) {
  const enquiry = useRef<HTMLElement>(null);
  const [showForm, setShowForm] = useState(false);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const chosen = products.filter((product) => (quantities[product.id] ?? 0) > 0);
  const subtotal = chosen.reduce((sum, product) => sum + product.price * quantities[product.id], 0);
  const selection = chosen.map((item) => `${quantities[item.id]} × ${item.name}`).join(', ');
  const action = checkout ? 'Checkout' : 'Enquire now';
  const checkoutHref = useMemo(
    () => `/shop/checkout?items=${chosen.map((product) => `${product.id}:${quantities[product.id]}`).join(',')}`,
    [chosen, quantities]
  );
  const change = (id: string, delta: number) =>
    setQuantities((current) => ({ ...current, [id]: Math.min(MAX_QUANTITY, Math.max(0, (current[id] ?? 0) + delta)) }));

  return (
    <div className="space-y-5">
      <ul className="grid gap-4 sm:grid-cols-2">
        {products.map((product) => {
          const quantity = quantities[product.id] ?? 0;
          return (
            <li key={product.id} className="flex flex-col overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900/70">
              {product.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={product.image_url} alt={product.name} className="aspect-[16/10] w-full object-cover" />
              ) : (
                <CardIllustration name={product.name} />
              )}
              <div className="flex flex-1 flex-col p-4">
                <h2 className="text-base font-bold text-white">{product.name}</h2>
                {product.description ? <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-zinc-400">{product.description}</p> : null}
                <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                  <p className="text-lg font-semibold text-white">{formatRupees(product.price)}</p>
                  <div className="flex items-center gap-1.5" role="group" aria-label={`Quantity of ${product.name}`}>
                    <button
                      type="button"
                      onClick={() => change(product.id, -1)}
                      disabled={!quantity}
                      aria-label={`One less ${product.name}`}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-700 text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-8 text-center text-sm font-bold text-white" aria-live="polite">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => change(product.id, 1)}
                      disabled={quantity >= MAX_QUANTITY || (!quantity && chosen.length >= MAX_ORDER_LINES)}
                      aria-label={`One more ${product.name}`}
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-zinc-950 hover:bg-emerald-400 disabled:opacity-40"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="rounded-3xl border border-zinc-700 bg-zinc-900/95 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div aria-live="polite">
            <p className="text-sm font-semibold text-white">
              {chosen.length ? `Items: ${formatRupees(subtotal)}` : 'Choose your cards above'}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-emerald-300">
              <Truck size={15} />
              {deliveryFee > 0 ? `Delivery: ${formatRupees(deliveryFee)}` : 'Free delivery'}
            </p>
          </div>
          {chosen.length && checkout ? (
            <Link href={checkoutHref} className="rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400">
              Checkout
            </Link>
          ) : (
            <button
              type="button"
              disabled={!chosen.length}
              aria-expanded={showForm && !!chosen.length}
              onClick={() => {
                setShowForm(true);
                requestAnimationFrame(() => enquiry.current?.focus());
              }}
              className="rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400 disabled:bg-zinc-800 disabled:text-zinc-400"
            >
              {action}
            </button>
          )}
        </div>
        {!checkout && <p className="mt-3 text-xs text-zinc-400">Enquiries are open. Online payment is currently unavailable.</p>}
      </div>
      {!checkout && showForm && selection && (
        <section ref={enquiry} tabIndex={-1} className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-5 outline-none sm:p-6">
          <h2 className="text-lg font-bold text-white">Card enquiry</h2>
          <p className="mb-5 mt-1 text-sm text-zinc-300">{selection}</p>
          <ContactForm shopEnquiry selection={selection} />
        </section>
      )}
    </div>
  );
}
