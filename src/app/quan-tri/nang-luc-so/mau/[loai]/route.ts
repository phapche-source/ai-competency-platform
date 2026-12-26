import { requireRole } from "@/lib/auth";
import { itemTemplate, rosterTemplate } from "@/lib/nls/xlsx";
import { BANK_AUTHOR, EVENT_VIEW } from "../../shared";

/** Empty Excel files with the right column names and a guide sheet. */
export async function GET(_req: Request, { params }: { params: Promise<{ loai: string }> }) {
  const items = (await params).loai === "cau-hoi";
  await requireRole(items ? BANK_AUTHOR : EVENT_VIEW);
  return new Response(await (items ? itemTemplate() : rosterTemplate()), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${items ? "mau-cau-hoi-nang-luc-so" : "mau-danh-sach-nang-luc-so"}.xlsx"`,
    },
  });
}
