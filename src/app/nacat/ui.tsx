/** Small building blocks shared by the NACAT-O pages (no state, usable on the server). */
export function Field({ label, hint, wide, children }: { label: string; hint?: string; wide?: boolean; children: React.ReactNode }) {
  return <label className={`block text-sm ${wide ? "sm:col-span-2" : ""}`}><span className="font-medium text-slate-700">{label}</span><span className="mt-1 block">{children}</span>{hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}</label>;
}
export function Text({ label, name, value, required, hint, wide, type = "text", ...rest }: { label: string; name: string; value?: string | number | null; hint?: string; wide?: boolean } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value">) {
  return <Field label={required ? `${label} *` : label} hint={hint} wide={wide}><input className="input" name={name} type={type} required={required} defaultValue={value ?? ""} {...rest} /></Field>;
}
export function Area({ label, name, value, required, hint, rows = 3 }: { label: string; name: string; value?: string | null; required?: boolean; hint?: string; rows?: number }) {
  return <Field label={required ? `${label} *` : label} hint={hint} wide><textarea className="input" name={name} rows={rows} required={required} defaultValue={value ?? ""} /></Field>;
}
export function Pick({ label, name, value, options, required, empty, hint, wide }: { label: string; name: string; value?: string | null; options: [string, string][]; required?: boolean; empty?: string; hint?: string; wide?: boolean }) {
  return (
    <Field label={required ? `${label} *` : label} hint={hint} wide={wide}>
      <select className="input" name={name} required={required} defaultValue={value ?? ""}>
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </Field>
  );
}
export function Tick({ label, name, value, checked }: { label: React.ReactNode; name: string; value?: string; checked?: boolean }) {
  return <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" name={name} value={value} defaultChecked={checked} /><span>{label}</span></label>;
}
/** Checkbox list in a box that scrolls when long. */
export function Ticks({ label, name, options, checked = [] }: { label: string; name: string; options: [string, React.ReactNode][]; checked?: string[] }) {
  return (
    <fieldset className="text-sm sm:col-span-2">
      <legend className="font-medium text-slate-700">{label}</legend>
      <div className="mt-1 max-h-56 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-3">
        {options.length ? options.map(([v, l]) => <Tick key={v} name={`${name}[]`} value={v} label={l} checked={checked.includes(v)} />) : <span className="text-slate-400">—</span>}
      </div>
    </fieldset>
  );
}
const TONE = { good: "bg-emerald-50 text-emerald-800", bad: "bg-red-50 text-red-700", warn: "bg-amber-50 text-amber-800", info: "bg-[var(--sky)] text-[var(--blue)]", plain: "bg-slate-100 text-slate-700" };
export type Tone = keyof typeof TONE;
export function Tag({ tone = "plain", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${TONE[tone]}`}>{children}</span>;
}
export const toneOf = (s: string | null | undefined): Tone =>
  !s ? "plain" : ["MET", "ACHIEVED", "PASS", "ACCEPTED", "ACTIVE", "CLOSED", "DONE", "CLEARED", "APPROVED", "OK", "CONCLUDED"].includes(s) ? "good"
  : ["NOT_MET", "NOT_ACHIEVED", "FAIL", "REFUSED", "REJECTED", "SUSPENDED", "ISSUE"].includes(s) ? "bad"
  : ["PARTIAL", "CONDITIONAL", "INSUFFICIENT", "RETURNED", "PENDING", "SUBMITTED"].includes(s) ? "warn" : "plain";
export function Section({ title, lead, aside, children }: { title: string; lead?: string; aside?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="card space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h2 className="text-lg font-semibold text-[var(--navy)]">{title}</h2>{lead && <p className="mt-1 text-sm text-slate-600">{lead}</p>}</div>{aside}</div>
      {children}
    </section>
  );
}
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-slate-500">{children}</p>;
export const Grid = ({ children }: { children: React.ReactNode }) => <div className="grid gap-3 sm:grid-cols-2">{children}</div>;
export const Table = ({ head, children }: { head: string[]; children: React.ReactNode }) => (
  <div className="overflow-x-auto"><table className="tbl"><thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>
);
