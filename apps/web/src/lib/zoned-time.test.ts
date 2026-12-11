import { describe, expect, it } from 'vitest';
import { isoToZonedLocal, zonedLocalToIso } from './zoned-time';

describe('zoned time conversion', () => {
  it.each([
    // [timezone, wall clock, UTC instant]
    ['Europe/Rome', '2026-12-24T23:59', '2026-12-24T22:59:00.000Z'], // winter, UTC+1
    ['Europe/Rome', '2026-07-01T12:00', '2026-07-01T10:00:00.000Z'], // summer, UTC+2
    ['Asia/Manila', '2026-12-31T09:00', '2026-12-31T01:00:00.000Z'], // UTC+8, no DST
    ['America/New_York', '2026-03-08T03:30', '2026-03-08T07:30:00.000Z'], // just after spring-forward
    ['America/New_York', '2026-11-01T00:30', '2026-11-01T04:30:00.000Z'], // before fall-back
    ['UTC', '2026-01-01T00:00', '2026-01-01T00:00:00.000Z'],
  ])('%s %s ⇄ %s', (tz, local, iso) => {
    expect(zonedLocalToIso(local, tz)).toBe(iso);
    expect(isoToZonedLocal(iso, tz)).toBe(local);
  });

  it('rejects malformed input', () => {
    expect(() => zonedLocalToIso('24/12/2026', 'UTC')).toThrow();
  });
});
