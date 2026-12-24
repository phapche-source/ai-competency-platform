import { getLocale } from "@/i18n/server";
import { LegalPage } from "@/components/legal-page";
import { privacy } from "@/lib/legal/content";

export async function generateMetadata() {
  const l = (await getLocale()) === "vi" ? "vi" : "en";
  return { title: `${privacy[l].title} · AIVAC` };
}

export default async function Page() {
  const l = (await getLocale()) === "vi" ? "vi" : "en";
  return <LegalPage doc={privacy[l]} />;
}
