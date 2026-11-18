import { render, cleanup } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { useCrmAppearance } from "./crm-appearance";

function Shell({ style, screen }: { style: "modern" | "tower"; screen: string }) {
  useCrmAppearance(style);
  return <div>{screen}</div>;
}
afterEach(cleanup);
it("keeps Sales Tower across nested CRM destinations and explicitly restores Modern", () => {
  const view = render(<Shell style="tower" screen="Dashboard" />);
  for (const screen of ["Leads", "Print", "Inventory", "Calendar", "Customer"]) {
    view.rerender(<Shell style="tower" screen={screen} />);
    expect(document.documentElement.getAttribute("data-dash-style")).toBe("tower");
  }
  view.rerender(<Shell style="modern" screen="Leads" />);
  expect(document.documentElement.getAttribute("data-dash-style")).toBe("modern");
  view.unmount();
  expect(document.documentElement.hasAttribute("data-dash-style")).toBe(false);
});