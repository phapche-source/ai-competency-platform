/** Lesson text: "## " headings, "- " bullets and paragraphs. Nothing in it is ever treated as HTML. */
export function Md({ text }: { text: string }) {
  const out: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) out.push(<ul key={out.length} className="list-disc space-y-1 pl-5">{list.map((x, i) => <li key={i}>{x}</li>)}</ul>); list = []; };
  for (const line of text.split(/\r?\n/)) {
    const s = line.trim();
    if (s.startsWith("- ")) { list.push(s.slice(2)); continue; }
    flush();
    if (s.startsWith("## ")) out.push(<h4 key={out.length} className="pt-2 font-semibold text-[var(--navy)]">{s.slice(3)}</h4>);
    else if (s) out.push(<p key={out.length}>{s}</p>);
  }
  flush();
  return <div className="space-y-3 leading-relaxed text-slate-700">{out}</div>;
}
