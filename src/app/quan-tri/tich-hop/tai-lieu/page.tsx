import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { requireRole } from "@/lib/auth";
import { LEARNER_COLUMNS } from "@/lib/integration/learners";
import { PageHead } from "../../ui";
import { API_VIEW, EVENTS } from "../shared";

const CALLS: [string, string, MessageKey][] = [
  ["GET", "/api/v1/me", "ig.doc.me"], ["GET", "/api/v1/candidates?since=2027-01-01T00:00:00Z&limit=100", "ig.doc.candidates"], ["GET", "/api/v1/results?since=…", "ig.doc.results"],
  ["GET", "/api/v1/learners", "ig.doc.learners"], ["POST", "/api/v1/learners", "ig.doc.push"],
];
const Code = ({ children }: { children: string }) => <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">{children}</pre>;

export default async function Page() {
  await requireRole(API_VIEW);
  const { t } = await getT();
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "https://thi.aivac.com.vn";
  return (
    <div className="space-y-6 text-sm">
      <PageHead title={t("ig.docTitle")} lead={t("ig.docLead")} />
      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">{t("ig.docApi")}</h2>
        <p>{t("ig.docAuth")}</p>
        <Code>{`curl -H "Authorization: Bearer aivac_live_…" ${base}/api/v1/me`}</Code>
        <table className="tbl"><tbody>{CALLS.map(([m, p, k]) => <tr key={m + p}><td className="break-all font-mono text-xs">{m} {p}</td><td>{t(k)}</td></tr>)}</tbody></table>
        <p>{t("ig.docPage")}</p>
        <p>{t("ig.docErrors")}</p>
        <h3 className="font-semibold">POST /api/v1/learners</h3>
        <Code>{JSON.stringify({ dry_run: true, full: false, learners: [{ external_id: "HS0001", full_name: "Nguyễn Văn Mẫu", email: "hs0001@truong.edu.vn", date_of_birth: "2010-09-15", grade: "11", class_name: "11A1", status: "ACTIVE" }] }, null, 2)}</Code>
        <p className="break-words font-mono text-xs text-slate-600">{LEARNER_COLUMNS.join(", ")}</p>
        <p>{t("ig.docPush")}</p>
      </section>
      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">Webhook</h2>
        <p>{t("ig.docHook")}</p>
        <table className="tbl"><tbody>{EVENTS.map((e) => <tr key={e}><td className="font-mono text-xs">{e}</td><td>{t(`ig.ev.${e.replace(".", "_")}` as MessageKey)}</td></tr>)}</tbody></table>
        <Code>{`X-Aivac-Event: result.decided\nX-Aivac-Delivery: 5b1c…\nX-Aivac-Signature: t=1798300000,v1=9f86d0…\n\n// Node.js\nconst [, t, v1] = header.match(/^t=(\\d+),v1=([0-9a-f]+)$/);\nconst mine = crypto.createHmac("sha256", secret).update(\`\${t}.\${rawBody}\`).digest("hex");\nif (!crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(mine)) || Date.now() / 1000 - t > 300) reject();`}</Code>
        <p>{t("ig.docRetry")}</p>
      </section>
      <section className="card space-y-3"><h2 className="text-lg font-semibold">OneRoster</h2><p>{t("ig.docRoster")}</p></section>
    </div>
  );
}
