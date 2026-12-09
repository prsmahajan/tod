import { z } from 'zod';
import { isSafeSupportReference } from '@/lib/razorpay/public-status';

const processedRefund = z.object({
  id: z.string().regex(/^rfnd_[A-Za-z0-9]{3,60}$/),
  payment_id: z.string().refine(value => isSafeSupportReference('payment', value)),
  currency: z.literal('INR'),
  status: z.literal('processed'),
  amount: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export function readProcessedRefund(entity: unknown) {
  const result = processedRefund.safeParse(entity);
  return result.success ? result.data : null;
}

export function addProcessedRefund(
  payment: { amount?: unknown; refundAmounts?: unknown },
  refund: { id: string; amount: number },
) {
  if (typeof payment.amount !== 'number' || payment.amount <= 0) return null;
  const previous = z.record(z.number().int().positive()).safeParse(payment.refundAmounts ?? {});
  if (!previous.success) throw new Error('Stored refund amounts are invalid');
  if (Object.hasOwn(previous.data, refund.id)) return null;
  const refundAmounts = { ...previous.data, [refund.id]: refund.amount };
  const totalPaise = Object.values(refundAmounts).reduce((sum, amount) => sum + amount, 0);
  return { refundAmounts, refundedAmount: Math.min(Math.round(payment.amount * 100), totalPaise) / 100 };
}
