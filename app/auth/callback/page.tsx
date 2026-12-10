"use client";

import { Spinner } from '@/components/ui/spinner';
import { PageLoadingSkeleton } from '@/components/LoadingSpinner';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getCurrentUser } from '@/lib/neon/auth';
import { loginUrl, safeAuthRedirect } from '@/lib/auth-redirect';
import { fetchWithTimeout } from '@/lib/load-request';

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let errorRedirect: ReturnType<typeof setTimeout> | undefined;
    const explicit = new URLSearchParams(window.location.search).get('redirect');
    const target = safeAuthRedirect(explicit ?? localStorage.getItem('authRedirect'));

    async function handleOAuthCallback() {
      try {
        const user = await getCurrentUser();
        if (cancelled) return;
        if (!user) throw new Error("No active session");
        localStorage.removeItem('authRedirect');

        // Keep a requested destination, including nested pages in the admin portal.
        if (target && target !== '/app') {
          router.replace(target);
          return;
        }

        const roleResponse = await fetchWithTimeout('/api/auth/check-role', { cache: 'no-store' }, 5000)
          .catch(() => null);
        const roleData = roleResponse?.ok ? await roleResponse.json().catch(() => null) : null;
        if (!cancelled) router.replace(['ADMIN', 'EDITOR', 'AUTHOR'].includes(roleData?.role) ? '/admin' : '/app');
      } catch {
        if (cancelled) return;
        setError('Authentication failed');
        errorRedirect = setTimeout(() => router.replace(loginUrl(target ?? '/app', 'oauth_failed')), 2000);
      }
    }

    void handleOAuthCallback();
    return () => {
      cancelled = true;
      clearTimeout(errorRedirect);
    };
  }, [router]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-bg)]">
        <div className="text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-red-500/10 flex items-center justify-center">
            <svg className="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          <p className="text-red-500 font-medium">{error}</p>
          <Spinner className="mt-4" label="Returning to sign-in" />
        </div>
      </div>
    );
  }

  return <PageLoadingSkeleton label="Completing sign-in" />;
}
