/**
 * Validation constants & sanitizers synchronized verbatim with firebase-blueprint.json
 */

export const VALIDATION_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 80,
  EMAIL_MIN: 3,
  EMAIL_MAX: 254,
  PHOTO_URL_MAX: 500,
  TASK_TITLE_MIN: 1,
  TASK_TITLE_MAX: 160,
  TASK_NOTES_MAX: 500,
  DUE_DATE_MAX: 10,
  DUE_DATE_PATTERN: /^(|\d{4}-\d{2}-\d{2})$/,
  LIST_TITLE_MIN: 1,
  LIST_TITLE_MAX: 100,
  LIST_DESCRIPTION_MAX: 300,
  INVITE_CODE_MIN: 6,
  INVITE_CODE_MAX: 24,
  INVITE_CODE_PATTERN: /^[a-zA-Z0-9]+$/,
} as const;

export type TaskPriority = 'low' | 'medium' | 'high';

export function sanitizeTaskTitle(raw: string): string {
  return raw.trim().slice(0, VALIDATION_LIMITS.TASK_TITLE_MAX);
}

export function sanitizeTaskNotes(raw: string): string {
  return raw.trim().slice(0, VALIDATION_LIMITS.TASK_NOTES_MAX);
}

export function sanitizeDueDate(raw: string): string {
  const trimmed = raw.trim().slice(0, VALIDATION_LIMITS.DUE_DATE_MAX);
  return VALIDATION_LIMITS.DUE_DATE_PATTERN.test(trimmed) ? trimmed : '';
}

export function sanitizePriority(raw: string): TaskPriority {
  if (raw === 'low' || raw === 'medium' || raw === 'high') {
    return raw;
  }
  return 'medium';
}

export function sanitizeListTitle(raw: string): string {
  return raw.trim().slice(0, VALIDATION_LIMITS.LIST_TITLE_MAX);
}

export function sanitizeListDescription(raw: string): string {
  return raw.trim().slice(0, VALIDATION_LIMITS.LIST_DESCRIPTION_MAX);
}

export function sanitizeDisplayName(raw: string | null | undefined, fallbackEmail?: string | null): string {
  const base = (raw || '').trim() || (fallbackEmail ? fallbackEmail.split('@')[0] : '') || 'Workspace User';
  return base.slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX);
}

export function sanitizePhotoUrl(raw: string | null | undefined): string {
  return (raw || '').trim().slice(0, VALIDATION_LIMITS.PHOTO_URL_MAX);
}

export function isValidFirestoreId(id: string): boolean {
  return id.length >= 1 && id.length <= VALIDATION_LIMITS.ID_MAX && VALIDATION_LIMITS.ID_PATTERN.test(id);
}

export function isValidInviteCode(code: string): boolean {
  return (
    code.length >= VALIDATION_LIMITS.INVITE_CODE_MIN &&
    code.length <= VALIDATION_LIMITS.INVITE_CODE_MAX &&
    VALIDATION_LIMITS.INVITE_CODE_PATTERN.test(code)
  );
}

export function generateInviteCode(length = 8): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return code;
}

export function generateSafeId(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  let id = '';
  for (let i = 0; i < 20; i++) {
    id += alphabet[bytes[i] % alphabet.length];
  }
  return id;
}
