import { describe, expect, it } from 'vitest';
import type { eventWithTime } from 'rrweb';
import { correlateErrors } from '../../src/recording/correlation';
import { createBugReport, createSessionExport } from '../../src/recording/report';
import { isAppMessage } from '../../src/shared/messaging';
import { sanitizeReplayEvents } from '../../src/recording/sanitize-replay';
import type { SessionRecord, StoredEvent } from '../../src/shared/types';

describe('error correlation', () => {
  it('returns only recent preceding events for each error', () => {
    const events = [1000, 4000, 20000].map((timestamp) => ({ type: 3, timestamp, data: {} }) as unknown as eventWithTime);
    events.push({ type: 5, timestamp: 5000, data: { tag: 'replayroom:error', payload: { message: 'broken' } } } as unknown as eventWithTime);
    const result = correlateErrors(events, 5000);
    expect(result).toHaveLength(1);
    expect(result[0]?.nearby.map((event) => event.timestamp)).toEqual([1000, 4000]);
  });
});

describe('bug report export', () => {
  it('exports metadata and actual events without serializing tab identifiers', () => {
    const session: SessionRecord = { id: 'local-id', tabId: 52, startedAt: 1000, endedAt: 2000, origin: 'https://example.test', url: 'https://example.test/form', status: 'complete', eventCount: 1, errorCount: 0, version: '0.1.0' };
    const rows: StoredEvent[] = [{ sessionId: session.id, index: 0, time: 1100, event: { type: 2, timestamp: 1100, data: {} } as eventWithTime }];
    const report = createBugReport(session, rows);
    expect(report.events).toHaveLength(1);
    expect(JSON.stringify(report)).not.toContain('tabId');
    expect(report.session.origin).toBe(session.origin);
  });
});

describe('session recording export', () => {
  it('creates a reviewable portable export and removes script nodes', () => {
    const session = { id: 'session-1', tabId: 7, startedAt: 1000, endedAt: 2500, origin: 'https://example.com', url: 'https://example.com/path', status: 'complete' as const, eventCount: 1, errorCount: 0, version: '0.1.0' };
    const event = { type: 2, timestamp: 1000, data: { node: { tagName: 'script', textContent: 'alert(1)' } } } as never;
    const exported = createSessionExport(session, [{ sessionId: session.id, index: 0, time: 1000, event }]);
    expect(exported.format).toBe('replayroom-session');
    expect(exported.session.durationMs).toBe(1500);
    expect(JSON.stringify(exported)).not.toContain('alert(1)');
    expect(exported.privacy.warning).toContain('private information');
  });
});

describe('extension message validation', () => {
  it('rejects malformed recording commands and oversized event batches', () => {
    expect(isAppMessage({ type: 'START_RECORDING', tabId: -1, url: 'file:///private' })).toBe(false);
    expect(isAppMessage({ type: 'DELETE_SESSION', sessionId: '' })).toBe(false);
    expect(isAppMessage({ type: 'RECORDING_EVENT', sessionId: 's', events: [{ type: 2, timestamp: Number.NaN }] })).toBe(false);
  });
});

describe('safe replay input', () => {
  it('removes captured script nodes before passing events to rrweb', () => {
    const event = { type: 2, timestamp: 1, data: { node: { type: 0, childNodes: [{ type: 2, tagName: 'html', childNodes: [{ type: 2, tagName: 'script', attributes: { src: 'https://example.test/app.js' } }, { type: 2, tagName: 'iframe', attributes: { srcdoc: '<script>unsafe()</script>' }, childNodes: [] }, { type: 2, tagName: 'img', attributes: { src: 'blob:https://youtube.com/captured', srcset: 'blob:https://youtube.com/captured 2x', crossorigin: 'anonymous', alt: 'avatar' }, childNodes: [] }, { type: 2, tagName: 'img', attributes: { src: 'https://example.test/avatar.png', alt: 'profile' }, childNodes: [] }, { type: 2, tagName: 'main', childNodes: [] }] }] } } } as unknown as eventWithTime;
    const [safe] = sanitizeReplayEvents([event]);
    expect(JSON.stringify(safe)).not.toContain('script');
    expect(JSON.stringify(safe)).not.toContain('srcdoc');
    expect(JSON.stringify(safe)).not.toContain('blob:');
    expect(JSON.stringify(safe)).not.toContain('crossorigin');
    expect(JSON.stringify(safe)).toContain('https://example.test/avatar.png');
    expect(JSON.stringify(safe)).toContain('main');
    expect(JSON.stringify(event)).toContain('script');
  });
});
