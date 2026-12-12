import { useState } from 'react';
import { Check, Copy, LogOut, RefreshCw, Trash2, UserMinus, X } from 'lucide-react';
import { VALIDATION_LIMITS } from '../lib/validation';
import type { ListMember, SharedList } from '../types/todo';

interface CreateListModalProps {
  onClose: () => void;
  onCreate: (input: { title: string; description: string }) => Promise<void>;
}

export function CreateListModal({ onClose, onCreate }: CreateListModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onCreate({ title, description });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create shared list.');
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 className="text-base font-semibold text-slate-900">New Collaborative List</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="create-list-title" className="block text-xs font-medium text-slate-700 mb-1.5">
              List Title
            </label>
            <input
              id="create-list-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={VALIDATION_LIMITS.LIST_TITLE_MAX}
              required
              autoFocus
              placeholder="e.g. Q4 Engineering Launch"
              className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div>
            <label htmlFor="create-list-desc" className="block text-xs font-medium text-slate-700 mb-1.5">
              Description (optional)
            </label>
            <textarea
              id="create-list-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={VALIDATION_LIMITS.LIST_DESCRIPTION_MAX}
              rows={2}
              placeholder="What this team list tracks"
              className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 resize-none"
            />
          </div>

          {error && <p className="text-xs text-red-700">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !title.trim()}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Creating...' : 'Create List'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface JoinListModalProps {
  onClose: () => void;
  onJoin: (listId: string, inviteCode: string) => Promise<void>;
}

export function JoinListModal({ onClose, onJoin }: JoinListModalProps) {
  const [listId, setListId] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePasteLinkOrId = (val: string) => {
    const match = val.match(/join=([a-zA-Z0-9_-]+)&(?:invite|code)=([a-zA-Z0-9]+)/);
    if (match) {
      setListId(match[1]);
      setInviteCode(match[2].toUpperCase());
      return;
    }
    setListId(val);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listId.trim() || !inviteCode.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onJoin(listId, inviteCode);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join shared list.');
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 className="text-base font-semibold text-slate-900">Join Collaborative List</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="join-list-id" className="block text-xs font-medium text-slate-700 mb-1.5">
              Invite Link or List ID
            </label>
            <input
              id="join-list-id"
              type="text"
              value={listId}
              onChange={(e) => handlePasteLinkOrId(e.target.value)}
              required
              autoFocus
              placeholder="Paste invite link or List ID"
              className="w-full px-3.5 py-2 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div>
            <label htmlFor="join-invite-code" className="block text-xs font-medium text-slate-700 mb-1.5">
              Invite Code
            </label>
            <input
              id="join-invite-code"
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              maxLength={VALIDATION_LIMITS.INVITE_CODE_MAX}
              required
              placeholder="e.g. A7K9P2QX"
              className="w-full px-3.5 py-2 text-sm font-mono uppercase text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          {error && <p className="text-xs text-red-700">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !listId.trim() || !inviteCode.trim()}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Joining...' : 'Join List'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ManageListModalProps {
  list: SharedList;
  members: ListMember[];
  currentUserId: string;
  onClose: () => void;
  onUpdateDetails: (title: string, description: string) => Promise<void>;
  onRotateCode: () => Promise<void>;
  onRemoveMember: (memberUserId: string) => Promise<void>;
  onLeaveList: () => Promise<void>;
  onDeleteList: () => Promise<void>;
}

export function ManageListModal({
  list,
  members,
  currentUserId,
  onClose,
  onUpdateDetails,
  onRotateCode,
  onRemoveMember,
  onLeaveList,
  onDeleteList,
}: ManageListModalProps) {
  const isOwner = list.ownerId === currentUserId;
  const [title, setTitle] = useState(list.title);
  const [description, setDescription] = useState(list.description);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shareUrl = `${window.location.origin}${window.location.pathname}?join=${list.id}&invite=${list.inviteCode}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy to clipboard.');
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onUpdateDetails(title, description);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save list settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleRotate = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onRotateCode();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to rotate invite code.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (memberUserId: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onRemoveMember(memberUserId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove member.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onLeaveList();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to leave list.');
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onDeleteList();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete list.');
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900">Share &amp; Members</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-slate-900">Invite Link &amp; Credentials</span>
            {isOwner && (
              <button
                type="button"
                onClick={() => void handleRotate()}
                disabled={busy}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Rotate Code
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="block text-slate-500 mb-0.5">List ID</span>
              <span className="font-mono text-slate-900 select-all break-all">{list.id}</span>
            </div>
            <div>
              <span className="block text-slate-500 mb-0.5">Invite Code</span>
              <span className="font-mono font-semibold text-slate-900 select-all">
                {list.inviteCode}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyInvite()}
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Invite Link Copied' : 'Copy Shareable Invite Link'}
          </button>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-slate-900 mb-2.5">
            Collaborators ({members.length})
          </h3>
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
            {members.map((member) => (
              <div key={member.userId} className="px-4 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {member.displayName}
                    {member.userId === currentUserId ? ' (You)' : ''}
                  </p>
                  <p className="text-xs text-slate-500 capitalize">{member.role}</p>
                </div>
                {isOwner && member.userId !== currentUserId && (
                  <button
                    type="button"
                    onClick={() => void handleRemove(member.userId)}
                    disabled={busy}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                  >
                    <UserMinus className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {isOwner && (
          <form onSubmit={handleSaveDetails} className="space-y-3 pt-2 border-t border-slate-200">
            <h3 className="text-xs font-semibold text-slate-900">List Settings</h3>
            <div>
              <label htmlFor="manage-list-title" className="block text-xs text-slate-600 mb-1">
                Title
              </label>
              <input
                id="manage-list-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={VALIDATION_LIMITS.LIST_TITLE_MAX}
                required
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label htmlFor="manage-list-desc" className="block text-xs text-slate-600 mb-1">
                Description
              </label>
              <textarea
                id="manage-list-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={VALIDATION_LIMITS.LIST_DESCRIPTION_MAX}
                rows={2}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 resize-none"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy || !title.trim()}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        )}

        {error && <p className="text-xs text-red-700">{error}</p>}

        <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
          {isOwner ? (
            confirmDelete ? (
              <div className="flex items-center justify-between w-full gap-3">
                <span className="text-xs text-red-700 font-medium">
                  Delete this shared list permanently?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    disabled={busy}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-800 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Shared List
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={() => void handleLeave()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-800 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Leave Shared List
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
