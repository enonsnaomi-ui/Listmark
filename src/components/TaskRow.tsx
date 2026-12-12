import { useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  Flag,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import type { TaskPriority } from '../lib/validation';
import { VALIDATION_LIMITS } from '../lib/validation';
import type { UnifiedTask } from '../types/todo';
import type { TaskInput } from '../services/todoService';

interface TaskRowProps {
  task: UnifiedTask;
  onToggle: (task: UnifiedTask) => Promise<void>;
  onUpdate: (task: UnifiedTask, input: TaskInput) => Promise<void>;
  onDelete: (task: UnifiedTask) => Promise<void>;
}

const PRIORITY_META: Record<
  TaskPriority,
  { label: string; textClass: string }
> = {
  high: { label: 'High priority', textClass: 'text-red-700' },
  medium: { label: 'Medium priority', textClass: 'text-amber-700' },
  low: { label: 'Low priority', textClass: 'text-slate-600' },
};

function isOverdue(dueDate: string, completed: boolean): boolean {
  if (!dueDate || completed) return false;
  const today = new Date().toISOString().slice(0, 10);
  return dueDate < today;
}

export function TaskRow({ task, onToggle, onUpdate, onDelete }: TaskRowProps) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes);
  const [priority, setPriority] = useState<TaskPriority>(task.priority);
  const [dueDate, setDueDate] = useState(task.dueDate);

  const handleToggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onToggle(task);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onDelete(task);
    } finally {
      setBusy(false);
    }
  };

  const startEditing = () => {
    setTitle(task.title);
    setNotes(task.notes);
    setPriority(task.priority);
    setDueDate(task.dueDate);
    setEditing(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    try {
      await onUpdate(task, { title, notes, priority, dueDate });
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <form onSubmit={handleSaveEdit} className="px-5 py-4 bg-slate-50/70 space-y-3">
        <div>
          <label className="sr-only" htmlFor={`edit-title-${task.id}`}>
            Task title
          </label>
          <input
            id={`edit-title-${task.id}`}
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={VALIDATION_LIMITS.TASK_TITLE_MAX}
            required
            autoFocus
            placeholder="Task title"
            className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
        <div>
          <label className="sr-only" htmlFor={`edit-notes-${task.id}`}>
            Notes
          </label>
          <textarea
            id={`edit-notes-${task.id}`}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={VALIDATION_LIMITS.TASK_NOTES_MAX}
            rows={2}
            placeholder="Optional notes"
            className="w-full px-3 py-2 text-xs text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 resize-none"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
            >
              <option value="low">Low priority</option>
              <option value="medium">Medium priority</option>
              <option value="high">High priority</option>
            </select>
            <input
              aria-label="Due date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !title.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              {busy ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      </form>
    );
  }

  const overdue = isOverdue(task.dueDate, task.completed);
  const priorityMeta = PRIORITY_META[task.priority];

  return (
    <div className="px-5 py-3.5 flex items-start gap-3 hover:bg-slate-50/70 transition-colors group">
      <button
        type="button"
        onClick={() => void handleToggle()}
        disabled={busy}
        aria-label={task.completed ? `Mark "${task.title}" incomplete` : `Mark "${task.title}" completed`}
        className="w-10 h-10 -ml-2 -my-1.5 flex items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 shrink-0 cursor-pointer disabled:opacity-50"
      >
        <span
          className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${
            task.completed
              ? 'bg-emerald-600 border-emerald-600 text-white'
              : 'bg-white border-slate-300 group-hover:border-slate-500'
          }`}
        >
          {task.completed && <Check className="w-3.5 h-3.5" />}
        </span>
      </button>

      <div className="min-w-0 flex-1 pt-0.5">
        <p
          className={`text-sm font-medium leading-snug break-words ${
            task.completed ? 'line-through text-slate-400' : 'text-slate-900'
          }`}
        >
          {task.title}
        </p>

        {task.notes && (
          <p
            className={`mt-1 text-xs leading-relaxed break-words ${
              task.completed ? 'text-slate-400' : 'text-slate-600'
            }`}
          >
            {task.notes}
          </p>
        )}

        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
          <span className={`inline-flex items-center gap-1 font-medium ${task.completed ? 'text-slate-400' : priorityMeta.textClass}`}>
            <Flag className="w-3 h-3 shrink-0" />
            {priorityMeta.label}
          </span>

          {task.dueDate && (
            <>
              <span aria-hidden="true">·</span>
              <span
                className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                  overdue ? 'text-red-700 font-medium' : task.completed ? 'text-slate-400' : 'text-slate-600'
                }`}
              >
                {overdue ? <AlertCircle className="w-3 h-3 shrink-0" /> : <Calendar className="w-3 h-3 shrink-0" />}
                {overdue ? `Overdue (${task.dueDate})` : task.dueDate}
              </span>
            </>
          )}

          {task.scope === 'shared' && (
            <>
              <span aria-hidden="true">·</span>
              <span>Added by {task.authorName}</span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={startEditing}
          disabled={busy}
          aria-label={`Edit "${task.title}"`}
          className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors cursor-pointer disabled:opacity-50"
        >
          <Pencil className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => void handleDelete()}
          disabled={busy}
          aria-label={`Delete "${task.title}"`}
          className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 transition-colors cursor-pointer disabled:opacity-50"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
