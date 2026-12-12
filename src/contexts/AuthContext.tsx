import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { toAppError } from '../lib/errors';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { sanitizeDisplayName, sanitizePhotoUrl } from '../lib/validation';
import { syncPrivateProfile } from '../services/todoService';
import type { AppUser } from '../types/todo';

interface AuthContextValue {
  user: AppUser | null;
  authReady: boolean;
  configured: boolean;
  signingIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapSupabaseUser(sbUser: User | null): AppUser | null {
  if (!sbUser) return null;
  const meta = (sbUser.user_metadata ?? {}) as Record<string, unknown>;
  const rawName =
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof meta.name === 'string' && meta.name) ||
    '';
  const rawAvatar =
    (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
    (typeof meta.picture === 'string' && meta.picture) ||
    '';
  const email = sbUser.email || '';

  return {
    id: sbUser.id,
    email,
    displayName: sanitizeDisplayName(rawName, email),
    avatarUrl: sanitizePhotoUrl(rawAvatar),
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    let active = true;

    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setAuthError(toAppError(error, 'Unable to verify your sign-in session.').message);
        }
        const mapped = data.session?.access_token ? mapSupabaseUser(data.session.user) : null;
        setUser(mapped);
        setAuthReady(true);
        if (mapped) {
          void syncPrivateProfile(mapped).catch((err) => {
            console.error('Failed to sync profile:', err);
          });
        }
      })
      .catch((err) => {
        if (!active) return;
        setAuthError(toAppError(err, 'Unable to verify your sign-in session.').message);
        setAuthReady(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const mapped = session?.access_token ? mapSupabaseUser(session.user) : null;
      setUser(mapped);
      setAuthReady(true);
      if (mapped) {
        void syncPrivateProfile(mapped).catch((err) => {
          console.error('Failed to sync profile:', err);
        });
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) {
      setAuthError('Sign-in service is not configured yet.');
      return;
    }

    setSigningIn(true);
    setAuthError(null);
    try {
      const redirectTo = `${window.location.origin}${window.location.pathname}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: {
            prompt: 'select_account',
          },
        },
      });
      if (error) {
        setAuthError(toAppError(error, 'Unable to sign in with Google right now.').message);
        setSigningIn(false);
      }
    } catch (error) {
      setAuthError(toAppError(error, 'Unable to sign in with Google right now.').message);
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    if (!supabase) return;
    setAuthError(null);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch (error) {
      setAuthError(toAppError(error, 'Unable to sign out right now.').message);
    }
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        configured: isSupabaseConfigured,
        signingIn,
        authError,
        signInWithGoogle,
        signOutUser,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
