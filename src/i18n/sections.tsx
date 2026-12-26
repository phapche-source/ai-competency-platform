import "server-only";
import { I18nProvider } from "./client";
import { getT } from "./server";
import type vi from "./messages/vi";

type Section = keyof typeof vi;

/** Text every page's browser code may need. Everything else is sent only where it is used, to keep pages light. */
export const BASE_SECTIONS: Section[] = ["acct", "auth", "common", "legal", "nav", "sys"];

export function pickSections(messages: object, sections: Section[]): object {
  const all = messages as Record<string, unknown>;
  return Object.fromEntries(sections.map((s) => [s, all[s]]));
}

/** Sends extra message sections to the browser for the pages inside. "all" is for the admin area. */
export async function Messages({ sections, children }: { sections: Section[] | "all"; children: React.ReactNode }) {
  const { locale, messages } = await getT();
  return <I18nProvider locale={locale} messages={sections === "all" ? messages : pickSections(messages, sections)}>{children}</I18nProvider>;
}
