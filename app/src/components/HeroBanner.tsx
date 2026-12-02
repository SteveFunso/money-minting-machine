import { PlusCircle, Sparkles, Trophy, Users } from "lucide-react";
import { formatSol } from "../lib/math";
import type { ArenaView, ProtocolConfigView } from "../types/callout";

interface HeroBannerProps {
  config: ProtocolConfigView | null;
  arenas: ArenaView[];
  onOpenCreate: () => void;
}

export function HeroBanner({ config, arenas, onOpenCreate }: HeroBannerProps) {
  const activePotLamports = arenas
    .filter((a) => a.status === "open")
    .reduce((acc, a) => acc + a.yesPoolLamports + a.noPoolLamports, 0);

  const creatorFeePct = config ? (config.creatorFeeBps / 100).toFixed(2) : "0.50";
  const totalFeePct = config
    ? ((config.protocolFeeBps + config.creatorFeeBps) / 100).toFixed(2)
    : "2.00";

  return (
    <section className="relative overflow-hidden rounded-2xl border border-borderSubtle bg-gradient-to-br from-surface via-obsidian to-emerald-950/25 p-6 sm:p-8">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/25">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>No House Edge · {creatorFeePct}% Automatic Host Cut</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white sm:text-4xl">
            Put your money where your mouth is, and take theirs.
          </h1>
          <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
            Spin up a timed YES vs. NO price duel in 10 seconds, share the link under a bad take on
            X, and split the losers&apos; pot automatically via live Pyth feeds. Flat {totalFeePct}%
            fee only when both sides play — one-sided pots refund 100% free.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
          <button
            type="button"
            onClick={onOpenCreate}
            disabled={config?.paused}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PlusCircle className="h-5 w-5" aria-hidden="true" />
            <span>Start a Callout (Earn {creatorFeePct}%)</span>
          </button>
          {config?.paused && (
            <p className="text-center text-xs font-medium text-amber-300">
              New Callouts temporarily paused by admin. Claims remain open.
            </p>
          )}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 border-t border-borderSubtle/70 pt-5 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-xl bg-obsidian/70 px-4 py-3 ring-1 ring-borderSubtle/60">
          <Trophy className="h-5 w-5 text-emerald-400" aria-hidden="true" />
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Active Live Pots
            </div>
            <div className="font-mono text-base font-bold text-white">
              {formatSol(activePotLamports, 2)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl bg-obsidian/70 px-4 py-3 ring-1 ring-borderSubtle/60">
          <Users className="h-5 w-5 text-sky-400" aria-hidden="true" />
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Total Duels Created
            </div>
            <div className="font-mono text-base font-bold text-white">
              {config ? config.arenaCount : arenas.length}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl bg-obsidian/70 px-4 py-3 ring-1 ring-borderSubtle/60">
          <Sparkles className="h-5 w-5 text-amber-400" aria-hidden="true" />
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Host Rewards Paid
            </div>
            <div className="font-mono text-base font-bold text-amber-300">
              {config ? formatSol(config.totalCreatorFees, 3) : "0 SOL"}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
