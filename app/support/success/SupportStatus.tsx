"use client";

import { Spinner } from "@/components/ui/spinner";
import React, { type ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { trackPublicEvent, type FunnelPlanType } from "@/lib/analytics/events";
import type {
  PublicSupportMode,
  PublicSupportStatus,
} from "@/lib/razorpay/public-status";

const MAX_STATUS_CHECKS = 8;
const STATUS_CHECK_DELAY_MS = 2_000;

interface SupportStatusProps {
  mode: PublicSupportMode;
  reference?: string;
  children?: ReactNode;
}

interface SupportStatusDisplayProps {
  mode: PublicSupportMode;
  status: PublicSupportStatus | { state: "checking" };
  children?: ReactNode;
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function serverConfirmedAnalyticsSelection(
  status: Record<string, unknown>,
): { planType: FunnelPlanType; amount: number } | null {
  const planType = status.planType;
  const amount = status.amountInr;
  if (
    status.state !== "confirmed"
    || (planType !== "seedling" && planType !== "sprout" && planType !== "tree" && planType !== "custom")
    || !Number.isSafeInteger(amount)
    || (amount as number) <= 0
  ) {
    return null;
  }

  return { planType, amount: amount as number };
}

export function SupportStatusDisplay({ mode, status, children }: SupportStatusDisplayProps) {
  if (status.state === "checking" || status.state === "pending") {
    const pending = status.state === "pending";
    return (
      <section className="mx-auto grid min-h-svh max-w-3xl grid-rows-[minmax(0,1fr)_auto_minmax(0,1fr)] justify-items-center px-6 text-center">
        <Spinner className="row-start-2 size-9" label={pending ? "Confirmation pending" : "Checking final confirmation"} />
        <div className="row-start-3 min-w-0 self-start pb-10 pt-6">
          <div aria-live="polite">
            <h1 className="font-heading text-2xl font-bold text-[var(--color-text-primary)] sm:text-3xl">
              {pending ? "Razorpay has not finished confirming this contribution." : "Your contribution is being checked."}
            </h1>
            <p className="mx-auto mt-3 max-w-md text-[var(--color-text-secondary)]">
              {pending ? "We are still checking the stored payment record." : "Razorpay confirmation can take a few moments."}
            </p>
          </div>
          {children}
        </div>
      </section>
    );
  }

  if (status.state === "confirmed") {
    return (
      <div role="status" aria-live="polite">
        <p className="text-sm font-medium text-[var(--color-text-secondary)]">
          {mode === "subscription" ? "Recurring support confirmed" : "Contribution confirmed"}
        </p>
        <h1 className="mt-4 font-heading text-4xl font-extrabold text-[var(--color-text-primary)]">
          Thank you for supporting the feeding work.
        </h1>
        <p className="mt-5 font-body text-3xl font-bold text-[var(--color-text-primary)]">
          {formatInr(status.amountInr)}
        </p>
        <p className="mx-auto mt-4 max-w-xl text-[var(--color-text-secondary)]">
          This amount and status come from the stored Razorpay webhook record. It does not claim a specific feeding outcome.
        </p>
        <div className="mx-auto mt-8 max-w-xl rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-5">
          <h2 className="font-heading text-xl font-bold text-[var(--color-text-primary)]">Want to keep your records together?</h2>
          <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
            Creating an account is optional. Your contribution did not require one.
          </p>
          <Link
            href="/signup"
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--color-border)] px-6 py-3 font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-text-primary)] hover:text-[var(--color-bg)]"
          >
            Create an optional account
          </Link>
        </div>
      </div>
    );
  }

  if (status.state === "failed") {
    return (
      <div role="status" aria-live="polite">
        <p className="text-sm font-medium text-[var(--color-text-secondary)]">Not confirmed</p>
        <h1 className="mt-4 font-heading text-4xl font-extrabold text-[var(--color-text-primary)]">
          {mode === "subscription" ? "Recurring support is not active." : "This payment was not completed."}
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-[var(--color-text-secondary)]">
          No confirmed contribution is being claimed for this reference. You can return to the donation page and try again.
        </p>
        <Link
          href="/support"
          className="mt-8 inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--color-text-primary)] px-6 py-3 font-medium text-[var(--color-bg)] hover:opacity-90"
        >
          Return to Donate
        </Link>
      </div>
    );
  }

  if (status.state === "completed") {
    return (
      <div role="status" aria-live="polite">
        <p className="text-sm font-medium text-[var(--color-text-secondary)]">Recurring support completed</p>
        <h1 className="mt-4 font-heading text-4xl font-extrabold text-[var(--color-text-primary)]">
          This recurring support has completed its scheduled cycles.
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-[var(--color-text-secondary)]">
          The stored subscription status is complete. No new contribution or specific feeding outcome is being claimed here.
        </p>
      </div>
    );
  }

  if (status.state === "inactive") {
    return (
      <div role="status" aria-live="polite">
        <p className="text-sm font-medium text-[var(--color-text-secondary)]">Recurring support inactive</p>
        <h1 className="mt-4 font-heading text-4xl font-extrabold text-[var(--color-text-primary)]">
          Recurring support is not active.
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-[var(--color-text-secondary)]">
          This subscription is paused. No new contribution is being claimed while it is inactive.
        </p>
      </div>
    );
  }

  return (
    <div role="status" aria-live="polite">
      <p className="text-sm font-medium text-[var(--color-text-secondary)]">Confirmation unavailable</p>
      <h1 className="mt-4 font-heading text-4xl font-extrabold text-[var(--color-text-primary)]">
        We could not confirm this contribution yet.
      </h1>
      <p className="mx-auto mt-4 max-w-xl text-[var(--color-text-secondary)]">
        If you completed checkout, email account@theopendraft.com from the address used with Razorpay and include the payment or subscription reference.
      </p>
    </div>
  );
}

