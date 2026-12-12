import { requireSupabase } from '../lib/supabase';
import {
  isValidInviteCode,
  isValidUuid,
  sanitizeDisplayName,
  sanitizeDueDate,
  sanitizeListDescription,
  sanitizeListTitle,
  sanitizePhotoUrl,
  sanitizePriority,
  sanitizeTaskNotes,
  sanitizeTaskTitle,
  type TaskPriority,
} from '../lib/validation';
import type {
  AppUser,
  ListMember,
  PersonalTask,
  SharedList,
  SharedTask,
  UserMembership,
} from '../types/todo';

export interface TaskInput {
  title: string;
  notes: string;
  priority: TaskPriority;
  dueDate: string;
}

interface PersonalTaskRow {
  id: string;
  owner_id: string;
  title: string;
  notes: string;
  completed: boolean;
  priority: string;
  due_date: string;
  created_at: string;
  updated_at: string;
}

interface SharedListRow {
  id: string;
  title: string;
  description: string;
  owner_id: string;
  invite_code: string;
  created_at: string;
  updated_at: string;
}

interface ListMemberRow {
  list_id: string;
  user_id: string;
  display_name: string;
  role: string;
  joined_at: string;
}

interface SharedTaskRow {
  id: string;
  list_id: string;
  title: string;
  notes: string;
  completed: boolean;
  priority: string;
  due_date: string;
  author_id: string;
  author_name: string;
  updated_by_id: string;
  updated_by_name: string;
  created_at: string;
  updated_at: string;
}

