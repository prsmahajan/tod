import React from 'react';
import { Spinner } from '@/components/ui/spinner';

export default function LoadingSpinner({ label }: { label: string }) {
  return (
    <div className="grid min-h-64 place-items-center text-[var(--color-text-primary)]">
      <Spinner label={label} className="size-8" />
    </div>
  );
}

export function PageLoadingSkeleton({ label = 'Loading page' }: { label?: string }) {
  return (
    <div className="grid min-h-[70vh] place-items-center bg-[var(--color-bg)] text-[var(--color-text-primary)]">
      <Spinner label={label} className="size-9" />
    </div>
  );
}
