'use client';

import React, { useEffect, useState } from 'react';
import { Spinner } from '@/components/ui/spinner';

const fullPageLayout = 'fixed inset-0 z-40 grid place-items-center bg-[var(--color-bg)] text-[var(--color-text-primary)]';

export default function LoadingSpinner({ label }: { label: string }) {
  return (
    <div className="grid min-h-64 place-items-center text-[var(--color-text-primary)]">
      <Spinner label={label} className="size-8" />
    </div>
  );
}

export function PageLoadingSkeleton({ label = 'Loading page' }: { label?: string }) {
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setTimedOut(true), 12_000);
    return () => window.clearTimeout(timer);
  }, []);

  if (timedOut) {
    return <PageLoadError message="This page is taking longer than expected." onRetry={() => window.location.reload()} />;
  }

  return (
    <div className={fullPageLayout}>
      <Spinner label={label} className="size-9" />
    </div>
  );
}

export function PageLoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className={fullPageLayout}>
      <div role="alert" className="mx-6 text-center">
        <p>{message}</p>
        <button type="button" onClick={onRetry} className="mt-4 min-h-11 rounded-lg border border-[var(--color-border)] px-5">
          Try again
        </button>
      </div>
    </div>
  );
}
