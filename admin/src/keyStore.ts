/**
 * Where the console keeps its sessions' keys (sessionKey.ts): the browser's own database, the only storage that can
 * hold a key without ever showing its bytes. Every call answers rather than throws: a browser that refuses the database
 * (some private windows) leaves the console signing in without a key.
 */
const DATABASE = 'hevalo-console';
const STORE = 'session-keys';
/** Some phones leave the first open after a wake unanswered; the console asks again rather than wait on it. */
const OPEN_TIMEOUT_MS = 3_000;

export interface KeptKey {
  id: string;
  pair: CryptoKeyPair;
  /** when it was made, in milliseconds */
  madeAt: number;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    setTimeout(() => reject(new Error('the key store did not answer')), OPEN_TIMEOUT_MS);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('the key store did not open'));
    request.onblocked = () => reject(new Error('the key store is blocked'));
  });
}

/** One transaction, done when it is committed, so a kept key is there after a reload. */
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | null): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request?.result);
      tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('the key store refused'));
    });
  } finally {
    db.close();
  }
}

/** Keeps a key, and lets go of those made before `olderThan`. False when this browser cannot keep one. */
export async function keepKey(key: KeptKey, olderThan: number): Promise<boolean> {
  try {
    const kept = (await run('readonly', (store) => store.getAll() as IDBRequest<KeptKey[]>)) ?? [];
    await run('readwrite', (store) => {
      for (const old of kept) if (old.madeAt < olderThan) store.delete(old.id);
      store.put(key);
      return null;
    });
    return true;
  } catch {
    return false;
  }
}

/** A kept key, or null when it is gone. A database that fails is asked a second time, since losing the key ends the session. */
export async function findKey(id: string): Promise<KeptKey | null> {
  const look = (): Promise<KeptKey | undefined> => run('readonly', (store) => store.get(id) as IDBRequest<KeptKey | undefined>);
  return (await look().catch(() => look().catch(() => undefined))) ?? null;
}

export async function dropKey(id: string): Promise<void> {
  await run('readwrite', (store) => store.delete(id)).catch(() => undefined);
}
