import { Messages } from "@/i18n/sections";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Messages sections={["result", "cs", "desk"]}>{children}</Messages>;
}
