import type { eventWithTime } from 'rrweb';
import { isRecordedError } from './errors';
export interface CorrelatedError { event: eventWithTime; nearby: eventWithTime[]; }
export function correlateErrors(events: eventWithTime[], radiusMs = 10_000): CorrelatedError[] {
  return events.filter(isRecordedError).map((event) => ({
    event,
    nearby: events.filter((candidate) => candidate !== event && candidate.timestamp <= event.timestamp && event.timestamp - candidate.timestamp <= radiusMs).slice(-5),
  }));
}
