import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  ChevronRight,
  Link2,
  Lock,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Trash2,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { AppError, toAppError } from '../lib/errors';
import { supabase } from '../lib/supabase';
import {
  addPersonalTask,
  addSharedTask,
  clearCompletedPersonalTasks,
  clearCompletedSharedTasks,
  createSharedList,
  deletePersonalTask,
  deleteSharedList,
  deleteSharedTask,
  fetchPersonalTasks,
  fetchSharedListBundle,
  fetchUserMemberships,
  joinSharedList,
  leaveSharedList,
  removeSharedListMember,
  rotateSharedListInviteCode,
  togglePersonalTask,
  toggleSharedTask,
  updatePersonalTask,
  updateSharedListDetails,
  updateSharedTask,
  type TaskInput,
} from '../services/todoService';
import type {
  ActiveWorkspace,
  ListMember,
  PersonalTask,
  SharedList,
  SharedTask,
  TaskFilterPriority,
  TaskFilterStatus,
  UnifiedTask,
  UserMembership,
} from '../types/todo';
import { CreateListModal, JoinListModal, ManageListModal } from './SharedListModals';
import { TaskComposer } from './TaskComposer';
import { TaskRow } from './TaskRow';

interface WorkspaceProps {
  pendingInvite: { listId: string; code: string } | null;
  onConsumeInvite: () => void;
}

