import type { SessionRecord, StoredEvent } from '../shared/types';
import { sanitizeReplayEvents } from './sanitize-replay';

/** A portable, non-executable ReplayRoom recording. Site scripts are removed before export. */
export function createSessionExport(session: SessionRecord, events: StoredEvent[]) {
  const replayEvents = sanitizeReplayEvents(events.map(({ event }) => event));
  return {
    format: 'replayroom-session',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    product: 'ReplayRoom',
    privacy: {
      inputsMaskedAtCapture: true,
      warning: 'Captured page text, URLs, and error messages may contain private information. Review before sharing.',
    },
    session: {
      id: session.id,
      startedAt: new Date(session.startedAt).toISOString(),
      endedAt: session.endedAt ? new Date(session.endedAt).toISOString() : null,
      origin: session.origin,
      status: session.status,
      eventCount: replayEvents.length,
      errorCount: session.errorCount,
      durationMs: Math.max(0, (session.endedAt ?? session.startedAt) - session.startedAt),
      applicationVersion: session.version,
    },
    events: events.map(({ index, time }, position) => ({ index, time, event: replayEvents[position] })),
  };
}

export function createBugReport(session: SessionRecord, events: StoredEvent[]) {
  return { schemaVersion: 1, generatedAt: new Date().toISOString(), product: 'ReplayRoom', session: { id: session.id, startedAt: new Date(session.startedAt).toISOString(), endedAt: session.endedAt ? new Date(session.endedAt).toISOString() : null, origin: session.origin, eventCount: session.eventCount, errorCount: session.errorCount, status: session.status }, environment: { userAgent: navigator.userAgent, language: navigator.language, platform: navigator.platform }, events: events.map(({ index, time, event }) => ({ index, time: new Date(time).toISOString(), type: event.type, data: event.data })) };
}
