import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import {
  generateInviteCode,
  generateSafeId,
  isValidFirestoreId,
  isValidInviteCode,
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

export async function syncPrivateProfile(user: User): Promise<void> {
  if (!user.uid || !user.emailVerified) return;
  const path = `users/${user.uid}/private/profile`;
  const profileRef = doc(db, 'users', user.uid, 'private', 'profile');

  const displayName = sanitizeDisplayName(user.displayName, user.email);
  const email = (user.email || '').trim().slice(0, 254);
  const photoURL = sanitizePhotoUrl(user.photoURL);

  if (!email) return;

  let existingSnap;
  try {
    existingSnap = await getDoc(profileRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!existingSnap.exists()) {
    try {
      await setDoc(profileRef, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return;
  }

  const data = existingSnap.data();
  if (
    data.displayName !== displayName ||
    data.email !== email ||
    data.photoURL !== photoURL
  ) {
    try {
      await updateDoc(profileRef, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export interface TaskInput {
  title: string;
  notes: string;
  priority: TaskPriority;
  dueDate: string;
}

export async function addPersonalTask(uid: string, input: TaskInput): Promise<string> {
  const title = sanitizeTaskTitle(input.title);
  if (!title) throw new Error('Task title is required.');

  const taskId = generateSafeId();
  const path = `users/${uid}/tasks/${taskId}`;

  try {
    await setDoc(doc(db, 'users', uid, 'tasks', taskId), {
      title,
      notes: sanitizeTaskNotes(input.notes),
      completed: false,
      priority: sanitizePriority(input.priority),
      dueDate: sanitizeDueDate(input.dueDate),
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return taskId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function togglePersonalTask(
  uid: string,
  taskId: string,
  completed: boolean
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      completed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePersonalTask(
  uid: string,
  taskId: string,
  input: TaskInput
): Promise<void> {
  const title = sanitizeTaskTitle(input.title);
  if (!title) throw new Error('Task title is required.');

  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      title,
      notes: sanitizeTaskNotes(input.notes),
      priority: sanitizePriority(input.priority),
      dueDate: sanitizeDueDate(input.dueDate),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePersonalTask(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearCompletedPersonalTasks(
  uid: string,
  taskIds: string[]
): Promise<void> {
  if (taskIds.length === 0) return;
  const path = `users/${uid}/tasks`;
  try {
    for (let i = 0; i < taskIds.length; i += 400) {
      const batch = writeBatch(db);
      const chunk = taskIds.slice(i, i + 400);
      for (const taskId of chunk) {
        batch.delete(doc(db, 'users', uid, 'tasks', taskId));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createSharedList(
  user: User,
  input: { title: string; description: string }
): Promise<{ listId: string; inviteCode: string }> {
  const title = sanitizeListTitle(input.title);
  if (!title) throw new Error('List title is required.');
  const description = sanitizeListDescription(input.description);
  const displayName = sanitizeDisplayName(user.displayName, user.email);

  const listId = generateSafeId();
  const inviteCode = generateInviteCode(8);
  const path = `lists/${listId}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'lists', listId), {
      title,
      description,
      ownerId: user.uid,
      inviteCode,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'lists', listId, 'members', user.uid), {
      uid: user.uid,
      displayName,
      role: 'owner',
      inviteCode,
      joinedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', user.uid, 'memberships', listId), {
      listId,
      listTitle: title,
      role: 'owner',
      joinedAt: serverTimestamp(),
    });
    await batch.commit();
    return { listId, inviteCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinSharedList(
  user: User,
  rawListId: string,
  rawInviteCode: string
): Promise<string> {
  const listId = rawListId.trim();
  const inviteCode = rawInviteCode.trim().toUpperCase();

  if (!isValidFirestoreId(listId)) {
    throw new Error('Invalid list ID format.');
  }
  if (!isValidInviteCode(inviteCode)) {
    throw new Error('Invite code must be 6–24 alphanumeric characters.');
  }

  const membershipRef = doc(db, 'users', user.uid, 'memberships', listId);
  const existingMembership = await getDoc(membershipRef);
  if (existingMembership.exists()) {
    return listId;
  }

  const displayName = sanitizeDisplayName(user.displayName, user.email);
  const path = `lists/${listId}/members/${user.uid}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'lists', listId, 'members', user.uid), {
      uid: user.uid,
      displayName,
      role: 'editor',
      inviteCode,
      joinedAt: serverTimestamp(),
    });
    batch.set(membershipRef, {
      listId,
      listTitle: 'Shared List',
      role: 'editor',
      joinedAt: serverTimestamp(),
    });
    await batch.commit();
    return listId;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('Missing or insufficient permissions') || message.includes('permission-denied')) {
      throw new Error('Could not join list. Check that the List ID and invite code are valid.');
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncMembershipTitle(
  uid: string,
  listId: string,
  listTitle: string
): Promise<void> {
  const cleanTitle = sanitizeListTitle(listTitle);
  if (!cleanTitle) return;
  const path = `users/${uid}/memberships/${listId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'memberships', listId), {
      listTitle: cleanTitle,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateSharedListDetails(
  uid: string,
  listId: string,
  input: { title: string; description: string }
): Promise<void> {
  const title = sanitizeListTitle(input.title);
  if (!title) throw new Error('List title is required.');
  const description = sanitizeListDescription(input.description);
  const path = `lists/${listId}`;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'lists', listId), {
      title,
      description,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', uid, 'memberships', listId), {
      listTitle: title,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rotateSharedListInviteCode(listId: string): Promise<string> {
  const inviteCode = generateInviteCode(8);
  const path = `lists/${listId}`;
  try {
    await updateDoc(doc(db, 'lists', listId), {
      inviteCode,
      updatedAt: serverTimestamp(),
    });
    return inviteCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeSharedListMember(listId: string, memberUid: string): Promise<void> {
  const path = `lists/${listId}/members/${memberUid}`;
  try {
    await deleteDoc(doc(db, 'lists', listId, 'members', memberUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function leaveSharedList(uid: string, listId: string): Promise<void> {
  const path = `lists/${listId}/members/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'lists', listId, 'members', uid));
    batch.delete(doc(db, 'users', uid, 'memberships', listId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function removeStaleMembership(uid: string, listId: string): Promise<void> {
  const path = `users/${uid}/memberships/${listId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'memberships', listId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteSharedList(uid: string, listId: string): Promise<void> {
  const path = `lists/${listId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'lists', listId));
    batch.delete(doc(db, 'lists', listId, 'members', uid));
    batch.delete(doc(db, 'users', uid, 'memberships', listId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addSharedTask(
  user: User,
  listId: string,
  input: TaskInput
): Promise<string> {
  const title = sanitizeTaskTitle(input.title);
  if (!title) throw new Error('Task title is required.');
  const displayName = sanitizeDisplayName(user.displayName, user.email);

  const taskId = generateSafeId();
  const path = `lists/${listId}/tasks/${taskId}`;

  try {
    await setDoc(doc(collection(db, 'lists', listId, 'tasks'), taskId), {
      listId,
      title,
      notes: sanitizeTaskNotes(input.notes),
      completed: false,
      priority: sanitizePriority(input.priority),
      dueDate: sanitizeDueDate(input.dueDate),
      authorId: user.uid,
      authorName: displayName,
      updatedById: user.uid,
      updatedByName: displayName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return taskId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleSharedTask(
  user: User,
  listId: string,
  taskId: string,
  completed: boolean
): Promise<void> {
  const displayName = sanitizeDisplayName(user.displayName, user.email);
  const path = `lists/${listId}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'lists', listId, 'tasks', taskId), {
      completed,
      updatedById: user.uid,
      updatedByName: displayName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateSharedTask(
  user: User,
  listId: string,
  taskId: string,
  input: TaskInput
): Promise<void> {
  const title = sanitizeTaskTitle(input.title);
  if (!title) throw new Error('Task title is required.');
  const displayName = sanitizeDisplayName(user.displayName, user.email);
  const path = `lists/${listId}/tasks/${taskId}`;

  try {
    await updateDoc(doc(db, 'lists', listId, 'tasks', taskId), {
      title,
      notes: sanitizeTaskNotes(input.notes),
      priority: sanitizePriority(input.priority),
      dueDate: sanitizeDueDate(input.dueDate),
      updatedById: user.uid,
      updatedByName: displayName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSharedTask(listId: string, taskId: string): Promise<void> {
  const path = `lists/${listId}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'lists', listId, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearCompletedSharedTasks(
  listId: string,
  taskIds: string[]
): Promise<void> {
  if (taskIds.length === 0) return;
  const path = `lists/${listId}/tasks`;
  try {
    for (let i = 0; i < taskIds.length; i += 400) {
      const batch = writeBatch(db);
      const chunk = taskIds.slice(i, i + 400);
      for (const taskId of chunk) {
        batch.delete(doc(db, 'lists', listId, 'tasks', taskId));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
