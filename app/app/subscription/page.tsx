"use client";

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/neon/auth';
import { databases, DATABASE_ID, COLLECTIONS } from '@/lib/neon/client';
import { Query } from '@/lib/neon/client';
import type { Subscription } from '@/lib/neon/types';
import SubscriptionCancellationContact from '@/components/account/SubscriptionCancellationContact';

import { PageLoadingSkeleton } from '@/components/LoadingSpinner';
import { Spinner } from '@/components/ui/spinner';

const closedStatuses = new Set<Subscription['status']>(['cancelled', 'completed', 'expired']);

type PlanType = 'seedling' | 'sprout' | 'tree';
type BillingCycle = 'weekly' | 'monthly';

export default function SubscriptionPage() {
  const { user, sendVerificationEmail } = useAuth();
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [selected, setSelected] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const [action, setAction] = useState<'cancel' | 'change'>('cancel');
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [sendingVerification, setSendingVerification] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState('');
  const subscription = subscriptions.find(item => item.$id === selected)
    ?? subscriptions.find(item => !closedStatuses.has(item.status))
    ?? subscriptions[0];
  const hasOpenSubscription = subscriptions.some(item => !closedStatuses.has(item.status));
  const canChange = subscriptions.filter(item => !closedStatuses.has(item.status)).length === 1;

  useEffect(() => {
    if (!user?.email) return;
    if (!user.emailVerification) {
      setLoading(false);
      return;
    }
    let current = true;
    setLoading(true);
    setLoadError('');
    databases.listDocuments(DATABASE_ID, COLLECTIONS.SUBSCRIPTIONS, [
      Query.orderDesc('$createdAt'), Query.limit(100),
    ]).then(result => {
      if (current) setSubscriptions(result.documents);
    }).catch((error: Error) => {
      if (current) setLoadError(error.message);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [user?.email, user?.emailVerification, attempt]);

  async function requestVerification() {
    setSendingVerification(true);
    setVerificationMessage('');
    try {
      await sendVerificationEmail('/app/subscription');
      setVerificationMessage('Verification link sent. Open it to manage your recurring support.');
    } catch {
      setVerificationMessage('Could not send the verification link. Please try again.');
    } finally {
      setSendingVerification(false);
    }
  }

  async function stopSubscription(event: React.FormEvent) {
    event.preventDefault();
    if (!subscription || saving) return;
    const { $id, razorpaySubscriptionId: reference } = subscription;
    setSaving(true);
    setActionError('');
    try {
      const response = await fetch('/api/donor/subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference }),
      });
      const result = await response.json();
      if (!response.ok || !closedStatuses.has(result.status)) {
        throw new Error(result.error || 'Could not confirm cancellation. Please try again.');
      }
      setSelected($id);
      setSubscriptions(records => records.map(item => item.$id === $id ? { ...item, status: result.status } : item));
      dialog.current?.close();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not confirm cancellation. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  function showConfirmation(next: 'cancel' | 'change') {
    setAction(next);
    setActionError('');
    dialog.current?.showModal();
  }

  const getStatusColor = (status: Subscription['status']) => {
    switch (status) {
      case 'active':
        return 'text-green-600 bg-green-500/10';
      case 'paused':
        return 'text-yellow-600 bg-yellow-500/10';
      case 'payment_pending':
        return 'text-orange-600 bg-orange-500/10';
      case 'cancelled':
      case 'halted':
      case 'expired':
        return 'text-red-500 bg-red-500/10';
      default:
        return 'text-[var(--color-text-secondary)] bg-[var(--color-card-bg)]';
    }
  };

  // Check if subscription is at risk (mandate may be revoked)
  const isAtRisk = subscription && ['payment_pending', 'halted'].includes(subscription.status);
  
  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'payment_pending':
        return 'Payment Pending';
      case 'halted':
        return 'Halted';
      default:
        return status.charAt(0).toUpperCase() + status.slice(1);
    }
  };

  const getFallbackAmount = (planType: PlanType, billingCycle: BillingCycle): number => {
    const isWeekly = billingCycle === 'weekly';
    if (planType === 'seedling') return isWeekly ? 29 : 79;
    if (planType === 'sprout') return isWeekly ? 99 : 499;
    if (planType === 'tree') return isWeekly ? 199 : 999;
    return 0;
  };

  const displayAmount =
    subscription && subscription.amount > 0
      ? subscription.amount
      : subscription
      ? getFallbackAmount(subscription.planType as PlanType, subscription.billingCycle as BillingCycle)
      : 0;

  if (loading) return <PageLoadingSkeleton label="Loading subscriptions" />;

  return (
    <>
      <div className="max-w-2xl">
        <h1 className="font-heading text-3xl font-bold text-[var(--color-text-primary)]">
          Subscription
        </h1>
        <p className="mt-2 text-[var(--color-text-secondary)]">
          Manage your recurring support subscription.
        </p>

        {user && !user.emailVerification ? (
          <div className="mt-6 space-y-3">
            <p>Verify the email you used at checkout to manage your recurring support.</p>
            <button type="button" disabled={sendingVerification} aria-busy={sendingVerification}
              onClick={requestVerification} className="min-h-11 rounded-lg border border-[var(--color-border)] px-4 py-2">
              {sendingVerification ? <Spinner label="Sending verification link" /> : 'Send verification link'}
            </button>
            {verificationMessage && <p role="status">{verificationMessage}</p>}
          </div>
        ) : loadError ? (
          <p role="alert" className="mt-6">
            {loadError}{' '}
            <button type="button" className="underline" onClick={() => setAttempt(value => value + 1)}>Try again</button>
          </p>
        ) : subscription ? (
          <div className="mt-8">
            {subscriptions.length > 1 && (
              <label className="mb-4 flex flex-wrap items-center gap-2 text-sm">
                Subscription
                <select
                  className="min-h-11 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3"
                  value={subscription.$id}
                  onChange={event => setSelected(event.target.value)}
                >
                  {subscriptions.map(item => (
                    <option key={item.$id} value={item.$id}>
                      {item.planType} · {item.billingCycle} · {getStatusLabel(item.status)} · {item.razorpaySubscriptionId}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {/* Subscription Card */}
            <div className="bg-[var(--color-card-bg)] border border-[var(--color-border)] rounded-lg p-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs text-[var(--color-text-secondary)] uppercase tracking-wider">Current Plan</p>
                  <h2 className="mt-1 font-heading text-2xl font-bold text-[var(--color-text-primary)]">
                    {subscription.planType.charAt(0).toUpperCase() + subscription.planType.slice(1)} Plan
                  </h2>
                </div>
                <span className={`px-3 py-1 text-sm font-medium rounded-full ${getStatusColor(subscription.status)}`}>
                  {getStatusLabel(subscription.status)}
                </span>
              </div>

              {/* At-Risk Warning Banner */}
              {isAtRisk && (
                <div className="mt-4 p-4 bg-orange-500/10 border border-orange-500/30 rounded-lg">
                  <div className="flex items-start gap-3">
                    <svg className="w-5 h-5 text-orange-600 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
                    </svg>
                    <div>
                      <p className="text-sm font-medium text-orange-600">
                        {subscription.status === 'payment_pending' 
                          ? 'Payment Issue Detected' 
                          : 'Subscription Halted'}
                      </p>
                      <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                        {subscription.status === 'payment_pending' 
                          ? 'Your last payment couldn\'t be processed. Please check if your UPI AutoPay mandate is still active in your GPay/PhonePe app.'
                          : 'Your subscription has been paused due to payment failures. This usually happens when the UPI mandate is revoked. Resolve or end this mandate before choosing a new plan.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-6 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-[var(--color-text-secondary)]">Amount</p>
                  <p className="mt-1 font-heading text-lg font-bold text-[var(--color-text-primary)]">
                    ₹{displayAmount}/{subscription.billingCycle === 'weekly' ? 'week' : 'month'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[var(--color-text-secondary)]">Billing Cycle</p>
                  <p className="mt-1 font-heading text-lg font-bold text-[var(--color-text-primary)]">
                    {subscription.billingCycle.charAt(0).toUpperCase() + subscription.billingCycle.slice(1)}
                  </p>
                </div>
              </div>

              {subscription.currentPeriodEnd && !closedStatuses.has(subscription.status) && (
                <div className="mt-4 pt-4 border-t border-[var(--color-border)]">
                  <p className="text-sm text-[var(--color-text-secondary)]">
                    {subscription.status === 'active' ? 'Next billing date:' : 'Current period ends:'}{' '}
                    <span className="text-[var(--color-text-primary)] font-medium">
                      {new Date(subscription.currentPeriodEnd).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                    </span>
                  </p>
                </div>
              )}

              {!closedStatuses.has(subscription.status) ? (
                <div className="mt-6 flex flex-wrap gap-3 border-t border-[var(--color-border)] pt-4">
                  {canChange && (
                    <button type="button" className="rounded-lg border border-[var(--color-border)] px-4 py-2"
                      onClick={() => showConfirmation('change')}>
                      Change plan
                    </button>
                  )}
                  <button type="button" className="rounded-lg border border-[var(--color-border)] px-4 py-2"
                    onClick={() => showConfirmation('cancel')}>
                    Cancel recurring support
                  </button>
                  <div className="w-full">
                    <SubscriptionCancellationContact subscriptionId={subscription.razorpaySubscriptionId} />
                  </div>
                </div>
              ) : !hasOpenSubscription && (
                <Link href="/support#recurring" className="mt-6 inline-block rounded-lg border border-[var(--color-border)] px-4 py-2">
                  Choose a new plan
                </Link>
              )}
            </div>

            {/* Subscription ID */}
            <div className="mt-4 p-4 bg-[var(--color-card-bg)] border border-[var(--color-border)] rounded-lg">
              <p className="text-xs text-[var(--color-text-secondary)]">Subscription ID</p>
              <p className="mt-1 font-mono text-sm text-[var(--color-text-primary)]">
                {subscription.razorpaySubscriptionId}
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-8 text-center py-12 bg-[var(--color-card-bg)] border border-[var(--color-border)] rounded-lg">
            <svg className="w-12 h-12 mx-auto text-[var(--color-text-secondary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <h2 className="mt-4 font-heading text-xl font-bold text-[var(--color-text-primary)]">
              No Active Subscription
            </h2>
            <p className="mt-2 text-[var(--color-text-secondary)]">
              Subscribe for recurring support and make a lasting impact.
            </p>

            <div className="mt-6 max-w-sm mx-auto space-y-3">
              <div className="flex items-center justify-between p-3 bg-[var(--color-bg)] rounded-lg">
                <span className="text-sm text-[var(--color-text-secondary)]">Weekly from</span>
                <span className="font-heading font-bold text-[var(--color-text-primary)]">₹29/week</span>
              </div>
              <div className="flex items-center justify-between p-3 bg-[var(--color-bg)] rounded-lg">
                <span className="text-sm text-[var(--color-text-secondary)]">Monthly from</span>
                <span className="font-heading font-bold text-[var(--color-text-primary)]">₹79/month</span>
              </div>
            </div>

            <Link
              href="/support#recurring"
              className="mt-6 inline-block px-6 py-3 bg-[var(--color-text-primary)] text-[var(--color-bg)] rounded-lg font-medium hover:opacity-90 transition-opacity"
            >
              Start Subscription
            </Link>

            <p className="mt-4 text-xs text-[var(--color-text-secondary)]">
              GPay / UPI Autopay supported.
            </p>
          </div>
        )}

        {/* FAQ */}
        <div className="mt-8 space-y-4">
          <h3 className="font-heading text-lg font-bold text-[var(--color-text-primary)]">FAQ</h3>

          <details className="group bg-[var(--color-card-bg)] border border-[var(--color-border)] rounded-lg">
            <summary className="p-4 cursor-pointer text-sm font-medium text-[var(--color-text-primary)] list-none flex items-center justify-between">
              How does the subscription work?
              <svg className="w-5 h-5 text-[var(--color-text-secondary)] group-open:rotate-180 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </summary>
            <div className="px-4 pb-4 text-sm text-[var(--color-text-secondary)]">
              Razorpay charges your selected UPI or card at the chosen weekly or monthly frequency. The subscription status and reference appear here after confirmation.
            </div>
          </details>

          <details className="group bg-[var(--color-card-bg)] border border-[var(--color-border)] rounded-lg">
            <summary className="p-4 cursor-pointer text-sm font-medium text-[var(--color-text-primary)] list-none flex items-center justify-between">
              Can I cancel anytime?
              <svg className="w-5 h-5 text-[var(--color-text-secondary)] group-open:rotate-180 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </summary>
            <div className="px-4 pb-4 text-sm text-[var(--color-text-secondary)]">
              Sign in with the verified email you used at Razorpay checkout. Then select Cancel recurring support.
            </div>
          </details>

          <details className="group bg-[var(--color-card-bg)] border border-[var(--color-border)] rounded-lg">
            <summary className="p-4 cursor-pointer text-sm font-medium text-[var(--color-text-primary)] list-none flex items-center justify-between">
              What payment methods are supported?
              <svg className="w-5 h-5 text-[var(--color-text-secondary)] group-open:rotate-180 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </summary>
            <div className="px-4 pb-4 text-sm text-[var(--color-text-secondary)]">
              We support UPI Autopay (GPay, PhonePe, Paytm, etc.), credit/debit cards, and net banking for recurring payments.
            </div>
          </details>
        </div>
      </div>

      <dialog
        ref={dialog}
        aria-labelledby="stop-subscription-title"
        onCancel={event => { if (saving) event.preventDefault(); }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-[var(--color-border)] bg-[var(--color-card-bg)] p-6 text-[var(--color-text-primary)] backdrop:bg-black/50"
      >
        <form onSubmit={stopSubscription}>
          <h2 id="stop-subscription-title" className="font-heading text-xl font-bold">
            {action === 'change' ? 'Change your recurring plan' : 'Cancel recurring support?'}
          </h2>
          <p className="mt-3 text-sm text-[var(--color-text-secondary)]">
            {action === 'change'
              ? 'End the current mandate today. Once Razorpay confirms it is closed, you can choose a new plan and authorize it separately.'
              : 'This ends future automatic charges today. Payments already made stay in your contribution history.'}
          </p>
          {actionError && <p role="alert" className="mt-3 text-sm text-red-500">{actionError}</p>}
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button type="button" autoFocus disabled={saving} className="min-h-11 px-3" onClick={() => dialog.current?.close()}>
              Keep subscription
            </button>
            <button type="submit" disabled={saving} aria-busy={saving}
              className="grid min-h-11 min-w-36 place-items-center rounded-lg bg-[var(--color-text-primary)] px-4 py-2 text-[var(--color-bg)]">
              {saving ? <Spinner label="Confirming cancellation" /> : action === 'change' ? 'End current plan' : 'Confirm cancellation'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
