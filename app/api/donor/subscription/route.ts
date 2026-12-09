import Razorpay from 'razorpay';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getVerifiedSession } from '@/lib/neon/auth-server';
import { COLLECTIONS, Query } from '@/lib/neon/record-query';
import { listRecords, updateRecord } from '@/lib/neon/records';
import { stopRecurringSupport, SubscriptionManagementError } from '@/lib/donations/stop-recurring';
import { prisma } from '@/lib/db';

export async function POST(request: Request) {
  const session = await getVerifiedSession(request);
  if (!session) return NextResponse.json({ error: 'Sign in to manage recurring support.' }, { status: 401 });
  const body = z.object({ reference: z.string() }).safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: 'Invalid subscription reference.' }, { status: 400 });

  try {
    const status = await stopRecurringSupport({
      user: session.user,
      reference: body.data.reference,
      async findOwned(email, reference) {
        const { documents } = await listRecords(COLLECTIONS.SUBSCRIPTIONS, [
          Query.equal('userEmail', email),
          Query.equal('razorpaySubscriptionId', reference),
          Query.limit(2),
        ]);
        const record = documents[0];
        return documents.length === 1
          ? { $id: record.$id, userEmail: record.userEmail, razorpaySubscriptionId: record.razorpaySubscriptionId }
          : null;
      },
      fetchState: async reference => (await gateway().subscriptions.fetch(reference)).status,
      cancel: async reference => (await gateway().subscriptions.cancel(reference, false)).status,
      async save(id, status) {
        await updateRecord(COLLECTIONS.SUBSCRIPTIONS, id, { status, nextChargeAt: null });
        await prisma.user.updateMany({
          where: {
            email: session.user.email.toLowerCase(),
            razorpaySubscriptionId: body.data.reference,
            OR: [{ subscriptionStatus: null }, { subscriptionStatus: { notIn: ['CANCELLED', 'EXPIRED'] } }],
          },
          data: {
            subscriptionStatus: status === 'cancelled' ? 'CANCELLED' : 'EXPIRED',
            nextBillingDate: null,
            ...(status === 'cancelled' ? { subscriptionEndsAt: new Date() } : {}),
          },
        });
      },
    });
    return NextResponse.json({ status });
  } catch (error) {
    if (error instanceof SubscriptionManagementError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Donor subscription reconciliation failed');
    return NextResponse.json({ error: 'Could not confirm cancellation. Check your subscription or try again.' }, { status: 502 });
  }
}

function gateway() {
  const key_id = process.env.RAZORPAY_LIVE_ID;
  const key_secret = process.env.RAZORPAY_LIVE_KEY;
  if (!key_id || !key_secret) throw new Error('Razorpay is not configured');
  return new Razorpay({ key_id, key_secret });
}
