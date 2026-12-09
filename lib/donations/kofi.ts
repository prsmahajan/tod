import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

function digest(value: string) {
  return createHash('sha256').update(value).digest();
}

export class KofiAuthenticationError extends Error {}

const paymentSchema = z.object({
  kofi_transaction_id: z.string().min(1).max(150),
  timestamp: z.string().datetime({ offset: true }),
  email: z.string().trim().toLowerCase().email().max(254),
  amount: z.string().regex(/^\d{1,9}(\.\d{1,2})?$/).transform(Number).refine(amount => amount > 0),
  currency: z.string().regex(/^[A-Z]{3}$/),
  is_subscription_payment: z.boolean().optional(),
});

export function parseKofiPayment(payload: unknown, token: string) {
  const event = z.object({
    verification_token: z.string().max(512),
    type: z.string(),
  }).passthrough().parse(payload);
  if (!token || !timingSafeEqual(digest(event.verification_token), digest(token))) {
    throw new KofiAuthenticationError('Invalid Ko-fi verification token');
  }
  if (event.type !== 'Donation' && event.type !== 'Subscription') return null;
  const payment = paymentSchema.parse(event);
  return {
    id: 'kofi_' + digest(payment.kofi_transaction_id).toString('hex'),
    createdAt: new Date(payment.timestamp),
    data: {
      provider: 'kofi',
      providerPaymentId: payment.kofi_transaction_id,
      userEmail: payment.email,
      amount: payment.amount,
      currency: payment.currency,
      status: 'success',
      type: payment.is_subscription_payment || event.type === 'Subscription' ? 'subscription' : 'one-time',
    },
  };
}
