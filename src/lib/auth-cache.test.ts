import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { clearCacheOnIdentityChange } from "./auth-cache";

describe("shared-device identity isolation", () => {
  it("removes manager data before a salesperson identity is exposed", () => {
    const client = new QueryClient();
    client.setQueryData(["customers", "dealer"], [{ id: "manager-only-customer" }]);
    clearCacheOnIdentityChange(client, "manager", "salesperson");
    expect(client.getQueryData(["customers", "dealer"])).toBeUndefined();
    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });
  it("removes protected data on sign-out", () => {
    const client = new QueryClient();
    client.setQueryData(["messages", "private-conversation"], ["private"]);
    clearCacheOnIdentityChange(client, "owner", null);
    expect(client.getQueryData(["messages", "private-conversation"])).toBeUndefined();
  });
  it("preserves same-user data during token refresh", () => {
    const client = new QueryClient();
    client.setQueryData(["tasks"], [{ id: "task" }]);
    clearCacheOnIdentityChange(client, "owner", "owner");
    expect(client.getQueryData(["tasks"])).toEqual([{ id: "task" }]);
  });
});