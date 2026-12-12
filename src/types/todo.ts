import type { Timestamp } from 'firebase/firestore';
import type { TaskPriority } from '../lib/validation';

export interface PersonalTask {
  id: string;
  title: string;
  notes: string;
  completed: boolean;
  priority: TaskPriority;
  dueDate: string;
  ownerId: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface SharedList {
  id: string;
  title: string;
  description: string;
  ownerId: string;
  inviteCode: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ListMember {
  id: string;
  uid: string;
  displayName: string;
  role: 'owner' | 'editor';
  inviteCode: string;
  joinedAt: Timestamp | null;
}

export interface UserMembership {
  id: string;
  listId: string;
  listTitle: string;
  role: 'owner' | 'editor';
  joinedAt: Timestamp | null;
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
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type ActiveWorkspace =
  | { kind: 'personal' }
  | { kind: 'shared'; listId: string };

export type TaskFilterStatus = 'all' | 'active' | 'completed';
export type TaskFilterPriority = 'all' | TaskPriority;

export type UnifiedTask =
  | (PersonalTask & { scope: 'personal' })
  | (SharedTask & { scope: 'shared' });
