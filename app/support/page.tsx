"use client";

import { Spinner } from '@/components/ui/spinner';
import React, { useState, useEffect, useRef } from 'react';
import AnimatedSection from '@/components/AnimatedSection';
import Footer from '@/components/Footer';
import { useAuth } from '@/lib/neon/auth';
import Script from 'next/script';
import { DONATION_AMOUNTS_INR, getDonationAmount } from '@/lib/donations/public-rules';
import { isSafeSupportReference } from '@/lib/razorpay/public-status';
import { toast } from 'sonner';
import { detectUserLocationClient } from '@/lib/geolocation';
import {
  type CheckoutFailureCode,
  trackPublicEvent,
} from '@/lib/analytics/events';
import {
  type CheckoutSelection,
  getSupportCardSelection,
  parseServerCheckoutSelection,
} from '@/lib/analytics/support-funnel';

declare global {
  interface Window {
    Razorpay: any;
  }
}

type PaymentMode = 'one-time' | 'subscribe';
type BillingCycle = 'weekly' | 'monthly';
type PlanType = 'seedling' | 'sprout' | 'tree';
type DonationPlan = PlanType | 'custom';

interface SupportCardProps {
  amount: number;
  planType: PlanType;
  description: string;
  popular?: boolean;
  onSupport: (amount: number, planType: PlanType) => void;
  pendingPlan: DonationPlan | null;
  paymentMode: PaymentMode;
  currencySymbol?: string;
  isInternational?: boolean;
}

