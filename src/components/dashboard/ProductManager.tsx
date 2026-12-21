'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, ImagePlus, Package, Pencil, Plus, Trash2, X } from 'lucide-react';
import { createMediaUploadAction, deleteProductAction, saveProductAction } from '@/app/dashboard/profile-actions';
import { Field, Notice, PrimaryButton, SecondaryButton, TextArea, TextInput } from '@/components/ui/form';
import { uploadToSignedTarget } from '@/lib/uploads/signed-upload';
import { MEDIA_MAX_BYTES } from '@/lib/validators/velox';
import type { CatalogProduct } from '@/types/velox';

interface Draft {
  id: string | null;
  name: string;
  description: string;
  price: string;
  unit: string;
  sku: string;
  sort_order: string;
  is_active: boolean;
  image_url: string | null;
}

const EMPTY_DRAFT: Draft = {
  id: null,
  name: '',
  description: '',
  price: '',
  unit: '',
  sku: '',
  sort_order: '0',
  is_active: true,
  image_url: null,
};

function toDraft(product: CatalogProduct): Draft {
  return {
    id: product.id,
    name: product.name,
    description: product.description ?? '',
    price: String(product.price),
    unit: product.unit ?? '',
    sku: product.sku ?? '',
    sort_order: String(product.sort_order ?? 0),
    is_active: product.is_active,
    image_url: product.image_url,
  };
}

