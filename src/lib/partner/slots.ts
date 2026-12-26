import type { Locale, MessageKey, Vars } from "@/i18n/config";
import { centerText, formatExamDate, type Slot } from "@/lib/booking/types";

/** Exam shifts as choices in a list, with the seats left. */
export const slotOptions = (slots: Slot[], locale: Locale, t: (k: MessageKey, v?: Vars) => string) => slots.map((s) => ({
  id: s.id, remaining: s.remaining,
  label: `${formatExamDate(s.exam_date, locale)} ${s.start_time} · ${centerText(s.center_code, s.center_name, s.center_address, locale).name} · ${t("ops.slotLeft", { n: s.remaining })}`,
}));
