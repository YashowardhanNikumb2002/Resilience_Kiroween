/**
 * Drafts of task entries (NFR-5). A draft holds a note about a person's care, so it is kept in
 * sessionStorage (it goes when the tab closes), the key names the signed-in person, and every
 * draft is cleared at sign-out.
 */
const PREFIX = "task-draft:";
export type Draft<F> = {
  clientId: string;
  form: F;
  /** The entry's version when the draft was started (null for a new entry). */
  baseVersion: number | null;
};
export function draftKey(
  userId: string,
  circleId: string,
  taskId: string,
  date: string,
) {
  return `${PREFIX}${userId}:${circleId}:${taskId}:${date}`;
}
export function readDraft<F>(key: string): Draft<F> | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Draft<F>) : null;
  } catch {
    return null;
  }
}
export function writeDraft<F>(key: string, draft: Draft<F>) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Storage can be full or blocked. The sheet still works, only the draft is lost.
  }
}
export function removeDraft(key: string) {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Nothing to remove.
  }
}
/** Removes every task draft, for every person. Called at sign-out. */
export function clearTaskDrafts() {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (k?.startsWith(PREFIX)) keys.push(k);
    }
    for (const k of keys) window.sessionStorage.removeItem(k);
    // An older version of this screen used localStorage with a key that had no person in it.
    const old: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k?.startsWith(PREFIX)) old.push(k);
    }
    for (const k of old) window.localStorage.removeItem(k);
  } catch {
    // Storage is blocked: there is nothing stored to clear.
  }
}
