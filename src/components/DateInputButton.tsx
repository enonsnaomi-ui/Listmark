import { useRef } from 'react';
import { Calendar, X } from 'lucide-react';

interface DateInputButtonProps {
  value: string;
  onChange: (nextValue: string) => void;
  ariaLabel?: string;
}

export function DateInputButton({
  value,
  onChange,
  ariaLabel = 'Due date',
}: DateInputButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const openPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    if (typeof el.showPicker === 'function') {
      try {
        el.showPicker();
        return;
      } catch {
        // Fallback to focus/click below
      }
    }
    el.focus();
    el.click();
  };

  return (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        onClick={openPicker}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          value
            ? 'bg-blue-50 text-blue-700 border-blue-200 font-mono tabular-nums pr-7'
            : 'bg-slate-50 text-slate-600 border-slate-200 hover:text-slate-900'
        }`}
      >
        <Calendar className="w-3.5 h-3.5 shrink-0" />
        <span>{value || 'Due date'}</span>
      </button>

      <input
        ref={inputRef}
        type="date"
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        tabIndex={-1}
        className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
      />

      {value && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onChange('');
          }}
          aria-label="Clear due date"
          className="relative z-10 -ml-6 mr-1 w-5 h-5 flex items-center justify-center rounded text-blue-700 hover:bg-blue-100 cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}
