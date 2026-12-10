"use client";

import React, { useEffect, useRef, useState } from "react";
import FeedingRecordCard, { type FeaturedPhoto } from "./FeedingRecordCard";

export default function FeedingMarquee({ records }: { records: FeaturedPhoto[] }) {
  const viewport = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLUListElement>(null);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [cardWidth, setCardWidth] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(0);

  useEffect(() => {
    const element = viewport.current;
    const list = strip.current;
    if (!element || !list) return;
    const resize = new ResizeObserver(() => {
      setCardWidth((list.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0);
      setViewportWidth(element.clientWidth);
    });
    resize.observe(element);
    if (list.firstElementChild) resize.observe(list.firstElementChild);

    const visibility = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    visibility.observe(element);
    return () => {
      resize.disconnect();
      visibility.disconnect();
    };
  }, []);

  const canPlay = records.length > 1 && cardWidth > 0;
  const active = canPlay && !paused;
  const unitWidth = (cardWidth + 16) * records.length;
  const copies = active ? Math.max(1, Math.ceil(viewportWidth / unitWidth)) : 1;
  const renderCards = () => records.map(record => (
    <li key={record.id} className="feeding-marquee-card">
      <FeedingRecordCard record={record} />
    </li>
  ));

  return (
    <div className="feeding-marquee">
      {canPlay && (
        <div className="mb-3 flex justify-end motion-reduce:hidden">
          <button
            type="button"
            onClick={() => {
              if (paused && viewport.current) viewport.current.scrollLeft = 0;
              setPaused(previous => !previous);
            }}
            className="min-h-11 rounded-full border border-[var(--color-border)] bg-[var(--color-card-bg)] px-4 text-sm font-medium"
          >
            {paused ? "Play gallery" : "Pause gallery"}
          </button>
        </div>
      )}
      <div ref={viewport} className="feeding-marquee-viewport" data-playing={active}
        tabIndex={canPlay ? 0 : undefined} role="region" aria-label="Verified feeding photographs"
        onTouchStart={() => setPaused(true)}>
        <div className="feeding-marquee-track" data-visible={visible}
          style={{ animationDuration: `${Math.max(12, unitWidth * copies / 36)}s` }}>
          <ul ref={strip} className="feeding-marquee-strip">
            {renderCards()}
          </ul>
          {active && Array.from({ length: copies * 2 - 1 }, (_, index) => (
            <ul key={index} aria-hidden="true" className="feeding-marquee-strip feeding-marquee-copy">
              {renderCards()}
            </ul>
          ))}
        </div>
      </div>
    </div>
  );
}