const SupportCard: React.FC<SupportCardProps> = ({ amount, planType, description, popular, onSupport, pendingPlan, paymentMode, currencySymbol = '₹', isInternational = false }) => {
  const [displayAmount, setDisplayAmount] = React.useState(amount);
  const [isAnimating, setIsAnimating] = React.useState(false);

  React.useEffect(() => {
    if (displayAmount !== amount) {
      setIsAnimating(true);
      const timer = setTimeout(() => {
        setDisplayAmount(amount);
        setIsAnimating(false);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [amount, displayAmount]);

  const planLabels: Record<PlanType, string> = {
    seedling: 'Seedling',
    sprout: 'Sprout',
    tree: 'Tree',
  };

  return (
    <div className={`border rounded-lg p-8 text-center transition-all duration-300 relative ${popular ? 'border-[var(--color-accent)] scale-105 bg-[var(--color-card-bg)]' : 'border-[var(--color-border)] bg-[var(--color-bg)] hover:bg-[var(--color-card-bg)] hover:border-[var(--color-text-secondary)]'}`}>
      <p className="text-xs uppercase tracking-widest text-[var(--color-text-secondary)] mb-2">{planLabels[planType]}</p>
      <p className={`font-heading text-5xl font-extrabold text-[var(--color-text-primary)] transition-opacity duration-300 ${isAnimating ? 'opacity-0' : 'opacity-100'}`}>
        {currencySymbol}{displayAmount}
      </p>
      {paymentMode === 'subscribe' && (
        <p className="text-xs text-[var(--color-text-secondary)] mt-1">per cycle (auto-debit)</p>
      )}
      <p className="mt-4 text-sm text-[var(--color-text-secondary)]">{description}</p>
      <button
        onClick={() => {
          const selection = getSupportCardSelection({
            currentAmount: amount,
            displayedAmount: displayAmount,
            planType,
          });
          onSupport(selection.amount, planType);
        }}
        disabled={pendingPlan !== null}
        aria-busy={pendingPlan === planType}
        className={`mt-6 w-full px-6 py-3 font-medium rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${popular ? 'bg-[var(--color-text-primary)] text-[var(--color-bg)] hover:opacity-90' : 'bg-transparent border border-[var(--color-border)] text-[var(--color-text-primary)] hover:bg-[var(--color-text-primary)] hover:text-[var(--color-bg)]'}`}
      >
        {pendingPlan === planType ? <Spinner label="Opening checkout" /> : isInternational ? 'Donate via Ko-fi' : paymentMode === 'subscribe' ? 'Start recurring support' : 'Donate'}
      </button>
    </div>
  );
};

const SupportPage: React.FC = () => {
  const { user } = useAuth();
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('one-time');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [pendingPlan, setPendingPlan] = useState<DonationPlan | null>(null);
  const isProcessing = pendingPlan !== null;
  const checkoutInProgress = useRef(false);
  const currencySelected = useRef(false);
  const [isIndia, setIsIndia] = useState(true);
  const [currencySymbol, setCurrencySymbol] = useState('₹');
  const [customAmount, setCustomAmount] = useState('');
  const [customAmountError, setCustomAmountError] = useState('');
  
  const kofiUsername = process.env.NEXT_PUBLIC_KOFI_USERNAME || 'theopendraft';

  // Detect user location on mount
  useEffect(() => {
    if (window.location.hash === '#recurring') {
      currencySelected.current = true;
      setPaymentMode('subscribe');
    }
    async function detectLocation() {
      try {
        const location = await detectUserLocationClient();
        if (!currencySelected.current) {
          setIsIndia(location.isIndia);
          setCurrencySymbol(location.isIndia ? '₹' : '$');
        }
      } catch (error) {
        console.error('[Support Page] Failed to detect location:', error);
      }
    }
    detectLocation();
  }, []);

  // Base amounts in INR and USD
  const oneTimeAmountsINR = DONATION_AMOUNTS_INR;
  const oneTimeAmountsUSD = { seedling: 5, sprout: 10, tree: 25 };
  const subscriptionAmountsINR: Record<BillingCycle, Record<PlanType, number>> = {
    weekly: { seedling: 29, sprout: 99, tree: 199 },
    monthly: { seedling: 79, sprout: 499, tree: 999 },
  };
  const subscriptionAmountsUSD: Record<BillingCycle, Record<PlanType, number>> = {
    weekly: { seedling: 3, sprout: 5, tree: 10 },
    monthly: { seedling: 5, sprout: 10, tree: 25 },
  };

  // Get base amounts based on location and payment mode
  const baseAmounts = paymentMode === 'one-time'
    ? (isIndia ? oneTimeAmountsINR : oneTimeAmountsUSD)
    : (isIndia ? subscriptionAmountsINR[billingCycle] : subscriptionAmountsUSD[billingCycle]);

  // Current amounts to display
  const currentAmounts = {
    seedling: baseAmounts.seedling,
    sprout: baseAmounts.sprout,
    tree: baseAmounts.tree,
  };

  function beginCheckout(plan: DonationPlan) {
    if (checkoutInProgress.current) return false;
    checkoutInProgress.current = true;
    setPendingPlan(plan);
    return true;
  }

  function finishCheckout() {
    checkoutInProgress.current = false;
    setPendingPlan(null);
  }

  function canOpenRazorpay(selection: CheckoutSelection) {
    if (typeof window.Razorpay !== 'function') {
      trackPublicEvent('checkout_failed', { ...selection, errorCode: 'gateway_unavailable' });
      toast.warning('Payment gateway is loading. Please try again.');
      return false;
    }
    return true;
  }

  // Handle one-time payment
  const handleOneTimePayment = async (amount: number, planType: DonationPlan) => {
    if (!beginCheckout(planType)) return;
    let failureCode: CheckoutFailureCode = 'order_create_failed';
    let analyticsSelection: CheckoutSelection = { amount, planType };

    try {
      const orderResponse = await fetch('/api/razorpay/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planType,
          ...(planType === 'custom' ? { customAmount: amount } : {}),
        }),
      });

      if (!orderResponse.ok) {
        const errorData = await orderResponse.json();
        throw new Error(errorData.error || 'Failed to create order');
      }

      const orderData = await orderResponse.json();
      const serverSelection = parseServerCheckoutSelection(orderData);
      if (!serverSelection) throw new Error('Invalid checkout details');
      analyticsSelection = serverSelection;

      const options = {
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'The Open Draft',
        description: `One-time Support - ${currencySymbol}${serverSelection.amount}`,
        order_id: orderData.orderId,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
          contact: user?.phone || '',
        },
        theme: { color: '#A8A29E' },
        handler: async function (response: any) {
          try {
            const verifyResponse = await fetch('/api/razorpay/verify-payment', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            if (!verifyResponse.ok) throw new Error('Payment verification failed');

            const verifyData = await verifyResponse.json();
            if (verifyData.success !== true) throw new Error('Payment verification failed');
            const paymentId = encodeURIComponent(verifyData.paymentId);
            window.location.href = `/support/success?payment_id=${paymentId}`;
            return;
          } catch (error) {
            trackPublicEvent('checkout_failed', {
              ...serverSelection,
              errorCode: 'verification_failed',
            });
            const reference = response.razorpay_payment_id;
            if (typeof reference === 'string' && isSafeSupportReference('payment', reference)) {
              window.location.href = `/support/success?payment_id=${encodeURIComponent(reference)}`;
              return;
            }
            toast.error('Payment verification failed. Check your Razorpay receipt or contact support before retrying.');
            finishCheckout();
          }
        },
        modal: {
          ondismiss: function () {
            trackPublicEvent('checkout_dismissed', serverSelection);
            finishCheckout();
          },
        },
      };

      failureCode = 'checkout_open_failed';
      trackPublicEvent('checkout_started', serverSelection);
      const razorpay = new window.Razorpay(options);
      razorpay.on('payment.failed', () => {
        toast.error('Payment was not completed. You can retry in the checkout window.');
      });
      razorpay.open();
    } catch (error: any) {
      trackPublicEvent('checkout_failed', { ...analyticsSelection, errorCode: failureCode });
      toast.error(error.message || 'Failed to initiate payment.');
      finishCheckout();
    }
  };

  // Handle subscription payment
  const handleSubscription = async (amount: number, planType: PlanType) => {
    if (!beginCheckout(planType)) return;
    let failureCode: CheckoutFailureCode = 'subscription_create_failed';
    let analyticsSelection: CheckoutSelection = { amount, planType };

    try {
      const subscriptionResponse = await fetch('/api/razorpay/create-subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planType,
          billingCycle,
        }),
      });

      if (!subscriptionResponse.ok) {
        const errorData = await subscriptionResponse.json();
        throw new Error(errorData.error || 'Failed to create subscription');
      }

      const subscriptionData = await subscriptionResponse.json();
      const serverSelection = parseServerCheckoutSelection(subscriptionData);
      if (!serverSelection) throw new Error('Invalid checkout details');
      analyticsSelection = serverSelection;

      const options = {
        key: subscriptionData.keyId,
        subscription_id: subscriptionData.subscriptionId,
        name: 'The Open Draft',
        description: `${serverSelection.planType.charAt(0).toUpperCase() + serverSelection.planType.slice(1)} ${subscriptionData.billingCycle.charAt(0).toUpperCase() + subscriptionData.billingCycle.slice(1)} Subscription - ${currencySymbol}${serverSelection.amount}/${subscriptionData.billingCycle === 'weekly' ? 'week' : 'month'}`,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
          contact: user?.phone || '',
        },
        theme: { color: '#A8A29E' },
        handler: async function () {
          const subscriptionId = encodeURIComponent(subscriptionData.subscriptionId);
          window.location.href = `/support/success?mode=subscription&subscription_id=${subscriptionId}`;
        },
        modal: {
          ondismiss: function () {
            trackPublicEvent('checkout_dismissed', serverSelection);
            finishCheckout();
          },
        },
      };

      failureCode = 'checkout_open_failed';
      trackPublicEvent('checkout_started', serverSelection);
      const razorpay = new window.Razorpay(options);
      razorpay.on('payment.failed', () => {
        toast.error('Payment was not completed. You can retry in the checkout window.');
      });
      razorpay.open();
    } catch (error: any) {
      trackPublicEvent('checkout_failed', { ...analyticsSelection, errorCode: failureCode });
      toast.error(error.message || 'Failed to create subscription.');
      finishCheckout();
    }
  };

  const handleKofiPayment = () => {
    window.location.assign(`https://ko-fi.com/${encodeURIComponent(kofiUsername)}`);
  };

  const handleSupport = (amount: number, planType: PlanType) => {
    trackPublicEvent('amount_selected', { planType, amount });

    // For international users (USD), use Ko-fi
    if (!isIndia) {
      handleKofiPayment();
      return;
    }

    if (!canOpenRazorpay({ planType, amount })) return;

    if (paymentMode === 'one-time') {
      handleOneTimePayment(amount, planType);
    } else {
      handleSubscription(amount, planType);
    }
  };

  const handleCustomSupport = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    let amount: number;
    try {
      amount = getDonationAmount('custom', Number(customAmount));
    } catch {
      setCustomAmountError('Enter a whole rupee amount from ₹50 to ₹1,00,000.');
      return;
    }

    setCustomAmountError('');
    const selection = { planType: 'custom', amount } as const;
    trackPublicEvent('amount_selected', selection);
    if (canOpenRazorpay(selection)) void handleOneTimePayment(amount, 'custom');
  };

  return (
    <>
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        onError={() => toast.error('Payment gateway failed to load. Please refresh.')}
      />
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-16 pt-32">
        <AnimatedSection>
          <header className="text-center max-w-3xl mx-auto">
            <h1 className="font-heading text-4xl md:text-6xl font-extrabold text-[var(--color-text-primary)]">Support Stray Animal Feeding</h1>
            <p className="mt-4 text-lg text-[var(--color-text-secondary)]">
              Choose a one-time contribution or recurring support. A TOD account is not required. Approved feeding records remain public while contribution totals are paused for historical currency verification.
            </p>
            <label className="mt-4 inline-flex flex-wrap items-center justify-center gap-2 text-sm text-[var(--color-text-secondary)]">
              Payment currency
              <select
                value={isIndia ? 'INR' : 'USD'}
                disabled={isProcessing}
                onChange={(event) => {
                  currencySelected.current = true;
                  const india = event.target.value === 'INR';
                  setIsIndia(india);
                  setCurrencySymbol(india ? '₹' : '$');
                  setPaymentMode('one-time');
                  setCustomAmountError('');
                }}
                className="min-h-11 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3"
              >
                <option value="INR">INR (₹) · Razorpay</option>
                <option value="USD">USD ($) · Ko-fi</option>
              </select>
            </label>
          </header>
        </AnimatedSection>

        {/* Payment Mode Toggle: One-time vs Subscribe (only for Indian users) */}
        {isIndia ? (
          <AnimatedSection>
            <div className="mt-10 max-w-md mx-auto relative p-1 rounded-full border border-[var(--color-border)] bg-[var(--color-card-bg)]">
              <div
                className="absolute top-1 bottom-1 w-[calc(50%-4px)] bg-[var(--color-text-primary)] rounded-full transition-all duration-500 ease-out"
                style={{ left: paymentMode === 'one-time' ? '4px' : 'calc(50%)' }}
              />
              <div className="relative flex">
                <button
                  onClick={() => setPaymentMode('one-time')}
                  disabled={isProcessing}
                  aria-pressed={paymentMode === 'one-time'}
                  className={`w-1/2 py-3 text-sm font-medium rounded-full transition-colors duration-500 z-10 cursor-pointer disabled:cursor-not-allowed ${paymentMode === 'one-time' ? 'text-[var(--color-bg)]' : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'}`}
                >
                  One-time Donation
                </button>
                <button
                  onClick={() => setPaymentMode('subscribe')}
                  disabled={isProcessing}
                  aria-pressed={paymentMode === 'subscribe'}
                  className={`w-1/2 py-3 text-sm font-medium rounded-full transition-colors duration-500 z-10 cursor-pointer disabled:cursor-not-allowed ${paymentMode === 'subscribe' ? 'text-[var(--color-bg)]' : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'}`}
                >
                  Subscribe (Auto-pay)
                </button>
              </div>
            </div>
          </AnimatedSection>
        ) : (
          <AnimatedSection>
            <div className="mt-10 max-w-md mx-auto text-center">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--color-card-bg)] border border-[var(--color-border)]">
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M23.881 8.948c-.773-4.085-4.859-4.593-4.859-4.593H.723c-.604 0-.679.798-.679.798s-.082 7.324-.022 11.822c.164 2.424 2.586 2.672 2.586 2.672s8.267-.023 11.966-.049c2.438-.426 2.683-2.566 2.658-3.734 4.352.24 7.422-2.831 6.649-6.916zm-11.062 3.511c-1.246 1.453-4.011 3.976-4.011 3.976s-.121.119-.31.023c-.076-.057-.108-.09-.108-.09-.443-.441-3.368-3.049-4.034-3.954-.709-.965-1.041-2.7-.091-3.71.951-1.01 3.005-1.086 4.363.407 0 0 1.565-1.782 3.468-.963 1.904.82 1.832 3.011.723 4.311z"/>
                </svg>
                <span className="text-sm font-medium text-[var(--color-text-primary)]">Powered by Ko-fi</span>
              </div>
              <p className="mt-3 text-xs text-[var(--color-text-secondary)]">
                The amounts below are suggestions. Choose your amount on Ko-fi.
              </p>
            </div>
          </AnimatedSection>
        )}

        {/* Billing Cycle Toggle (only for subscriptions) */}
        {paymentMode === 'subscribe' && (
          <AnimatedSection>
            <div className="mt-6 max-w-xs mx-auto relative p-1 rounded-full border border-[var(--color-border)] bg-[var(--color-card-bg)]">
              <div
                className="absolute top-1 bottom-1 w-[calc(50%-4px)] bg-[var(--color-accent)] rounded-full transition-all duration-500 ease-out"
                style={{ left: billingCycle === 'weekly' ? '4px' : 'calc(50%)' }}
              />
              <div className="relative flex">
                <button
                  onClick={() => setBillingCycle('weekly')}
                  disabled={isProcessing}
                  aria-pressed={billingCycle === 'weekly'}
                  className={`min-h-11 w-1/2 py-2 text-xs font-medium rounded-full transition-colors duration-500 z-10 cursor-pointer disabled:cursor-not-allowed ${billingCycle === 'weekly' ? 'text-[var(--color-bg)]' : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'}`}
                >
                  Weekly
                </button>
                <button
                  onClick={() => setBillingCycle('monthly')}
                  disabled={isProcessing}
                  aria-pressed={billingCycle === 'monthly'}
                  className={`min-h-11 w-1/2 py-2 text-xs font-medium rounded-full transition-colors duration-500 z-10 cursor-pointer disabled:cursor-not-allowed ${billingCycle === 'monthly' ? 'text-[var(--color-bg)]' : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'}`}
                >
                  Monthly
                </button>
              </div>
            </div>
            <p className="text-center text-xs text-[var(--color-text-secondary)] mt-3">
              GPay / UPI Autopay supported
            </p>
          </AnimatedSection>
        )}

        <AnimatedSection>
          <div className="mt-12 max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8">
            <SupportCard
              amount={currentAmounts.seedling}
              planType="seedling"
              description="A small contribution toward ongoing stray animal feeding."
              onSupport={handleSupport}
              pendingPlan={pendingPlan}
              paymentMode={isIndia ? paymentMode : 'one-time'}
              currencySymbol={currencySymbol}
              isInternational={!isIndia}
            />
            <SupportCard
              amount={currentAmounts.sprout}
              planType="sprout"
              description="A larger contribution toward ongoing stray animal feeding."
              popular
              onSupport={handleSupport}
              pendingPlan={pendingPlan}
              paymentMode={isIndia ? paymentMode : 'one-time'}
              currencySymbol={currencySymbol}
              isInternational={!isIndia}
            />
            <SupportCard
              amount={currentAmounts.tree}
              planType="tree"
              description="Support toward keeping feeding rounds consistent."
              onSupport={handleSupport}
              pendingPlan={pendingPlan}
              paymentMode={isIndia ? paymentMode : 'one-time'}
              currencySymbol={currencySymbol}
              isInternational={!isIndia}
            />
          </div>
        </AnimatedSection>

        {isIndia && paymentMode === 'one-time' && (
          <AnimatedSection>
            <form noValidate onSubmit={handleCustomSupport} className="mx-auto mt-10 max-w-md rounded-lg border border-[var(--color-border)] bg-[var(--color-card-bg)] p-6 sm:p-8">
              <label
                htmlFor="custom-amount"
                className="block text-sm font-medium text-[var(--color-text-primary)]"
              >
                Choose a custom amount
              </label>
              <p id="custom-amount-help" className="mt-2 text-sm text-[var(--color-text-secondary)]">
                Enter a whole rupee amount from ₹50 to ₹1,00,000.
              </p>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                <div className="min-w-0 flex-1">
                  <input
                    id="custom-amount"
                    type="number"
                    inputMode="numeric"
                    min={50}
                    max={100000}
                    step={1}
                    value={customAmount}
                    onChange={(event) => {
                      setCustomAmount(event.target.value);
                      if (customAmountError) setCustomAmountError('');
                    }}
                    aria-invalid={customAmountError ? true : undefined}
                    aria-describedby="custom-amount-help custom-amount-error"
                    className="min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-3 text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)]"
                    placeholder="250"
                  />
                  <p
                    id="custom-amount-error"
                    role={customAmountError ? 'alert' : undefined}
                    className="mt-2 min-h-5 text-sm text-[var(--destructive)]"
                  >
                    {customAmountError}
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={isProcessing}
                  aria-busy={pendingPlan === 'custom'}
                  className="min-h-11 whitespace-nowrap rounded-lg bg-[var(--color-text-primary)] px-6 py-3 font-medium text-[var(--color-bg)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {pendingPlan === 'custom' ? <Spinner label="Opening checkout" /> : 'Donate amount'}
                </button>
              </div>
            </form>
          </AnimatedSection>
        )}

        <AnimatedSection>
          <div className="mt-16 text-center max-w-2xl mx-auto">
            <h3 className="font-heading text-xl font-bold text-[var(--color-text-primary)]">What is published today</h3>
            <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
              TOD publishes approved feeding records. Public contribution totals are paused while historical payment currencies are verified. Verified expense reconciliation is being prepared and will not be presented as complete before the records are ready.
            </p>
            <a
              href="/impact#transparency"
              className="mt-3 inline-flex text-sm font-medium text-[var(--color-text-primary)] underline underline-offset-4"
            >
              View transparency status
            </a>
            {paymentMode === 'subscribe' && (
              <div className="mt-4 text-xs text-[var(--color-text-secondary)]">
                <p>You can cancel recurring support without a TOD account.</p>
                <p className="mt-1">
                  Email{' '}
                  <a href="mailto:account@theopendraft.com" className="font-medium text-[var(--color-text-primary)] hover:underline">
                    account@theopendraft.com
                  </a>{' '}
                  from the email used at Razorpay checkout and include the subscription ID shown after checkout.
                </p>
              </div>
            )}
          </div>
        </AnimatedSection>

      </div>
      <Footer />
    </>
  );
};

export default SupportPage;
