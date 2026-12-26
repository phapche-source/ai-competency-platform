import { BANK_EDITORS, CHECKIN_ROLES, hasAnyRole, requireRole, STAFF_ROLES, VENUE_ROLES } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { Messages } from "@/i18n/sections";
import { PageErrorBoundary } from "@/components/page-error";
import { getT } from "@/i18n/server";
import { APPEAL_VIEW, INCIDENT_VIEW } from "@/lib/ops/appeals";
import { CRITICAL_VIEW, RULE_VIEW } from "@/lib/ops/levels";
import { ROLE_ADMINS } from "@/lib/roles";
import { AdminNav } from "./admin-nav";
import { SCHEDULE_ROLES } from "./ca-thi/shared";
import { REG_VIEW } from "./dang-ky/shared";
import { PARTNER_ROLES } from "./don-vi/shared";
import { ANY_ROLE as NLS_ROLES } from "./nang-luc-so/shared";
import { TASK_VIEW } from "./nhiem-vu/shared";
import { SUMMARY_ROLES } from "./tong-hop/shared";

/** Who sees which section. Each page checks the same roles again, so this list only keeps the menu short. */
const SECTIONS: { href: string; label: MessageKey; roles: string[] }[] = [
  { href: "/quan-tri", label: "admin.overview", roles: STAFF_ROLES },
  { href: "/quan-tri/khung", label: "acad.nav", roles: STAFF_ROLES },
  { href: "/quan-tri/ngan-hang", label: "admin.bank", roles: STAFF_ROLES },
  { href: "/quan-tri/kho-cau", label: "acad.bk.nav", roles: STAFF_ROLES },
  { href: "/quan-tri/ngan-hang/nhap", label: "admin.import", roles: BANK_EDITORS },
  { href: "/quan-tri/ai-ra-de", label: "admin.ai", roles: BANK_EDITORS },
  { href: "/quan-tri/duyet-cau", label: "admin.review", roles: STAFF_ROLES },
  { href: "/quan-tri/de-thi", label: "admin.forms", roles: STAFF_ROLES },
  { href: "/quan-tri/nhiem-vu", label: "tk.nav", roles: TASK_VIEW },
  { href: "/quan-tri/ca-thi", label: "sch.nav", roles: SCHEDULE_ROLES },
  { href: "/quan-tri/dieu-hanh", label: "eo.nav", roles: [...CHECKIN_ROLES, ...VENUE_ROLES] },
  { href: "/quan-tri/quy-dinh-thi", label: "eo.ruNav", roles: CHECKIN_ROLES },
  { href: "/quan-tri/dot-thi-thu", label: "xo.trNav", roles: CHECKIN_ROLES.filter((r) => r !== "EXAM_BOARD") },
  { href: "/quan-tri/dang-ky", label: "reg.nav", roles: REG_VIEW },
  { href: "/quan-tri/thanh-toan", label: "fin.nav", roles: ["FINANCE", "PRODUCT_OWNER"] },
  { href: "/quan-tri/don-vi", label: "ops.nav", roles: PARTNER_ROLES },
  { href: "/nacat/lam-viec", label: "nacat.nav", roles: ["PRODUCT_OWNER"] },
  { href: "/quan-tri/check-in", label: "ci.nav", roles: CHECKIN_ROLES },
  { href: "/quan-tri#cam-ket", label: "dc.nav", roles: CHECKIN_ROLES },
  { href: "/quan-tri/giam-sat", label: "admin.proctoring", roles: CHECKIN_ROLES },
  { href: "/quan-tri/phan-cong", label: "rp.nav", roles: ["PRODUCT_OWNER", "CHIEF_RATER", "EXAM_OPS", "PSYCHOMETRIC_LEAD"] },
  { href: "/quan-tri/cham-thi", label: "adm.rtNav", roles: ["RATER", "CHIEF_RATER", "MODERATOR"] },
  { href: "/quan-tri/bao-ve", label: "adm.dfNav", roles: CHECKIN_ROLES },
  { href: "/quan-tri/tep", label: "pr.navFiles", roles: ["EXAM_OPS", "EXAM_BOARD", "TECH_LEAD", "PRODUCT_OWNER"] },
  { href: "/quan-tri/nop-lai", label: "pr.navRedo", roles: ["EXAM_OPS", "EXAM_BOARD", "PRODUCT_OWNER"] },
  { href: "/quan-tri/ket-luan", label: "adm.dcNav", roles: ["EXAM_BOARD", "PRODUCT_OWNER"] },
  { href: "/quan-tri/xet-bac", label: "lv.nav.review", roles: RULE_VIEW },
  { href: "/quan-tri/luat-cap", label: "lv.nav.rule", roles: RULE_VIEW },
  { href: "/quan-tri/loi-nghiem-trong", label: "lv.nav.crit", roles: CRITICAL_VIEW },
  { href: "/quan-tri/chuan-bac", label: "lv.nav.std", roles: STAFF_ROLES },
  { href: "/quan-tri/chung-chi", label: "bd.nav", roles: ["EXAM_BOARD", "PRODUCT_OWNER"] },
  { href: "/quan-tri/rubric", label: "mr.nav", roles: ["PRODUCT_OWNER", "CHIEF_RATER", "PSYCHOMETRIC_LEAD", "ITEM_AUTHOR", "SME_REVIEWER", "EXAM_BOARD", "FAIRNESS_REVIEWER"] },
  { href: "/quan-tri/phuc-khao", label: "wk.nav.ap", roles: APPEAL_VIEW },
  { href: "/quan-tri/bat-thuong", label: "wk.nav.an", roles: INCIDENT_VIEW },
  { href: "/quan-tri/an-toan", label: "sc.navStaff", roles: ["EXAM_OPS", "EXAM_BOARD", "DPO", "PRODUCT_OWNER", "PROCTOR"] },
  { href: "/quan-tri/tong-hop", label: "sum.nav", roles: SUMMARY_ROLES },
  { href: "/quan-tri/nang-luc-so", label: "nlm.nav", roles: NLS_ROLES },
  { href: "/quan-tri/luu-tru-anh", label: "ret.nav", roles: ["DPO", "PRODUCT_OWNER"] },
  { href: "/quan-tri/tin-tuc", label: "news.admNav", roles: ["PRODUCT_OWNER", "TECH_LEAD", "EXECUTIVE"] },
  { href: "/quan-tri/ngon-ngu", label: "tl.nav", roles: STAFF_ROLES },
  { href: "/quan-tri/nguoi-dung", label: "admin.users", roles: [...ROLE_ADMINS, "DPO"] },
  { href: "/quan-tri/nhat-ky", label: "lg.nav", roles: ["PRODUCT_OWNER", "TECH_LEAD", "DPO"] },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole([...STAFF_ROLES, ...VENUE_ROLES]);
  const { t } = await getT();
  const items = SECTIONS.filter((s) => hasAnyRole(user, s.roles)).map((s) => ({ href: s.href, label: t(s.label) }));
  return (
    <Messages sections="all">
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <AdminNav title={t("admin.section")} items={items} />
      <div><PageErrorBoundary>{children}</PageErrorBoundary></div>
    </div>
    </Messages>
  );
}
