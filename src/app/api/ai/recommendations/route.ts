import { NextResponse } from 'next/server';
import { z } from 'zod';
import { loadPublicCard } from '@/lib/platform/cards';

export const dynamic = 'force-dynamic';

const schema = z.object({
  slug: z.string().trim().min(1).max(80),
  selectedIds: z.array(z.string()).max(30).optional(),
  query: z.string().trim().max(120).optional(),
});

/**
 * Deterministic + keyword-affinity product recommendations (#10).
 * Always works live without requiring an external LLM key.
 */
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Invalid recommendation query.' }, { status: 400 });

  const card = await loadPublicCard(parsed.data.slug);
  if (card.status !== 'ok') return NextResponse.json({ ok: false, error: 'Card not found.' }, { status: 404 });

  const products = card.profile.products ?? [];
  const selectedSet = new Set(parsed.data.selectedIds ?? []);
  const selected = products.filter((p) => selectedSet.has(p.id));
  const avgPrice = selected.length > 0 ? selected.reduce((s, p) => s + Number(p.price), 0) / selected.length : null;
  const tokens = (parsed.data.query ?? '')
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length >= 3);

  const ranked = products
    .filter((p) => !selectedSet.has(p.id))
    .map((p) => {
      let score = 10;
      const hay = `${p.name} ${p.description ?? ''} ${p.sku ?? ''}`.toLowerCase();
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 30;
      }
      if (avgPrice !== null && avgPrice > 0) {
        const diff = Math.abs(Number(p.price) - avgPrice) / avgPrice;
        if (diff <= 0.5) score += 25;
      }
      if (typeof p.stock_qty === 'number' && p.stock_qty > 0) score += 10;
      return { id: p.id, name: p.name, price: p.price, unit: p.unit, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  return NextResponse.json({ ok: true, recommendations: ranked });
}
