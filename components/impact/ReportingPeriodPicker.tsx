"use client";

import React, { useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export const reportingMonths = Array.from({ length: 12 }, (_, i) => {
  const date = new Date(Date.UTC(2026, i, 1));
  return {
    name: date.toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" }),
    short: date.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }),
  };
});

export default function ReportingPeriodPicker({
  month,
  firstYear,
  currentMonth,
  onChange,
}: {
  month: string;
  firstYear: number;
  currentMonth: string;
  onChange: (period: string) => void;
}) {
  const selectedYear = Number(month.slice(0, 4));
  const selectedMonth = Number(month.slice(5));
  const currentYear = Number(currentMonth.slice(0, 4));
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(selectedYear);

  const yearButton = "grid size-10 place-items-center rounded-lg border border-[var(--color-border)] hover:bg-[var(--color-bg)] disabled:opacity-30";
  const selection = `${reportingMonths[selectedMonth - 1].name} ${selectedYear}`;

  return (
    <Popover open={open} onOpenChange={next => {
      if (next) setYear(selectedYear);
      setOpen(next);
    }}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`Choose donation month and year, ${selection}`}
          className="mb-6 inline-flex min-h-11 items-center gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-4 text-sm font-medium text-[var(--color-text-primary)]">
          <CalendarDays aria-hidden="true" className="size-4" />
          {selection}
          <ChevronDown aria-hidden="true" className="size-4 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={8} aria-label="Donation month and year"
        className="w-72 max-w-[calc(100vw-2rem)] rounded-xl border-[var(--color-border)] bg-[var(--color-card-bg)] text-[var(--color-text-primary)]">
        <div className="mb-3 flex items-center justify-between">
          <button type="button" aria-label="Previous year" disabled={year <= firstYear}
            onClick={() => setYear(previous => previous - 1)} className={yearButton}>
            <ChevronLeft aria-hidden="true" className="size-4" />
          </button>
          <span className="font-semibold tabular-nums" aria-live="polite">{year}</span>
          <button type="button" aria-label="Next year" disabled={year >= currentYear}
            onClick={() => setYear(previous => previous + 1)} className={yearButton}>
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {reportingMonths.map(({ name, short }, index) => {
            const period = `${year}-${String(index + 1).padStart(2, "0")}`;
            const selected = period === month;
            return (
              <button key={name} type="button" aria-label={`${name} ${year}`} aria-pressed={selected}
                disabled={period > currentMonth}
                onClick={() => {
                  onChange(period);
                  setOpen(false);
                }}
                className={`min-h-11 rounded-lg text-sm font-medium disabled:opacity-30 ${selected
                  ? "bg-[var(--color-text-primary)] text-[var(--color-bg)]"
                  : "hover:bg-[var(--color-bg)]"}`}>
                {short}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
