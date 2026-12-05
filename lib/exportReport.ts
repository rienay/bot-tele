/**
 * Utilitas Export Laporan LPJ (CSV Excel-ready & Cetak/PDF A4)
 */

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '').replace(/\r?\n/g, ' ');
  if (s.includes(',') || s.includes('"') || s.includes(';')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  // UTF-8 BOM agar Excel langsung membaca karakter & kolom dengan benar
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface PrintReportOptions {
  title: string;
  subtitle?: string;
  summaryItems?: Array<{ label: string; value: string }>;
  headers: string[];
  rows: Array<Array<string | number | null | undefined>>;
}

export function printReport(opts: PrintReportOptions): void {
  const win = window.open('', '_blank', 'width=960,height=720');
  if (!win) {
    alert('Pop-up diblokir browser. Izinkan pop-up untuk mencetak laporan PDF.');
    return;
  }

  const now = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(new Date());

  const summaryHtml =
    opts.summaryItems && opts.summaryItems.length > 0
      ? `<div class="summary">${opts.summaryItems
          .map(
            (item) =>
              `<div class="summary-card"><div class="summary-label">${escapeHtml(
                item.label
              )}</div><div class="summary-val">${escapeHtml(item.value)}</div></div>`
          )
          .join('')}</div>`
      : '';

  const theadHtml = `<tr>${opts.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr>`;
  const tbodyHtml = opts.rows
    .map(
      (r) =>
        `<tr>${r.map((cell) => `<td>${escapeHtml(cell ?? '-')}</td>`).join('')}</tr>`
    )
    .join('');

  win.document.open();
  win.document.write(`<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(opts.title)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; margin: 0; font-size: 11px; }
  .header { border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
  .org { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #475569; margin-bottom: 3px; }
  h1 { margin: 0; font-size: 18px; font-weight: 800; color: #0f172a; }
  .sub { font-size: 11px; color: #475569; margin-top: 2px; }
  .meta { font-size: 10px; color: #64748b; text-align: right; white-space: nowrap; }
  .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; margin-bottom: 14px; }
  .summary-card { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; background: #f8fafc; }
  .summary-label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; font-weight: 700; }
  .summary-val { font-size: 13px; font-weight: 800; color: #0f172a; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th { background: #f1f5f9; color: #0f172a; text-align: left; font-weight: 700; font-size: 10px; padding: 7px 8px; border: 1px solid #cbd5e1; }
  td { padding: 6px 8px; border: 1px solid #e2e8f0; vertical-align: top; word-break: break-word; }
  tr:nth-child(even) td { background: #fafafa; }
  .footer { margin-top: 18px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="org">DKC Cilacap · Ini Sanggar</div>
      <h1>${escapeHtml(opts.title)}</h1>
      ${opts.subtitle ? `<div class="sub">${escapeHtml(opts.subtitle)}</div>` : ''}
    </div>
    <div class="meta">Dicetak: ${escapeHtml(now)}</div>
  </div>
  ${summaryHtml}
  <table>
    <thead>${theadHtml}</thead>
    <tbody>${tbodyHtml || '<tr><td colspan="99">Tidak ada data</td></tr>'}</tbody>
  </table>
  <div class="footer">
    <span>Laporan otomatis sistem Ini Sanggar</span>
    <span>Total baris: ${opts.rows.length}</span>
  </div>
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 250); };</script>
</body>
</html>`);
  win.document.close();
}
