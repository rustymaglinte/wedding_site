import { describe, expect, it } from 'vitest';
import { parseGuestCsv, TEMPLATE_CSV } from './guest-csv';

describe('parseGuestCsv', () => {
  it('parses the template', () => {
    const { rows, fileError } = parseGuestCsv(TEMPLATE_CSV);
    expect(fileError).toBeNull();
    expect(rows.map((r) => r.error)).toEqual([null, null, null]);
    expect(rows[0]!.input).toMatchObject({
      householdName: 'The Reyes Family',
      guests: ['Jose Reyes', 'Ana Reyes'],
      allowPlusOne: false,
      email: 'reyes@example.com',
    });
    expect(rows[1]!.input.allowPlusOne).toBe(true);
    expect(rows[2]!.input.householdName).toBe('Emily Blur & Zoe Albana');
  });

  it('accepts flexible headers, BOMs and blank lines; defaults guests to the household', () => {
    const csv = '\uFEFFHousehold Name,E-mail,Plus One\r\n\r\nLola Cruz,LOLA@x.com,Y\r\n';
    const { rows } = parseGuestCsv(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      line: 2,
      error: null,
      input: { householdName: 'Lola Cruz', guests: ['Lola Cruz'], allowPlusOne: true },
    });
  });

  it('reports row problems with spreadsheet line numbers', () => {
    const csv =
      'household,guests,email,code\nGood,A;B,,\n,X,,\nBad email,Y,nope,\nBad code,Z,,ABCD-0000\n';
    const { rows } = parseGuestCsv(csv);
    expect(rows.map((r) => [r.line, r.error?.split(':')[0] ?? null])).toEqual([
      [2, null],
      [3, 'householdName'],
      [4, 'email'],
      [5, 'code'],
    ]);
  });

  it('requires a household column', () => {
    expect(parseGuestCsv('first,last\nAna,Cruz\n').fileError).toMatch(/household/);
  });
});
