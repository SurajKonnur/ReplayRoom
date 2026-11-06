import type { eventWithTime } from 'rrweb';

export type RecordingStatus = 'recording' | 'complete' | 'interrupted';
export interface SessionRecord {
  id: string;
  tabId: number;
  startedAt: number;
  endedAt?: number;
  origin: string;
  url: string;
  status: RecordingStatus;
  eventCount: number;
  errorCount: number;
  version: string;
}
export interface StoredEvent { sessionId: string; index: number; time: number; event: eventWithTime; }
export type AppMessage =
  | { type: 'START_RECORDING'; tabId: number; url: string }
  | { type: 'STOP_RECORDING'; tabId: number }
  | { type: 'RECORDING_EVENT'; sessionId: string; events: eventWithTime[] }
  | { type: 'GET_STATE'; tabId?: number }
  | { type: 'GET_SESSIONS' }
  | { type: 'GET_SESSION'; sessionId: string }
  | { type: 'DELETE_SESSION'; sessionId: string }
  | { type: 'SESSION_STOPPED'; sessionId: string }
  | { type: 'RECORDING_ERROR'; sessionId: string; message: string };
export interface SessionState { active?: SessionRecord; error?: string; }
