"use client";

import { Spinner } from '@/components/ui/spinner';
import { PageLoadingSkeleton } from '@/components/LoadingSpinner';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/neon/auth';
import { safeAuthRedirect } from '@/lib/auth-redirect';
import AnimatedSection from '@/components/AnimatedSection';

export default function SignupPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading, signup, loginWithGoogle, sendVerificationEmail } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [openingGoogle, setOpeningGoogle] = useState(false);
  const [showVerificationPrompt, setShowVerificationPrompt] = useState(false);

  const redirectTo = safeAuthRedirect(searchParams.get('redirect')) ?? '/app';

  // Redirect if already logged in
  useEffect(() => {
    if (!loading && user && !isSubmitting && !showVerificationPrompt) {
      router.push(redirectTo);
    }
  }, [user, loading, router, redirectTo, isSubmitting, showVerificationPrompt]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Validation
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    setIsSubmitting(true);

    try {
      await signup(email, password, name);

      // Auto-add user to subscriber list
      try {
        await fetch('/api/subscribers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, name }),
        });
      } catch (subError) {
        console.error('Failed to add to subscriber list:', subError);
        // Don't block signup if subscriber addition fails
      }

      // Send verification email
      try {
        await sendVerificationEmail();
        setShowVerificationPrompt(true);
      } catch (verifyError) {
        console.error('Failed to send verification email:', verifyError);
        // Still redirect even if verification email fails
        router.push(redirectTo);
      }
    } catch (err: any) {
      setError(err.message || 'Signup failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setOpeningGoogle(true);
    setError('');
    try {
      await loginWithGoogle(redirectTo);
    } catch (err: any) {
      setError(err.message || 'Google sign-in failed');
      setOpeningGoogle(false);
    }
  };

  if (loading || (user && !isSubmitting && !showVerificationPrompt)) {
    return <PageLoadingSkeleton label="Checking your session" />;
  }

  // Show verification prompt after successful signup
  if (showVerificationPrompt) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-bg)] px-4 pt-20 pb-10">
        <AnimatedSection>
          <div className="w-full max-w-md text-center">
            <div className="bg-[var(--color-card-bg)] border border-[var(--color-border)] rounded-lg p-8">
              <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-green-500/10 flex items-center justify-center">
                <svg className="w-8 h-8 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
              <h1 className="font-heading text-2xl font-bold text-[var(--color-text-primary)] mb-2">
                Check Your Email
              </h1>
              <p className="text-[var(--color-text-secondary)] mb-6">
                We've sent a verification link to <strong className="text-[var(--color-text-primary)]">{email}</strong>. 
                Click the link to verify your account.
              </p>
              <div className="space-y-3">
                <button
                  onClick={() => router.push(redirectTo)}
                  className="w-full px-6 py-3 bg-[var(--color-text-primary)] text-[var(--color-bg)] rounded-lg font-medium hover:opacity-90 transition-opacity"
                >
                  Continue to Dashboard
                </button>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Didn't receive the email? Check your spam folder or request a new one from your dashboard.
                </p>
              </div>
            </div>
          </div>
        </AnimatedSection>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--color-bg)] px-4 pt-20 pb-10">
      <AnimatedSection>
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <h1 className="font-heading text-3xl font-bold text-[var(--color-text-primary)]">
              Create Account
            </h1>
            <p className="mt-2 text-[var(--color-text-secondary)]">
              Join us in making a difference for stray animals
            </p>
          </div>

          <div className="bg-[var(--color-card-bg)] border border-[var(--color-border)] rounded-lg p-8">
            {error && (
              <div className="mb-6 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-sm text-red-500">
                {error}
              </div>
            )}

            {/* Google Sign Up */}
            <button
              onClick={handleGoogleLogin}
              disabled={openingGoogle || isSubmitting}
              aria-busy={openingGoogle}
              aria-label="Continue with Google"
              className="w-full flex items-center justify-center gap-3 px-4 py-3 border border-[var(--color-border)] rounded-lg text-[var(--color-text-primary)] hover:bg-[var(--color-bg)] transition-colors cursor-pointer"
            >
              {openingGoogle ? <Spinner label="Opening Google sign-in" /> : <><svg className="w-5 h-5" viewBox="0 0 24 24">
                <path
                  fill="currentColor"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="currentColor"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="currentColor"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="currentColor"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              Continue with Google</>}
            </button>

            <div className="my-6 flex items-center gap-4">
              <div className="flex-1 h-px bg-[var(--color-border)]" />
              <span className="text-xs text-[var(--color-text-secondary)]">or</span>
              <div className="flex-1 h-px bg-[var(--color-border)]" />
            </div>

            {/* Signup Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-2">
                  Full Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="John Doe"
                  required
                  className="w-full px-4 py-3 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-lg text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:border-[var(--color-text-secondary)]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-2">
                  Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  className="w-full px-4 py-3 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-lg text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:border-[var(--color-text-secondary)]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-2">
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={8}
                  className="w-full px-4 py-3 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-lg text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:border-[var(--color-text-secondary)]"
                />
                <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                  Must be at least 8 characters
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-2">
                  Confirm Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full px-4 py-3 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-lg text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:border-[var(--color-text-secondary)]"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting || openingGoogle}
                aria-busy={isSubmitting}
                className="w-full py-3 bg-[var(--color-text-primary)] text-[var(--color-bg)] rounded-lg font-medium hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isSubmitting ? <Spinner label="Creating account" /> : 'Create Account'}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-[var(--color-text-secondary)]">
              Already have an account?{' '}
              <Link
                href={`/login${redirectTo !== '/app' ? `?redirect=${redirectTo}` : ''}`}
                className="text-[var(--color-text-primary)] hover:underline"
              >
                Sign in
              </Link>
            </p>

            <p className="mt-4 text-center text-xs text-[var(--color-text-secondary)]">
              By creating an account, you agree to our{' '}
              <Link href="/terms" className="underline hover:text-[var(--color-text-primary)]">
                Terms
              </Link>{' '}
              and{' '}
              <Link href="/privacy" className="underline hover:text-[var(--color-text-primary)]">
                Privacy Policy
              </Link>
            </p>
          </div>
        </div>
      </AnimatedSection>
    </div>
  );
}
