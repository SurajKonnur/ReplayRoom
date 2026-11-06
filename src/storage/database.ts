import type { SessionRecord, StoredEvent } from '../shared/types';
import { isRecordedError } from '../recording/errors';

const DB_NAME = 'replayroom-local';
const DB_VERSION = 1;
export function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('sessions', { keyPath: 'id' }).createIndex('startedAt', 'startedAt');
      const events = db.createObjectStore('events', { keyPath: ['sessionId', 'index'] });
      events.createIndex('sessionId', 'sessionId');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open local session storage.'));
  });
}
function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
}
function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
}
export async function createSession(session: SessionRecord): Promise<void> {
  const db = await openDatabase(); const tx = db.transaction('sessions', 'readwrite'); tx.objectStore('sessions').add(session); await transactionDone(tx); db.close();
}
export async function appendEvents(sessionId: string, events: StoredEvent[]): Promise<void> {
  if (!events.length) return;
  const db = await openDatabase(); const tx = db.transaction(['events', 'sessions'], 'readwrite'); const store = tx.objectStore('events');
  events.forEach((event) => store.put(event));
  const metaStore = tx.objectStore('sessions'); const meta = await requestResult(metaStore.get(sessionId)) as SessionRecord | undefined;
  if (!meta) { tx.abort(); db.close(); throw new Error('The recording session no longer exists.'); }
  meta.eventCount += events.length; meta.errorCount += events.filter(({ event }) => isRecordedError(event)).length;
  metaStore.put(meta); await transactionDone(tx); db.close();
}
export async function finishSession(sessionId: string, status: 'complete' | 'interrupted' = 'complete'): Promise<void> {
  const db = await openDatabase(); const tx = db.transaction('sessions', 'readwrite'); const store = tx.objectStore('sessions');
  const meta = await requestResult(store.get(sessionId)) as SessionRecord | undefined;
  if (meta) { meta.status = status; meta.endedAt = Date.now(); store.put(meta); }
  await transactionDone(tx); db.close();
}
export async function updateSessionUrl(sessionId: string, url: string): Promise<void> {
  const db = await openDatabase(); const tx = db.transaction('sessions', 'readwrite'); const store = tx.objectStore('sessions');
  const meta = await requestResult(store.get(sessionId)) as SessionRecord | undefined;
  if (meta) { meta.url = url; store.put(meta); }
  await transactionDone(tx); db.close();
}
export async function listSessions(): Promise<SessionRecord[]> {
  const db = await openDatabase(); const tx = db.transaction('sessions', 'readonly'); const rows = await requestResult(tx.objectStore('sessions').getAll()) as SessionRecord[]; db.close();
  return rows.sort((a, b) => b.startedAt - a.startedAt);
}
export async function getSession(id: string): Promise<{ session?: SessionRecord; events: StoredEvent[] }> {
  const db = await openDatabase(); const tx = db.transaction(['sessions', 'events'], 'readonly');
  const session = await requestResult(tx.objectStore('sessions').get(id)) as SessionRecord | undefined;
  const events = await requestResult(tx.objectStore('events').index('sessionId').getAll(id)) as StoredEvent[];
  db.close(); return { session, events: events.sort((a, b) => a.index - b.index) };
}
export async function deleteSession(id: string): Promise<void> {
  const db = await openDatabase(); const tx = db.transaction(['sessions', 'events'], 'readwrite'); tx.objectStore('sessions').delete(id);
  const cursor = tx.objectStore('events').index('sessionId').openKeyCursor(IDBKeyRange.only(id));
  cursor.onsuccess = () => { if (cursor.result) { tx.objectStore('events').delete(cursor.result.primaryKey); cursor.result.continue(); } };
  await transactionDone(tx); db.close();
}
