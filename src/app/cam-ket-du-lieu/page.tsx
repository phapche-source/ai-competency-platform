import { getLocale } from "@/i18n/server";
import { LegalPage } from "@/components/legal-page";
import { commitment, COMMITMENT_VERSION } from "@/lib/legal/commitment";

const lang = async () => ((await getLocale()) === "vi" ? "vi" : "en");

export async function generateMetadata() {
  return { title: `${commitment[await lang()].title} · AIVAC` };
}

export default async function Page() {
  const l = await lang();
  const c = commitment[l];
  const sections = [
    l === "vi" ? { h: "Thông tin thí sinh", p: ["Họ tên, ngày sinh, liên hệ, mã thí sinh và lịch thi được in sẵn trên bản giấy; thí sinh tự ghi số CCCD."] }
      : { h: "Candidate details", p: ["Your name, date of birth, contacts, candidate code and session are printed on the paper form; you write in your ID number."] },
    { h: c.receiver.h, p: [c.receiver.p] },
    c.data,
    { h: c.purposes.h, p: [c.purposes.lead, ...c.purposes.rows.map((r, i) => `${i + 1}) ${r}`), c.purposes.note] },
    c.storage, c.rights, c.candidate, c.aivac,
  ];
  return (
    <LegalPage doc={{
      title: c.title, updated: `${c.subtitle} · ${l === "vi" ? "Phiên bản" : "Version"} ${COMMITMENT_VERSION}`, intro: c.basis,
      sections: sections.map((s, i) => ({ h: `${i + 1}. ${s.h}`, p: s.p })),
    }} />
  );
}
