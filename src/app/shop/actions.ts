'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runAction } from '@/lib/platform/action-result';
import { alertOwner } from '@/lib/platform/email-alerts';
import { enforceRateLimit } from '@/lib/platform/rate-limit';
import { actionUser } from '@/lib/platform/session';
import { cancelOrderByBuyer, createShopOrder, priceOrder, submitPaymentReference } from '@/lib/platform/shop';
import { checkoutSchema, formatRupees, paymentReferenceSchema, type CheckoutInput } from '@/lib/validators/shop';
import type { ActionResult } from '@/types/platform';

/** Places an order at today's prices; the buyer then pays by UPI on the order page. */
export async function placeOrderAction(input: CheckoutInput): Promise<ActionResult<{ id: string }>> {
  return runAction('placeOrder', async () => {
    const user = await actionUser();
    await enforceRateLimit(`shop-order:${user.id}`, 10, 60 * 60_000);
    const { lines, ...details } = checkoutSchema.parse(input);
    const priced = await priceOrder(lines);
    const order = await createShopOrder(user.id, priced, details);
    alertOwner({
      title: `New order ${order.order_number} from ${order.contact_name}`,
      body: `${order.items.map((item) => `${item.quantity} × ${item.name}`).join(', ')}\n${formatRupees(order.total)}, waiting for payment`,
      href: '/owner/shop',
    });
    revalidatePath('/shop/orders');
    return { id: order.id };
  });
}

export async function submitPaymentReferenceAction(orderId: string, reference: string): Promise<ActionResult<null>> {
  return runAction('submitPaymentReference', async () => {
    const user = await actionUser();
    await enforceRateLimit(`shop-utr:${user.id}`, 20, 60 * 60_000);
    const id = z.string().uuid().parse(orderId);
    const order = await submitPaymentReference(id, user.id, paymentReferenceSchema.parse(reference));
    alertOwner({
      title: `Payment entered for order ${order.order_number}`,
      body: `${order.contact_name} says they paid ${formatRupees(order.total)}. Check that the money arrived, then confirm the order.`,
      href: '/owner/shop',
    });
    revalidatePath(`/shop/orders/${id}`);
    return null;
  });
}

export async function cancelMyOrderAction(orderId: string): Promise<ActionResult<null>> {
  return runAction('cancelMyOrder', async () => {
    const user = await actionUser();
    const id = z.string().uuid().parse(orderId);
    await cancelOrderByBuyer(id, user.id);
    revalidatePath(`/shop/orders/${id}`);
    return null;
  });
}
