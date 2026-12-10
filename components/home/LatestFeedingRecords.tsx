"use client";

import LoadingSpinner from '@/components/LoadingSpinner';
import Link from "next/link";
import React, { useEffect, useRef, useState } from "react";
import { trackPublicEvent } from "@/lib/analytics/events";
import { shouldTrackEvidenceView } from "@/lib/analytics/evidence-funnel";
import FeedingMarquee from "@/components/impact/FeedingMarquee";
import { normalizeFeaturedRecords as normalizeRecords } from "@/components/impact/FeedingRecordCard";

export function normalizeFeaturedRecords(payload: unknown) {
  return normalizeRecords(payload).slice(0, 3);
}

function RecordsMessage({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card-bg)] p-6 md:p-8">
      <p className="text-[var(--color-text-secondary)]">{children}</p>
      <Link
        href="/impact"
        className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-[var(--color-text-primary)] underline decoration-[var(--color-border)] underline-offset-4 hover:decoration-[var(--color-text-primary)]"
      >
        Visit Feeding Updates
      </Link>
    </div>
  );
}

export default function LatestFeedingRecords() {
  const [records, setRecords] = useState<ReturnType<typeof normalizeFeaturedRecords>>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const sectionRef = useRef<HTMLElement>(null);
  const hasTrackedEvidenceView = useRef(false);

  const statusMessage = status === "loading"
    ? "Loading verified feeding records."
    : status === "error"
      ? "Feeding records could not be loaded right now."
      : records.length === 0
        ? "No verified feeding records published yet."
        : `${records.length} verified feeding ${records.length === 1 ? "record" : "records"} loaded.`;

  useEffect(() => {
    const controller = new AbortController();

    async function loadRecords() {
      try {
        const response = await fetch("/api/photos/featured", { signal: controller.signal });
        if (!response.ok) throw new Error("Featured records request failed");

        const payload: unknown = await response.json();
        setRecords(normalizeFeaturedRecords(payload));
        setStatus("ready");
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Error fetching featured feeding records:", error);
        setStatus("error");
      }
    }

    loadRecords();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    if (
      !section
      || typeof IntersectionObserver === "undefined"
      || !shouldTrackEvidenceView({
        status,
        recordCount: records.length,
        isIntersecting: true,
        hasTracked: hasTrackedEvidenceView.current,
      })
    ) {
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      if (!shouldTrackEvidenceView({
        status,
        recordCount: records.length,
        isIntersecting: entries.some((entry) => entry.isIntersecting),
        hasTracked: hasTrackedEvidenceView.current,
      })) {
        return;
      }

      hasTrackedEvidenceView.current = true;
      trackPublicEvent("evidence_viewed");
      observer.disconnect();
    }, { threshold: 0.2 });

    observer.observe(section);
    return () => observer.disconnect();
  }, [records.length, status]);

  return (
    <section ref={sectionRef} aria-busy={status === "loading"}>
      <div className="max-w-2xl">
        <h2 className="font-heading text-3xl md:text-4xl font-extrabold tracking-[-0.02em] text-[var(--color-text-primary)]">
          Latest Feeding Records
        </h2>
        <p className="mt-4 leading-relaxed text-[var(--color-text-secondary)]">
          Only approved uploads with a feeding date and genuine photograph appear here.
        </p>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {statusMessage}
      </p>

      {status === "loading" && <LoadingSpinner label="Loading feeding records" />}

      {status === "ready" && records.length === 0 && (
        <div className="mt-10">
          <RecordsMessage>No verified feeding records published yet.</RecordsMessage>
        </div>
      )}

      {status === "error" && (
        <div className="mt-10">
          <RecordsMessage>Feeding records could not be loaded right now.</RecordsMessage>
        </div>
      )}

      {status === "ready" && records.length > 0 && (
        <div className="mt-10">
          <FeedingMarquee records={records} />
          <Link href="/impact" className="mt-4 inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4">
            See all feeding updates
          </Link>
        </div>
      )}
    </section>
  );
}
