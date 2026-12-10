import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TeamRoleEditor } from "./TeamRoleEditor";

afterEach(cleanup);

describe("Sales Team role editor", () => {
  it("does not request an access change until Save role is clicked", async () => {
    const save = vi.fn().mockResolvedValue(true);
    render(<TeamRoleEditor email="sales@example.test" currentRole="consultant" options={["consultant", "inventory_staff"]} busy={false} onSave={save} />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "inventory_staff" } });
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save role for sales@example.test" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith("inventory_staff"));
  });

  it("restores the saved role when the manager cancels", async () => {
    const save = vi.fn().mockResolvedValue(false);
    render(<TeamRoleEditor email="sales@example.test" currentRole="consultant" options={["consultant", "inventory_staff"]} busy={false} onSave={save} />);
    const select = screen.getByRole("combobox") as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "inventory_staff" } });
    fireEvent.click(screen.getByRole("button", { name: "Save role for sales@example.test" }));
    await waitFor(() => expect(select.value).toBe("consultant"));
  });
});
