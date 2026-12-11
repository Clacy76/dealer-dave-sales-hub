import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DeleteTeamProfile } from "./DeleteTeamProfile";
afterEach(cleanup);
function open(onDelete = vi.fn().mockResolvedValue({})) {
  render(<DeleteTeamProfile name="Example Rep" busy={false} onDelete={onDelete} />);
  fireEvent.click(screen.getByRole("button", { name: "Delete profile for Example Rep" }));
  return onDelete;
}
describe("team profile removal confirmation", () => {
  it("opening or cancelling never removes access", () => {
    const remove = open();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(remove).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
  it("requires acknowledgement before the explicit delete action", async () => {
    const remove = open();
    const button = screen.getByRole("button", { name: "Delete profile & keep clients" });
    expect(button).toBeDisabled();
    fireEvent.click(button); expect(remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(button);
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });
  it("a rejected removal keeps the confirmation open and shows the error", async () => {
    open(vi.fn().mockRejectedValue(new Error("Owner profiles are protected")));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Delete profile & keep clients" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Owner profiles are protected"));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });
});
