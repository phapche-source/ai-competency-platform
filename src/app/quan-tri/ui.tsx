import type { ReactNode } from "react";

export function PageHead({ title, lead, children }: { title: string; lead?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-bold">{title}</h1>
        {lead && <p className="mt-1 text-sm text-slate-600">{lead}</p>}
      </div>
      {children}
    </div>
  );
}

const TONE = { green: "!bg-emerald-100 !text-emerald-800", amber: "!bg-amber-100 !text-amber-800", red: "!bg-red-100 !text-red-800", grey: "" };
export function Badge({ tone = "grey", children }: { tone?: keyof typeof TONE; children: ReactNode }) {
  return <span className={`badge ${TONE[tone]}`}>{children}</span>;
}

/** A table in a card, with a line of text when it is empty. */
export function Table({ head, empty, children }: { head: ReactNode[]; empty: string | false; children: ReactNode }) {
  if (empty) return <p className="card text-sm text-slate-500">{empty}</p>;
  return (
    <div className="card overflow-x-auto p-0 sm:p-0">
      <table className="tbl"><thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table>
    </div>
  );
}
