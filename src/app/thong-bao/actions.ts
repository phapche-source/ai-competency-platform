"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createUserClient } from "@/lib/supabase/server";

/** Marks one notice, or all of them, as read. With a link inside this site, goes there. */
export async function readAction(form: FormData) {
  const id = String(form.get("id") ?? "") || null;
  const link = String(form.get("link") ?? "");
  await (await createUserClient()).rpc("app_notifications_read", { p_id: id });
  revalidatePath("/", "layout");
  if (/^\/(?![/\\])/.test(link)) redirect(link);
}
