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

  it("matches separate management and deliberate salesperson profiles without crossing tenants", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    for (const mode of ["d", "c"]) {
      const matches = router.matchRoutes(`/${mode}/richardson/profile`);
      expect(matches.at(-1)?.routeId).toBe(`/_authenticated/${mode}/$dealershipId/profile`);
      expect(matches.at(-1)?.params).toEqual(expect.objectContaining({ dealershipId: "richardson" }));
    }
  });
  it("matches every salesperson tool and lead detail in the selected dealership", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    for (const path of ["leads", "conversations", "internal-chat", "calendar", "trade-ins", "inspect", "inventory", "profile"]) {
      const matches = router.matchRoutes(`/c/richardson/${path}`);
      expect(matches.at(-1)?.routeId).toBe(`/_authenticated/c/$dealershipId/${path}${path === "leads" || path === "inventory" ? "/" : ""}`);
      expect(matches.at(-1)?.params).toEqual(expect.objectContaining({ dealershipId: "richardson" }));
    }
    const vehicle = router.matchRoutes("/c/richardson/inventory/vehicle-1");
    expect(vehicle.at(-1)?.routeId).toBe("/_authenticated/c/$dealershipId/inventory/$vehicleId");
    const detail = router.matchRoutes("/c/richardson/leads/customer-1");
    expect(detail.at(-1)?.routeId).toBe("/_authenticated/c/$dealershipId/leads/$customerId");
    expect(detail.at(-1)?.params).toEqual(expect.objectContaining({ dealershipId: "richardson", customerId: "customer-1" }));
  });

  it("opens administrator invitations before sign-in so a new invited account can be created", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const token = "a".repeat(64);

    const matches = router.matchRoutes(`/admin-invite/${token}`);

    expect(matches.at(-1)?.routeId).toBe("/admin-invite/$token");
    expect(matches.some((match) => match.routeId === "/_authenticated")).toBe(false);
  });
});
