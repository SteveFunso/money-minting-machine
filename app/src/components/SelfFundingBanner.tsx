import { ExternalLink, Flame, Rocket } from "lucide-react";
import {
  FEE_RECEIVER_WALLET,
  LAMPORTS_PER_SOL,
  MAINNET_UNLOCK_GOAL_SOL,
  solscanAccountUrl,
} from "../lib/constants";

interface SelfFundingBannerProps {
  feeReceiverLamports: number;
  onGoSwap: () => void;
  onGoReclaim: () => void;
}

/**
 * Shown on Mainnet before the custom `callout.so` PvP Arena program is deployed.
 * Tracks real-time Mainnet SOL revenue earned from Instant Swap (0.85%) & Reclaim SOL (10%)
 * toward the 0.75 SOL self-funded Mainnet deployment goal.
 */
export function SelfFundingBanner({
  feeReceiverLamports,
  onGoSwap,
  onGoReclaim,
}: SelfFundingBannerProps) {
  const currentSol = feeReceiverLamports / LAMPORTS_PER_SOL;
  const pct = Math.min(100, Math.round((currentSol / MAINNET_UNLOCK_GOAL_SOL) * 100));

  return (
    <section className="rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-surface via-obsidian to-emerald-950/30 p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
            <Rocket className="h-4 w-4" aria-hidden="true" />
            <span>Self-Funding Mainnet PvP Arena Unlock</span>
          </div>
          <p className="text-sm text-slate-200">
            <strong>Instant Swap (0.85%)</strong> and <strong>Reclaim SOL (10%)</strong> are{" "}
            <span className="font-bold text-emerald-400">LIVE on Solana Mainnet</span> right now.
            Once fees hit <strong className="font-mono">{MAINNET_UNLOCK_GOAL_SOL} SOL</strong>, the
            custom CALLOUT PvP Prediction Arena deploys to Mainnet 100% self-funded!
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={onGoReclaim}
            className="min-h-[42px] rounded-xl bg-emerald-500 px-4 text-xs font-black text-slate-950 hover:bg-emerald-400"
          >
            Reclaim Free SOL
          </button>
          <button
            type="button"
            onClick={onGoSwap}
            className="min-h-[42px] rounded-xl border border-borderSubtle bg-obsidian px-4 text-xs font-bold text-white hover:border-slate-500"
          >
            Instant Swap
          </button>
        </div>
      </div>

      <div className="mt-4 space-y-1.5">
        <div className="flex items-center justify-between font-mono text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <Flame className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            Collected Mainnet Revenue: <strong className="text-white">{currentSol.toFixed(4)} SOL</strong> /{" "}
            {MAINNET_UNLOCK_GOAL_SOL.toFixed(2)} SOL ({pct}%)
          </span>
          <a
            href={solscanAccountUrl(FEE_RECEIVER_WALLET)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-emerald-300 hover:underline"
          >
            Solscan Live
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
        <div
          className="h-2.5 w-full overflow-hidden rounded-full bg-obsidian ring-1 ring-borderSubtle"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Mainnet PvP Arena self-funding progress"
        >
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all"
            style={{ width: `${Math.max(pct, 2)}%` }}
          />
        </div>
      </div>
    </section>
  );
}
