import { PeoplePanel } from "@/components/partner/org-forms";
import { requirePartner } from "@/lib/partner/me";
import type { People } from "@/lib/partner/types";
import { rpc } from "@/lib/rpc";

export default async function Page() {
  const [me, { data, error }] = await Promise.all([requirePartner(), rpc<People>("app_partner_members")]);
  if (!data) return <p className="card text-red-700">{error}</p>;
  return <PeoplePanel org={me.org.id} people={data} area="portal" canEdit={me.isAdmin} />;
}