export default function SupportStatus({ mode, reference, children }: SupportStatusProps) {
  const [status, setStatus] = useState<PublicSupportStatus | { state: "checking" }>(
    reference ? { state: "checking" } : { state: "unknown" },
  );
  const successTracked = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [canRefresh, setCanRefresh] = useState(false);

  useEffect(() => {
    const selection = serverConfirmedAnalyticsSelection(status as unknown as Record<string, unknown>);
    if (!selection || successTracked.current) return;
    successTracked.current = true;
    trackPublicEvent("checkout_succeeded", selection);
  }, [status]);

  useEffect(() => {
    if (!reference) return;

    setStatus({ state: "checking" });
    setCanRefresh(false);
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;

    async function checkStatus() {
      attempts += 1;
      try {
        const query = new URLSearchParams({ mode, reference: reference! });
        const response = await fetch(`/api/public/support-status?${query.toString()}`, {
          cache: "no-store",
        });
        if (!response.ok) throw new Error("status unavailable");
        const next = await response.json() as PublicSupportStatus;
        if (cancelled) return;
        setStatus(next.state === "unknown" ? { state: "checking" } : next);
        if (next.state === "unknown" || next.state === "pending") {
          if (attempts < MAX_STATUS_CHECKS) timer = setTimeout(checkStatus, STATUS_CHECK_DELAY_MS);
          else {
            setStatus({ state: "unknown" });
            setCanRefresh(true);
          }
        }
      } catch {
        if (cancelled) return;
        if (attempts < MAX_STATUS_CHECKS) {
          timer = setTimeout(checkStatus, STATUS_CHECK_DELAY_MS);
        } else {
          setStatus({ state: "unknown" });
          setCanRefresh(true);
        }
      }
    }

    void checkStatus();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [mode, reference, attempt]);

  if (status.state === "checking" || status.state === "pending") {
    return <SupportStatusDisplay mode={mode} status={status}>{children}</SupportStatusDisplay>;
  }

  return (
    <div className="container mx-auto flex min-h-svh max-w-3xl items-center px-4 py-32 sm:px-6">
      <section className="w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-card-bg)] p-8 text-center sm:p-12">
        <SupportStatusDisplay mode={mode} status={status} />
        {canRefresh && (
          <button
            type="button"
            onClick={() => setAttempt(current => current + 1)}
            className="mt-5 min-h-11 rounded-lg border border-[var(--color-border)] px-4 text-sm font-medium"
          >
            Check confirmation again
          </button>
        )}
        {children}
      </section>
    </div>
  );
}
