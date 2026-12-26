import { dateLocale } from "@/i18n/config";
import Link from "next/link";
import { getT } from "@/i18n/server";
import { outcome, type MyPracticalResult } from "@/lib/exam/results";

const r1 = (n: unknown) => Math.round(Number(n) * 10) / 10;

function Step({ state, title, note }: { state: "done" | "now" | "todo"; title: string; note?: string | null }) {
  const dot = state === "done" ? "bg-emerald-600 text-white" : state === "now" ? "bg-[var(--brand)] text-white animate-pulse" : "bg-slate-200 text-slate-500";
  return (
    <li className="flex flex-1 items-start gap-2 sm:flex-col sm:items-center sm:text-center">
      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${dot}`}>{state === "done" ? "✓" : state === "now" ? "…" : "•"}</span>
      <span>
        <span className={`block text-sm ${state === "todo" ? "text-slate-400" : "font-medium"}`}>{title}</span>
        {note && <span className="block text-xs text-slate-500">{note}</span>}
      </span>
    </li>
  );
}

/** Candidate-facing status and score sheet of one submitted practical session. */
export async function PracticalResult({ r }: { r: MyPracticalResult }) {
  const { t, locale } = await getT();
  const f = r.final ?? {};
  const out = outcome(r.final);
  const tasks = f.tasks ?? [];
  const parts = tasks.length + (f.part1?.fr_max ? 1 : 0);
  const partsDone = tasks.filter((x) => ["FINAL", "MARKED"].includes(x.state ?? "")).length + (f.part1?.fr_max && f.part1.fr_state === "FINAL" ? 1 : 0);
  const signed = r.signatures ?? 0;
  const cred = r.credential;
  const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" }) : "");
  const waitingBoard = f.state === "AWAITING_BOARD"; // marked, marks stay hidden until the board has signed
  const ratingDone = f.state === "FINAL" || waitingBoard;
  const boardDone = !!r.decided || signed >= 2;

  const outText = {
    pending: t(waitingBoard ? "ops.pracWaitBoard" : "pres.outPending"), third: t("pres.outThird"),
    pass: t(r.decided ? "pres.outPassDecided" : "pres.outPass", { level: f.proposed_level ?? r.level }),
    fail: t("pres.outFail", { level: r.level }), critical: t("pres.outCritical"),
  }[out];
  const outCls = { pending: "bg-slate-50 text-slate-700", third: "bg-amber-50 text-amber-800", pass: "bg-emerald-50 text-emerald-800", fail: "bg-red-50 text-red-800", critical: "bg-red-50 text-red-800" }[out];

  return (
    <section className="card space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">
          {t("pres.title")} · {r.population ? `${r.population} · ` : ""}{r.level}
          {r.test_only && <span className="badge ml-2 align-middle">{t("pres.test")}</span>}
        </h2>
        <span className="text-xs text-slate-500">{r.session_code}{r.submitted_at ? ` · ${t("pres.submittedAt", { time: fmt(r.submitted_at) })}` : ""}</span>
      </div>

      <ol className="flex flex-col gap-3 sm:flex-row sm:gap-2">
        <Step state="done" title={t("pres.stepSubmitted")} />
        <Step state={ratingDone ? "done" : "now"} title={t("pres.stepRating")} note={parts ? t("pres.ratingProgress", { done: partsDone, total: parts }) : null} />
        <Step state={boardDone ? "done" : ratingDone ? "now" : "todo"} title={t("pres.stepBoard")} note={ratingDone ? t("pres.boardProgress", { n: signed }) : null} />
        <Step state={cred?.credential_code && cred.status !== "BLOCKED_BY_RELEASE_GATE" ? "done" : boardDone && out === "pass" ? "now" : "todo"} title={t("pres.stepCredential")} />
      </ol>

      <p className={`rounded-lg px-3 py-2 text-sm ${outCls}`}>{outText}</p>

      <table className="tbl">
        <tbody>
          {f.part1 && (
            <tr>
              <td>
                {t("pres.part1")}
                <div className="text-xs text-slate-500">
                  {f.part1.mcq_total ? t("pres.part1Detail", { c: f.part1.mcq_correct ?? 0, t: f.part1.mcq_total }) : null}
                  {f.part1.fr_max ? ` · ${f.part1.fr_state === "FINAL" ? t("pres.part1Free", { p: r1(f.part1.fr_points ?? 0), m: r1(f.part1.fr_max) }) : t("pres.part1FreeWait")}` : null}
                </div>
              </td>
              <td className="text-right">{f.part1.marks ? t("pres.points", { p: f.part1.points != null ? r1(f.part1.points) : "—", m: r1(f.part1.marks) }) : "—"}</td>
            </tr>
          )}
          {tasks.map((x) => (
            <tr key={x.seq}>
              <td>
                {t("pres.task", { n: x.seq })}
                <span className="ml-1 text-xs text-slate-500">· {x.status === "submitted" ? t("pres.taskSubmitted") : t("pres.taskOpen")}</span>
              </td>
              <td className="text-right">
                {x.state === "MARKED" ? <span className="text-slate-500">{t("ops.pracMarked")}</span> : x.state === "FINAL" ? t("pres.points", { p: r1(x.points ?? 0), m: r1(x.marks ?? 0) })
                  : <span className="text-slate-500">{x.state === "AWAITING_THIRD_RATER" ? t("pres.third") : t("pres.pending")}</span>}
              </td>
            </tr>
          ))}
          <tr className="font-semibold">
            <td>{t("pres.total")}{f.pass_threshold_pct != null && <div className="text-xs font-normal text-slate-500">{t("pres.threshold", { pct: f.pass_threshold_pct })}</div>}</td>
            <td className="text-right">
              {ratingDone && f.total_marks ? <>{t("pres.points", { p: r1(f.points ?? 0), m: r1(f.total_marks) })}<div className="text-xs">{t("pres.pct", { pct: r1(f.percent ?? 0) })}</div></> : "—"}
            </td>
          </tr>
        </tbody>
      </table>

      {f.marks_status === "PENDING_USAII" && <p className="text-xs text-amber-700">{t("pres.marksPending")}</p>}
      {(out === "fail" || out === "critical") && <p className="text-xs text-slate-500">{t("pres.noAutoLower")}</p>}
      {r.test_only ? <p className="text-xs text-slate-500">{t("pres.testNote")}</p>
        : out === "pass" && (
          <p className="text-sm">
            {cred?.credential_code && cred.status !== "BLOCKED_BY_RELEASE_GATE" ? t("pres.credIssued", { code: cred.credential_code })
              : cred?.status === "BLOCKED_BY_RELEASE_GATE" ? t("pres.credBlocked") : t("pres.credNone")}
            {" "}<Link className="text-[var(--brand)] underline" href="/chung-chi">{t("pres.viewCred")}</Link>
          </p>
        )}
    </section>
  );
}
