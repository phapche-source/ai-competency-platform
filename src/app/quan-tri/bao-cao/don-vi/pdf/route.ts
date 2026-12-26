import { type NextRequest } from "next/server";
import { schoolPdfResponse } from "@/lib/report/school-pdf";

export async function GET(req: NextRequest) { return schoolPdfResponse(req, req.nextUrl.searchParams.get("org") ?? ""); }
