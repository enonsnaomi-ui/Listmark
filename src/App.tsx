/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignInLanding } from './components/SignInLanding';
import { Workspace } from './components/Workspace';
import { AuthProvider, useAuth } from './contexts/AuthContext';

function parseInviteFromHash(): { listId: string; code: string } | null {
  const hash = window.location.hash;
  const match = hash.match(/join=([a-zA-Z0-9_-]+)&code=([a-zA-Z0-9]+)/);
  if (!match) return null;
  return { listId: match[1], code: match[2].toUpperCase() };
}

function AppShell() {
  const { user, authReady } = useAuth();
  const [pendingInvite, setPendingInvite] = useState<{ listId: string; code: string } | null>(() =>
    parseInviteFromHash()
  );

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseInviteFromHash();
      if (parsed) {
        setPendingInvite(parsed);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleConsumeInvite = useCallback(() => {
    setPendingInvite(null);
    if (window.location.hash.includes('join=')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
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
