import Papa from 'papaparse';
import { createInvitationSchema, type CreateInvitationInput } from '@wedding/shared';

/**
 * Parses a guest-list spreadsheet (CSV) into invitations.
 *
 * Columns (header names are flexible, case-insensitive):
 *   household  – required, e.g. "The Reyes Family"
 *   guests     – names separated by ";" (defaults to the household name)
 *   plus_one   – yes / no
 *   email      – optional
 *   code       – optional, only for codes that are already printed
 */

const COLUMNS = {
  householdName: ['household', 'household name', 'household_name', 'party', 'invitation', 'name'],
  guests: ['guests', 'guest names', 'guest_names', 'guest', 'names'],
  allowPlusOne: ['plus_one', 'plus one', 'plusone', 'plus-one', 'allow plus one', 'allow_plus_one'],
  email: ['email', 'e-mail', 'email address', 'email_address'],
  code: ['code', 'invite code', 'invite_code', 'invitation code'],
} as const;

export interface ParsedRow {
  line: number;
  input: CreateInvitationInput;
  error: string | null;
}

export interface ParseResult {
  rows: ParsedRow[];
  /** Problems with the file as a whole (e.g. missing household column). */
  fileError: string | null;
}

const TRUTHY = new Set(['yes', 'y', 'true', '1', 'x', '✓']);

export function parseGuestCsv(text: string): ParseResult {
  const parsed = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim().toLowerCase(),
  });

  const headers = parsed.meta.fields ?? [];
  const find = (aliases: readonly string[]) => aliases.find((a) => headers.includes(a));
  const col = {
    householdName: find(COLUMNS.householdName),
    guests: find(COLUMNS.guests),
    allowPlusOne: find(COLUMNS.allowPlusOne),
    email: find(COLUMNS.email),
    code: find(COLUMNS.code),
  };

  if (!col.householdName) {
    return {
      rows: [],
      fileError: 'The file needs a “household” column. Download the template to see the format.',
    };
  }

  const rows = parsed.data.map((record, index): ParsedRow => {
    const get = (key?: string) => (key ? (record[key] ?? '').trim() : '');
    const householdName = get(col.householdName);
    const guests = get(col.guests)
      .split(/[;\n|]/)
      .map((g) => g.trim())
      .filter(Boolean);
    const code = get(col.code).toUpperCase();
    const input: CreateInvitationInput = {
      householdName,
      guests: guests.length > 0 ? guests : householdName ? [householdName] : [],
      allowPlusOne: TRUTHY.has(get(col.allowPlusOne).toLowerCase()),
      email: get(col.email),
      code: code || undefined,
    };
    const result = createInvitationSchema.safeParse(input);
    const issue = result.success ? null : result.error.issues[0];
    return {
      line: index + 2, // +1 for the header, +1 for 1-based numbering
      input,
      error: issue ? `${issue.path.join('.') || 'row'}: ${issue.message}` : null,
    };
  });

  return { rows, fileError: rows.length === 0 ? 'The file has no guest rows.' : null };
}

export const TEMPLATE_CSV =
  'household,guests,plus_one,email,code\r\n' +
  'The Reyes Family,Jose Reyes; Ana Reyes,no,reyes@example.com,\r\n' +
  'Matt Dymon,Matt Dymon,yes,,\r\n' +
  '"Emily Blur & Zoe Albana",Emily Blur; Zoe Albana,no,,\r\n';
