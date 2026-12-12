/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignInLanding } from './components/SignInLanding';
import { Workspace } from './components/Workspace';
import { AuthProvider, useAuth } from './contexts/AuthContext';

const PENDING_INVITE_STORAGE_KEY = 'listmark_pending_invite';

function parseInviteFromLocation(): { listId: string; code: string } | null {
  const combined = `${window.location.search}${window.location.hash}`;
  const match = combined.match(/join=([a-zA-Z0-9_-]+)&(?:invite|code)=([a-zA-Z0-9]+)/);
  if (match) {
    const parsed = { listId: match[1], code: match[2].toUpperCase() };
    try {
      window.sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, JSON.stringify(parsed));
    } catch {
      // Ignore storage errors
    }
    return parsed;
  }

  try {
    const stored = window.sessionStorage.getItem(PENDING_INVITE_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as { listId?: unknown; code?: unknown };
      if (typeof parsed.listId === 'string' && typeof parsed.code === 'string') {
        return { listId: parsed.listId, code: parsed.code };
      }
    }
  } catch {
    // Ignore storage errors
  }

  return null;
}

function AppShell() {
  const { user, authReady } = useAuth();
  const [pendingInvite, setPendingInvite] = useState<{ listId: string; code: string } | null>(() =>
    parseInviteFromLocation()
  );

  useEffect(() => {
    const onUrlChange = () => {
      const parsed = parseInviteFromLocation();
      if (parsed) {
        setPendingInvite(parsed);
      }
    };
    window.addEventListener('hashchange', onUrlChange);
    window.addEventListener('popstate', onUrlChange);
    return () => {
      window.removeEventListener('hashchange', onUrlChange);
      window.removeEventListener('popstate', onUrlChange);
    };
  }, []);

  const handleConsumeInvite = useCallback(() => {
    setPendingInvite(null);
    try {
      window.sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    if (window.location.search.includes('join=') || window.location.hash.includes('join=')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="text-base font-semibold text-slate-900 font-display">Listmark</p>
          <p className="text-xs text-slate-500">Verifying workspace session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <SignInLanding pendingInvite={pendingInvite} />;
  }

  return <Workspace pendingInvite={pendingInvite} onConsumeInvite={handleConsumeInvite} />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
