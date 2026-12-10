import Razorpay from 'razorpay';
import { NextRequest, NextResponse } from 'next/server';
import { databases, DATABASE_ID, COLLECTIONS, Query } from '@/lib/neon/server';
import { createRecord, findRecordForUpdate, getRecord, listRecords, RecordStoreError, updateRecord } from '@/lib/neon/records';
import { verifiedRazorpayInr } from '@/lib/donations/public-month';
import { addProcessedRefund, readProcessedRefund } from '@/lib/donations/refunds';
import { hasDonationSource } from '@/lib/razorpay/donation-source';
import { syncSubscriptionToPostgres } from '@/lib/subscription-sync';
import { getPlanDetails, PlanType, BillingCycle } from '@/lib/razorpay/plans';
import { verifyWebhookSignature } from '@/lib/razorpay/verify-signature';
import {
  classifyCapturedPayment,
  getGatewayPaymentAttribution,
  isInrWebhookEntity,
  reconcilePaymentTransaction,
  reconcileSubscriptionWebhook,
  subscriptionStatusFromEvent,
} from '@/lib/razorpay/webhook-payment';

type StoredDocument = Record<string, any> & { $id: string };

export async function POST(req: NextRequest) {
  try {
    const body = await req.text();
    const signature = req.headers.get('x-razorpay-signature');
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    if (!webhookSecret) {
      console.error('RAZORPAY_WEBHOOK_SECRET not configured');
      return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 });
    }

    if (!signature) {
      return NextResponse.json({ error: 'Missing signature' }, { status: 401 });
    }

    if (!verifyWebhookSignature(body, signature, webhookSecret)) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    const event = JSON.parse(body);
    const eventType = event.event as string;
    const payload = event.payload;

    if (eventType === 'payment.captured') {
      await handlePaymentCaptured(payload.payment.entity);
    } else if (eventType === 'payment.failed') {
      await handlePaymentFailed(payload.payment.entity);
    } else if (eventType === 'refund.processed') {
      await handleProcessedRefund(payload?.refund?.entity);
    } else if (eventType === 'subscription.charged') {
      await handleSubscriptionCharged(payload.subscription.entity, payload.payment?.entity);
    } else if (subscriptionStatusFromEvent(eventType)) {
      await handleSubscriptionLifecycle(payload.subscription.entity);
    } else {
      console.log('Unhandled Razorpay event type:', eventType);
    }

    return NextResponse.json({ received: true });
  } catch (error: any) {
    console.error('Webhook error:', error);
    return NextResponse.json(
      { error: error.message || 'Webhook processing failed' },
      { status: 500 },
    );
  }
}

async function findTransaction(paymentId: string): Promise<StoredDocument | null> {
  const response = await databases.listDocuments(
    DATABASE_ID,
    COLLECTIONS.TRANSACTIONS,
    [Query.equal('razorpayPaymentId', paymentId), Query.limit(1)],
  );
  return (response.documents[0] as StoredDocument | undefined) ?? null;
}

async function handleProcessedRefund(entity: unknown) {
  const refund = readProcessedRefund(entity);
  if (!refund) return;
  const payment = await findTransaction(refund.payment_id);
  if (!payment || payment.status !== 'success') {
    // Wait for the payment webhook if the provider refunded an order or invoice before it arrived.
    const remote = await createRazorpayClient().payments.fetch(refund.payment_id);
    if (remote.invoice_id) {
      const invoice = await createRazorpayClient().invoices.fetch(remote.invoice_id);
      const candidate = 'subscription_id' in invoice ? invoice.subscription_id : undefined;
      if (typeof candidate !== 'string' || !await isDonationSubscription(candidate)) return;
    } else if (!await isDonationOrder(remote.order_id)) {
      return;
    }
    throw new Error('Payment record has not been reconciled yet');
  }

  for (let attempt = 0; attempt < 4; attempt++) {
    const record = await findRecordForUpdate(COLLECTIONS.TRANSACTIONS, payment.$id);
    if (!record) throw new Error('Payment record disappeared during refund reconciliation');
    const update = addProcessedRefund({
      amount: record.document.amount,
      refundAmounts: record.document.refundAmounts,
    }, refund);
    if (!update) return;
    try {
      await updateRecord(COLLECTIONS.TRANSACTIONS, payment.$id, update, record.version);
      return;
    } catch (error) {
      if (!(error instanceof RecordStoreError && error.code === 409)) throw error;
    }
  }
  throw new Error('Payment changed during refund reconciliation');
}

