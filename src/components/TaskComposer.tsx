import { useState } from 'react';
import { FileText, Plus } from 'lucide-react';
import { VALIDATION_LIMITS, type TaskPriority } from '../lib/validation';
import type { TaskInput } from '../services/todoService';

interface TaskComposerProps {
  placeholder: string;
  onAddTask: (input: TaskInput) => Promise<void>;
}

export function TaskComposer({ placeholder, onAddTask }: TaskComposerProps) {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [showNotes, setShowNotes] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      await onAddTask({
        title: trimmed,
        notes,
        priority,
        dueDate,
      });
      setTitle('');
      setNotes('');
      setPriority('medium');
      setDueDate('');
      setShowNotes(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1 min-w-0">
          <label htmlFor="new-task-title" className="sr-only">
            New task title
          </label>
          <input
            id="new-task-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={VALIDATION_LIMITS.TASK_TITLE_MAX}
            placeholder={placeholder}
            className="w-full px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors"
          />
        </div>
        <button
          type="submit"
          disabled={submitting || !title.trim()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {submitting ? 'Adding...' : 'Add Task'}
        </button>
      </div>

      {showNotes && (
        <div>
          <label htmlFor="new-task-notes" className="sr-only">
            Task notes
          </label>
          <textarea
            id="new-task-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={VALIDATION_LIMITS.TASK_NOTES_MAX}
            rows={2}
            placeholder="Add context, links, or checklist details (optional)"
            className="w-full px-3.5 py-2 text-xs text-slate-700 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 resize-none"
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Task priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600 cursor-pointer"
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
            className="px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
          />

          <button
            type="button"
            onClick={() => setShowNotes((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showNotes || notes
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            {showNotes ? 'Hide Notes' : 'Add Notes'}
          </button>
        </div>

        {title.length > 120 && (
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {title.length}/{VALIDATION_LIMITS.TASK_TITLE_MAX}
          </span>
        )}
      </div>

      {error && <p className="text-xs text-red-700">{error}</p>}
    </form>
  );
}
