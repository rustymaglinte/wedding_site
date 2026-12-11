import { useState, type ChangeEvent } from 'react';
import clsx from 'clsx';
import { Button, FormAlert } from '../../../components/ui/form';
import { ApiError } from '../../../lib/api';
import { useImportInvitations } from '../api';
import { parseGuestCsv, TEMPLATE_CSV, type ParseResult } from './guest-csv';

function downloadText(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}

export function ImportGuests({ weddingId, onDone }: { weddingId: string; onDone: () => void }) {
  const importMutation = useImportInvitations(weddingId);
  const [fileName, setFileName] = useState<string | null>(null);
  const [result, setResult] = useState<ParseResult | null>(null);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    importMutation.reset();
    if (!file) return;
    setFileName(file.name);
    setResult(parseGuestCsv(await file.text()));
  }

  const rows = result?.rows ?? [];
  const invalid = rows.filter((r) => r.error);
  const guestCount = rows.reduce((n, r) => n + r.input.guests.length, 0);
  const canImport = rows.length > 0 && invalid.length === 0 && !result?.fileError;

  return (
    <div className="space-y-6">
      <ol className="list-decimal space-y-1 pl-5 text-sm leading-relaxed text-muted">
        <li>
          Fill in a spreadsheet with one row per household:{' '}
          <button
            type="button"
            className="font-semibold text-ink underline underline-offset-4"
            onClick={() => downloadText('guest-list-template.csv', TEMPLATE_CSV)}
          >
            download the template
          </button>
          .
        </li>
        <li>
          Separate several guests in one household with a semicolon:{' '}
          <code>Jose Reyes; Ana Reyes</code>.
        </li>
        <li>Save it as CSV (in Google Sheets: File → Download → CSV) and choose it below.</li>
        <li>
          Codes are generated automatically unless you fill in the <code>code</code> column.
        </li>
      </ol>

      <label className="block cursor-pointer rounded-2xl border-2 border-dashed border-rule/50 px-6 py-8 text-center transition-colors hover:bg-ivory has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink">
        <input
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={(e) => void onFile(e)}
        />
        <span className="font-semibold">{fileName ?? 'Choose a CSV file'}</span>
        <span className="mt-1 block text-sm text-muted">
          {fileName ? 'Choose a different file' : 'Click to browse'}
        </span>
      </label>

      {result?.fileError && <FormAlert>{result.fileError}</FormAlert>}

      {rows.length > 0 && (
        <>
          <p className="text-sm" aria-live="polite">
            <strong>{rows.length}</strong> households, <strong>{guestCount}</strong> guests
            {invalid.length > 0 && (
              <span className="text-danger">
                {' '}
                · {invalid.length} rows need fixing before importing
              </span>
            )}
          </p>
          <div className="relative max-h-80 overflow-auto rounded-xl border border-frame">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-panel text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2">
                    Line
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Household
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Guests
                  </th>
                  <th scope="col" className="px-3 py-2">
                    +1
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Code
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-frame">
                {rows.map((r) => (
                  <tr key={r.line} className={clsx(r.error && 'bg-rose-50')}>
                    <td className="px-3 py-2 tabular-nums text-muted">{r.line}</td>
                    <td className="px-3 py-2">
                      {r.input.householdName || <em className="text-muted">missing</em>}
                      {r.error && (
                        <span className="mt-1 block text-xs font-semibold text-danger">
                          {r.error}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">{r.input.guests.join(', ')}</td>
                    <td className="px-3 py-2">{r.input.allowPlusOne ? 'Yes' : '—'}</td>
                    <td className="px-3 py-2 font-mono text-xs">{r.input.code ?? 'auto'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {importMutation.error && (
        <FormAlert>
          {importMutation.error instanceof ApiError
            ? importMutation.error.message
            : 'Import failed'}{' '}
          Nothing was imported; fix the file and try again.
        </FormAlert>
      )}

      <div className="flex justify-end gap-3">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button
          type="button"
          variant="solid"
          disabled={!canImport || importMutation.isPending}
          onClick={() =>
            importMutation.mutate({ rows: rows.map((r) => r.input) }, { onSuccess: onDone })
          }
        >
          {importMutation.isPending ? 'Importing…' : `Import ${rows.length || ''} households`}
        </Button>
      </div>
    </div>
  );
}
