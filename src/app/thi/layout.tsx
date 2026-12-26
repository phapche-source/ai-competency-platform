import { Messages } from "@/i18n/sections";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Messages sections={["exam", "dev", "proctor", "profile", "result", "room", "live", "gate", "book"]}>{children}</Messages>;
}