export function mapPersonalTaskRow(row: PersonalTaskRow): PersonalTask {
  return {
    id: row.id,
    ownerId: row.owner_id,
    title: String(row.title ?? ''),
    notes: String(row.notes ?? ''),
    completed: Boolean(row.completed),
    priority: sanitizePriority(row.priority),
    dueDate: String(row.due_date ?? ''),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapSharedListRow(row: SharedListRow): SharedList {
  return {
    id: row.id,
    title: String(row.title ?? ''),
    description: String(row.description ?? ''),
    ownerId: row.owner_id,
    inviteCode: String(row.invite_code ?? ''),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapListMemberRow(row: ListMemberRow): ListMember {
  return {
    listId: row.list_id,
    userId: row.user_id,
    displayName: String(row.display_name ?? 'Collaborator'),
    role: row.role === 'owner' ? 'owner' : 'editor',
    joinedAt: row.joined_at,
  };
}

export function mapSharedTaskRow(row: SharedTaskRow): SharedTask {
  return {
    id: row.id,
    listId: row.list_id,
    title: String(row.title ?? ''),
    notes: String(row.notes ?? ''),
    completed: Boolean(row.completed),
    priority: sanitizePriority(row.priority),
    dueDate: String(row.due_date ?? ''),
    authorId: row.author_id,
    authorName: String(row.author_name ?? 'Collaborator'),
    updatedById: row.updated_by_id,
    updatedByName: String(row.updated_by_name ?? 'Collaborator'),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function formatSupabaseError(error: { message: string; code?: string }): Error {
  if (error.code === '42P01' || error.message.includes('does not exist')) {
    return new Error(
      'Database tables are not set up yet. Run supabase/schema.sql in your Supabase SQL Editor.'
    );
  }
  return new Error(error.message || 'Database request failed.');
}

export async function syncPrivateProfile(user: AppUser): Promise<void> {
  const supabase = requireSupabase();
  if (!user.id || !user.email) return;

  const displayName = sanitizeDisplayName(user.displayName, user.email);
  const avatarUrl = sanitizePhotoUrl(user.avatarUrl);
  const email = user.email.trim().slice(0, 254);

  const { error } = await supabase.from('profiles').upsert(
    {
      id: user.id,
      display_name: displayName,
      email,
      avatar_url: avatarUrl,
    },
    { onConflict: 'id' }
  );

  if (error) {
    throw formatSupabaseError(error);
  }
}

export async function fetchPersonalTasks(userId: string): Promise<PersonalTask[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('personal_tasks')
    .select('*')
    .eq('owner_id', userId)
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) throw formatSupabaseError(error);
  return ((data ?? []) as PersonalTaskRow[]).map(mapPersonalTaskRow);
}

export async function addPersonalTask(userId: string, input: TaskInput): Promise<PersonalTask> {
  const supabase = requireSupabase();
  const title = sanitizeTaskTitle(input.title);
  if (!title) throw new Error('Task title is required.');

  const { data, error } = await supabase
    .from('personal_tasks')
    .insert({
      owner_id: userId,
      title,
      notes: sanitizeTaskNotes(input.notes),
      completed: false,
      priority: sanitizePriority(input.priority),
      due_date: sanitizeDueDate(input.dueDate),
    })
    .select('*')
    .single();

  if (error) throw formatSupabaseError(error);
  return mapPersonalTaskRow(data as PersonalTaskRow);
}

export async function togglePersonalTask(
  userId: string,
  taskId: string,
  completed: boolean
): Promise<PersonalTask> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('personal_tasks')
    .update({ completed })
    .eq('id', taskId)
    .eq('owner_id', userId)
    .select('*')
    .single();

  if (error) throw formatSupabaseError(error);
  return mapPersonalTaskRow(data as PersonalTaskRow);
}

export async function updatePersonalTask(
  userId: string,
  taskId: string,
  input: TaskInput
): Promise<PersonalTask> {
  const supabase = requireSupabase();
  const title = sanitizeTaskTitle(input.title);
  if (!title) throw new Error('Task title is required.');

  const { data, error } = await supabase
    .from('personal_tasks')
    .update({
      title,
      notes: sanitizeTaskNotes(input.notes),
      priority: sanitizePriority(input.priority),
      due_date: sanitizeDueDate(input.dueDate),
    })
    .eq('id', taskId)
    .eq('owner_id', userId)
    .select('*')
    .single();

  if (error) throw formatSupabaseError(error);
  return mapPersonalTaskRow(data as PersonalTaskRow);
}

export async function deletePersonalTask(userId: string, taskId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('personal_tasks')
    .delete()
    .eq('id', taskId)
    .eq('owner_id', userId);

  if (error) throw formatSupabaseError(error);
}

export async function clearCompletedPersonalTasks(
  userId: string,
  taskIds: string[]
): Promise<void> {
  if (taskIds.length === 0) return;
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('personal_tasks')
    .delete()
    .in('id', taskIds)
    .eq('owner_id', userId);

  if (error) throw formatSupabaseError(error);
}

export async function fetchUserMemberships(userId: string): Promise<UserMembership[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('list_members')
    .select('list_id, role, joined_at, shared_lists ( id, title )')
    .eq('user_id', userId)
    .limit(50);

  if (error) throw formatSupabaseError(error);

  const memberships: UserMembership[] = [];
  for (const row of data ?? []) {
    const typed = row as unknown as {
      list_id: string;
      role: string;
      joined_at: string;
      shared_lists: { id: string; title: string } | { id: string; title: string }[] | null;
    };
    const linked = Array.isArray(typed.shared_lists)
      ? typed.shared_lists[0]
      : typed.shared_lists;

    memberships.push({
      listId: typed.list_id,
      listTitle: linked?.title || 'Shared List',
      role: typed.role === 'owner' ? 'owner' : 'editor',
      joinedAt: typed.joined_at,
    });
  }

  memberships.sort((a, b) => a.listTitle.localeCompare(b.listTitle));
  return memberships;
}

export async function createSharedList(input: {
  title: string;
  description: string;
}): Promise<SharedList> {
  const supabase = requireSupabase();
  const title = sanitizeListTitle(input.title);
  if (!title) throw new Error('List title is required.');
  const description = sanitizeListDescription(input.description);

  const { data, error } = await supabase.rpc('create_shared_list', {
    p_title: title,
    p_description: description,
  });

  if (error) throw formatSupabaseError(error);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error('Failed to create shared list.');
  return mapSharedListRow(row as SharedListRow);
}

export async function joinSharedList(rawListId: string, rawInviteCode: string): Promise<string> {
  const supabase = requireSupabase();
  const listId = rawListId.trim();
  const inviteCode = rawInviteCode.trim().toUpperCase();

  if (!isValidUuid(listId)) {
    throw new Error('Invalid List ID format.');
  }
  if (!isValidInviteCode(inviteCode)) {
    throw new Error('Invite code must be 6–24 alphanumeric characters.');
  }

  const { data, error } = await supabase.rpc('join_shared_list', {
    p_list_id: listId,
    p_invite_code: inviteCode,
  });

  if (error) {
    if (error.message.includes('Invalid list ID or invite code')) {
      throw new Error('Could not join list. Check that the List ID and invite code are valid.');
    }
    throw formatSupabaseError(error);
  }

  return String(data || listId);
}

export async function fetchSharedListBundle(listId: string): Promise<{
  list: SharedList | null;
  members: ListMember[];
  tasks: SharedTask[];
}> {
  const supabase = requireSupabase();

  const [listRes, membersRes, tasksRes] = await Promise.all([
    supabase.from('shared_lists').select('*').eq('id', listId).maybeSingle(),
    supabase.from('list_members').select('*').eq('list_id', listId).order('joined_at', { ascending: true }).limit(50),
    supabase.from('shared_tasks').select('*').eq('list_id', listId).order('created_at', { ascending: false }).limit(200),
  ]);

  if (listRes.error) throw formatSupabaseError(listRes.error);
  if (membersRes.error) throw formatSupabaseError(membersRes.error);
  if (tasksRes.error) throw formatSupabaseError(tasksRes.error);

  return {
    list: listRes.data ? mapSharedListRow(listRes.data as SharedListRow) : null,
    members: ((membersRes.data ?? []) as ListMemberRow[]).map(mapListMemberRow),
    tasks: ((tasksRes.data ?? []) as SharedTaskRow[]).map(mapSharedTaskRow),
  };
}

export async function updateSharedListDetails(
  listId: string,
  input: { title: string; description: string }
): Promise<SharedList> {
  const supabase = requireSupabase();
  const title = sanitizeListTitle(input.title);
  if (!title) throw new Error('List title is required.');
  const description = sanitizeListDescription(input.description);

  const { data, error } = await supabase
    .from('shared_lists')
    .update({ title, description })
    .eq('id', listId)
    .select('*')
    .single();

  if (error) throw formatSupabaseError(error);
  return mapSharedListRow(data as SharedListRow);
}

export async function rotateSharedListInviteCode(listId: string): Promise<string> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('rotate_shared_list_invite_code', {
    p_list_id: listId,
  });

  if (error) throw formatSupabaseError(error);
  return String(data);
}

export async function removeSharedListMember(listId: string, memberUserId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('list_members')
    .delete()
    .eq('list_id', listId)
    .eq('user_id', memberUserId);

  if (error) throw formatSupabaseError(error);
}

export async function leaveSharedList(userId: string, listId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('list_members')
    .delete()
    .eq('list_id', listId)
    .eq('user_id', userId);

  if (error) throw formatSupabaseError(error);
}

export async function deleteSharedList(listId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('shared_lists').delete().eq('id', listId);
  if (error) throw formatSupabaseError(error);
}

export async function addSharedTask(
  user: AppUser,
  listId: string,
  input: TaskInput
): Promise<SharedTask> {
  const supabase = requireSupabase();
  const title = sanitizeTaskTitle(input.title);
  if (!title) throw new Error('Task title is required.');
  const displayName = sanitizeDisplayName(user.displayName, user.email);

  const { data, error } = await supabase
    .from('shared_tasks')
    .insert({
      list_id: listId,
      title,
      notes: sanitizeTaskNotes(input.notes),
      completed: false,
      priority: sanitizePriority(input.priority),
      due_date: sanitizeDueDate(input.dueDate),
      author_id: user.id,
      author_name: displayName,
      updated_by_id: user.id,
      updated_by_name: displayName,
    })
    .select('*')
    .single();

  if (error) throw formatSupabaseError(error);
  return mapSharedTaskRow(data as SharedTaskRow);
}

export async function toggleSharedTask(
  user: AppUser,
  listId: string,
  taskId: string,
  completed: boolean
): Promise<SharedTask> {
  const supabase = requireSupabase();
  const displayName = sanitizeDisplayName(user.displayName, user.email);

  const { data, error } = await supabase
    .from('shared_tasks')
    .update({
      completed,
      updated_by_id: user.id,
      updated_by_name: displayName,
    })
    .eq('id', taskId)
    .eq('list_id', listId)
    .select('*')
    .single();

  if (error) throw formatSupabaseError(error);
  return mapSharedTaskRow(data as SharedTaskRow);
}

export async function updateSharedTask(
  user: AppUser,
  listId: string,
  taskId: string,
  input: TaskInput
): Promise<SharedTask> {
  const supabase = requireSupabase();
  const title = sanitizeTaskTitle(input.title);
  if (!title) throw new Error('Task title is required.');
  const displayName = sanitizeDisplayName(user.displayName, user.email);

  const { data, error } = await supabase
    .from('shared_tasks')
    .update({
      title,
      notes: sanitizeTaskNotes(input.notes),
      priority: sanitizePriority(input.priority),
      due_date: sanitizeDueDate(input.dueDate),
      updated_by_id: user.id,
      updated_by_name: displayName,
    })
    .eq('id', taskId)
    .eq('list_id', listId)
    .select('*')
    .single();

  if (error) throw formatSupabaseError(error);
  return mapSharedTaskRow(data as SharedTaskRow);
}

export async function deleteSharedTask(listId: string, taskId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('shared_tasks')
    .delete()
    .eq('id', taskId)
    .eq('list_id', listId);

  if (error) throw formatSupabaseError(error);
}

export async function clearCompletedSharedTasks(
  listId: string,
  taskIds: string[]
): Promise<void> {
  if (taskIds.length === 0) return;
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('shared_tasks')
    .delete()
    .in('id', taskIds)
    .eq('list_id', listId);

  if (error) throw formatSupabaseError(error);
}
