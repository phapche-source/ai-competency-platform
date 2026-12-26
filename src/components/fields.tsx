/** Labelled inputs shared by the newer forms. */
type Base = { label: string; name: string; hint?: string; className?: string };

export function Field({ label, name, hint, className, ...rest }: Base & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={`block text-sm ${className ?? ""}`}>
      <span className="font-medium text-slate-700">{label}{rest.required && <span className="text-red-600"> *</span>}</span>
      <input name={name} maxLength={300} {...rest} className="input mt-1" />
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function Area({ label, name, hint, className, ...rest }: Base & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className={`block text-sm ${className ?? ""}`}>
      <span className="font-medium text-slate-700">{label}{rest.required && <span className="text-red-600"> *</span>}</span>
      <textarea name={name} rows={3} {...rest} className="input mt-1" />
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function Pick({ label, name, hint, className, options, empty, ...rest }: Base & { options: { value: string; label: string }[]; empty?: string } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label className={`block text-sm ${className ?? ""}`}>
      <span className="font-medium text-slate-700">{label}{rest.required && <span className="text-red-600"> *</span>}</span>
      <select name={name} {...rest} className="input mt-1">
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function Ticks({ label, name, options, checked = [], className }: { label: string; name: string; options: { value: string; label: string }[]; checked?: string[]; className?: string }) {
  return (
    <fieldset className={`text-sm ${className ?? ""}`}>
      <legend className="font-medium text-slate-700">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
        {options.map((o) => (
          <label key={o.value} className="inline-flex items-center gap-1.5"><input type="checkbox" name={name} value={o.value} defaultChecked={checked.includes(o.value)} />{o.label}</label>
        ))}
      </div>
    </fieldset>
  );
}

const TONE = { good: "!bg-emerald-100 !text-emerald-800", warn: "!bg-amber-100 !text-amber-800", bad: "!bg-red-100 !text-red-800", plain: "" };
export function Badge({ tone = "plain", children }: { tone?: keyof typeof TONE; children: React.ReactNode }) {
  return <span className={`badge ${TONE[tone]}`}>{children}</span>;
}

export const FRAMEWORKS = ["F1", "F2", "F3", "F4", "F5", "F6"].map((f) => ({ value: f, label: f }));
/** yyyy-mm-dd or a timestamp as dd/mm/yyyy. */
export const vnDate = (d: string | null | undefined) => (d ? (d.length > 10 ? new Date(d).toLocaleDateString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" }) : d.split("-").reverse().join("/")) : "—");
