import { NextResponse, type NextRequest } from "next/server";
import { createUserClient } from "@/lib/supabase/server";

/** Opens a consent form with a link that works for one minute. Storage rules decide who may read it. */
export async function GET(req: NextRequest) {
  const supabase = await createUserClient();
  const { data } = await supabase.storage.from("guardian-consents").createSignedUrl(req.nextUrl.searchParams.get("f") ?? "", 60);
  return data ? NextResponse.redirect(data.signedUrl) : new NextResponse("Not found", { status: 404 });
}
