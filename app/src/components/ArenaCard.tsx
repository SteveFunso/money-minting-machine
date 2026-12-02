import { CheckCircle2, Clock, Share2, ShieldAlert, TrendingUp } from "lucide-react";
import {
  buildShareToXUrl,
  computeClaimableLamports,
  computeSideMultipliers,
  formatCountdown,
  formatSol,
  formatUsd,
  shortenAddress,
} from "../lib/math";
import type { ArenaView, LivePythPrice, PositionView } from "../types/callout";

interface ArenaCardProps {
  arena: ArenaView;
  position?: PositionView;
  livePrice?: LivePythPrice;
  nowSecs: number;
  onOpenArena: (pubkey: string) => void;
}

export function ArenaCard({
  arena,
  position,
  livePrice,
  nowSecs,
  onOpenArena,
}: ArenaCardProps) {
  const totalPool = arena.yesPoolLamports + arena.noPoolLamports;
  const totalFeeBps = arena.protocolFeeBps + arena.creatorFeeBps;
  const { yesMultiplier, noMultiplier, yesPct, noPct } = computeSideMultipliers(
    arena.yesPoolLamports,
    arena.noPoolLamports,
    totalFeeBps
  );

  const isOpenForBets = arena.status === "open" && nowSecs < arena.lockTs;
  const isLockedAwaitingResolve =
    arena.status === "open" && nowSecs >= arena.lockTs && nowSecs < arena.resolveTs;
  const isReadyToResolve = arena.status === "open" && nowSecs >= arena.resolveTs;
  const claimable = position ? computeClaimableLamports(arena, position) : 0;

  const statusBadge = (() => {
    if (arena.status === "resolved") {
      return {
        label: `Won: ${arena.winningSide.toUpperCase()}`,
        cls:
          arena.winningSide === "yes"
            ? "bg-emerald-500/20 text-emerald-300 ring-emerald-500/40"
            : "bg-rose-500/20 text-rose-300 ring-rose-500/40",
      };
    }
    if (arena.status === "refundable") {
      return {
        label: "100% Refundable",
        cls: "bg-sky-500/20 text-sky-300 ring-sky-500/40",
      };
    }
    if (isReadyToResolve) {
      return {
        label: "Ready to Settle",
        cls: "bg-amber-500/20 text-amber-200 ring-amber-500/40",
      };
    }
    if (isLockedAwaitingResolve) {
      return {
        label: "Bets Locked",
        cls: "bg-purple-500/20 text-purple-200 ring-purple-500/40",
      };
    }
    return {
      label: "Live Open",
      cls: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
    };
  })();

  const shareUrl = buildShareToXUrl(
    arena,
    typeof window !== "undefined" ? window.location.origin : "https://callout.app"
  );

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-borderSubtle bg-surface p-5 transition hover:border-slate-600">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-obsidian px-2.5 py-1 font-mono text-xs font-bold text-slate-200 ring-1 ring-borderSubtle">
              {arena.assetSymbol}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ring-1 ${statusBadge.cls}`}
            >
              {statusBadge.label}
            </span>
          </div>
          <span className="font-mono text-xs text-slate-400">#{arena.arenaId}</span>
        </div>

        <div>
          <h2 className="text-base font-bold leading-snug text-white">{arena.question}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1 font-mono">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              Target: <strong className="text-slate-100">{formatUsd(arena.targetPriceUsd)}</strong>
            </span>
            {arena.status === "resolved" ? (
              <span className="font-mono">
                Final: <strong className="text-white">{formatUsd(arena.resolvedPriceUsd)}</strong>
              </span>
            ) : livePrice ? (
              <span className="font-mono">
                Now: <strong className="text-slate-200">{formatUsd(livePrice.priceUsd)}</strong>
              </span>
            ) : null}
          </div>
        </div>

        {/* Pool distribution bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-emerald-400">
              YES {yesPct}% ({formatSol(arena.yesPoolLamports, 2)})
            </span>
            <span className="text-rose-400">
              NO {noPct}% ({formatSol(arena.noPoolLamports, 2)})
            </span>
          </div>
          <div
            className="flex h-2.5 w-full overflow-hidden rounded-full bg-obsidian"
            aria-label={`YES ${yesPct} percent versus NO ${noPct} percent`}
          >
            <div
              className="bg-emerald-500 transition-all"
              style={{ width: `${yesPct}%` }}
            />
            <div
              className="bg-rose-500 transition-all"
              style={{ width: `${noPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between font-mono text-[11px] text-slate-400">
            <span>{yesMultiplier ? `${yesMultiplier.toFixed(2)}x est.` : "First YES sets odds"}</span>
            <span>Pot: {formatSol(totalPool, 2)}</span>
            <span>{noMultiplier ? `${noMultiplier.toFixed(2)}x est.` : "First NO sets odds"}</span>
          </div>
        </div>

        {position && (
          <div className="flex items-center justify-between rounded-xl bg-obsidian/80 px-3 py-2 text-xs ring-1 ring-borderSubtle">
            <span className="text-slate-300">
              Your stake:{" "}
              <strong className={position.side === "yes" ? "text-emerald-300" : "text-rose-300"}>
                {position.side.toUpperCase()} {formatSol(position.amountLamports, 3)}
              </strong>
            </span>
            {claimable > 0 ? (
              <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Claim {formatSol(claimable, 3)}
              </span>
            ) : position.claimed ? (
              <span className="text-slate-400">Claimed</span>
            ) : null}
          </div>
        )}
      </div>

      <div className="mt-5 space-y-3 border-t border-borderSubtle/70 pt-3">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="inline-flex items-center gap-1 font-mono">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {isOpenForBets
              ? `Locks in ${formatCountdown(arena.lockTs, nowSecs)}`
              : isLockedAwaitingResolve
                ? `Settles in ${formatCountdown(arena.resolveTs, nowSecs)}`
                : isReadyToResolve
                  ? "Settlement window open"
                  : `Host: ${shortenAddress(arena.creator)}`}
          </span>
          {arena.status === "open" &&
            (arena.yesPoolLamports === 0 || arena.noPoolLamports === 0) &&
            totalPool > 0 && (
              <span
                className="inline-flex items-center gap-1 text-[11px] text-amber-300"
                title="If the other side stays empty, 100% of stakes refund with 0% fee."
              >
                <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                Needs opponent
              </span>
            )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenArena(arena.pubkey)}
            className={`min-h-[44px] flex-1 rounded-xl px-4 text-sm font-bold transition ${
              claimable > 0
                ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                : isReadyToResolve
                  ? "bg-amber-400 text-slate-950 hover:bg-amber-300"
                  : isOpenForBets
                    ? "bg-white text-slate-950 hover:bg-slate-200"
                    : "bg-surfaceHover text-slate-200 ring-1 ring-borderSubtle hover:bg-slate-700"
            }`}
          >
            {claimable > 0
              ? `Claim ${formatSol(claimable, 3)}`
              : isReadyToResolve
                ? "Settle Now"
                : isOpenForBets
                  ? "Pick YES or NO"
                  : "Inspect Duel"}
          </button>

          <a
            href={shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Share Callout #${arena.arenaId} on X`}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-borderSubtle bg-obsidian text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  );
}