export function Workspace({ pendingInvite, onConsumeInvite }: WorkspaceProps) {
  const { user, authReady, signInWithGoogle, signOutUser } = useAuth();
  const userId = user?.id ?? null;

  const [workspace, setWorkspace] = useState<ActiveWorkspace>({ kind: 'personal' });
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [memberships, setMemberships] = useState<UserMembership[]>([]);
  const [personalTasks, setPersonalTasks] = useState<PersonalTask[]>([]);
  const [personalLoading, setPersonalLoading] = useState(true);
  const [personalLoadError, setPersonalLoadError] = useState<AppError | null>(null);

  const [activeList, setActiveList] = useState<SharedList | null>(null);
  const [sharedMembers, setSharedMembers] = useState<ListMember[]>([]);
  const [sharedTasks, setSharedTasks] = useState<SharedTask[]>([]);
  const [sharedLoading, setSharedLoading] = useState(false);
  const [sharedLoadError, setSharedLoadError] = useState<AppError | null>(null);
  const [sharedAccessRevoked, setSharedAccessRevoked] = useState(false);

  const [filterStatus, setFilterStatus] = useState<TaskFilterStatus>('all');
  const [filterPriority, setFilterPriority] = useState<TaskFilterPriority>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showManageModal, setShowManageModal] = useState(false);

  const [actionError, setActionError] = useState<AppError | null>(null);
  const [clearingCompleted, setClearingCompleted] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const loadPersonal = useCallback(async () => {
    if (!userId) return;
    setPersonalLoading(true);
    setPersonalLoadError(null);
    try {
      const items = await fetchPersonalTasks(userId);
      setPersonalTasks(items);
    } catch (err) {
      setPersonalLoadError(toAppError(err, 'Unable to load your personal tasks right now.'));
    } finally {
      setPersonalLoading(false);
    }
  }, [userId]);

  const loadMemberships = useCallback(async () => {
    if (!userId) return;
    try {
      const items = await fetchUserMemberships(userId);
      setMemberships(items);
    } catch {
      // Non-fatal sidebar load error; surfaced via main error state if active
    }
  }, [userId]);

  // Initial load & Realtime subscription for personal tasks and memberships
  useEffect(() => {
    if (!authReady || !userId || !supabase) return;

    void loadPersonal();
    void loadMemberships();

    const channel = supabase
      .channel(`user-workspace-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'personal_tasks',
          filter: `owner_id=eq.${userId}`,
        },
        () => {
          void loadPersonal();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'list_members',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void loadMemberships();
        }
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [authReady, userId, loadPersonal, loadMemberships]);

  const activeSharedListId = workspace.kind === 'shared' ? workspace.listId : null;

  const loadSharedBundle = useCallback(async (listId: string) => {
    setSharedLoading(true);
    setSharedLoadError(null);
    try {
      const bundle = await fetchSharedListBundle(listId);
      if (!bundle.list) {
        setActiveList(null);
        setSharedMembers([]);
        setSharedTasks([]);
        setSharedAccessRevoked(true);
      } else {
        setActiveList(bundle.list);
        setSharedMembers(bundle.members);
        setSharedTasks(bundle.tasks);
        setSharedAccessRevoked(false);
      }
    } catch (err) {
      const mapped = toAppError(err, 'Unable to load this shared list.');
      if (mapped.kind === 'permission') {
        setSharedAccessRevoked(true);
      } else {
        setSharedLoadError(mapped);
      }
    } finally {
      setSharedLoading(false);
    }
  }, []);

  // Load & subscribe in real time to active collaborative list
  useEffect(() => {
    if (!authReady || !userId || !activeSharedListId || !supabase) {
      setActiveList(null);
      setSharedMembers([]);
      setSharedTasks([]);
      setSharedLoadError(null);
      setSharedAccessRevoked(false);
      return;
    }

    setSharedAccessRevoked(false);
    void loadSharedBundle(activeSharedListId);

    const channel = supabase
      .channel(`shared-list-${activeSharedListId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'shared_tasks',
          filter: `list_id=eq.${activeSharedListId}`,
        },
        () => {
          void loadSharedBundle(activeSharedListId);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'list_members',
          filter: `list_id=eq.${activeSharedListId}`,
        },
        () => {
          void loadSharedBundle(activeSharedListId);
          void loadMemberships();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'shared_lists',
          filter: `id=eq.${activeSharedListId}`,
        },
        () => {
          void loadSharedBundle(activeSharedListId);
          void loadMemberships();
        }
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [authReady, userId, activeSharedListId, loadSharedBundle, loadMemberships]);

  // Auto-join from invite URL after Google OAuth sign-in
  useEffect(() => {
    if (!authReady || !user || !pendingInvite) return;
    let active = true;
    void (async () => {
      try {
        const joinedId = await joinSharedList(pendingInvite.listId, pendingInvite.code);
        if (active) {
          await loadMemberships();
          setWorkspace({ kind: 'shared', listId: joinedId });
          onConsumeInvite();
        }
      } catch (err) {
        if (active) {
          setActionError(toAppError(err, 'Unable to join the invited list.'));
          onConsumeInvite();
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [authReady, user, pendingInvite, onConsumeInvite, loadMemberships]);

  const currentTasks: UnifiedTask[] = useMemo(() => {
    const raw: UnifiedTask[] =
      workspace.kind === 'personal'
        ? personalTasks.map((t) => ({ ...t, scope: 'personal' as const }))
        : sharedTasks.map((t) => ({ ...t, scope: 'shared' as const }));

    return [...raw].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const aTime = Date.parse(a.createdAt) || 0;
      const bTime = Date.parse(b.createdAt) || 0;
      return bTime - aTime;
    });
  }, [workspace.kind, personalTasks, sharedTasks]);

  const filteredTasks = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return currentTasks.filter((task) => {
      if (filterStatus === 'active' && task.completed) return false;
      if (filterStatus === 'completed' && !task.completed) return false;
      if (filterPriority !== 'all' && task.priority !== filterPriority) return false;
      if (needle) {
        const haystack = `${task.title} ${task.notes}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [currentTasks, filterStatus, filterPriority, searchQuery]);

  const stats = useMemo(() => {
    const total = currentTasks.length;
    const completed = currentTasks.filter((t) => t.completed).length;
    const active = total - completed;
    return { total, completed, active };
  }, [currentTasks]);

  const handleSurfaceError = (err: unknown, fallback: string) => {
    setActionError(toAppError(err, fallback));
  };

  const handleAddTask = async (input: TaskInput) => {
    if (!user) return;
    setActionError(null);
    try {
      if (workspace.kind === 'personal') {
        const created = await addPersonalTask(user.id, input);
        setPersonalTasks((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
        setPersonalLoadError(null);
      } else {
        const created = await addSharedTask(user, workspace.listId, input);
        setSharedTasks((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
        setSharedLoadError(null);
      }
    } catch (err) {
      const mapped = toAppError(err, 'Unable to add this task.');
      setActionError(mapped);
      throw mapped;
    }
  };

  const handleToggleTask = async (task: UnifiedTask) => {
    if (!user) return;
    setActionError(null);
    const nextCompleted = !task.completed;
    try {
      if (task.scope === 'personal') {
        const updated = await togglePersonalTask(user.id, task.id, nextCompleted);
        setPersonalTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      } else {
        const updated = await toggleSharedTask(user, task.listId, task.id, nextCompleted);
        setSharedTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      }
    } catch (err) {
      handleSurfaceError(err, 'Unable to update task status.');
    }
  };

  const handleUpdateTask = async (task: UnifiedTask, input: TaskInput) => {
    if (!user) return;
    setActionError(null);
    try {
      if (task.scope === 'personal') {
        const updated = await updatePersonalTask(user.id, task.id, input);
        setPersonalTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      } else {
        const updated = await updateSharedTask(user, task.listId, task.id, input);
        setSharedTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      }
    } catch (err) {
      handleSurfaceError(err, 'Unable to save task changes.');
      throw err;
    }
  };

  const handleDeleteTask = async (task: UnifiedTask) => {
    if (!user) return;
    setActionError(null);
    try {
      if (task.scope === 'personal') {
        await deletePersonalTask(user.id, task.id);
        setPersonalTasks((prev) => prev.filter((t) => t.id !== task.id));
      } else {
        await deleteSharedTask(task.listId, task.id);
        setSharedTasks((prev) => prev.filter((t) => t.id !== task.id));
      }
    } catch (err) {
      handleSurfaceError(err, 'Unable to delete task.');
    }
  };

  const handleClearCompleted = async () => {
    if (!user || clearingCompleted) return;
    const completedIds = currentTasks.filter((t) => t.completed).map((t) => t.id);
    if (completedIds.length === 0) return;

    setClearingCompleted(true);
    setActionError(null);
    try {
      if (workspace.kind === 'personal') {
        await clearCompletedPersonalTasks(user.id, completedIds);
        setPersonalTasks((prev) => prev.filter((t) => !completedIds.includes(t.id)));
      } else {
        await clearCompletedSharedTasks(workspace.listId, completedIds);
        setSharedTasks((prev) => prev.filter((t) => !completedIds.includes(t.id)));
      }
    } catch (err) {
      handleSurfaceError(err, 'Unable to clear completed tasks.');
    } finally {
      setClearingCompleted(false);
    }
  };

  const handleCreateList = async (input: { title: string; description: string }) => {
    if (!user) return;
    const created = await createSharedList(input);
    await loadMemberships();
    setWorkspace({ kind: 'shared', listId: created.id });
    setSidebarOpen(false);
  };

  const handleJoinList = async (listId: string, inviteCode: string) => {
    if (!user) return;
    const joinedId = await joinSharedList(listId, inviteCode);
    await loadMemberships();
    setWorkspace({ kind: 'shared', listId: joinedId });
    setSidebarOpen(false);
  };

  const handleRetryLoad = () => {
    setActionError(null);
    if (workspace.kind === 'personal') {
      void loadPersonal();
      void loadMemberships();
    } else {
      void loadSharedBundle(workspace.listId);
    }
  };

  if (!user) return null;

  const isLoading = workspace.kind === 'personal' ? personalLoading : sharedLoading;
  const activeLoadError = workspace.kind === 'personal' ? personalLoadError : sharedLoadError;
  const userInitials = (user.displayName || user.email || 'U').slice(0, 2).toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[264px] bg-white border-r border-slate-200 flex flex-col transition-transform duration-150 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
          <span className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0">
            Listmark
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="lg:hidden w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-4 space-y-6">
          <div>
            <p className="px-2.5 text-xs font-semibold text-slate-500 mb-2">
              Private Workspace
            </p>
            <button
              type="button"
              onClick={() => {
                setWorkspace({ kind: 'personal' });
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                workspace.kind === 'personal'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Lock className="w-4 h-4 shrink-0" />
                <span className="truncate">My Personal Tasks</span>
              </span>
              <span
                className={`text-xs font-mono tabular-nums ${
                  workspace.kind === 'personal' ? 'text-slate-300' : 'text-slate-400'
                }`}
              >
                {personalTasks.filter((t) => !t.completed).length}
              </span>
            </button>
          </div>

          <div>
            <div className="px-2.5 flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-slate-500">Collaborative Lists</p>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                aria-label="Create new shared list"
                className="w-6 h-6 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {memberships.length === 0 ? (
              <p className="px-3 py-2 text-xs text-slate-500 leading-relaxed">
                No shared lists yet. Create a list or join one with an invite code.
              </p>
            ) : (
              <div className="space-y-1">
                {memberships.map((m) => {
                  const selected =
                    workspace.kind === 'shared' && workspace.listId === m.listId;
                  return (
                    <button
                      key={m.listId}
                      type="button"
                      onClick={() => {
                        setWorkspace({ kind: 'shared', listId: m.listId });
                        setSidebarOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                        selected
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Users className="w-4 h-4 shrink-0" />
                        <span className="truncate">{m.listTitle}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-3 space-y-1.5">
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                New Shared List
              </button>
              <button
                type="button"
                onClick={() => setShowJoinModal(true)}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5 shrink-0" />
                Join via Invite Code
              </button>
            </div>
          </div>
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="flex items-center gap-3 min-w-0">
            {user.avatarUrl && !avatarFailed ? (
              <img
                src={user.avatarUrl}
                alt={user.displayName || 'Account avatar'}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-slate-900 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {userInitials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {user.displayName || 'Google User'}
              </p>
              <p className="text-xs text-slate-500 truncate">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void signOutUser()}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-8 bg-white border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden w-10 h-10 -ml-2 flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
              <span className="text-slate-500 whitespace-nowrap shrink-0">
                {workspace.kind === 'personal' ? 'Personal' : 'Shared'}
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="font-semibold text-slate-900 truncate">
                {workspace.kind === 'personal'
                  ? 'My Personal Tasks'
                  : activeList?.title || 'Shared List'}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {workspace.kind === 'shared' && activeList && !sharedAccessRevoked && (
              <button
                type="button"
                onClick={() => setShowManageModal(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share &amp; Members ({sharedMembers.length})
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-8">
          <div className="max-w-4xl mx-auto space-y-6">
            {workspace.kind === 'shared' && sharedAccessRevoked ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
                <h1 className="text-lg font-semibold text-slate-900">
                  Shared List Unavailable
                </h1>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  This list was deleted by its owner or your access was removed.
                </p>
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      void loadMemberships();
                      setWorkspace({ kind: 'personal' });
                    }}
                    className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                  >
                    Return to Personal Tasks
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="min-w-0">
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 truncate">
                      {workspace.kind === 'personal'
                        ? 'My Personal Tasks'
                        : activeList?.title || 'Shared List'}
                    </h1>
                    <p className="mt-1 text-sm text-slate-600">
                      {workspace.kind === 'personal'
                        ? `Private to ${user.email}. Isolated from all other accounts.`
                        : activeList?.description ||
                          `Collaborative list shared across ${sharedMembers.length} member${
                            sharedMembers.length === 1 ? '' : 's'
                          }.`}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-600 shrink-0">
                    <span>{stats.active} active</span>
                    <span aria-hidden="true">·</span>
                    <span>{stats.completed} completed</span>
                    <span aria-hidden="true">·</span>
                    <span>{stats.total} total</span>
                  </div>
                </div>

                {actionError && (
                  <div
                    role="alert"
                    className="p-3.5 bg-red-50 border border-red-200 rounded-lg flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                      <p className="text-xs text-red-800 leading-relaxed">{actionError.message}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {actionError.kind === 'auth' && (
                        <button
                          type="button"
                          onClick={() => void signInWithGoogle()}
                          className="text-xs font-semibold text-red-900 underline underline-offset-2 cursor-pointer"
                        >
                          Sign in again
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActionError(null)}
                        className="text-xs font-medium text-red-700 hover:text-red-900 whitespace-nowrap cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}

                <TaskComposer
                  placeholder={
                    workspace.kind === 'personal'
                      ? 'Add a private task...'
                      : `Add a task to ${activeList?.title || 'shared list'}...`
                  }
                  onAddTask={handleAddTask}
                />

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                      {(['all', 'active', 'completed'] as const).map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => setFilterStatus(status)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            filterStatus === status
                              ? 'bg-white text-slate-900'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {status}
                        </button>
                      ))}
                    </div>

                    <select
                      aria-label="Filter by priority"
                      value={filterPriority}
                      onChange={(e) => setFilterPriority(e.target.value as TaskFilterPriority)}
                      className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer"
                    >
                      <option value="all">All priorities</option>
                      <option value="high">High priority</option>
                      <option value="medium">Medium priority</option>
                      <option value="low">Low priority</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 sm:w-56">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search tasks..."
                        aria-label="Search tasks"
                        className="w-full pl-8 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                    </div>

                    {stats.completed > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleClearCompleted()}
                        disabled={clearingCompleted}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:text-red-700 hover:border-red-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {clearingCompleted ? 'Clearing...' : 'Clear Completed'}
                      </button>
                    )}
                  </div>
                </div>

                <section
                  aria-label="Tasks"
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                >
                  {isLoading ? (
                    <div className="divide-y divide-slate-200">
                      {[1, 2, 3, 4].map((row) => (
                        <div key={row} className="px-5 py-4 flex items-center gap-4">
                          <div className="w-5 h-5 rounded bg-slate-200 animate-pulse shrink-0" />
                          <div className="flex-1 space-y-2">
                            <div className="h-4 w-2/3 bg-slate-200 rounded animate-pulse" />
                            <div className="h-3 w-1/3 bg-slate-100 rounded animate-pulse" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : activeLoadError ? (
                    <div className="px-6 py-12 text-center space-y-3">
                      {activeLoadError.kind === 'offline' ? (
                        <WifiOff className="w-7 h-7 text-slate-400 mx-auto" />
                      ) : (
                        <AlertTriangle className="w-7 h-7 text-amber-600 mx-auto" />
                      )}
                      <h2 className="text-sm font-semibold text-slate-900">
                        {activeLoadError.kind === 'offline'
                          ? 'Connection unavailable'
                          : activeLoadError.kind === 'auth'
                          ? 'Session expired'
                          : activeLoadError.kind === 'setup'
                          ? 'Workspace setup needed'
                          : 'Unable to load tasks'}
                      </h2>
                      <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                        {activeLoadError.message}
                      </p>
                      <div className="pt-2 flex items-center justify-center gap-3">
                        {activeLoadError.kind === 'auth' ? (
                          <button
                            type="button"
                            onClick={() => void signInWithGoogle()}
                            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            Sign in with Google
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleRetryLoad}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Retry
                          </button>
                        )}
                      </div>
                    </div>
                  ) : filteredTasks.length === 0 ? (
                    <div className="px-6 py-14 text-center space-y-2">
                      <CheckSquare className="w-7 h-7 text-slate-300 mx-auto" />
                      <h2 className="text-sm font-semibold text-slate-900">
                        {currentTasks.length === 0
                          ? 'No tasks yet'
                          : 'No tasks match your current filters'}
                      </h2>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        {currentTasks.length === 0
                          ? workspace.kind === 'personal'
                            ? 'Add your first private task above. Only your Google account can view or edit it.'
                            : 'Add the first task above to start collaborating with everyone in this list.'
                          : 'Try clearing the search query or switching to All tasks.'}
                      </p>
                      {currentTasks.length > 0 && (
                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              setFilterStatus('all');
                              setFilterPriority('all');
                              setSearchQuery('');
                            }}
                            className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                          >
                            Reset Filters
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200">
                      {filteredTasks.map((task) => (
                        <TaskRow
                          key={task.id}
                          task={task}
                          onToggle={handleToggleTask}
                          onUpdate={handleUpdateTask}
                          onDelete={handleDeleteTask}
                        />
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </main>
      </div>

      {showCreateModal && (
        <CreateListModal
          onClose={() => setShowCreateModal(false)}
          onCreate={handleCreateList}
        />
      )}

      {showJoinModal && (
        <JoinListModal
          onClose={() => setShowJoinModal(false)}
          onJoin={handleJoinList}
        />
      )}

      {showManageModal && activeList && (
        <ManageListModal
          list={activeList}
          members={sharedMembers}
          currentUserId={user.id}
          onClose={() => setShowManageModal(false)}
          onUpdateDetails={async (title, description) => {
            const updated = await updateSharedListDetails(activeList.id, { title, description });
            setActiveList(updated);
            await loadMemberships();
          }}
          onRotateCode={async () => {
            const newCode = await rotateSharedListInviteCode(activeList.id);
            setActiveList((prev) => (prev ? { ...prev, inviteCode: newCode } : prev));
          }}
          onRemoveMember={async (memberUserId) => {
            await removeSharedListMember(activeList.id, memberUserId);
            setSharedMembers((prev) => prev.filter((m) => m.userId !== memberUserId));
          }}
          onLeaveList={async () => {
            await leaveSharedList(user.id, activeList.id);
            await loadMemberships();
            setWorkspace({ kind: 'personal' });
          }}
          onDeleteList={async () => {
            await deleteSharedList(activeList.id);
            await loadMemberships();
            setWorkspace({ kind: 'personal' });
          }}
        />
      )}
    </div>
  );
}
