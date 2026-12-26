import { notFound } from "next/navigation";
import { QuizPlayer } from "@/components/learn/quiz-player";
import type { Quiz } from "@/lib/learn/types";
import { rpc } from "@/lib/rpc";
import { UUID } from "@/lib/rpc-error";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { data } = await rpc<Quiz>("app_quiz_get", { p_id: id });
  if (!data) notFound();
  return <QuizPlayer initial={data} />;
}
