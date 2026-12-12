import { useState } from 'react';
import { AlertTriangle, Check, Lock, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface SignInLandingProps {
  pendingInvite: { listId: string; code: string } | null;
}

const PREVIEW_TASKS = [
  { id: '1', title: 'Finalize Q4 product roadmap brief', priority: 'High priority', due: 'Today', done: false },
  { id: '2', title: 'Review design tokens with engineering', priority: 'Medium priority', due: 'Tomorrow', done: true },
  { id: '3', title: 'Prepare sprint retrospective notes', priority: 'Low priority', due: 'Dec 15', done: false },
];

export function SignInLanding({ pendingInvite }: SignInLandingProps) {
  const { signInWithGoogle, signingIn, configured, authError, clearAuthError } = useAuth();
  const [previewScope, setPreviewScope] = useState<'personal' | 'shared'>('personal');
  const [previewCompleted, setPreviewCompleted] = useState<Record<string, boolean>>({
    '1': false,
    '2': true,
    '3': false,
  });

  const togglePreviewTask = (id: string) => {
    setPreviewCompleted((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display">
            Listmark
          </span>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#isolation" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Isolation
            </a>
            <a href="#collaboration" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Collaboration
            </a>
            <a href="#security" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Access Control
            </a>
          </nav>

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={signingIn || !configured}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {signingIn ? 'Redirecting...' : 'Sign in with Google'}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-12 lg:py-20">
        {!configured && (
          <div className="mb-8 p-4 bg-white border border-amber-300 rounded-xl flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-sm text-slate-700 space-y-1">
              <p className="font-semibold text-slate-900">
                Supabase environment variables required
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Add <span className="font-mono text-slate-900">VITE_SUPABASE_URL</span> and{' '}
                <span className="font-mono text-slate-900">VITE_SUPABASE_ANON_KEY</span> in your
                Vercel Project Settings (and local <span className="font-mono text-slate-900">.env</span>),
                then run <span className="font-mono text-slate-900">supabase/schema.sql</span> in your
                Supabase SQL Editor.
              </p>
            </div>
          </div>
        )}

        {pendingInvite && (
          <div className="mb-8 p-4 bg-white border border-blue-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Users className="w-5 h-5 text-blue-700 shrink-0" />
              <p className="text-sm text-slate-700">
                You have an invite to collaborate on list{' '}
                <span className="font-mono font-medium text-slate-900">{pendingInvite.listId}</span>.
                Sign in with Google to accept and join.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={signingIn || !configured}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign in &amp; Join
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch gap-12">
          <div className="lg:col-span-5 flex flex-col justify-center">
            <p className="text-xs font-medium text-blue-700 mb-3">
              Supabase Postgres, Row-Level Security &amp; Google Auth
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] [text-wrap:balance] mb-5">
              Personal tasks, strictly isolated. Shared lists, synced live.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed mb-8">
              Keep your daily focus private inside your own Google-authenticated vault, or spin up
              invite-only lists to coordinate deliverables with teammates in real time.
            </p>

            {authError && (
              <div className="mb-6 p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-start justify-between gap-3">
                <p className="text-xs text-red-700 leading-relaxed">{authError}</p>
                <button
                  type="button"
                  onClick={clearAuthError}
                  className="text-xs font-medium text-red-700 hover:text-red-900 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 mb-10">
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={signingIn || !configured}
                className="inline-flex items-center gap-3 px-6 py-3 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0 7.31 0 3.26 2.69 1.29 6.61l3.66 2.84C5.82 6.86 8.66 5 12 5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.17-2 3.71-4.94 3.71-8.7z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M4.95 14.55A7.01 7.01 0 0 1 4.58 12c0-.89.15-1.74.37-2.55L1.29 6.61A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l3.66-2.84z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.71-2.88c-1.08.72-2.45 1.16-4.22 1.16-3.34 0-6.18-1.86-7.05-4.45l-3.66 2.84C3.26 21.31 7.31 24 12 24z"
                  />
                </svg>
                {signingIn ? 'Connecting Google Account...' : 'Continue with Google'}
              </button>
            </div>

            <div className="pt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div id="isolation">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 mb-1">
                  <Lock className="w-3.5 h-3.5 text-slate-700" />
                  Per-User Task Vault
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Personal tasks are isolated to your Supabase Auth user ID via Postgres RLS.
                </p>
              </div>
              <div id="collaboration">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 mb-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-slate-700" />
                  Code-Gated Shared Lists
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Share a list with an invite code and revoke collaborator access anytime.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-center">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">Interactive Workspace Preview</p>
                  <h2 className="text-base font-semibold text-slate-900">
                    {previewScope === 'personal' ? 'My Personal Tasks' : 'Product Launch Checklist'}
                  </h2>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setPreviewScope('personal')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      previewScope === 'personal'
                        ? 'bg-white text-slate-900'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Personal
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewScope('shared')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      previewScope === 'shared'
                        ? 'bg-white text-slate-900'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Shared List
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-200">
                {PREVIEW_TASKS.map((task) => {
                  const isDone = previewCompleted[task.id];
                  return (
                    <div
                      key={task.id}
                      className="px-6 py-4 flex items-start gap-4 hover:bg-slate-50/80 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => togglePreviewTask(task.id)}
                        aria-label={`Toggle ${task.title}`}
                        className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                          isDone
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {isDone && <Check className="w-3.5 h-3.5" />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium ${
                            isDone ? 'line-through text-slate-400' : 'text-slate-900'
                          }`}
                        >
                          {task.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                          <span>{task.priority}</span>
                          <span aria-hidden="true">·</span>
                          <span>Due {task.due}</span>
                          {previewScope === 'shared' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-sans">Synced across 3 members</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div id="security" className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
                <span>
                  {previewScope === 'personal'
                    ? 'Private table: personal_tasks (RLS: owner_id = auth.uid())'
                    : 'Shared table: shared_tasks (RLS: is_list_member(list_id))'}
                </span>
                <span className="font-mono tabular-nums">
                  {Object.values(previewCompleted).filter(Boolean).length} / {PREVIEW_TASKS.length} completed
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
