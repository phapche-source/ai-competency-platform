/** Plain bars for one measure: every value is written next to its bar, so the chart is also its own table. */
export type BarRow = { label: string; value: number; text?: string };

export function Bars({ rows, max, unit = "" }: { rows: BarRow[]; max?: number; unit?: string }) {
  const top = Math.max(max ?? 0, ...rows.map((r) => r.value), 1);
  return (
    <table className="w-full text-sm">
      <tbody>
        {rows.map((r) => (
          <tr key={r.label} title={`${r.label}: ${r.text ?? r.value}${unit}`} className="group">
            <th scope="row" className="w-2/5 max-w-48 py-1.5 pr-3 text-left font-normal text-slate-600">{r.label}</th>
            <td className="py-1.5">
              <div className="flex items-center gap-2">
                <div className="h-3 min-w-px rounded-r bg-[var(--brand)] transition group-hover:brightness-90" style={{ width: `${(82 * r.value) / top}%` }} />
                <span className="shrink-0 font-medium tabular-nums text-slate-800">{r.text ?? r.value}{unit}</span>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** One column per month. Values show on hover and for screen readers; the highest and the latest are always written. */
export function Columns({ rows, label }: { rows: BarRow[]; label: string }) {
  const top = Math.max(...rows.map((r) => r.value), 1);
  const peak = rows.findIndex((r) => r.value === Math.max(...rows.map((x) => x.value)));
  return (
    <div className="overflow-x-auto">
      <ol aria-label={label} className="flex h-44 min-w-full items-end gap-1 border-b border-slate-200" style={{ width: rows.length > 14 ? rows.length * 44 : undefined }}>
        {rows.map((r, i) => (
          <li key={r.label} tabIndex={0} aria-label={`${r.label}: ${r.text ?? r.value}`} className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end outline-none">
            <span className={`mb-1 text-xs tabular-nums text-slate-700 ${r.value > 0 && (i === peak || i === rows.length - 1) ? "" : "opacity-0 group-hover:opacity-100 group-focus:opacity-100"}`}>{r.text ?? r.value}</span>
            <div className="w-full max-w-7 rounded-t bg-[var(--brand)] transition group-hover:brightness-90" style={{ height: `${(78 * r.value) / top}%` }} />
          </li>
        ))}
      </ol>
      <div aria-hidden className="flex min-w-full gap-1 pt-1 text-xs text-slate-500" style={{ width: rows.length > 14 ? rows.length * 44 : undefined }}>
        {rows.map((r, i) => <span key={r.label} className={`min-w-0 flex-1 text-center ${i % 2 && rows.length > 8 ? "max-sm:invisible" : ""}`}>{r.label}</span>)}
      </div>
    </div>
  );
}

export function Stats({ items }: { items: { label: string; value: string | number; note?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {items.map((x) => (
        <div key={x.label} className="card !p-4">
          <dt className="text-xs text-slate-500">{x.label}</dt>
          <dd className="mt-1 text-2xl font-semibold text-[var(--navy)]">{x.value}</dd>
          {x.note && <dd className="mt-1 text-xs text-slate-500">{x.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
