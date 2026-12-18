"use client";
import { createContext, useContext } from "react";
import { translate, type Locale, type MessageKey, type Vars } from "./config";

const Ctx = createContext<{ locale: Locale; messages: object }>({ locale: "vi", messages: {} });

export function I18nProvider({ locale, messages, children }: { locale: Locale; messages: object; children: React.ReactNode }) {
  return <Ctx.Provider value={{ locale, messages }}>{children}</Ctx.Provider>;
}

export function useT() {
  const { locale, messages } = useContext(Ctx);
  return { locale, t: (key: MessageKey, vars?: Vars) => translate(messages, key, vars) };
}
