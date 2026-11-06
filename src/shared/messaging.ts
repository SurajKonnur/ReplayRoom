import type { AppMessage } from './types';
export function isAppMessage(value: unknown): value is AppMessage {
  if (!value || typeof value !== 'object') return false;
  const message = value as Record<string, unknown>;
  switch (message.type) {
    case 'GET_STATE': return message.tabId === undefined || (Number.isInteger(message.tabId) && Number(message.tabId) >= 0);
    case 'GET_SESSIONS': return true;
    case 'GET_SESSION': case 'DELETE_SESSION': return typeof message.sessionId === 'string' && message.sessionId.length > 0 && message.sessionId.length <= 100;
    case 'START_RECORDING': return Number.isInteger(message.tabId) && Number(message.tabId) >= 0 && typeof message.url === 'string' && message.url.length <= 4096;
    case 'STOP_RECORDING': return Number.isInteger(message.tabId) && Number(message.tabId) >= 0;
    case 'SESSION_STOPPED': return typeof message.sessionId === 'string' && message.sessionId.length > 0 && message.sessionId.length <= 100;
    case 'RECORDING_ERROR': return typeof message.sessionId === 'string' && message.sessionId.length > 0 && message.sessionId.length <= 100 && typeof message.message === 'string' && message.message.length <= 2000;
    case 'RECORDING_EVENT': return typeof message.sessionId === 'string' && message.sessionId.length > 0 && message.sessionId.length <= 100 && Array.isArray(message.events) && message.events.length <= 500 && message.events.every((event) => Boolean(event && typeof event === 'object' && Number.isFinite(event.timestamp) && Number.isInteger(event.type)));
    default: return false;
  }
}
export async function request<T>(message: AppMessage): Promise<T> {
  const response = await chrome.runtime.sendMessage(message) as { ok: boolean; value?: T; error?: string };
  if (!response?.ok) throw new Error(response?.error ?? 'ReplayRoom could not complete that action.');
  return response.value as T;
}
