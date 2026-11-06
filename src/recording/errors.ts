import type { eventWithTime } from 'rrweb';
export interface ReplayRoomError { tag: 'replayroom:error'; payload: { source: string; message: string; stack?: string; name: string } }
export function isRecordedError(event: eventWithTime): boolean {
  if (event.type !== 5 || !event.data || typeof event.data !== 'object') return false;
  return (event.data as { tag?: unknown }).tag === 'replayroom:error';
}
export function errorMessage(event: eventWithTime): string {
  if (!isRecordedError(event)) return 'JavaScript error';
  const payload = (event.data as ReplayRoomError).payload;
  return typeof payload?.message === 'string' ? payload.message : 'JavaScript error';
}
