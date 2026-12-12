import { AppError, toAppError } from '../lib/errors';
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
    throw toAppError(error, 'Unable to sync your profile.');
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

  if (error) throw toAppError(error, 'Unable to load your personal tasks.');
  return ((data ?? []) as PersonalTaskRow[]).map(mapPersonalTaskRow);
}

export async function addPersonalTask(userId: string, input: TaskInput): Promise<PersonalTask> {
  const supabase = requireSupabase();
  const title = sanitizeTaskTitle(input.title);
  if (!title) throw new AppError('Please enter a task title.', 'validation', false);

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

  if (error) throw toAppError(error, 'Unable to save this task. Please try again.');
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

  if (error) throw toAppError(error, 'Unable to update task status.');
  return mapPersonalTaskRow(data as PersonalTaskRow);
}

export async function updatePersonalTask(
  userId: string,
  taskId: string,
  input: TaskInput
): Promise<PersonalTask> {
  const supabase = requireSupabase();
  const title = sanitizeTaskTitle(input.title);
  if (!title) throw new AppError('Please enter a task title.', 'validation', false);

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

  if (error) throw toAppError(error, 'Unable to save task changes.');
  return mapPersonalTaskRow(data as PersonalTaskRow);
}

export async function deletePersonalTask(userId: string, taskId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('personal_tasks')
    .delete()
    .eq('id', taskId)
    .eq('owner_id', userId);

  if (error) throw toAppError(error, 'Unable to delete task.');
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

  if (error) throw toAppError(error, 'Unable to clear completed tasks.');
}

export async function fetchUserMemberships(userId: string): Promise<UserMembership[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('list_members')
    .select('list_id, role, joined_at, shared_lists ( id, title )')
    .eq('user_id', userId)
    .limit(50);

  if (error) throw toAppError(error, 'Unable to load your collaborative lists.');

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
  if (!title) throw new AppError('Please enter a list title.', 'validation', false);
  const description = sanitizeListDescription(input.description);

  const { data, error } = await supabase.rpc('create_shared_list', {
    p_title: title,
    p_description: description,
  });

  if (error) throw toAppError(error, 'Unable to create shared list.');
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new AppError('Unable to create shared list.', 'unknown', true);
  return mapSharedListRow(row as SharedListRow);
}

export async function joinSharedList(rawListId: string, rawInviteCode: string): Promise<string> {
  const supabase = requireSupabase();
  const listId = rawListId.trim();
  const inviteCode = rawInviteCode.trim().toUpperCase();

  if (!isValidUuid(listId)) {
    throw new AppError('That List ID does not look valid. Check the invite link and try again.', 'validation', false);
  }
  if (!isValidInviteCode(inviteCode)) {
    throw new AppError('Invite code must be 6–24 letters or numbers.', 'validation', false);
  }

  const { data, error } = await supabase.rpc('join_shared_list', {
    p_list_id: listId,
    p_invite_code: inviteCode,
  });

  if (error) {
    if (error.message.includes('Invalid list ID or invite code')) {
      throw new AppError(
        'Could not join this list. Double-check the List ID and invite code.',
        'validation',
        false
      );
    }
    throw toAppError(error, 'Unable to join shared list.');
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
    supabase
      .from('list_members')
      .select('*')
      .eq('list_id', listId)
      .order('joined_at', { ascending: true })
      .limit(50),
    supabase
      .from('shared_tasks')
      .select('*')
      .eq('list_id', listId)
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  if (listRes.error) throw toAppError(listRes.error, 'Unable to load shared list details.');
  if (membersRes.error) throw toAppError(membersRes.error, 'Unable to load list members.');
  if (tasksRes.error) throw toAppError(tasksRes.error, 'Unable to load shared tasks.');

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
  if (!title) throw new AppError('Please enter a list title.', 'validation', false);
  const description = sanitizeListDescription(input.description);

  const { data, error } = await supabase
    .from('shared_lists')
    .update({ title, description })
    .eq('id', listId)
    .select('*')
    .single();

  if (error) throw toAppError(error, 'Unable to save list settings.');
  return mapSharedListRow(data as SharedListRow);
}

export async function rotateSharedListInviteCode(listId: string): Promise<string> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('rotate_shared_list_invite_code', {
    p_list_id: listId,
  });

  if (error) throw toAppError(error, 'Unable to rotate invite code.');
  return String(data);
}

export async function removeSharedListMember(listId: string, memberUserId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('list_members')
    .delete()
    .eq('list_id', listId)
    .eq('user_id', memberUserId);

  if (error) throw toAppError(error, 'Unable to remove collaborator.');
}

export async function leaveSharedList(userId: string, listId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('list_members')
    .delete()
    .eq('list_id', listId)
    .eq('user_id', userId);

  if (error) throw toAppError(error, 'Unable to leave this shared list.');
}

export async function deleteSharedList(listId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('shared_lists').delete().eq('id', listId);
  if (error) throw toAppError(error, 'Unable to delete shared list.');
}

export async function addSharedTask(
  user: AppUser,
  listId: string,
  input: TaskInput
): Promise<SharedTask> {
  const supabase = requireSupabase();
  const title = sanitizeTaskTitle(input.title);
  if (!title) throw new AppError('Please enter a task title.', 'validation', false);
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

  if (error) throw toAppError(error, 'Unable to add task to shared list.');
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

  if (error) throw toAppError(error, 'Unable to update task status.');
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
  if (!title) throw new AppError('Please enter a task title.', 'validation', false);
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

  if (error) throw toAppError(error, 'Unable to save task changes.');
  return mapSharedTaskRow(data as SharedTaskRow);
}

export async function deleteSharedTask(listId: string, taskId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('shared_tasks')
    .delete()
    .eq('id', taskId)
    .eq('list_id', listId);

  if (error) throw toAppError(error, 'Unable to delete task.');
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

  if (error) throw toAppError(error, 'Unable to clear completed tasks.');
}
