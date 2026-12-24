'use client';

import { useActionState, useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ImagePlus, Pencil, Plus } from 'lucide-react';
import {
  ownerCreateShopImageUploadAction,
  ownerSaveShopProductAction,
  ownerSaveShopSettingsAction,
  ownerUpdateOrderAction,
} from '@/app/owner/shop-actions';
import { Field, Notice, PrimaryButton, SecondaryButton, TextInput } from '@/components/ui/form';
import type { ShopProduct, ShopSettings, ShopSettingsFields } from '@/lib/platform/shop';
import { uploadToSignedTarget } from '@/lib/uploads/signed-upload';
import { formatRupees, ORDER_STATUS_LABEL, OWNER_NEXT_STATUSES, type OrderStatus } from '@/lib/validators/shop';

type Message = { tone: 'success' | 'error'; text: string } | null;

const settingsFields = (settings: ShopSettings): ShopSettingsFields => ({
  version: settings.updated_at,
  is_open: settings.is_open,
  upi_id: settings.upi_id ?? '',
  payee_name: settings.payee_name ?? '',
  delivery_fee: String(settings.delivery_fee),
  delivery_note: settings.delivery_note ?? '',
});

/** Works without JavaScript too: the server saves the form and draws the page again with the result. */
export function ShopSettingsForm({ settings }: { settings: ShopSettings }) {
  const [result, save, pending] = useActionState(ownerSaveShopSettingsAction, null);
  const [draft, setDraft] = useState(() => (result && !result.ok ? result.submitted : settingsFields(settings)));
  const [edited, setEdited] = useState(false);
  const change = (fields: Partial<ShopSettingsFields>) => {
    setDraft((current) => ({ ...current, ...fields }));
    setEdited(true);
  };

  useEffect(() => {
    if (result?.ok) setDraft(settingsFields(result.data));
    setEdited(false);
  }, [result]);

  return (
    <form className="space-y-4" action={save}>
      {/* Locked while saving: the answer fills the fields again, and must not replace something typed meanwhile. */}
      <fieldset disabled={pending} className="min-w-0 space-y-4 disabled:opacity-60">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="UPI ID for payments" hint="Enter the receiving ID shown in your UPI app. Never enter a PIN.">
            <TextInput
              name="upi_id"
              value={draft.upi_id}
              onChange={(event) => change({ upi_id: event.target.value })}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              placeholder="merchant@bank"
              maxLength={80}
            />
          </Field>
          <Field label="Payee name" hint="Use the name buyers will see when they pay you.">
            <TextInput
              name="payee_name"
              value={draft.payee_name}
              onChange={(event) => change({ payee_name: event.target.value })}
              autoComplete="off"
              placeholder="Registered payee name"
              maxLength={60}
            />
          </Field>
          <Field label="Delivery fee (₹ per order)">
            <TextInput
              name="delivery_fee"
              type="number"
              required
              min={0}
              max={10000}
              step="0.01"
              value={draft.delivery_fee}
              onChange={(event) => change({ delivery_fee: event.target.value })}
            />
          </Field>
          <Field label="Delivery note (shown in the shop)">
            <TextInput
              name="delivery_note"
              value={draft.delivery_note}
              maxLength={300}
              onChange={(event) => change({ delivery_note: event.target.value })}
            />
          </Field>
        </div>
        <label className="flex items-center gap-2.5 text-sm text-zinc-200">
          <input
            type="checkbox"
            name="is_open"
            checked={draft.is_open}
            onChange={(event) => change({ is_open: event.target.checked })}
            className="h-4 w-4 accent-emerald-500"
          />
          Shop is open
        </label>
        <input type="hidden" name="version" value={draft.version} />
      </fieldset>
      <p className="text-xs leading-relaxed text-zinc-400">
        Save both payment fields to take orders paid by UPI while the shop is open. Leave both blank to show your cards and
        accept enquiries only.
      </p>
      {result && !edited && !pending ? (
        <Notice tone={result.ok ? 'success' : 'error'}>{result.ok ? 'Shop settings saved.' : result.error}</Notice>
      ) : null}
      <PrimaryButton type="submit" pending={pending}>
        {pending ? 'Saving…' : 'Save shop settings'}
      </PrimaryButton>
    </form>
  );
}

