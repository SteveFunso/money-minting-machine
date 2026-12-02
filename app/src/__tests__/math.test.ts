import { describe, expect, it } from "vitest";
import { LAMPORTS_PER_SOL } from "../lib/constants";
import {
  buildShareToXUrl,
  computeClaimableLamports,
  computeSideMultipliers,
  estimateParimutuelPayout,
  formatCountdown,
  formatSol,
  formatUsd,
} from "../lib/math";
import type { ArenaView, PositionView } from "../types/callout";

const sampleArena: ArenaView = {
  pubkey: "Arena1111111111111111111111111111111111111",
  arenaId: 7,
  creator: "Creator1111111111111111111111111111111111",
  assetSymbol: "SOL/USD",
  feedIdHex: "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d",
  question: "SOL closes above $75?",
  targetPriceE8: 7_500_000_000,
  targetPriceUsd: 75,
  lockTs: 2000,
  resolveTs: 2600,
  yesPoolLamports: 2 * LAMPORTS_PER_SOL,
  noPoolLamports: 3 * LAMPORTS_PER_SOL,
  distributablePoolLamports: 4_900_000_000,
  resolvedPriceE8: 7_800_000_000,
  resolvedPriceUsd: 78,
  status: "resolved",
  winningSide: "yes",
  creatorFeePendingLamports: 0,
  protocolFeeBps: 150,
  creatorFeeBps: 50,
};

describe("Parimutuel payout & formatting math", () => {
  it("estimates payout accurately with 1.5% protocol + 0.5% creator fee", () => {
    // Existing pool: 1 SOL YES, 2 SOL NO. User adds 1 SOL YES -> Total 4 SOL, 2 SOL YES, 98% dist = 3.92 SOL
    // User holds 1/2 of YES -> 1.96 SOL payout (1.96x)
    const est = estimateParimutuelPayout(
      1 * LAMPORTS_PER_SOL,
      2 * LAMPORTS_PER_SOL,
      "yes",
      1,
      150,
      50
    );
    expect(est.estimatedPayoutSol).toBeCloseTo(1.96, 6);
    expect(est.multiplier).toBeCloseTo(1.96, 6);
    expect(est.protocolFeeSol).toBeCloseTo(0.06, 6);
    expect(est.creatorFeeSol).toBeCloseTo(0.02, 6);
  });

  it("handles zero or negative stake safely without NaN", () => {
    const est = estimateParimutuelPayout(1e9, 1e9, "no", 0, 150, 50);
    expect(est.estimatedPayoutSol).toBe(0);
    expect(est.multiplier).toBe(0);
  });

  it("computes YES/NO multipliers and percentages", () => {
    const m = computeSideMultipliers(2 * LAMPORTS_PER_SOL, 3 * LAMPORTS_PER_SOL, 200);
    expect(m.yesPct).toBe(40);
    expect(m.noPct).toBe(60);
    expect(m.yesMultiplier).toBeCloseTo(2.45, 2);
    expect(m.noMultiplier).toBeCloseTo(1.633, 2);
  });

  it("calculates exact claimable payouts for winners, losers, refunds, and already-claimed", () => {
    const winnerPos: PositionView = {
      pubkey: "Pos1",
      arenaPubkey: sampleArena.pubkey,
      owner: "Alice",
      side: "yes",
      amountLamports: 1 * LAMPORTS_PER_SOL, // half of 2 SOL YES pool
      claimed: false,
    };
    expect(computeClaimableLamports(sampleArena, winnerPos)).toBe(2_450_000_000);

    const loserPos: PositionView = { ...winnerPos, side: "no" };
    expect(computeClaimableLamports(sampleArena, loserPos)).toBe(0);

    const claimedPos: PositionView = { ...winnerPos, claimed: true };
    expect(computeClaimableLamports(sampleArena, claimedPos)).toBe(0);

    const refundableArena: ArenaView = { ...sampleArena, status: "refundable", winningSide: "none" };
    expect(computeClaimableLamports(refundableArena, loserPos)).toBe(1 * LAMPORTS_PER_SOL);
  });

  it("formats SOL, USD, countdowns, and X share links cleanly", () => {
    expect(formatSol(1_500_000_000, 2)).toBe("1.5 SOL");
    expect(formatUsd(75.25)).toBe("$75.25");
    expect(formatCountdown(1125, 1000)).toBe("2m 5s");
    expect(formatCountdown(900, 1000)).toBe("Ended");
    const shareUrl = buildShareToXUrl(sampleArena, "https://callout.example");
    expect(shareUrl).toContain("https://x.com/intent/tweet?");
    expect(shareUrl).toContain("arena%3D7");
  });
});