async function persistTransaction(
  payment: any,
  status: 'success' | 'failed',
  forcedSubscriptionId?: string,
) {
  const existing = await findTransaction(payment.id);
  const classification = classifyCapturedPayment(payment);
  const linkedSubscriptionId = forcedSubscriptionId
    || (typeof payment.subscription_id === 'string' ? payment.subscription_id : undefined)
    || (existing?.type === 'subscription' ? existing.razorpaySubscriptionId : undefined);
  const type = linkedSubscriptionId || existing?.type === 'subscription'
    ? 'subscription'
    : 'one-time';
  const notes = payment.notes || {};
  const attribution = getGatewayPaymentAttribution(payment);
  const document = {
    userId: existing?.userId || attribution.userId,
    userEmail: attribution.userEmail || existing?.userEmail || '',
    userName: existing?.userName || attribution.userName,
    amount: payment.amount / 100,
    ...(status === 'success' ? verifiedRazorpayInr(payment, payment.amount / 100) : null),
    type,
    status,
    razorpayPaymentId: payment.id,
    razorpayOrderId: payment.order_id || existing?.razorpayOrderId || '',
    ...(linkedSubscriptionId ? { razorpaySubscriptionId: linkedSubscriptionId } : {}),
    planType: notes.planType || existing?.planType || 'seedling',
    billingCycle: type === 'subscription'
      ? notes.billingCycle || existing?.billingCycle || 'monthly'
      : null,
  };

  return reconcilePaymentTransaction({
    paymentId: payment.id,
    existingTransaction: existing,
    document,
    findExistingTransaction: () => findTransaction(payment.id),
    createDocument: (documentId, data) => databases.createDocument<any>(
      DATABASE_ID,
      COLLECTIONS.TRANSACTIONS,
      documentId,
      data,
    ),
    updateDocument: (documentId, data) => databases.updateDocument<any>(
      DATABASE_ID,
      COLLECTIONS.TRANSACTIONS,
      documentId,
      data,
    ),
  });
}

async function handlePaymentCaptured(payment: any) {
  if (!isInrWebhookEntity(payment)) return;

  const classification = classifyCapturedPayment(payment);
  if (classification !== 'one-time') {
    console.log('Deferring captured recurring payment to subscription.charged:', payment.id);
    return;
  }

  const existing = await findTransaction(payment.id);
  if (existing?.type === 'subscription') {
    console.log('Recurring transaction already reconciled:', payment.id);
    return;
  }
  if (!existing && !await isDonationOrder(payment.order_id)) return;

  await persistTransaction(payment, 'success');
}

async function handlePaymentFailed(payment: any) {
  if (!isInrWebhookEntity(payment)) return;

  if (classifyCapturedPayment(payment) !== 'one-time') {
    console.log('Deferring invoice-linked payment failure:', payment.id);
    return;
  }

  if (!await findTransaction(payment.id) && !await isDonationOrder(payment.order_id)) return;
  await persistTransaction(payment, 'failed');
}

function createRazorpayClient() {
  const keyId = process.env.RAZORPAY_LIVE_ID;
  const keySecret = process.env.RAZORPAY_LIVE_KEY;
  if (!keyId || !keySecret) {
    throw new Error('Razorpay subscription lookup is not configured');
  }
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
}

async function fetchAuthoritativeSubscription(subscriptionId: string) {
  const subscription = await createRazorpayClient().subscriptions.fetch(subscriptionId);
  return subscription as unknown as Record<string, unknown>;
}

async function isDonationOrder(reference: unknown) {
  if (typeof reference !== 'string' || !/^order_[A-Za-z0-9]{3,60}$/.test(reference)) return false;
  const order = await createRazorpayClient().orders.fetch(reference);
  if (hasDonationSource(order)) return true;
  const { total } = await listRecords(COLLECTIONS.TRANSACTIONS, [
    Query.equal('razorpayOrderId', reference), Query.limit(1),
  ]);
  return total > 0;
}

async function recordedSubscription(reference: string) {
  const { total } = await listRecords(COLLECTIONS.SUBSCRIPTIONS, [
    Query.equal('razorpaySubscriptionId', reference), Query.limit(1),
  ]);
  return total > 0;
}

async function isDonationSubscription(reference: string) {
  if (await recordedSubscription(reference)) return true;
  return hasDonationSource(await fetchAuthoritativeSubscription(reference));
}

function validPlanType(value: unknown): PlanType {
  return value === 'seedling' || value === 'sprout' || value === 'tree'
    ? value
    : 'seedling';
}

function validBillingCycle(value: unknown): BillingCycle {
  return value === 'weekly' || value === 'monthly' ? value : 'monthly';
}

function periodDate(value: unknown, fallback?: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return new Date(value * 1000).toISOString();
  }
  return typeof fallback === 'string' && fallback.length > 0 ? fallback : undefined;
}

function subscriptionAmount(
  subscription: Record<string, any>,
  existing: StoredDocument | null,
): number {
  const displayAmount = Number(subscription.notes?.displayAmount);
  if (Number.isFinite(displayAmount) && displayAmount > 0) return displayAmount;

  const planType = validPlanType(subscription.notes?.planType || existing?.planType);
  const billingCycle = validBillingCycle(subscription.notes?.billingCycle || existing?.billingCycle);
  return getPlanDetails(planType, billingCycle, 'INR').amount;
}

