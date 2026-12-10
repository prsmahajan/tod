'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { createAuthClient } from 'better-auth/react';
import { loginUrl, safeAuthRedirect } from '@/lib/auth-redirect';
import { fetchWithTimeout } from '@/lib/load-request';

const authClient = createAuthClient({ basePath: '/api/session' });

interface User {
  $id: string;
  email: string;
  name: string;
  emailVerification: boolean;
  phone: string;
  phoneVerification: boolean;
  prefs: { avatar?: string | null };
}

export async function getCurrentUser(): Promise<User | null> {
  const response = await fetchWithTimeout('/api/session/profile', { cache: 'no-store' });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('Could not check your session.');
  return response.json();
}

function checkResult(result: { error?: { message?: string } | null }) {
  if (result.error) throw new Error(result.error.message || 'Authentication failed');
}

function useSessionActions() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState(false);
  const refreshUser = useCallback(async () => {
    setLoading(true);
    setSessionError(false);
    try {
      setUser(await getCurrentUser());
    } catch (error) {
      setSessionError(true);
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser().catch(() => setUser(null));
  }, [refreshUser]);

  return {
    user,
    loading,
    sessionError,
    refreshUser,
    async login(email: string, password: string) {
      checkResult(await authClient.signIn.email({ email, password }));
      await refreshUser();
    },
    async signup(email: string, password: string, name: string) {
      checkResult(await authClient.signUp.email({ email, password, name }));
      await refreshUser();
    },
    async logout() {
      checkResult(await authClient.signOut());
      setUser(null);
    },
    async loginWithGoogle(redirectTo?: string) {
      localStorage.removeItem('authRedirect');
      const target = safeAuthRedirect(redirectTo);
      checkResult(await authClient.signIn.social({
        provider: 'google',
        callbackURL: target ? `/auth/callback?${new URLSearchParams({ redirect: target })}` : '/auth/callback',
        errorCallbackURL: target ? loginUrl(target, 'oauth_failed') : '/login?error=oauth_failed',
      }));
    },
    async sendPasswordRecovery(email: string) {
      checkResult(await authClient.requestPasswordReset({ email, redirectTo: '/reset/confirm' }));
    },
    async confirmPasswordRecovery(_userId: string, token: string, password: string) {
      checkResult(await authClient.resetPassword({ token, newPassword: password }));
    },
    async sendVerificationEmail(callbackURL = '/app') {
      const currentUser = user ?? await getCurrentUser();
      if (!currentUser) throw new Error('Sign in before requesting verification');
      checkResult(await authClient.sendVerificationEmail({ email: currentUser.email, callbackURL }));
    },
  };
}

const AuthContext = createContext<ReturnType<typeof useSessionActions> | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  return <AuthContext.Provider value={useSessionActions()}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