function ProductForm({ product, onDone }: { product: ShopProduct | null; onDone: () => void }) {
  const router = useRouter();
  const [message, setMessage] = useState<Message>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setMessage(null);
        startTransition(async () => {
          try {
            let image: { path: string } | null = null;
            if (file) {
              const target = await ownerCreateShopImageUploadAction({ name: file.name, type: file.type, size: file.size });
              if (!target.ok) throw new Error(target.error);
              image = { path: await uploadToSignedTarget(target.data, file) };
            }
            const result = await ownerSaveShopProductAction(
              product?.id ?? null,
              {
                name: String(form.get('name') ?? ''),
                description: String(form.get('description') ?? ''),
                price: Number(form.get('price') ?? 0),
                sort_order: Number(form.get('sort_order') ?? 0),
                is_active: form.get('is_active') === 'on',
              },
              image
            );
            if (!result.ok) throw new Error(result.error);
            router.refresh();
            onDone();
          } catch (error) {
            setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'Could not save the product.' });
          }
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem_6rem]">
        <Field label="Product name">
          <TextInput name="name" required maxLength={80} defaultValue={product?.name ?? ''} placeholder="Velox PVC NFC card" />
        </Field>
        <Field label="Price (₹)">
          <TextInput name="price" type="number" required min={1} step="0.01" defaultValue={product?.price ?? ''} />
        </Field>
        <Field label="Order">
          <TextInput name="sort_order" type="number" min={-1000} max={1000} defaultValue={product?.sort_order ?? 0} />
        </Field>
      </div>
      <Field label="Description">
        <textarea
          name="description"
          maxLength={600}
          rows={3}
          defaultValue={product?.description ?? ''}
          placeholder="Matte black PVC card with your name printed. Works with every NFC phone."
          className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
        />
      </Field>
      <label className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
        <ImagePlus className="h-4 w-4 text-emerald-400" />
        Photo (PNG, JPEG or WEBP)
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          className="text-xs font-normal text-zinc-400"
        />
      </label>
      <label className="flex items-center gap-2 text-sm text-zinc-200">
        <input type="checkbox" name="is_active" defaultChecked={product?.is_active ?? true} className="h-4 w-4 accent-emerald-500" />
        Show in the shop
      </label>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        <PrimaryButton type="submit" pending={pending}>
          Save product
        </PrimaryButton>
        <SecondaryButton type="button" onClick={onDone}>
          Cancel
        </SecondaryButton>
      </div>
    </form>
  );
}

export function ShopProductsAdmin({ products }: { products: ShopProduct[] }) {
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  return (
    <div className="space-y-3">
      {products.length ? (
        <ul className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800">
          {products.map((product) =>
            editing === product.id ? (
              <li key={product.id} className="p-3">
                <ProductForm product={product} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <li key={product.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  {product.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={product.image_url} alt="" className="h-10 w-16 shrink-0 rounded-lg object-cover" />
                  ) : null}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{product.name}</p>
                    <p className="text-xs text-zinc-400">
                      {formatRupees(product.price)} · {product.is_active ? 'In the shop' : 'Hidden'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditing(product.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
              </li>
            )
          )}
        </ul>
      ) : (
        <p className="text-xs text-zinc-500">No products yet.</p>
      )}
      {editing === 'new' ? (
        <ProductForm product={null} onDone={() => setEditing(null)} />
      ) : (
        <button
          type="button"
          onClick={() => setEditing('new')}
          className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/20"
        >
          <Plus className="h-4 w-4" />
          Add product
        </button>
      )}
    </div>
  );
}

const NEXT_LABEL: Record<OrderStatus, string> = {
  awaiting_payment: 'Payment not found',
  payment_submitted: 'Payment submitted',
  paid: 'Mark paid',
  shipped: 'Mark shipped',
  delivered: 'Mark delivered',
  cancelled: 'Cancel order',
};

export function OwnerOrderActions({ orderId, status, trackingNote }: { orderId: string; status: OrderStatus; trackingNote: string | null }) {
  const router = useRouter();
  const [note, setNote] = useState(trackingNote ?? '');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const next = OWNER_NEXT_STATUSES[status];
  if (!next.length) return <p className="text-xs text-zinc-500">{ORDER_STATUS_LABEL[status]}</p>;

  return (
    <div className="space-y-2">
      {next.includes('shipped') ? (
        <TextInput
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={200}
          placeholder="Courier and tracking number"
          aria-label="Courier and tracking number"
        />
      ) : null}
      <div className="flex flex-wrap gap-1.5">
        {next.map((target) => (
          <button
            key={target}
            type="button"
            disabled={pending}
            onClick={() => {
              if (target === 'cancelled' && !window.confirm('Cancel this order? If the buyer already paid, refund them from your UPI app.')) return;
              setError(null);
              startTransition(async () => {
                const result = await ownerUpdateOrderAction(orderId, { from: status, status: target, tracking_note: note });
                if (!result.ok) setError(result.error);
                router.refresh();
              });
            }}
            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-60 ${
              target === 'cancelled' || target === 'awaiting_payment'
                ? 'border border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                : 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
            }`}
          >
            {NEXT_LABEL[target]}
          </button>
        ))}
      </div>
      {error ? <p className="text-[11px] text-red-300">{error}</p> : null}
    </div>
  );
}