function subscriptionStore() {
  let version: bigint | undefined;
  let staged: (() => Promise<unknown>) | undefined;
  const collection = COLLECTIONS.SUBSCRIPTIONS;

  return {
    createTransaction: async () => {
      version = undefined;
      staged = undefined;
      return { $id: 'subscription-write' };
    },
    readDocument: async (_transactionId: string, providerId: string) => {
      let record = await findRecordForUpdate(collection, providerId);
      if (record && record.document.razorpaySubscriptionId !== providerId) {
        throw new Error('Subscription record belongs to another Razorpay subscription');
      }
      if (!record) {
        const { documents } = await listRecords(collection, [
          Query.equal('razorpaySubscriptionId', providerId), Query.limit(2),
        ]);
        if (documents.length > 1) {
          throw new Error('Multiple records found for the same Razorpay subscription');
        }
        if (documents[0]) record = await findRecordForUpdate(collection, documents[0].$id);
      }
      version = record?.version;
      return record?.document ?? null;
    },
    readCommitted: (id: string) => getRecord(collection, id),
    stageCreate: async (_transactionId: string, id: string, data: Record<string, unknown>) => {
      staged = () => createRecord(collection, id, data);
    },
    stageUpdate: async (_transactionId: string, id: string, data: Record<string, unknown>) => {
      const expected = version;
      if (expected === undefined) throw new Error('Subscription revision is missing');
      staged = () => updateRecord(collection, id, data, expected);
    },
    commitTransaction: async () => {
      if (!staged) throw new Error('Subscription write is missing');
      return staged();
    },
    rollbackTransaction: async () => { staged = undefined; },
    deleteTransaction: async () => { staged = undefined; },
  };
}

function subscriptionReconciliationState(subscription: Record<string, unknown>): string {
  const notes = (subscription.notes || {}) as Record<string, unknown>;
  return JSON.stringify({
    status: subscription.status ?? null,
    planId: subscription.plan_id ?? null,
    currentStart: subscription.current_start ?? null,
    currentEnd: subscription.current_end ?? null,
    currency: subscription.currency ?? null,
    displayCurrency: notes.displayCurrency ?? null,
    planType: notes.planType ?? null,
    billingCycle: notes.billingCycle ?? null,
    displayAmount: notes.displayAmount ?? null,
  });
}

function buildSubscriptionDocument(
  subscription: Record<string, unknown>,
  existing: StoredDocument | null,
  payment?: any,
): Record<string, unknown> {
  const subscriptionId = subscription.id as string;
  const notes = (subscription.notes || {}) as Record<string, unknown>;
  const attribution = getGatewayPaymentAttribution(payment);
  const planType = validPlanType(notes.planType || existing?.planType);
  const billingCycle = validBillingCycle(notes.billingCycle || existing?.billingCycle);
  const currentPeriodStart = periodDate(subscription.current_start, existing?.currentPeriodStart);
  const currentPeriodEnd = periodDate(subscription.current_end, existing?.currentPeriodEnd);
  return {
    ...attribution,
    razorpaySubscriptionId: subscriptionId,
    planId: subscription.plan_id || existing?.planId || '',
    planType,
    billingCycle,
    amount: subscriptionAmount(subscription, existing),
    status: typeof subscription.status === 'string' ? subscription.status : 'pending',
    ...(currentPeriodStart ? { currentPeriodStart } : {}),
    ...(currentPeriodEnd ? { currentPeriodEnd } : {}),
  };
}

async function persistAuthoritativeSubscription(webhookEntity: Record<string, unknown>, payment?: any) {
  if (typeof webhookEntity.id !== 'string') throw new Error('Subscription reference is missing');
  const legacySubscription = await recordedSubscription(webhookEntity.id);
  const reconciliation = await reconcileSubscriptionWebhook({
    webhookEntity,
    payment,
    syncSubscription: (document) => syncSubscriptionToPostgres(document as any),
    fetchSubscription: fetchAuthoritativeSubscription,
    shouldPersist: subscription => isInrWebhookEntity(subscription)
      && (legacySubscription || hasDonationSource(subscription)),
    relevantState: subscriptionReconciliationState,
    buildDocument: (subscription, existing) => buildSubscriptionDocument(
      subscription,
      existing as StoredDocument | null,
      payment,
    ),
    store: subscriptionStore(),
  });

  console.log(
    `Subscription ${String(reconciliation.subscription.id)} reconciled from Razorpay:`,
    reconciliation.result,
  );
  return reconciliation.result === 'ignored' ? null : reconciliation.subscription;
}

async function handleSubscriptionLifecycle(subscription: Record<string, unknown>) {
  await persistAuthoritativeSubscription(subscription);
}

async function handleSubscriptionCharged(subscription: Record<string, unknown>, payment?: any) {
  const authoritative = await persistAuthoritativeSubscription(subscription, payment);
  if (!authoritative || !payment || !isInrWebhookEntity(payment)) return;
  await persistTransaction(payment, 'success', authoritative.id as string);
}
