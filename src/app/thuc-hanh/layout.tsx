import { Messages } from "@/i18n/sections";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Messages sections={["exam", "dev", "prac", "proctor", "profile", "room", "live", "gate"]}>{children}</Messages>;
}
