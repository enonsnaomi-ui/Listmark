import type { TaskPriority } from '../lib/validation';

export interface AppUser {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string;
}

export interface PersonalTask {
  id: string;
  title: string;
  notes: string;
  completed: boolean;
  priority: TaskPriority;
  dueDate: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface SharedList {
  id: string;
  title: string;
  description: string;
  ownerId: string;
  inviteCode: string;
  createdAt: string;
  updatedAt: string;
}

export interface ListMember {
  listId: string;
  userId: string;
  displayName: string;
  role: 'owner' | 'editor';
  joinedAt: string;
}

export interface UserMembership {
  listId: string;
  listTitle: string;
  role: 'owner' | 'editor';
  joinedAt: string;
}

export interface SharedTask {
  id: string;
  listId: string;
  title: string;
  notes: string;
  completed: boolean;
  priority: TaskPriority;
  dueDate: string;
  authorId: string;
  authorName: string;
  updatedById: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
}

export type ActiveWorkspace =
  | { kind: 'personal' }
  | { kind: 'shared'; listId: string };

export type TaskFilterStatus = 'all' | 'active' | 'completed';
export type TaskFilterPriority = 'all' | TaskPriority;

export type UnifiedTask =
  | (PersonalTask & { scope: 'personal' })
  | (SharedTask & { scope: 'shared' });
