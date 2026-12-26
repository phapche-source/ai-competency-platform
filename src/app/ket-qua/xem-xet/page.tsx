import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { dateLocale } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { myCases } from "@/lib/exam/results";
import { ReplyForm } from "./reply-form";

export async function generateMetadata() {
  return { title: `${(await getT()).t("cs.title")} · V-THRIVE` };
}

export default async function MyCases() {
  if (!(await getSessionUser())) redirect("/dang-nhap?next=/ket-qua/xem-xet");
  const [{ t, locale }, cases] = await Promise.all([getT(), myCases()]);
  const at = (d: string) => new Date(d).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold">{t("cs.title")}</h1>
      {!cases.length && <p className="card text-slate-600">{t("cs.none")}</p>}
      {cases.map((c) => (
        <article key={c.id} className="card space-y-4 text-sm">
          <p className="text-slate-600">{t("cs.exam")}: <span className="font-mono">{c.code}</span></p>
          {c.decision ? (
            <div className="space-y-2">
              <h2 className="font-semibold">{t("cs.decision")}: {t(c.status === "upheld" ? "cs.upheld" : "cs.dismissed")}</h2>
              <p className="whitespace-pre-line">{c.decision}</p>
              {c.status === "upheld" && c.appeal_deadline && <p>{t("cs.appeal", { date: new Date(c.appeal_deadline).toLocaleDateString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" }) })}</p>}
            </div>
          ) : <p className="rounded-lg bg-slate-50 px-3 py-2">{t("cs.lead")}</p>}
          <ul className="space-y-3">
            {(c.log ?? []).map((l, i) => (
              <li key={i}><p className="font-medium">{t(l.kind === "REPLY" ? "cs.reply" : "cs.notice")} <span className="font-normal text-slate-500">{at(l.at)}</span></p><p className="whitespace-pre-line">{l.body}</p></li>
            ))}
          </ul>
          {!c.decision && <ReplyForm key={c.log?.length} id={c.id} />}
        </article>
      ))}
    </div>
  );
}
