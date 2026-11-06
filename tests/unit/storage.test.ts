// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { appendEvents, createSession, deleteSession, finishSession, getSession, listSessions, updateSessionUrl } from '../../src/storage/database';
import type { SessionRecord, StoredEvent } from '../../src/shared/types';
import type { eventWithTime } from 'rrweb';

const session: SessionRecord = { id: 'test-session', tabId: 1, startedAt: 1000, origin: 'https://demo.test', url: 'https://demo.test/form', status: 'recording', eventCount: 0, errorCount: 0, version: '0.1.0' };
async function clearDatabase(): Promise<void> {
  await new Promise<void>((resolve, reject) => { const request = indexedDB.deleteDatabase('replayroom-local'); request.onsuccess = () => resolve(); request.onerror = () => reject(request.error); request.onblocked = () => reject(new Error('Database deletion was blocked.')); });
}
afterEach(clearDatabase);

describe('local session persistence', () => {
  it('creates, batches events, completes, lists, and deletes a session', async () => {
    await createSession({ ...session });
    const row: StoredEvent = { sessionId: session.id, index: 0, time: 1200, event: { type: 5, timestamp: 1200, data: { tag: 'replayroom:error', payload: { message: 'controlled error' } } } as unknown as eventWithTime };
    await appendEvents(session.id, [row]);
    await updateSessionUrl(session.id, 'https://demo.test/next');
    await finishSession(session.id);
    const listed = await listSessions();
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({ status: 'complete', eventCount: 1, errorCount: 1, url: 'https://demo.test/next' });
    const detail = await getSession(session.id);
    expect(detail.events).toEqual([row]);
    await deleteSession(session.id);
    expect(await listSessions()).toEqual([]);
    expect((await getSession(session.id)).events).toEqual([]);
  });
});
