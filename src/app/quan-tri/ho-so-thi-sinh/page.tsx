import { ComplianceView } from "@/components/partner/compliance";
import { requireRole } from "@/lib/auth";
import { PARTNER_ROLES } from "../don-vi/shared";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; missing?: string }> }) {
  await requireRole(PARTNER_ROLES);
  const { q, missing } = await searchParams;
  return <ComplianceView base="/quan-tri/ho-so-thi-sinh" q={q} missing={missing} />;
}
