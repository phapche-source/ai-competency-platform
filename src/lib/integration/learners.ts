import "server-only";
import { parseCsv } from "@/lib/csv";
import { isoDate } from "@/lib/partner/roster-xlsx";

/** The common learner file: one row per learner. The same columns come out of the export and go into the API. */
export const LEARNER_COLUMNS = ["external_id", "full_name", "email", "phone", "date_of_birth", "grade", "class_name", "guardian_name", "guardian_phone", "status"] as const;
export type Learner = Partial<Record<(typeof LEARNER_COLUMNS)[number], string>>;

type Rows = Record<string, string>[];
const table = (text: string): Rows => {
  const [head, ...rows] = parseCsv(text);
  const keys = (head ?? []).map((h) => h.trim().toLowerCase());
  // toCsv puts ' before cells Excel would run as a formula (+84...).
  return rows.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").replace(/^'(?=[=+\-@])/, "")])));
};

/**
 * Reads either the common learner file or a OneRoster 1.1/1.2 set (users.csv, and if present demographics.csv,
 * classes.csv, enrollments.csv). Returns null when neither is recognised.
 */
export function readLearners(files: { name: string; text: string }[]): { source: "CSV" | "ONEROSTER"; rows: Learner[] } | null {
  const by = (n: string) => { const f = files.find((x) => x.name.toLowerCase().split(/[\\/]/).pop() === n); return f ? table(f.text) : null; };
  const users = by("users.csv");
  if (users?.[0] && "sourcedid" in users[0]) {
    const birth = new Map((by("demographics.csv") ?? []).map((d) => [d.sourcedid, d.birthdate]));
    const classes = new Map((by("classes.csv") ?? []).map((c) => [c.sourcedid, c.title]));
    const inClass = new Map<string, string>();
    for (const e of by("enrollments.csv") ?? []) if (e.role?.toLowerCase() === "student" && !inClass.has(e.usersourcedid)) inClass.set(e.usersourcedid, classes.get(e.classsourcedid) ?? "");
    const roles = new Map<string, string>(); // OneRoster 1.2 keeps roles in their own file
    for (const r of by("roles.csv") ?? []) if (r.role?.toLowerCase() === "student") roles.set(r.usersourcedid, "student");
    const rows = users.filter((u) => (u.role ?? roles.get(u.sourcedid) ?? "").toLowerCase() === "student").map((u): Learner => ({
      external_id: u.sourcedid,
      // Vietnamese order: family, middle, given.
      full_name: [u.familyname, u.middlename, u.givenname].filter(Boolean).join(" "),
      email: u.email, phone: u.sms || u.phone, date_of_birth: isoDate(birth.get(u.sourcedid) ?? ""), grade: u.grades, class_name: inClass.get(u.sourcedid) ?? "",
      status: ["tobedeleted", "inactive"].includes((u.status ?? "").toLowerCase()) || u.enableduser?.toLowerCase() === "false" ? "INACTIVE" : "ACTIVE",
    }));
    return { source: "ONEROSTER", rows };
  }
  const rows = files.length === 1 ? table(files[0].text) : [];
  if (!rows[0] || !("external_id" in rows[0]) || !("full_name" in rows[0])) return null;
  return {
    source: "CSV",
    rows: rows.map((r): Learner => ({
      ...Object.fromEntries(LEARNER_COLUMNS.map((c) => [c, r[c] ?? ""])),
      // An unreadable date goes on as typed, so the database reports the row instead of dropping the date.
      date_of_birth: isoDate(r.date_of_birth ?? "") || r.date_of_birth || "",
    })),
  };
}
