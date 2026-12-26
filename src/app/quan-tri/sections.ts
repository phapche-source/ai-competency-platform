import "server-only";
import type { MessageKey } from "@/i18n/config";

export type Section = { href: string; label: MessageKey; roles: string[] };
let list: Section[] = [];

/** The admin layout hands its menu over here, so the permission matrix shows exactly what the menu uses. */
export const setSections = (s: Section[]) => { list = s; };
export const sections = () => list;
