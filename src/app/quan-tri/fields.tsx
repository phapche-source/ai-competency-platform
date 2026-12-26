/** Labelled inputs shared by the admin forms. */
type Base = { label: string; name: string; value?: string | number | null; required?: boolean; hint?: string; className?: string };

export function Field({ label, name, value, required, hint, className = "", type = "text", ...rest }: Base & { type?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "name" | "type" | "className">) {
  return (
    <label className={`block text-sm ${className}`}>{label}{required && <span className="text-red-600"> *</span>}
      <input {...rest} type={type} name={name} defaultValue={value ?? ""} required={required} className="input mt-1" />
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function Area({ label, name, value, required, hint, className = "", rows = 3 }: Base & { rows?: number }) {
  return (
    <label className={`block text-sm ${className}`}>{label}{required && <span className="text-red-600"> *</span>}
      <textarea name={name} defaultValue={value ?? ""} required={required} rows={rows} className="input mt-1" />
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export type Option = string | { value: string; label: string };
/** `empty` adds a first choice with no value, for example "All". */
export function Choice({ label, name, value, required, hint, className = "", options, empty }: Base & { options: Option[]; empty?: string }) {
  return (
    <label className={`block text-sm ${className}`}>{label}{required && <span className="text-red-600"> *</span>}
      <select name={name} defaultValue={value ?? ""} required={required} className="input mt-1">
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map((o) => (typeof o === "string" ? { value: o, label: o } : o)).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function Hidden(values: Record<string, string | number | null | undefined>) {
  return <>{Object.entries(values).map(([k, v]) => <input key={k} type="hidden" name={k} value={v ?? ""} />)}</>;
}
