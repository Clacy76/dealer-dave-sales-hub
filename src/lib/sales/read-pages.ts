/** Read a Sales list under the caller's RLS, advancing by returned rows (the server may cap a response). */
export async function readSalesPages<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const r = await page(rows.length, rows.length + 199);
    if (r.error) throw new Error(r.error.message);
    if (!r.data?.length) return rows;
    rows.push(...r.data);
  }
}
