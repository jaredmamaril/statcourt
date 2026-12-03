import { describe, expect, it, vi } from "vitest";

vi.mock("./supabase-client", () => ({ supabase: {} }));

import { mapSupabasePlayerToPlayer, type SupabasePlayerRow } from "./supabase-players";

const row: SupabasePlayerRow = {
  id: 1,
  nba_id: 1642000,
  name: "New Rookie",
  team: "BOS",
  fallback_image: null,
  position: "F",
  jersey_number: 1,
  ppg: 12.4,
  rpg: 5.1,
  apg: 2,
  fg_percent: 45,
  three_percent: 33,
  ft_percent: 75,
  defense_rating: 70,
  star_power: 45,
  stats_source: "career_totals",
  updated_at: "2026-11-24T00:00:00Z",
  spg: 1,
  bpg: 0.5,
  height_inches: 80,
  weight_pounds: 220,
  from_year: 2026,
  to_year: 2026,
  api_position: "Forward",
  career_legacy: 22.4,
  games: 18,
};

// Issue #43: a legacy the pipeline never computed must not turn into a number.
describe("career legacy mapping", () => {
  it("keeps a computed legacy, including numeric strings", () => {
    expect(mapSupabasePlayerToPlayer(row).ratings.careerLegacy).toBe(22.4);
    expect(
      mapSupabasePlayerToPlayer({ ...row, career_legacy: "88.5" as unknown as number }).ratings
        .careerLegacy,
    ).toBe(88.5);
  });

  it("leaves a null legacy missing instead of defaulting it", () => {
    expect(mapSupabasePlayerToPlayer({ ...row, career_legacy: null }).ratings.careerLegacy).toBeUndefined();
  });
});
