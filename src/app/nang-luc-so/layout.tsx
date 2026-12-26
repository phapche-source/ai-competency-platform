import { Messages } from "@/i18n/sections";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Messages sections={["exam", "dev", "proctor", "profile", "room", "prac", "desk", "nl"]}>{children}</Messages>;
}
