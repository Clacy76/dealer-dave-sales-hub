import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it("opens administrator invitations before sign-in so a new invited account can be created", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const token = "a".repeat(64);

    const matches = router.matchRoutes(`/admin-invite/${token}`);

    expect(matches.at(-1)?.routeId).toBe("/admin-invite/$token");
    expect(matches.some((match) => match.routeId === "/_authenticated")).toBe(false);
  });
});
