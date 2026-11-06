import type { AppMessage, SessionRecord, SessionState } from '../shared/types';
import { appendEvents, createSession, deleteSession, finishSession, getSession, listSessions, updateSessionUrl } from '../storage/database';
import { isRecordedError } from '../recording/errors';
import { isAppMessage } from '../shared/messaging';

const ACTIVE_KEY = 'replayroom.active';
const tabMessage = (tabId: number, message: AppMessage & { sessionId?: string }) => chrome.tabs.sendMessage(tabId, message);
async function getActive(): Promise<SessionRecord | undefined> { return (await chrome.storage.session.get(ACTIVE_KEY))[ACTIVE_KEY] as SessionRecord | undefined; }
async function setActive(session?: SessionRecord): Promise<void> { if (session) await chrome.storage.session.set({ [ACTIVE_KEY]: session }); else await chrome.storage.session.remove(ACTIVE_KEY); }
async function ensureRecorder(tabId: number): Promise<void> {
  try { await chrome.tabs.sendMessage(tabId, { type: 'GET_STATE' }); }
  catch { await chrome.scripting.executeScript({ target: { tabId }, files: ['src/content/recorder.js'] }); }
}
async function handle(message: AppMessage, sender: chrome.runtime.MessageSender): Promise<unknown> {
  switch (message.type) {
    case 'GET_STATE': {
      const active = await getActive();
      return { active: active && (message.tabId === undefined || active.tabId === message.tabId) ? active : undefined } satisfies SessionState;
    }
    case 'START_RECORDING': {
      if (await getActive()) throw new Error('Another recording is already in progress. Stop it before starting a new one.');
      const parsed = new URL(message.url);
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('ReplayRoom can record ordinary http and https pages only.');
      const session: SessionRecord = { id: crypto.randomUUID(), tabId: message.tabId, startedAt: Date.now(), origin: parsed.origin, url: `${parsed.origin}${parsed.pathname}`, status: 'recording', eventCount: 0, errorCount: 0, version: chrome.runtime.getManifest().version };
      await createSession(session);
      await setActive(session);
      try { await ensureRecorder(message.tabId); await tabMessage(message.tabId, { type: 'START_RECORDING', tabId: message.tabId, url: message.url, sessionId: session.id }); return { active: session }; }
      catch (error) { await finishSession(session.id, 'interrupted'); await setActive(); throw new Error(error instanceof Error ? error.message : 'Could not start recording.'); }
    }
    case 'STOP_RECORDING': {
      const active = await getActive(); if (!active || active.tabId !== message.tabId) return { ok: true };
      await tabMessage(message.tabId, { type: 'STOP_RECORDING', tabId: message.tabId }).catch(() => undefined);
      await finishSession(active.id); await setActive(); return { ok: true };
    }
    case 'RECORDING_EVENT': {
      const active = await getActive(); if (!active || active.id !== message.sessionId || sender.tab?.id !== active.tabId) return { ignored: true };
      const count = active.eventCount;
      await appendEvents(active.id, message.events.map((event, index) => ({ sessionId: active.id, index: count + index, time: event.timestamp, event })));
      active.eventCount += message.events.length; active.errorCount += message.events.filter(isRecordedError).length; await setActive(active); return { ok: true };
    }
    case 'RECORDING_ERROR': { const active = await getActive(); if (active?.id === message.sessionId) { await finishSession(active.id, 'interrupted'); await setActive(); } return { ok: true }; }
    case 'GET_SESSIONS': return listSessions();
    case 'GET_SESSION': return getSession(message.sessionId);
    case 'DELETE_SESSION': await deleteSession(message.sessionId); return { ok: true };
    case 'SESSION_STOPPED': return { ok: true };
  }
}
chrome.runtime.onMessage.addListener((rawMessage: unknown, sender, sendResponse) => {
  if (!isAppMessage(rawMessage)) { sendResponse({ ok: false, error: 'Invalid ReplayRoom message.' }); return false; }
  const message = rawMessage;
  void handle(message, sender).then((value) => sendResponse({ ok: true, value })).catch((error: unknown) => sendResponse({ ok: false, error: error instanceof Error ? error.message : 'ReplayRoom encountered an error.' }));
  return true;
});
chrome.runtime.onStartup.addListener(() => {
  void getActive().then(async (active) => { if (active) { await finishSession(active.id, 'interrupted'); await setActive(); } });
});
chrome.tabs.onRemoved.addListener((tabId) => {
  void getActive().then(async (active) => { if (active?.tabId === tabId) { await finishSession(active.id, 'interrupted'); await setActive(); } });
});
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete' || !tab.url) return;
  void getActive().then(async (active) => {
    if (!active || active.tabId !== tabId) return;
    let parsed: URL;
    try { parsed = new URL(tab.url!); } catch { return; }
    if (parsed.origin !== active.origin) {
      await finishSession(active.id, 'interrupted'); await setActive(); return;
    }
    active.url = `${parsed.origin}${parsed.pathname}`;
    await updateSessionUrl(active.id, active.url); await setActive(active);
    try {
      await ensureRecorder(tabId);
      await tabMessage(tabId, { type: 'START_RECORDING', tabId, url: tab.url!, sessionId: active.id });
    } catch {
      await finishSession(active.id, 'interrupted'); await setActive();
    }
  });
});
