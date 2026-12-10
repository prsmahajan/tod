"use client";

import React, { useEffect, useRef, useState } from "react";
import CommunityStats from "@/components/CommunityStats";
import { Spinner } from "@/components/ui/spinner";
import Footer from "@/components/Footer";
import {
  normalizeFeaturedRecords,
  type FeaturedPhoto,
} from "@/components/impact/FeedingRecordCard";
import FeedingRecordsDisplay, {
  type RecordsStatus,
} from "@/components/impact/FeedingRecordsDisplay";
import TransparencyStatus from "@/components/impact/TransparencyStatus";
import { shouldRestoreTransparencyAnchor } from "@/lib/impact/transparency-anchor";

export default function ImpactPage() {
  const [records, setRecords] = useState<FeaturedPhoto[]>([]);
  const [status, setStatus] = useState<RecordsStatus>("loading");

  const [nextCursor, setNextCursor] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const galleryRequest = useRef<AbortController | null>(null);

  async function loadRecords(cursor = "") {
    galleryRequest.current?.abort();
    const controller = new AbortController();
    galleryRequest.current = controller;
    setLoadError(false);
    if (cursor) setLoadingMore(true);
    else setStatus("loading");

    try {
      const query = cursor ? `?after=${encodeURIComponent(cursor)}` : "";
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]);
      const response = await fetch(`/api/photos/featured${query}`, { signal });
      if (!response.ok) throw new Error("Feeding records request failed");
      const payload = await response.json();
      if (controller.signal.aborted) return;

      const photos = normalizeFeaturedRecords(payload);
      setRecords(previous => {
        if (!cursor) return photos;
        const urls = new Set(previous.map(record => record.imageUrl));
        return [...previous, ...photos.filter(photo => !urls.has(photo.imageUrl))];
      });
      setNextCursor(typeof payload.nextCursor === "string" ? payload.nextCursor : "");
      setStatus("ready");
    } catch {
      if (controller.signal.aborted) return;
      if (cursor) setLoadError(true);
      else setStatus("error");
    } finally {
      if (!controller.signal.aborted) setLoadingMore(false);
    }
  }

  useEffect(() => {
    void loadRecords();
    return () => galleryRequest.current?.abort();
  }, []);

  useEffect(() => {
    if (!shouldRestoreTransparencyAnchor(window.location.hash, status)) return;

    const frame = window.requestAnimationFrame(() => {
      document.getElementById("transparency")?.scrollIntoView({ block: "start" });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [status]);

  return (
    <>
      <div className="container mx-auto px-4 pb-16 pt-32 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-5xl">
          <header className="max-w-4xl">
            <h1 className="font-heading text-4xl font-extrabold leading-10 tracking-[-0.02em] text-[var(--color-text-primary)] md:text-6xl md:leading-[60px]">
              Feeding Records and Support
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[var(--color-text-secondary)] md:text-xl">
              See how much people gave and browse the feeding photos shared by the community.
            </p>
          </header>

          <section className="mt-20">
            <div className="max-w-2xl">
              <h2 className="font-heading text-3xl font-extrabold tracking-[-0.02em] text-[var(--color-text-primary)] md:text-4xl">
                Monthly donations
              </h2>
              <p className="mt-4 leading-relaxed text-[var(--color-text-secondary)]">
                Choose a month and year to see the total from verified INR payments. One-time donations and collected recurring payments are counted.
              </p>
            </div>
            <CommunityStats className="mt-10" />
          </section>

          <section className="mt-32">
            <div className="max-w-2xl">
              <h2 className="font-heading text-3xl font-extrabold tracking-[-0.02em] text-[var(--color-text-primary)] md:text-4xl">
                Verified feeding records
              </h2>
              <p className="mt-4 leading-relaxed text-[var(--color-text-secondary)]">
                These photos come from people who went out to feed stray animals. Each update is reviewed before it appears here.
              </p>
            </div>
            <div className="mt-10">
              <FeedingRecordsDisplay status={status} records={records} />
              {loadError && <p role="alert" className="mt-4 text-sm">More photos could not be loaded. Please try again.</p>}
              {(nextCursor || status === "error") && (
                <button type="button" disabled={loadingMore}
                  onClick={() => void loadRecords(nextCursor)}
                  className="mt-5 inline-flex min-h-11 min-w-40 items-center justify-center rounded-full border border-[var(--color-border)] px-5 text-sm font-medium disabled:opacity-60">
                  {loadingMore ? <Spinner label="Loading more feeding photos" /> : status === "error" ? "Try again" : "Show more photos"}
                </button>
              )}
            </div>
          </section>

          <div className="mt-32">
            <TransparencyStatus />
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
}
