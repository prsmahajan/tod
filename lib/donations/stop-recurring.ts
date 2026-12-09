import { isSafeSupportReference } from '@/lib/razorpay/public-status';

type ClosedStatus = 'cancelled' | 'completed' | 'expired';

export function isClosedSubscription(status: string): status is ClosedStatus {
  return status === 'cancelled' || status === 'completed' || status === 'expired';
}

export class SubscriptionManagementError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function stopRecurringSupport({
  user, reference, findOwned, fetchState, cancel, save,
}: {
  user: { email: string; emailVerified: boolean };
  reference: string;
  findOwned: (email: string, reference: string) => Promise<{ $id: string; razorpaySubscriptionId: unknown; userEmail: unknown } | null>;
  fetchState: (reference: string) => Promise<string>;
  cancel: (reference: string) => Promise<string>;
  save: (id: string, status: ClosedStatus) => Promise<void>;
}): Promise<ClosedStatus> {
  if (!user.emailVerified) throw new SubscriptionManagementError('Verify your checkout email first.', 403);
  if (!isSafeSupportReference('subscription', reference)) throw new SubscriptionManagementError('Invalid subscription reference.', 400);
  const email = user.email.toLowerCase();
  const record = await findOwned(email, reference);
  if (!record || record.userEmail !== email || record.razorpaySubscriptionId !== reference) {
    throw new SubscriptionManagementError('Subscription not found for this account.', 404);
  }

  let status = await fetchState(reference);
  if (!isClosedSubscription(status)) {
    try {
      status = await cancel(reference);
    } catch {
      // Razorpay may have processed a previous or concurrent request.
      status = await fetchState(reference);
    }
  }
  if (!isClosedSubscription(status)) {
    throw new SubscriptionManagementError('Razorpay has not confirmed cancellation. Try again before starting another plan.', 409);
  }
  await save(record.$id, status);
  return status;
}
