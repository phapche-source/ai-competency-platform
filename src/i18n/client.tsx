"use client";
import { createContext, useContext, useMemo } from "react";
import { translate, type Locale, type MessageKey, type Vars } from "./config";

const Ctx = createContext<{ locale: Locale; messages: object }>({ locale: "vi", messages: {} });

/** Nested providers add their sections to the ones above (see i18n/sections.tsx). */
export function I18nProvider({ locale, messages, children }: { locale: Locale; messages: object; children: React.ReactNode }) {
  const parent = useContext(Ctx);
  const value = useMemo(() => ({ locale, messages: { ...parent.messages, ...messages } }), [parent.messages, locale, messages]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useT() {
  const { locale, messages } = useContext(Ctx);
  return useMemo(() => ({ locale, t: (key: MessageKey, vars?: Vars) => translate(messages, key, vars) }), [locale, messages]);
}
