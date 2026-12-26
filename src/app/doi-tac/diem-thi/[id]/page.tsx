import { notFound } from "next/navigation";
import { findCenter } from "@/components/partner/center-list";
import { CenterPanel } from "@/components/partner/center-panel";
import { requirePartner } from "@/lib/partner/me";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [me, c] = await Promise.all([requirePartner(), params.then((p) => findCenter(p.id))]);
  if (!c) notFound();
  return <CenterPanel c={c} area="portal" canEdit={me.isAdmin} />;
}
