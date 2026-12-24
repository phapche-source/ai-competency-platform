import type { LegalDoc } from "@/lib/legal/content";

export function LegalPage({ doc }: { doc: LegalDoc }) {
  return (
    <article className="mx-auto max-w-3xl space-y-5">
      <header>
        <h1 className="text-2xl font-bold">{doc.title}</h1>
        <p className="text-sm text-slate-500">{doc.updated}</p>
      </header>
      <p className="text-slate-700">{doc.intro}</p>
      {doc.sections.map((s) => (
        <section key={s.h} className="space-y-2">
          <h2 className="text-lg font-semibold">{s.h}</h2>
          {s.p.map((x) => <p key={x} className="text-slate-700">{x}</p>)}
        </section>
      ))}
    </article>
  );
}
