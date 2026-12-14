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

  it("submits an ordinary Sales Manager promotion once while pending", async () => {
    let finish!: (value: boolean) => void;
    const save = vi.fn(() => new Promise<boolean>(resolve => { finish = resolve; }));
    render(<TeamRoleEditor email="rep@example.test" currentRole="consultant" options={["consultant", "sales_manager"]} busy={false} onSave={save} />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "sales_manager" } });
    const button = screen.getByRole("button", { name: "Save role for rep@example.test" });
    fireEvent.click(button); fireEvent.click(button);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith("sales_manager");
    expect(button).toBeDisabled();
    finish(true);
    await waitFor(() => expect(button).not.toBeDisabled());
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
