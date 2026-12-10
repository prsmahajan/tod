"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Spinner } from "@/components/ui/spinner";
import { loginUrl } from "@/lib/auth-redirect";
import { useAuth } from "@/lib/neon/auth";

const staffRoles = ["ADMIN", "EDITOR", "AUTHOR"];

type Access = { userId: string; state: "allowed" | "denied" | "error" };

export function AdminAuthWrapper({ children }: { children: ReactNode }) {
  const { user, loading, sessionError, logout, refreshUser } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [access, setAccess] = useState<Access | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [switching, setSwitching] = useState(false);
  const [switchError, setSwitchError] = useState(false);

  useEffect(() => {
    if (loading || sessionError) return;
    if (!user) {
      router.replace(loginUrl(pathname + window.location.search));
      return;
    }
    if (!user.emailVerification) return;

    const controller = new AbortController();

    async function checkRole(userId: string) {
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]);
        const response = await fetch("/api/auth/check-role", { cache: "no-store", signal });
        if (controller.signal.aborted) return;

        if (response.status === 403 || response.status === 404) {
          setAccess({ userId, state: "denied" });
        } else if (response.ok) {
          const { role } = await response.json();
          if (!controller.signal.aborted) setAccess({ userId, state: staffRoles.includes(role) ? "allowed" : "denied" });
        } else {
          setAccess({ userId, state: "error" });
        }
      } catch {
        if (!controller.signal.aborted) setAccess({ userId, state: "error" });
      }
    }

    void checkRole(user.$id);
    return () => controller.abort();
  }, [user, loading, sessionError, router, pathname, attempt]);

  async function switchAccount() {
    setSwitching(true);
    setSwitchError(false);
    try {
      await logout();
      router.replace(loginUrl(pathname + window.location.search));
    } catch {
      setSwitchError(true);
      setSwitching(false);
    }
  }

  const state = access && access.userId === user?.$id ? access.state : null;
  const unverified = user && !user.emailVerification;
  if (!loading && !sessionError && user && !unverified && state === "allowed") return children;

  const failed = sessionError || state === "error";
  if (failed || unverified || state === "denied") {
    return (
      <section className="mx-auto grid min-h-svh max-w-lg content-center gap-4 px-6 text-center">
        <h1 className="font-heading text-2xl font-bold">
          {failed ? "Could not check admin access" : unverified ? "Verify your email to continue" : "This account cannot access the admin dashboard"}
        </h1>
        {user && <p className="text-sm text-[var(--color-text-secondary)]">Signed in as {user.email}.</p>}
        {switchError && <p role="alert">Could not sign out. Please try again.</p>}
        <div className="flex flex-wrap justify-center gap-4">
          {failed && (
            <button type="button" className="min-h-11 rounded-full border px-5 text-sm" onClick={() => {
              setAccess(null);
              if (sessionError) void refreshUser().catch(() => undefined);
              else setAttempt(previous => previous + 1);
            }}>
              Try again
            </button>
          )}
          {user && (
            <button type="button" disabled={switching} onClick={switchAccount}
              className="min-h-11 rounded-full bg-[var(--color-text-primary)] px-5 text-sm text-[var(--color-bg)]">
              {switching ? <Spinner label="Switching account" /> : "Switch account"}
            </button>
          )}
          <Link href="/app" className="inline-flex min-h-11 items-center px-2 text-sm underline underline-offset-4">Go to my account</Link>
        </div>
      </section>
    );
  }

  return <div className="grid min-h-svh place-items-center"><Spinner label="Verifying admin access" className="size-9" /></div>;
}
