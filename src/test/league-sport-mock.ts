import { useState } from "react";
import { vi } from "vitest";
import type { Sport } from "@/lib/league/rules";

/** Stateful dealership/week sport double for component tests; server authorization is tested separately. */
export const leagueSportMock = {
  choices: {} as Record<string, Sport>,
  set: vi.fn(),
  reset() { this.choices = {}; this.set.mockClear(); },
};

export const leagueSportModule = {
  useLeagueSport: (dealershipId: string, week: string | null = null) => {
    const key = `${dealershipId}:${week ?? "current"}`;
    const [sport, setSport] = useState<Sport>(leagueSportMock.choices[key] ?? "baseball");
    return {
      sport,
      setSport: (next: Sport) => {
        leagueSportMock.choices[key] = next;
        leagueSportMock.set({ dealershipId, week, sport: next });
        setSport(next);
      },
      saving: false,
      error: null,
    };
  },
};