function formatPrice(price: number) {
  return `₹${price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function ProductManager({ initialProducts }: { initialProducts: CatalogProduct[] }) {
  const router = useRouter();
  const [products, setProducts] = useState(initialProducts);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  const openEditor = (next: Draft) => {
    setDraft(next);
    setPhoto(null);
    setPhotoPreview(null);
    setRemovePhoto(false);
    setFeedback(null);
  };

  const closeEditor = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setDraft(null);
    setPhoto(null);
    setPhotoPreview(null);
  };

  const upsertLocal = (product: CatalogProduct) =>
    setProducts((list) => {
      const next = list.some((item) => item.id === product.id)
        ? list.map((item) => (item.id === product.id ? product : item))
        : [...list, product];
      return next.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name));
    });

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    setFeedback(null);
    try {
      let imagePath: string | null = null;
      if (photo) {
        const slot = await createMediaUploadAction('product', { name: photo.name, type: photo.type, size: photo.size });
        if (!slot.ok) throw new Error(slot.error);
        imagePath = await uploadToSignedTarget(slot.data, photo);
      }
      const result = await saveProductAction({
        id: draft.id,
        values: {
          name: draft.name,
          description: draft.description,
          price: draft.price === '' ? 0 : draft.price,
          unit: draft.unit,
          sku: draft.sku,
          sort_order: draft.sort_order === '' ? 0 : draft.sort_order,
          is_active: draft.is_active,
        },
        imagePath,
        removeImage: removePhoto && !photo,
      });
      if (!result.ok) throw new Error(result.error);
      upsertLocal(result.data);
      setFeedback({ tone: 'success', text: `${result.data.name} saved.` });
      closeEditor();
      router.refresh();
    } catch (error) {
      setFeedback({ tone: 'error', text: error instanceof Error ? error.message : 'Could not save the product.' });
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (product: CatalogProduct) => {
    setBusyId(product.id);
    setFeedback(null);
    try {
      const result = await saveProductAction({
        id: product.id,
        values: { ...product, description: product.description ?? '', unit: product.unit ?? '', sku: product.sku ?? '', is_active: !product.is_active },
      });
      if (!result.ok) throw new Error(result.error);
      upsertLocal(result.data);
    } catch (error) {
      setFeedback({ tone: 'error', text: error instanceof Error ? error.message : 'Could not update the product.' });
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (product: CatalogProduct) => {
    if (!window.confirm(`Delete ${product.name}? This cannot be undone.`)) return;
    setBusyId(product.id);
    setFeedback(null);
    try {
      const result = await deleteProductAction(product.id);
      if (!result.ok) throw new Error(result.error);
      setProducts((list) => list.filter((item) => item.id !== product.id));
      router.refresh();
    } catch (error) {
      setFeedback({ tone: 'error', text: error instanceof Error ? error.message : 'Could not delete the product.' });
    } finally {
      setBusyId(null);
    }
  };

  const shownImage = photoPreview ?? (removePhoto ? null : draft?.image_url ?? null);

  return (
    <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 shadow-xl sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Package className="h-5 w-5 shrink-0 text-emerald-400" />
            Product catalog
          </h2>
          <p className="text-xs text-zinc-400">Shown on your card. Visitors can build a WhatsApp quote from it.</p>
        </div>
        <PrimaryButton type="button" onClick={() => openEditor({ ...EMPTY_DRAFT, sort_order: String(products.length) })}>
          <Plus className="h-4 w-4 shrink-0" />
          Add product
        </PrimaryButton>
      </div>

      {feedback && !draft ? (
        <div className="mt-4">
          <Notice tone={feedback.tone}>{feedback.text}</Notice>
        </div>
      ) : null}

      {draft ? (
        <form
          className="mt-5 space-y-4 rounded-2xl border border-emerald-500/30 bg-zinc-950/70 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">{draft.id ? 'Edit product' : 'New product'}</h3>
            <button type="button" onClick={closeEditor} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white" aria-label="Close">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row">
            <button
              type="button"
              onClick={() => photoInput.current?.click()}
              className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-dashed border-zinc-700 bg-zinc-900 text-zinc-500 hover:border-emerald-500/50 hover:text-emerald-300"
            >
              {shownImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={shownImage} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex flex-col items-center gap-1 text-[11px]">
                  <ImagePlus className="h-6 w-6" />
                  Add photo
                </span>
              )}
            </button>
            <input
              ref={photoInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                if (file.size > MEDIA_MAX_BYTES) {
                  setFeedback({ tone: 'error', text: 'Photos can be at most 10 MB.' });
                  return;
                }
                if (photoPreview) URL.revokeObjectURL(photoPreview);
                setPhoto(file);
                setPhotoPreview(URL.createObjectURL(file));
                setRemovePhoto(false);
              }}
            />
            <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field label="Name">
                  <TextInput value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} required maxLength={120} />
                </Field>
              </div>
              <Field label="Price (₹)">
                <TextInput
                  value={draft.price}
                  onChange={(e) => setDraft({ ...draft, price: e.target.value })}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  placeholder="0"
                />
              </Field>
              <Field label="Unit">
                <TextInput value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value })} placeholder="piece, box, kg" />
              </Field>
              <Field label="SKU / code">
                <TextInput value={draft.sku} onChange={(e) => setDraft({ ...draft, sku: e.target.value })} />
              </Field>
              <Field label="Order on card">
                <TextInput
                  value={draft.sort_order}
                  onChange={(e) => setDraft({ ...draft, sort_order: e.target.value })}
                  type="number"
                  min="0"
                  step="1"
                />
              </Field>
            </div>
          </div>

          {shownImage ? (
            <button
              type="button"
              onClick={() => {
                if (photoPreview) URL.revokeObjectURL(photoPreview);
                setPhoto(null);
                setPhotoPreview(null);
                setRemovePhoto(true);
              }}
              className="text-[11px] font-semibold text-zinc-400 hover:text-red-300"
            >
              Remove photo
            </button>
          ) : null}

          <Field label="Description">
            <TextArea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} maxLength={600} />
          </Field>
          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={draft.is_active}
              onChange={(e) => setDraft({ ...draft, is_active: e.target.checked })}
              className="h-4 w-4 accent-emerald-500"
            />
            Show on my card
          </label>

          {feedback ? <Notice tone={feedback.tone}>{feedback.text}</Notice> : null}
          <div className="flex flex-wrap gap-2">
            <PrimaryButton type="submit" pending={saving}>
              Save product
            </PrimaryButton>
            <SecondaryButton type="button" onClick={closeEditor} disabled={saving}>
              Cancel
            </SecondaryButton>
          </div>
        </form>
      ) : null}

      {products.length === 0 && !draft ? (
        <div className="mt-5 rounded-2xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
          No products yet. Add your first product so visitors can request a quote.
        </div>
      ) : (
        <ul className="mt-5 space-y-3">
          {products.map((product) => (
            <li
              key={product.id}
              className={`flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/70 p-3 ${product.is_active ? '' : 'opacity-60'}`}
            >
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-600">
                {product.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={product.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <Package className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-bold text-white">{product.name}</p>
                <p className="text-xs text-zinc-400">
                  <span className="font-mono font-semibold text-emerald-400">{formatPrice(product.price)}</span>
                  {product.unit ? ` / ${product.unit}` : ''}
                  {product.sku ? <span className="ml-2 font-mono text-[10px] text-zinc-500">{product.sku}</span> : null}
                  {!product.is_active ? <span className="ml-2 text-[10px] uppercase text-amber-300">Hidden</span> : null}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => toggleActive(product)}
                  disabled={busyId === product.id}
                  className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-white disabled:opacity-50"
                  aria-label={product.is_active ? `Hide ${product.name}` : `Show ${product.name}`}
                  title={product.is_active ? 'Hide from card' : 'Show on card'}
                >
                  {product.is_active ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => openEditor(toDraft(product))}
                  className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  aria-label={`Edit ${product.name}`}
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => remove(product)}
                  disabled={busyId === product.id}
                  className="rounded-lg p-2 text-zinc-400 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
                  aria-label={`Delete ${product.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
