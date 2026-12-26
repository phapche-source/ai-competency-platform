export const SECURITY_VIEW = ["PRODUCT_OWNER", "TECH_LEAD", "DPO", "SECURITY_REVIEWER"];
export const SECURITY_ADMIN = ["PRODUCT_OWNER", "TECH_LEAD"];

export type Access = {
  people: { id: string; email: string; name: string | null; status: string; last_sign_in: string | null; mfa: boolean;
    roles: { id: string; code: string; scope: string; label: string | null; since: string; until: string | null }[] }[];
  conflicts: { email: string; a: string; b: string; level: string; note: string | null }[];
  rules: { id: string; a: string; b: string; level: string; note: string | null }[];
  denies: [string, string][];
  tracks: { id: string; label: string }[]; centers: { id: string; label: string }[];
  departures: { id: string; email: string; name: string | null; left_at: string; done_at: string; reason: string; roles: string[]; on_time: boolean }[];
};
