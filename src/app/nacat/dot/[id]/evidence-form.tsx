"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { FILE_TYPES, GROUPS, MAX_FILE } from "@/lib/nacat/types";
import type { MessageKey } from "@/i18n/config";
import { readForm, useReady } from "../../form";
import { Area, Grid, Pick, Text, Tick, Ticks } from "../../ui";
import { Redactor } from "./redactor";

type Options = [string, string][];

/** Evidence with its metadata, as a file or as a pointer to where it can be seen on site (UC-446, 447). */
export function EvidenceForm({ round, indicators, requests, old }: { round: string; indicators: Options; requests: Options; old: Options }) {
  const { t } = useT();
  const router = useRouter();
  const T = (k: string) => t(k as MessageKey);
  const form = useRef<HTMLFormElement>(null);
  const [cls, setCls] = useState("INTERNAL");
  const [kind, setKind] = useState("FILE");
  const [file, setFile] = useState<File | null>(null);
  const [covered, setCovered] = useState<{ file: File; n: number } | null>(null);
  const ready = useReady();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok?: string; error?: string } | null>(null);
  const secret = cls === "STATE_SECRET";
  const asFile = !secret && kind === "FILE";

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = readForm(e.currentTarget, { p: {} }).p as Record<string, unknown>;
    data.storage_kind = asFile ? "FILE" : "POINTER";
    data.classification = cls;
    if (covered) data.is_redacted = true;
    const body = new FormData();
    body.set("round", round);
    if (asFile) {
      const f = covered?.file ?? file;
      if (!f || !FILE_TYPES.includes(f.type) || f.size > MAX_FILE) return setNote({ error: t("nacat.e.BAD_FILE") });
      body.set("file", f);
    }
    body.set("data", JSON.stringify(data));
    setBusy(true);
    setNote(null);
    const r = await fetch("/api/nacat/tep", { method: "POST", body }).then((x) => x.json() as Promise<{ code?: string; error?: string }>).catch(() => ({ error: t("common.error"), code: undefined }));
    setBusy(false);
    if (r.error || !r.code) return setNote({ error: r.error ?? t("common.error") });
    setNote({ ok: t("nacat.evidenceSaved", { code: r.code }) });
    form.current?.reset();
    setFile(null); setCovered(null); setCls("INTERNAL"); setKind("FILE");
    router.refresh();
  }

  return (
    <form ref={form} onSubmit={send} className="space-y-4">
      <Grid>
        <Text required wide label={t("nacat.evTitle")} name="title" />
        <Pick required label={t("nacat.grp")} name="grp" empty="" options={GROUPS.map((g) => [g, `${g} · ${T(`nacat.groups.${g}`)}`])} />
        <Text required label={t("nacat.evOwner")} name="owner_name" />
        <Text required label={t("nacat.evVersion")} name="version_label" /><Text required label={t("nacat.provenance")} name="provenance" hint={t("nacat.provenanceHint")} />
        <Text type="date" label={t("nacat.observedFrom")} name="observed_from" /><Text type="date" label={t("nacat.observedTo")} name="observed_to" />
        <label className="block text-sm"><span className="font-medium text-slate-700">{t("nacat.classification")} *</span><select className="input mt-1" value={cls} onChange={(e) => setCls(e.target.value)} name="classification">{["PUBLIC", "INTERNAL", "CONFIDENTIAL", "STATE_SECRET"].map((k) => <option key={k} value={k}>{T(`nacat.classes.${k}`)}</option>)}</select></label>
        <Text required label={t("nacat.usage")} name="usage_limits" hint={t("nacat.usageHint")} />
        <Tick name="is_log" label={t("nacat.isLog")} />
      </Grid>
      {secret && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{t("nacat.secretNote")}</p>}
      {cls === "CONFIDENTIAL" && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{t("nacat.confidentialNote")}</p>}
      {!secret && <fieldset className="flex flex-wrap gap-4 text-sm"><legend className="mb-1 font-medium text-slate-700">{t("nacat.how")}</legend>{[["FILE", "nacat.asFile"], ["POINTER", "nacat.asPointer"]].map(([v, l]) => <label key={v} className="flex items-center gap-2"><input type="radio" checked={kind === v} onChange={() => setKind(v)} />{T(l)}</label>)}</fieldset>}
      {asFile ? (
        <div className="space-y-3">
          <label className="block text-sm"><span className="font-medium text-slate-700">{t("nacat.file")} *</span><input type="file" className="input mt-1" accept={FILE_TYPES.join(",")} onChange={(e) => { setFile(e.target.files?.[0] ?? null); setCovered(null); }} /><span className="mt-1 block text-xs text-slate-500">{t("nacat.fileHint")}</span></label>
          {file && /^image\//.test(file.type) && !covered && <Redactor file={file} onDone={(f, n) => setCovered({ file: f, n })} />}
          {covered ? <p className="text-sm text-emerald-800">{t("nacat.redactReady", { n: covered.n })}</p> : <Tick name="is_redacted" label={t("nacat.redacted")} />}
          <Area rows={2} label={t("nacat.redactionNote")} name="redaction_note" />
        </div>
      ) : <Area required label={t("nacat.pointer")} name="pointer" />}
      <Grid>
        <Ticks label={`${t("nacat.indicators")} *`} name="indicator_ids" options={indicators} />
        <Pick label={t("nacat.forRequest")} name="request_id" empty={t("nacat.none")} options={requests} /><Pick label={t("nacat.replaces")} name="supersedes_id" empty={t("nacat.none")} options={old} />
      </Grid>
      {note && <p role="status" className={`rounded-lg px-3 py-2 text-sm ${note.error ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}>{note.error ?? note.ok}</p>}
      <button className="btn disabled:opacity-50" disabled={busy || !ready}>{busy ? t("nacat.uploading") : t("nacat.submitEvidence")}</button>
    </form>
  );
}
