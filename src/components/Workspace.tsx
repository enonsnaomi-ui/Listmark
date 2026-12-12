import { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  ChevronRight,
  Link2,
  Lock,
  LogOut,
  Menu,
  Plus,
  Search,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { handleFirestoreError, isQuotaExceededError, OperationType } from '../lib/firestoreError';
import {
  addPersonalTask,
  addSharedTask,
  clearCompletedPersonalTasks,
  clearCompletedSharedTasks,
  createSharedList,
  deletePersonalTask,
  deleteSharedList,
  deleteSharedTask,
  joinSharedList,
  leaveSharedList,
  removeSharedListMember,
  removeStaleMembership,
  rotateSharedListInviteCode,
  syncMembershipTitle,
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
  const { user, authReady, signOutUser } = useAuth();
  const uid = user?.uid ?? null;

  const [workspace, setWorkspace] = useState<ActiveWorkspace>({ kind: 'personal' });
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [memberships, setMemberships] = useState<UserMembership[]>([]);
  const [personalTasks, setPersonalTasks] = useState<PersonalTask[]>([]);
  const [personalLoading, setPersonalLoading] = useState(true);

  const [activeList, setActiveList] = useState<SharedList | null>(null);
  const [sharedMembers, setSharedMembers] = useState<ListMember[]>([]);
  const [sharedTasks, setSharedTasks] = useState<SharedTask[]>([]);
  const [sharedLoading, setSharedLoading] = useState(false);
  const [sharedAccessRevoked, setSharedAccessRevoked] = useState(false);

  const [filterStatus, setFilterStatus] = useState<TaskFilterStatus>('all');
  const [filterPriority, setFilterPriority] = useState<TaskFilterPriority>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showManageModal, setShowManageModal] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);
  const [clearingCompleted, setClearingCompleted] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Subscribe to user's personal tasks (strictly isolated by uid)
  useEffect(() => {
    if (!authReady || !uid) return;
    setPersonalLoading(true);
    const path = `users/${uid}/tasks`;
    const q = query(collection(db, 'users', uid, 'tasks'), where('ownerId', '==', uid), limit(200));

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const items: PersonalTask[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            notes: String(data.notes ?? ''),
            completed: Boolean(data.completed),
            priority: data.priority === 'high' || data.priority === 'low' ? data.priority : 'medium',
            dueDate: String(data.dueDate ?? ''),
            ownerId: String(data.ownerId ?? uid),
            createdAt: data.createdAt ?? null,
            updatedAt: data.updatedAt ?? null,
          };
        });
        setPersonalTasks(items);
        setPersonalLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [authReady, uid]);

  // Subscribe to user's collaborative list memberships
  useEffect(() => {
    if (!authReady || !uid) return;
    const path = `users/${uid}/memberships`;
    const q = query(collection(db, 'users', uid, 'memberships'), limit(50));

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const items: UserMembership[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            listId: String(data.listId ?? d.id),
            listTitle: String(data.listTitle ?? 'Shared List'),
            role: data.role === 'owner' ? 'owner' : 'editor',
            joinedAt: data.joinedAt ?? null,
          };
        });
        items.sort((a, b) => a.listTitle.localeCompare(b.listTitle));
        setMemberships(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [authReady, uid]);

  // Subscribe to selected shared list, members, and tasks
  const activeSharedListId = workspace.kind === 'shared' ? workspace.listId : null;
  useEffect(() => {
    if (!authReady || !uid || !activeSharedListId) {
      setActiveList(null);
      setSharedMembers([]);
      setSharedTasks([]);
      setSharedAccessRevoked(false);
      return;
    }

    setSharedLoading(true);
    setSharedAccessRevoked(false);

    const listPath = `lists/${activeSharedListId}`;
    const membersPath = `lists/${activeSharedListId}/members`;
    const tasksPath = `lists/${activeSharedListId}/tasks`;

    const unsubList = onSnapshot(
      doc(db, 'lists', activeSharedListId),
      (snap) => {
        if (!snap.exists()) {
          setActiveList(null);
          setSharedAccessRevoked(true);
          setSharedLoading(false);
          return;
        }
        const data = snap.data();
        setActiveList({
          id: snap.id,
          title: String(data.title ?? ''),
          description: String(data.description ?? ''),
          ownerId: String(data.ownerId ?? ''),
          inviteCode: String(data.inviteCode ?? ''),
          createdAt: data.createdAt ?? null,
          updatedAt: data.updatedAt ?? null,
        });
      },
      (error) => {
        const msg = error instanceof Error ? error.message : String(error);
        if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
          setSharedAccessRevoked(true);
          setSharedLoading(false);
          return;
        }
        handleFirestoreError(error, OperationType.GET, listPath);
      }
    );

    const unsubMembers = onSnapshot(
      query(collection(db, 'lists', activeSharedListId, 'members'), limit(50)),
      (snap) => {
        const items: ListMember[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            uid: String(data.uid ?? d.id),
            displayName: String(data.displayName ?? 'Collaborator'),
            role: data.role === 'owner' ? 'owner' : 'editor',
            inviteCode: String(data.inviteCode ?? ''),
            joinedAt: data.joinedAt ?? null,
          };
        });
        setSharedMembers(items);
      },
      (error) => {
        const msg = error instanceof Error ? error.message : String(error);
        if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
          setSharedAccessRevoked(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, membersPath);
      }
    );

    const unsubTasks = onSnapshot(
      query(
        collection(db, 'lists', activeSharedListId, 'tasks'),
        where('listId', '==', activeSharedListId),
        limit(200)
      ),
      (snap) => {
        const items: SharedTask[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            listId: String(data.listId ?? activeSharedListId),
            title: String(data.title ?? ''),
            notes: String(data.notes ?? ''),
            completed: Boolean(data.completed),
            priority: data.priority === 'high' || data.priority === 'low' ? data.priority : 'medium',
            dueDate: String(data.dueDate ?? ''),
            authorId: String(data.authorId ?? ''),
            authorName: String(data.authorName ?? 'Collaborator'),
            updatedById: String(data.updatedById ?? ''),
            updatedByName: String(data.updatedByName ?? 'Collaborator'),
            createdAt: data.createdAt ?? null,
            updatedAt: data.updatedAt ?? null,
          };
        });
        setSharedTasks(items);
        setSharedLoading(false);
      },
      (error) => {
        const msg = error instanceof Error ? error.message : String(error);
        if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
          setSharedAccessRevoked(true);
          setSharedLoading(false);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, tasksPath);
      }
    );

    return () => {
      unsubList();
      unsubMembers();
      unsubTasks();
    };
  }, [authReady, uid, activeSharedListId]);

  // Sync sidebar membership title if shared list title changed
  useEffect(() => {
    if (!uid || !activeList) return;
    const membership = memberships.find((m) => m.listId === activeList.id);
    if (membership && membership.listTitle !== activeList.title) {
      void syncMembershipTitle(uid, activeList.id, activeList.title).catch(() => {
        // Ignore non-fatal sidebar title sync
      });
    }
  }, [uid, activeList, memberships]);

  // Auto-join from invite URL hash after sign-in
  useEffect(() => {
    if (!authReady || !user || !pendingInvite) return;
    let active = true;
    void (async () => {
      try {
        const joinedId = await joinSharedList(user, pendingInvite.listId, pendingInvite.code);
        if (active) {
          setWorkspace({ kind: 'shared', listId: joinedId });
          onConsumeInvite();
        }
      } catch (err) {
        if (active) {
          setActionError(err instanceof Error ? err.message : 'Unable to join invited list.');
          onConsumeInvite();
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [authReady, user, pendingInvite, onConsumeInvite]);

  const currentTasks: UnifiedTask[] = useMemo(() => {
    const raw: UnifiedTask[] =
      workspace.kind === 'personal'
        ? personalTasks.map((t) => ({ ...t, scope: 'personal' as const }))
        : sharedTasks.map((t) => ({ ...t, scope: 'shared' as const }));

    return [...raw].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const aTime = a.createdAt?.toMillis() ?? Date.now();
      const bTime = b.createdAt?.toMillis() ?? Date.now();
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

  const handleSurfaceError = (err: unknown) => {
    if (isQuotaExceededError(err)) {
      setActionError(
        'Daily Firestore free-tier quota exceeded. Quota resets at midnight Pacific.'
      );
      return;
    }
    setActionError(err instanceof Error ? err.message : 'Operation failed.');
  };

  const handleAddTask = async (input: TaskInput) => {
    if (!user) return;
    setActionError(null);
    try {
      if (workspace.kind === 'personal') {
        await addPersonalTask(user.uid, input);
      } else {
        await addSharedTask(user, workspace.listId, input);
      }
    } catch (err) {
      handleSurfaceError(err);
      throw err;
    }
  };

  const handleToggleTask = async (task: UnifiedTask) => {
    if (!user) return;
    setActionError(null);
    try {
      if (task.scope === 'personal') {
        await togglePersonalTask(user.uid, task.id, !task.completed);
      } else {
        await toggleSharedTask(user, task.listId, task.id, !task.completed);
      }
    } catch (err) {
      handleSurfaceError(err);
    }
  };

  const handleUpdateTask = async (task: UnifiedTask, input: TaskInput) => {
    if (!user) return;
    setActionError(null);
    try {
      if (task.scope === 'personal') {
        await updatePersonalTask(user.uid, task.id, input);
      } else {
        await updateSharedTask(user, task.listId, task.id, input);
      }
    } catch (err) {
      handleSurfaceError(err);
      throw err;
    }
  };

  const handleDeleteTask = async (task: UnifiedTask) => {
    if (!user) return;
    setActionError(null);
    try {
      if (task.scope === 'personal') {
        await deletePersonalTask(user.uid, task.id);
      } else {
        await deleteSharedTask(task.listId, task.id);
      }
    } catch (err) {
      handleSurfaceError(err);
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
        await clearCompletedPersonalTasks(user.uid, completedIds);
      } else {
        await clearCompletedSharedTasks(workspace.listId, completedIds);
      }
    } catch (err) {
      handleSurfaceError(err);
    } finally {
      setClearingCompleted(false);
    }
  };

  const handleCreateList = async (input: { title: string; description: string }) => {
    if (!user) return;
    const { listId } = await createSharedList(user, input);
    setWorkspace({ kind: 'shared', listId });
    setSidebarOpen(false);
  };

  const handleJoinList = async (listId: string, inviteCode: string) => {
    if (!user) return;
    const joinedId = await joinSharedList(user, listId, inviteCode);
    setWorkspace({ kind: 'shared', listId: joinedId });
    setSidebarOpen(false);
  };

  if (!user) return null;

  const isLoading = workspace.kind === 'personal' ? personalLoading : sharedLoading;
  const userInitials = (user.displayName || user.email || 'U').slice(0, 2).toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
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
                      key={m.id}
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

        {/* User Account Footer */}
        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="flex items-center gap-3 min-w-0">
            {user.photoURL && !avatarFailed ? (
              <img
                src={user.photoURL}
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

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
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

        {/* Main Viewport */}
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
                      if (uid && activeSharedListId) {
                        void removeStaleMembership(uid, activeSharedListId);
                      }
                      setWorkspace({ kind: 'personal' });
                    }}
                    className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                  >
                    Remove &amp; Return to Personal Tasks
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Workspace Title & Inline Summary */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="min-w-0">
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 truncate">
                      {workspace.kind === 'personal'
                        ? 'My Personal Tasks'
                        : activeList?.title || 'Loading list...'}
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
                  <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between gap-3">
                    <p className="text-xs text-red-700">{actionError}</p>
                    <button
                      type="button"
                      onClick={() => setActionError(null)}
                      className="text-xs font-medium text-red-700 hover:text-red-900 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {/* Quick Add Composer */}
                <TaskComposer
                  placeholder={
                    workspace.kind === 'personal'
                      ? 'Add a private task...'
                      : `Add a task to ${activeList?.title || 'shared list'}...`
                  }
                  onAddTask={handleAddTask}
                />

                {/* Filter & Search Bar */}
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

                {/* Task List Surface */}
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

      {/* Modals */}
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
          currentUserId={user.uid}
          onClose={() => setShowManageModal(false)}
          onUpdateDetails={async (title, description) => {
            await updateSharedListDetails(user.uid, activeList.id, { title, description });
          }}
          onRotateCode={async () => {
            await rotateSharedListInviteCode(activeList.id);
          }}
          onRemoveMember={async (memberUid) => {
            await removeSharedListMember(activeList.id, memberUid);
          }}
          onLeaveList={async () => {
            await leaveSharedList(user.uid, activeList.id);
            setWorkspace({ kind: 'personal' });
          }}
          onDeleteList={async () => {
            await deleteSharedList(user.uid, activeList.id);
            setWorkspace({ kind: 'personal' });
          }}
        />
      )}
    </div>
  );
}
