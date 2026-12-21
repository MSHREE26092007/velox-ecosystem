'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Smartphone } from 'lucide-react';
import { cancelMyOrderAction, submitPaymentReferenceAction } from '@/app/shop/actions';
import { Field, Notice, PrimaryButton, TextInput } from '@/components/ui/form';
import { QrCodePanel } from '@/components/ui/QrCodePanel';
import { formatRupees } from '@/lib/validators/shop';

/** UPI payment for one order: QR code, a button for UPI apps on this phone, then the reference number. */
export function PaymentPanel({
  orderId,
  orderNumber,
  total,
  upiId,
  payeeName,
  upiUri,
}: {
  orderId: string;
  orderNumber: string;
  total: number;
  upiId: string;
  payeeName: string;
  upiUri: string;
}) {
  const router = useRouter();
  const [reference, setReference] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [cancelling, startCancel] = useTransition();

  return (
    <div className="space-y-5">
      <ol className="space-y-1.5 text-sm text-zinc-300">
        <li>
          1. Pay <strong className="text-white">{formatRupees(total)}</strong> to <strong className="text-white">{payeeName}</strong> ({upiId}) with
          any UPI app. Scan the code, or use the button on your phone.
        </li>
        <li>2. Write {orderNumber} in the payment note if your app asks.</li>
        <li>3. Enter the 12-digit UPI reference number from your app below.</li>
      </ol>
      <div className="flex flex-col items-center gap-3">
        <QrCodePanel value={upiUri} filenamePrefix={`velox-${orderNumber}`} size={200} showDownloads={false} caption={upiId} />
        <a
          href={upiUri}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-3 text-sm font-bold text-white hover:bg-indigo-400 sm:hidden"
        >
          <Smartphone className="h-4 w-4" />
          Pay with a UPI app
        </a>
      </div>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          startTransition(async () => {
            const result = await submitPaymentReferenceAction(orderId, reference);
            if (!result.ok) setError(result.error);
            router.refresh();
          });
        }}
      >
        <Field label="UPI reference number (UTR)" hint="12 digits, shown in your UPI app under this payment.">
          <TextInput
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            inputMode="numeric"
            autoComplete="off"
            maxLength={16}
            placeholder="123456789012"
            required
          />
        </Field>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <PrimaryButton type="submit" pending={pending} className="w-full">
          I have paid
        </PrimaryButton>
      </form>
      <button
        type="button"
        disabled={cancelling}
        onClick={() => {
          if (!window.confirm(`Cancel order ${orderNumber}?`)) return;
          startCancel(async () => {
            const result = await cancelMyOrderAction(orderId);
            if (!result.ok) setError(result.error);
            router.refresh();
          });
        }}
        className="w-full text-center text-xs font-semibold text-zinc-500 hover:text-zinc-300 disabled:opacity-60"
      >
        Cancel this order
      </button>
    </div>
  );
}
