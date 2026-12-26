import { type NextRequest } from "next/server";
import { requirePartner } from "@/lib/partner/me";
import { schoolPdfResponse } from "@/lib/report/school-pdf";

export async function GET(req: NextRequest) { await requirePartner(); return schoolPdfResponse(req, null); }
