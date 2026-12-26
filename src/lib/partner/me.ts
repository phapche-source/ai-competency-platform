import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { rpc } from "@/lib/rpc";
import type { PartnerMe } from "./types";

/** Who the signed-in person is in the partner portal; the database reads the organisation from their membership. */
export const partnerMe = cache(async (): Promise<PartnerMe | null> => {
  if (!(await getSessionUser())) return null;
  const { data, error } = await rpc<PartnerMe>("app_partner_me");
  if (error) throw new Error(error);
  return data;
});

/** For portal pages that need an organisation. */
export async function requirePartner() {
  const me = await partnerMe();
  if (!me?.org) redirect("/doi-tac");
  return { ...me, org: me.org, isAdmin: me.partner_role === "PARTNER_ADMIN" };
}
