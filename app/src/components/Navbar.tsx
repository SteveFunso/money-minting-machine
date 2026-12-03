import { ArrowLeftRight, Code2, Coins, Flame, RefreshCw, ShieldCheck, Ticket, Zap } from "lucide-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { GITHUB_REPO_URL, SOLANA_CLUSTER } from "../lib/constants";
import type { AppViewTab } from "../types/callout";

interface NavbarProps {
  activeView: AppViewTab;
  onSelectView: (view: AppViewTab) => void;
  isAdmin: boolean;
  loading: boolean;
  onRefresh: () => void;
  claimableCount: number;
}

export function Navbar({
  activeView,
  onSelectView,
  isAdmin,
  loading,
  onRefresh,
  claimableCount,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-borderSubtle bg-obsidian/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onSelectView("arenas")}
            className="flex items-center gap-2 text-left"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
              <Flame className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <span className="block text-base font-black tracking-tight text-white">CALLOUT</span>
              <span className="block text-[11px] font-medium text-slate-400">
                Zero-House PvP Arena
              </span>
            </div>
          </button>

          <span
            className={`hidden items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide sm:inline-flex ${
              SOLANA_CLUSTER === "mainnet-beta"
                ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                : "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"
            }`}
          >
            <Zap className="h-3 w-3" aria-hidden="true" />
            {SOLANA_CLUSTER === "mainnet-beta" ? "Solana Mainnet" : "Solana Devnet"}
          </span>
        </div>

        <nav aria-label="Primary" className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => onSelectView("reclaim")}
            aria-current={activeView === "reclaim" ? "page" : undefined}
            className={`flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition ${
              activeView === "reclaim"
                ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40"
                : "text-slate-300 hover:bg-surface hover:text-white"
            }`}
          >
            <Coins className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span>Reclaim SOL</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectView("swap")}
            aria-current={activeView === "swap" ? "page" : undefined}
            className={`flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition ${
              activeView === "swap"
                ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40"
                : "text-slate-300 hover:bg-surface hover:text-white"
            }`}
          >
            <ArrowLeftRight className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>Instant Swap</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectView("arenas")}
            aria-current={activeView === "arenas" ? "page" : undefined}
            className={`min-h-[44px] rounded-xl px-3 text-sm font-semibold transition ${
              activeView === "arenas"
                ? "bg-surfaceHover text-white ring-1 ring-borderSubtle"
                : "text-slate-400 hover:bg-surface hover:text-slate-100"
            }`}
          >
            Live Arenas
          </button>

          <button
            type="button"
            onClick={() => onSelectView("positions")}
            aria-current={activeView === "positions" ? "page" : undefined}
            className={`relative flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition ${
              activeView === "positions"
                ? "bg-surfaceHover text-white ring-1 ring-borderSubtle"
                : "text-slate-400 hover:bg-surface hover:text-slate-100"
            }`}
          >
            <Ticket className="h-4 w-4" aria-hidden="true" />
            <span>My Positions</span>
            {claimableCount > 0 && (
              <span className="ml-0.5 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[11px] font-bold text-slate-950">
                {claimableCount}
              </span>
            )}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => onSelectView("admin")}
              aria-current={activeView === "admin" ? "page" : undefined}
              className={`flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition ${
                activeView === "admin"
                  ? "bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/40"
                  : "text-amber-300/80 hover:bg-amber-500/10 hover:text-amber-200"
              }`}
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Admin</span>
            </button>
          )}
        </nav>

        <div className="flex items-center gap-2">
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/20 hover:text-emerald-200 md:inline-flex"
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open Source</span>
          </a>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh on-chain data"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-borderSubtle bg-surface text-slate-300 transition hover:bg-surfaceHover hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          </button>
          <WalletMultiButton />
        </div>
      </div>
    </header>
  );
}
