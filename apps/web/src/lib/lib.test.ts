import { describe, expect, it } from 'vitest';
import { countdownLabel, daysUntil, formatLongDate, formatTime } from './dates';
import { buildIcs } from './ics';

// 31 Dec 2026, 09:00 in Rome (UTC+1 in winter)
const CEREMONY = '2026-12-31T08:00:00.000Z';

describe('dates', () => {
  it('formats in the wedding timezone, not the viewer’s', () => {
    expect(formatLongDate(CEREMONY, 'Europe/Rome')).toBe('31 December 2026');
    expect(formatTime(CEREMONY, 'Europe/Rome')).toBe('9:00 am');
    // Same instant, seen from Manila (UTC+8): still the 31st but 4 pm
    expect(formatTime(CEREMONY, 'Asia/Manila')).toBe('4:00 pm');
  });

  it('counts calendar days in the wedding timezone', () => {
    expect(daysUntil(CEREMONY, 'Europe/Rome', new Date('2026-12-11T12:00:00Z'))).toBe(20);
    // 23:30 UTC on the 30th is already the 31st in Rome
    expect(daysUntil(CEREMONY, 'Europe/Rome', new Date('2026-12-30T23:30:00Z'))).toBe(0);
    expect(daysUntil(CEREMONY, 'Europe/Rome', new Date('2027-01-02T12:00:00Z'))).toBe(-2);
  });

  it('labels the countdown', () => {
    expect(countdownLabel(20)).toBe('20 days to go');
    expect(countdownLabel(1)).toBe('Tomorrow!');
    expect(countdownLabel(0)).toBe('Today is the day!');
    expect(countdownLabel(-1)).toBeNull();
  });
});

describe('buildIcs', () => {
  const ics = buildIcs(
    {
      uid: 'evt-1@wedding',
      title: 'Angelina & Brad — Ceremony',
      start: new Date(CEREMONY),
      location: "St. Peter's Basilica, Piazza San Pietro; Vatican City",
      description: 'Line one\nLine two',
    },
    new Date('2026-12-11T00:00:00Z'),
  );

  it('uses CRLF line endings and UTC timestamps', () => {
    expect(ics.split('\r\n')).toContain('DTSTART:20261231T080000Z');
    expect(ics).toContain('DTEND:20261231T100000Z'); // default 2 hours
    expect(ics).toContain('DTSTAMP:20261211T000000Z');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('escapes special characters', () => {
    expect(ics).toContain("LOCATION:St. Peter's Basilica\\, Piazza San Pietro\\; Vatican City");
    expect(ics).toContain('DESCRIPTION:Line one\\nLine two');
  });
});
