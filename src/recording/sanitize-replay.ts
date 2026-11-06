import type { eventWithTime } from 'rrweb';

function isScriptNode(value: unknown): boolean {
  return Boolean(value && typeof value === 'object' && typeof (value as Record<string, unknown>).tagName === 'string' && ((value as Record<string, unknown>).tagName as string).toLowerCase() === 'script');
}

function isBlobUrl(value: unknown): value is string {
  return typeof value === 'string' && /^blob:/i.test(value.trim());
}

function sanitizeAttributes(attributes: Record<string, unknown>, tagName: string): Record<string, unknown> {
  const cleaned = { ...attributes };
  for (const [rawName, value] of Object.entries(cleaned)) {
    const name = rawName.toLowerCase();
    if (name === 'srcdoc' || name === 'crossorigin') { delete cleaned[rawName]; continue; }
    if (['src', 'srcset', 'poster', 'href', 'xlink:href'].includes(name) && isBlobUrl(value)) {
      delete cleaned[rawName]; continue;
    }
    if (name === 'srcset' && typeof value === 'string' && /(?:^|,\s*)blob:/i.test(value)) {
      delete cleaned[rawName]; continue;
    }
    if (name === 'style' && typeof value === 'string') {
      cleaned[rawName] = value.replace(/url\(\s*(['"]?)blob:[^)]*\1\s*\)/gi, 'none');
    }
  }
  if (tagName.toLowerCase() === 'img') delete cleaned.crossorigin;
  return cleaned;
}

function stripScriptNodes(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripScriptNodes).filter((item) => item !== undefined);
  if (!value || typeof value !== 'object') return value;
  const record = value as Record<string, unknown>;
  if (isScriptNode(record) || ('node' in record && isScriptNode(record.node))) return undefined;
  const cleaned: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(record)) {
    if (key === 'attributes' && item && typeof item === 'object' && 'tagName' in record) {
      cleaned[key] = sanitizeAttributes(item as Record<string, unknown>, String(record.tagName));
      continue;
    }
    const safeItem = stripScriptNodes(item);
    if (safeItem !== undefined) cleaned[key] = safeItem;
  }
  return cleaned;
}

/** Remove captured script elements from replay data; replays never run site scripts. */
export function sanitizeReplayEvents(events: eventWithTime[]): eventWithTime[] {
  return events.map((event) => stripScriptNodes(event) as eventWithTime);
}
