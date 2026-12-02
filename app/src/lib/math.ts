import { LAMPORTS_PER_SOL } from "./constants";
import type { ArenaView, PositionView, SideKey } from "../types/callout";

export interface PayoutEstimate {
  estimatedPayoutSol: number;
  netProfitSol: number;
  multiplier: number;
  protocolFeeSol: number;
  creatorFeeSol: number;
  totalPoolAfterSol: number;
}

/**
 * Estimates a player's payout if their chosen side wins after adding `stakeSol` to the pot.
 * Mirrors the exact on-chain parimutuel fee math (`1.5%` protocol + `0.5%` creator by default).
 */
export function estimateParimutuelPayout(
  yesPoolLamports: number,
  noPoolLamports: number,
  side: SideKey,
  stakeSol: number,
  protocolFeeBps: number,
  creatorFeeBps: number
): PayoutEstimate {
  const safeStake = Number.isFinite(stakeSol) && stakeSol > 0 ? stakeSol : 0;
  const stakeLamports = Math.round(safeStake * LAMPORTS_PER_SOL);

  const nextYes = side === "yes" ? yesPoolLamports + stakeLamports : yesPoolLamports;
  const nextNo = side === "no" ? noPoolLamports + stakeLamports : noPoolLamports;
  const totalAfter = nextYes + nextNo;
  const winningSidePool = side === "yes" ? nextYes : nextNo;

  if (stakeLamports <= 0 || winningSidePool <= 0) {
    return {
      estimatedPayoutSol: 0,
      netProfitSol: 0,
      multiplier: 0,
      protocolFeeSol: 0,
      creatorFeeSol: 0,
      totalPoolAfterSol: totalAfter / LAMPORTS_PER_SOL,
    };
  }

  const protocolFeeLamports = Math.floor((totalAfter * protocolFeeBps) / 10_000);
  const creatorFeeLamports = Math.floor((totalAfter * creatorFeeBps) / 10_000);
  const distributable = Math.max(0, totalAfter - protocolFeeLamports - creatorFeeLamports);
  const payoutLamports = Math.floor((stakeLamports * distributable) / winningSidePool);
  const estimatedPayoutSol = payoutLamports / LAMPORTS_PER_SOL;
  const multiplier = safeStake > 0 ? estimatedPayoutSol / safeStake : 0;

  return {
    estimatedPayoutSol,
    netProfitSol: estimatedPayoutSol - safeStake,
    multiplier,
    protocolFeeSol: protocolFeeLamports / LAMPORTS_PER_SOL,
    creatorFeeSol: creatorFeeLamports / LAMPORTS_PER_SOL,
    totalPoolAfterSol: totalAfter / LAMPORTS_PER_SOL,
  };
}

/**
 * Computes current displayed odds multipliers for YES and NO sides on an Arena card.
 */
export function computeSideMultipliers(
  yesPoolLamports: number,
  noPoolLamports: number,
  totalFeeBps: number
): { yesMultiplier: number | null; noMultiplier: number | null; yesPct: number; noPct: number } {
  const total = yesPoolLamports + noPoolLamports;
  if (total === 0) {
    return { yesMultiplier: null, noMultiplier: null, yesPct: 50, noPct: 50 };
  }
  const distributable = total * (1 - totalFeeBps / 10_000);
  const yesPct = Math.round((yesPoolLamports / total) * 100);
  const noPct = 100 - yesPct;

  return {
    yesMultiplier: yesPoolLamports > 0 ? distributable / yesPoolLamports : null,
    noMultiplier: noPoolLamports > 0 ? distributable / noPoolLamports : null,
    yesPct,
    noPct,
  };
}

/**
 * Computes exact claimable lamports for a user's Position on a finalized Arena.
 */
export function computeClaimableLamports(arena: ArenaView, position: PositionView): number {
  if (position.claimed) return 0;
  if (arena.status === "refundable") {
    return position.amountLamports;
  }
  if (arena.status === "resolved" && arena.winningSide === position.side) {
    const winPool = arena.winningSide === "yes" ? arena.yesPoolLamports : arena.noPoolLamports;
    if (winPool <= 0) return 0;
    return Math.floor((position.amountLamports * arena.distributablePoolLamports) / winPool);
  }
  return 0;
}

export function formatSol(lamports: number, decimals = 3): string {
  const sol = lamports / LAMPORTS_PER_SOL;
  if (sol === 0) return "0 SOL";
  if (sol < 0.001) return `${sol.toFixed(5)} SOL`;
  return `${sol.toFixed(decimals).replace(/\.?0+$/, "")} SOL`;
}

export function formatUsd(amount: number): string {
  if (!Number.isFinite(amount)) return "$0.00";
  if (amount >= 1000) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 2,
    }).format(amount);
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(amount);
}

export function formatCountdown(targetUnixSec: number, nowUnixSec: number): string {
  const diff = targetUnixSec - nowUnixSec;
  if (diff <= 0) return "Ended";
  const days = Math.floor(diff / 86_400);
  const hours = Math.floor((diff % 86_400) / 3_600);
  const mins = Math.floor((diff % 3_600) / 60);
  const secs = diff % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function shortenAddress(addr: string): string {
  if (addr.length <= 10) return addr;
  return `${addr.slice(0, 4)}...${addr.slice(-4)}`;
}

/**
 * Generates a ready-to-post X (Twitter) intent URL so Callout hosts can share their pot
 * and collect their automatic 0.5% creator cut.
 */
export function buildShareToXUrl(arena: ArenaView, originUrl: string): string {
  const totalSol = formatSol(arena.yesPoolLamports + arena.noPoolLamports, 2);
  const text = `I put a CALLOUT live on Solana: "${arena.question}" (${arena.assetSymbol} target ${formatUsd(arena.targetPriceUsd)}). Pot is ${totalSol}. Back YES or fade me on NO — winners split the pot, zero house edge:`;
  const targetUrl = `${originUrl}/?arena=${arena.arenaId}`;
  return `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(targetUrl)}`;
}
