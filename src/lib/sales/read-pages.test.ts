import { expect, it, vi } from "vitest";
import { readSalesPages } from "./read-pages";
it("reads the complete directory even when each response is capped below the requested page size", async () => {
  const records = Array.from({ length: 503 }, (_, id) => ({ id }));
  const page = vi.fn(async (from: number) => ({ data: records.slice(from, from + 80), error: null }));
  expect(await readSalesPages(page)).toEqual(records);
  expect(page.mock.calls.map((c) => c[0])).toEqual([0,80,160,240,320,400,480,503]);
});
it("never treats a failed page as a complete audience", async () => {
  const page = vi.fn().mockResolvedValueOnce({ data: [1], error: null }).mockResolvedValueOnce({ data: null, error: { message: "Lost connection" } });
  await expect(readSalesPages(page)).rejects.toThrow("Lost connection");
});
