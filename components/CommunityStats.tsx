"use client";

import React, { useEffect, useState } from "react";
import { Spinner } from "@/components/ui/spinner";
import ReportingPeriodPicker, { reportingMonths } from "@/components/impact/ReportingPeriodPicker";
import { reportingMonth } from "@/lib/donations/public-month";

type Totals = { month: string; gross: number; paymentCount: number; firstMonth: string };

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
});

export default function CommunityStats({ className = "", variant = "full" }: {
  className?: string;
  variant?: "full" | "compact";
}) {
  const [currentMonth] = useState(() => reportingMonth());
  const [month, setMonth] = useState(currentMonth);
  const [firstYear, setFirstYear] = useState(Number(currentMonth.slice(0, 4)));
  const [result, setResult] = useState<Totals | null>(null);
  const [failedMonth, setFailedMonth] = useState("");
  const [attempt, setAttempt] = useState(0);
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5));
  const selected = result?.month === month ? result : null;
  const failed = failedMonth === month;
  const loading = !selected && !failed;

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]);
        const response = await fetch(`/api/public/stats?month=${month}`, { signal });
        if (!response.ok) throw new Error("Unable to load totals");
        const totals: Totals = await response.json();
        if (controller.signal.aborted) return;
        setResult(totals);
        setFirstYear(previous => Math.min(previous, Number(totals.firstMonth.slice(0, 4))));
      } catch {
        if (!controller.signal.aborted) setFailedMonth(month);
      }
    }

    void load();
    return () => controller.abort();
  }, [month, attempt]);

  return (
    <div className={`rounded-2xl border border-[var(--color-border)] bg-[var(--color-card-bg)] p-6 sm:p-8 ${className}`}>
      {variant === "full" && (
        <ReportingPeriodPicker
          month={month}
          firstYear={firstYear}
          currentMonth={currentMonth}
          onChange={period => {
            setFailedMonth("");
            setMonth(period);
          }}
        />
      )}

      <div className="grid min-h-28 content-center" aria-busy={loading} aria-live="polite">
        {loading && <span className="grid place-items-center"><Spinner label="Loading monthly contributions" className="size-6" /></span>}
        {failed && (
          <div>
            <p className="text-sm text-[var(--color-text-secondary)]">Monthly contributions could not be loaded.</p>
            <button type="button" className="mt-2 min-h-11 text-sm underline" onClick={() => {
              setFailedMonth("");
              setAttempt(previous => previous + 1);
            }}>Try again</button>
          </div>
        )}
        {selected && (
          <>
            <p className="text-sm font-medium text-[var(--color-text-secondary)]">{reportingMonths[monthNumber - 1].name} {year} · India time</p>
            <p className="mt-2 font-heading text-4xl font-bold tracking-tight sm:text-5xl">{inr.format(selected.gross)}</p>
            <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
              {selected.paymentCount === 0 ? "No verified INR payments in this month."
                : `Across ${selected.paymentCount.toLocaleString("en-IN")} verified ${selected.paymentCount === 1 ? "payment" : "payments"}`}
            </p>
          </>
        )}
      </div>
      <p className="mt-5 border-t border-[var(--color-border)] pt-4 text-sm text-[var(--color-text-secondary)]">
        Includes verified INR donations recorded through Razorpay, before refunds and fees. Historical payments without confirmed currency are excluded.
      </p>
    </div>
  );
}
