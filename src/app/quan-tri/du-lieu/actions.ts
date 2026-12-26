"use server";
import { field, rpcAction } from "@/lib/rpc-action";
import { DATA_VIEW } from "./shared";

export async function answerRequestAction(form: FormData) {
  return rpcAction(DATA_VIEW, "/quan-tri/du-lieu", "app_data_request_update", { p_id: field(form, "id"), p_status: field(form, "status"), p_answer: field(form, "answer", 4000) });
}
