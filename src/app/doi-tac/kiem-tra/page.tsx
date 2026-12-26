import { ComplianceView } from "@/components/partner/compliance";
import { requirePartner } from "@/lib/partner/me";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; missing?: string }> }) {
  await requirePartner();
  const { q, missing } = await searchParams;
  return <ComplianceView base="/doi-tac/kiem-tra" q={q} missing={missing} />;
}
