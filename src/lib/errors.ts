export type AppErrorKind =
  | 'offline'
  | 'auth'
  | 'setup'
  | 'permission'
  | 'validation'
  | 'rate_limit'
  | 'unknown';

export class AppError extends Error {
  readonly kind: AppErrorKind;
  readonly retryable: boolean;

  constructor(message: string, kind: AppErrorKind = 'unknown', retryable = true) {
    super(message);
    this.name = 'AppError';
    this.kind = kind;
    this.retryable = retryable;
  }
}

interface RawErrorLike {
  message?: string;
  code?: string;
  status?: number;
}

export function toAppError(error: unknown, fallbackMessage = 'Something went wrong. Please try again.'): AppError {
  if (error instanceof AppError) {
    return error;
  }

  const raw =
    typeof error === 'object' && error !== null ? (error as RawErrorLike) : { message: String(error ?? '') };
  const message = typeof raw.message === 'string' ? raw.message : '';
  const code = typeof raw.code === 'string' ? raw.code : '';
  const lower = message.toLowerCase();

  if (
    (typeof navigator !== 'undefined' && navigator.onLine === false) ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed')
  ) {
    return new AppError(
      'You appear to be offline. Check your internet connection and try again.',
      'offline',
      true
    );
  }

  if (
    code === 'PGRST205' ||
    code === 'PGRST202' ||
    code === '42P01' ||
    code === '42883' ||
    lower.includes('schema cache') ||
    lower.includes('does not exist')
  ) {
    return new AppError(
      'Your workspace database is not initialized yet. Run the SQL setup script in your Supabase project, then tap Retry.',
      'setup',
      true
    );
  }

  if (
    code === 'PGRST301' ||
    raw.status === 401 ||
    lower.includes('jwt expired') ||
    lower.includes('authentication required') ||
    lower.includes('invalid jwt') ||
    lower.includes('session_not_found')
  ) {
    return new AppError(
      'Your sign-in session has expired. Please sign in again to continue.',
      'auth',
      false
    );
  }

  if (
    lower.includes('permission denied for table') ||
    lower.includes('permission denied for schema') ||
    lower.includes('permission denied for function')
  ) {
    return new AppError(
      'Database role permissions are incomplete. Re-run the latest supabase/schema.sql in your Supabase SQL Editor, then tap Retry.',
      'setup',
      true
    );
  }

  if (
    code === '42501' ||
    raw.status === 403 ||
    lower.includes('row-level security') ||
    lower.includes('permission denied')
  ) {
    return new AppError(
      'You do not have permission to access or modify this item.',
      'permission',
      false
    );
  }

  if (raw.status === 429 || lower.includes('too many requests') || lower.includes('rate limit')) {
    return new AppError(
      'Too many requests right now. Please wait a moment and try again.',
      'rate_limit',
      true
    );
  }

  if (
    code === '23514' ||
    code === '22P02' ||
    lower.includes('violates check constraint') ||
    lower.includes('invalid input syntax')
  ) {
    return new AppError(
      'Please check that your input is valid and within length limits.',
      'validation',
      false
    );
  }

  return new AppError(fallbackMessage, 'unknown', true);
}
