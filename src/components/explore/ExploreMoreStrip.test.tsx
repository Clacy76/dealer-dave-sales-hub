import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ExploreMoreStrip } from "./ExploreMoreStrip";
import { EXPLORE_MORE_COPY, EXPLORE_PARTNERS, exploreLanguage } from "@/lib/explore-more";

describe("Explore More", () => {
  it("shows all three compact brand tiles without opening a card automatically", () => {
    render(<ExploreMoreStrip language="en" />);
    expect(screen.getByRole("heading", { name: "Explore More" })).toBeInTheDocument();
    for (const partner of EXPLORE_PARTNERS) {
      const tile = screen.getByRole("button", { name: partner.name });
      expect(tile).toHaveAttribute("aria-expanded", "false");
      expect(tile.querySelector("img")).toHaveAttribute("src", expect.stringContaining(`${partner.id === "tablesynq" ? "tablesynq-gold" : partner.id === "harborshield" ? "harborshield-360" : "apex-ai-solutions"}-logo`));
      expect(tile.textContent).toBe("");
    }
    expect(screen.queryByRole("region", { name: /details$/ })).not.toBeInTheDocument();
  });

  it("opens a dismissible benefit card and links only to the fixed public site in a new tab", () => {
    render(<ExploreMoreStrip language="en" />);
    fireEvent.click(screen.getByRole("button", { name: "TableSynq" }));
    const card = screen.getByRole("region", { name: "TableSynq details" });
    expect(card).toHaveTextContent("Find restaurants, events and nights out");
    const link = screen.getByRole("link", { name: "Visit TableSynq" });
    expect(link).toHaveAttribute("href", "https://www.tablesynq.com");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    fireEvent.click(screen.getByRole("button", { name: "Close TableSynq details" }));
    expect(screen.queryByRole("region", { name: "TableSynq details" })).not.toBeInTheDocument();
  });

  it("uses Spanish throughout and switches between the other fixed destinations", () => {
    render(<ExploreMoreStrip language="es" />);
    expect(screen.getByRole("heading", { name: "Explora más" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "HarborShield 360" }));
    expect(screen.getByRole("region", { name: "Detalles de HarborShield 360" })).toHaveTextContent("garantías");
    expect(screen.getByRole("link", { name: "Visitar HarborShield 360" })).toHaveAttribute("href", "https://www.harborshield360.com");
    fireEvent.click(screen.getByRole("button", { name: "Apex AI Solutions" }));
    expect(screen.getByRole("region", { name: "Detalles de Apex AI Solutions" })).toHaveTextContent("proyectos reales");
    expect(screen.getByRole("link", { name: "Visitar Apex AI Solutions" })).toHaveAttribute("href", "https://www.apexaisol.co");
  });

  it("has matching English and Spanish benefit entries and recognizes Spanish preferences", () => {
    expect(Object.keys(EXPLORE_MORE_COPY.es.benefits).sort()).toEqual(Object.keys(EXPLORE_MORE_COPY.en.benefits).sort());
    expect(exploreLanguage("es-US")).toBe("es");
    expect(exploreLanguage("en")).toBe("en");
    expect(exploreLanguage(undefined)).toBe("en");
  });
});
