"use client";
import { ActionForm } from "../action-form";
import { useT } from "@/i18n/client";
import { verifyLogAction } from "./actions";

export function VerifyLog() {
  const { t } = useT();
  return <ActionForm action={verifyLogAction} submit={t("sx.logVerify")} ghost className="space-y-2" />;
}
