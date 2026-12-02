import { CheckCircle2, Sparkles, Ticket } from "lucide-react";
import { computeClaimableLamports, formatSol, formatUsd } from "../lib/math";
import type { ArenaView, PositionView } from "../types/callout";

interface MyPositionsViewProps {
  walletAddress: string | null;
  arenas: ArenaView[];
  positions: Record<string, PositionView>;
  onOpenArena: (pubkey: string) => void;
}

export function MyPositionsView({
  walletAddress,
  arenas,
  positions,
  onOpenArena,
}: MyPositionsViewProps) {
  if (!walletAddress) {
    return (
      <section className="rounded-2xl border border-borderSubtle bg-surface p-10 text-center">
        <Ticket className="mx-auto h-10 w-10 text-slate-500" aria-hidden="true" />
        <h2 className="mt-3 text-lg font-bold text-white">Connect Your Wallet</h2>
        <p className="mt-1 text-sm text-slate-400">
          Connect Phantom or Solflare to view your active stakes, claimable winnings, and hosted Callouts.
        </p>
      </section>
    );
  }

  const myStakedArenas = arenas.filter((a) => Boolean(positions[a.pubkey]));
  const myHostedArenas = arenas.filter((a) => a.creator === walletAddress);

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <h2 className="text-lg font-black text-white">
          My Staked Callouts ({myStakedArenas.length})
        </h2>
        {myStakedArenas.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-borderSubtle bg-surface/50 p-8 text-center text-sm text-slate-400">
            You haven&apos;t staked in any Callouts yet. Pick YES or NO on a live duel to get started.
          </div>
        ) : (
          <div className="grid gap-3">
            {myStakedArenas.map((arena) => {
              const pos = positions[arena.pubkey];
              const claimable = computeClaimableLamports(arena, pos);
              return (
                <div
                  key={arena.pubkey}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-borderSubtle bg-surface p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-slate-400">#{arena.arenaId}</span>
                      <span className="rounded bg-obsidian px-2 py-0.5 font-mono text-slate-200">
                        {arena.assetSymbol}
                      </span>
                      <span
                        className={`font-bold uppercase ${
                          pos.side === "yes" ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        Backed {pos.side} ({formatSol(pos.amountLamports, 3)})
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-bold text-white">{arena.question}</p>
                    <p className="text-xs text-slate-400">
                      Target: {formatUsd(arena.targetPriceUsd)} · Status: {arena.status.toUpperCase()}
                      {arena.status === "resolved" ? ` (Winner: ${arena.winningSide.toUpperCase()})` : ""}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenArena(arena.pubkey)}
                    className={`min-h-[44px] shrink-0 rounded-xl px-4 text-xs font-bold transition ${
                      claimable > 0
                        ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                        : "bg-obsidian text-slate-200 ring-1 ring-borderSubtle hover:text-white"
                    }`}
                  >
                    {claimable > 0 ? (
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Claim {formatSol(claimable, 4)}
                      </span>
                    ) : pos.claimed ? (
                      "Claimed"
                    ) : (
                      "View Duel"
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-black text-white">
          <Sparkles className="h-5 w-5 text-amber-400" aria-hidden="true" />
          Callouts You Hosted ({myHostedArenas.length})
        </h2>
        {myHostedArenas.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-borderSubtle bg-surface/50 p-8 text-center text-sm text-slate-400">
            Start a Callout and share the link on X to earn 0.50% of every settled pot automatically.
          </div>
        ) : (
          <div className="grid gap-3">
            {myHostedArenas.map((arena) => {
              const pot = arena.yesPoolLamports + arena.noPoolLamports;
              const estHostCut = Math.floor((pot * arena.creatorFeeBps) / 10_000);
              return (
                <div
                  key={arena.pubkey}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-borderSubtle bg-surface p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-sm font-bold text-white">
                      #{arena.arenaId} — {arena.question}
                    </p>
                    <p className="mt-1 font-mono text-xs text-slate-400">
                      Pot: {formatSol(pot, 3)} · Est. Host Cut: {formatSol(estHostCut, 4)} · Status:{" "}
                      {arena.status.toUpperCase()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenArena(arena.pubkey)}
                    className="min-h-[44px] shrink-0 rounded-xl bg-obsidian px-4 text-xs font-bold text-slate-200 ring-1 ring-borderSubtle hover:text-white"
                  >
                    Manage / Share
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
