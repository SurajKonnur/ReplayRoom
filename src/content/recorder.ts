import { record } from 'rrweb';
import type { eventWithTime } from 'rrweb';
import type { AppMessage } from '../shared/types';
import { PRIVACY_OPTIONS } from '../recording/privacy';
import type { ReplayRoomError } from '../recording/errors';

let stopRecording: (() => void) | undefined;
let sessionId: string | undefined;
let buffer: eventWithTime[] = [];
let timer: ReturnType<typeof setInterval> | undefined;
async function flush(): Promise<void> {
  if (!sessionId || buffer.length === 0) return;
  const events = buffer; buffer = [];
  await chrome.runtime.sendMessage({ type: 'RECORDING_EVENT', sessionId, events } satisfies AppMessage).catch(() => undefined);
}
function onPageError(event: ErrorEvent): void {
  if (!sessionId) return;
  const data: ReplayRoomError = { tag: 'replayroom:error', payload: { source: 'error', message: event.message, stack: event.error instanceof Error ? event.error.stack : undefined, name: event.error instanceof Error ? event.error.name : 'Error' } };
  const errorEvent = { type: 5, data, timestamp: Date.now() } as unknown as eventWithTime;
  buffer.push(errorEvent); void flush();
}
function onUnhandledRejection(event: PromiseRejectionEvent): void {
  const reason = event.reason;
  const data: ReplayRoomError = { tag: 'replayroom:error', payload: { source: 'unhandledrejection', message: reason instanceof Error ? reason.message : String(reason), stack: reason instanceof Error ? reason.stack : undefined, name: reason instanceof Error ? reason.name : 'UnhandledRejection' } };
  buffer.push({ type: 5, data, timestamp: Date.now() } as unknown as eventWithTime); void flush();
}
chrome.runtime.onMessage.addListener((message: AppMessage, _sender, sendResponse) => {
  if (message.type === 'GET_STATE') { sendResponse({ ready: true, recording: Boolean(stopRecording) }); return true; }
  if (message.type === 'START_RECORDING' && !stopRecording) {
    sessionId = (message as AppMessage & { sessionId?: string }).sessionId;
    if (!sessionId) return;
    try {
      stopRecording = record({ emit(event) { buffer.push(event); if (buffer.length >= 50) flush(); }, sampling: { mousemove: false, input: 'last' }, slimDOMOptions: { script: true }, ...PRIVACY_OPTIONS });
      timer = setInterval(flush, 1000);
      window.addEventListener('error', onPageError);
      window.addEventListener('unhandledrejection', onUnhandledRejection);
      sendResponse({ ok: true });
    } catch (error) {
      chrome.runtime.sendMessage({ type: 'RECORDING_ERROR', sessionId, message: error instanceof Error ? error.message : 'Recorder failed to start.' } satisfies AppMessage);
      sendResponse({ ok: false });
    }
  } else if (message.type === 'STOP_RECORDING' && stopRecording) {
    stopRecording(); stopRecording = undefined; if (timer) clearInterval(timer); timer = undefined;
    window.removeEventListener('error', onPageError); window.removeEventListener('unhandledrejection', onUnhandledRejection);
    void flush().then(() => { sessionId = undefined; sendResponse({ ok: true }); });
    return true;
  }
  return false;
});
