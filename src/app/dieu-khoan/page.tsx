import { getLocale } from "@/i18n/server";
import { LegalPage } from "@/components/legal-page";
import { terms } from "@/lib/legal/content";

export async function generateMetadata() {
  const l = (await getLocale()) === "vi" ? "vi" : "en";
  return { title: `${terms[l].title} · AIVAC` };
}

export default async function Page() {
  const l = (await getLocale()) === "vi" ? "vi" : "en";
  return <LegalPage doc={terms[l]} />;
}
