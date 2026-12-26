import "server-only";

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
const SIZE = 1000; // Supabase returns at most this many rows per request, whatever .limit() says.

/** Reads every row of a query, 1,000 at a time. The query must have a fixed order. */
export async function allRows<T>(page: (from: number, to: number) => Page<T>, max = 20_000): Promise<T[]> {
  const out: T[] = [];
  while (out.length < max) {
    const { data, error } = await page(out.length, out.length + SIZE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if ((data?.length ?? 0) < SIZE) break;
  }
  return out;
}
