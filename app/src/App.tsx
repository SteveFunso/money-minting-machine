import { useCallback, useEffect, useMemo, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { AlertCircle, Flame, PlusCircle } from "lucide-react";
import { AdminTreasuryView } from "./components/AdminTreasuryView";
import { ArenaCard } from "./components/ArenaCard";
import { CreateArenaModal } from "./components/CreateArenaModal";
import { FilterBar } from "./components/FilterBar";
import { GeoDisclaimerBanner } from "./components/GeoDisclaimerBanner";
import { HeroBanner } from "./components/HeroBanner";
import { InstantSwapView } from "./components/InstantSwapView";
import { MyPositionsView } from "./components/MyPositionsView";
import { Navbar } from "./components/Navbar";
import { PriceTicker } from "./components/PriceTicker";
import { ReclaimSolView } from "./components/ReclaimSolView";
import { SelfFundingBanner } from "./components/SelfFundingBanner";
import { StakeModal } from "./components/StakeModal";
import { ToastList } from "./components/ToastList";
import {
  cancelExpiredArenaTx,
  claimCreatorFeeTx,
  claimPayoutTx,
  createArenaTx,
  friendlyErrorMessage,
  placeStakeTx,
  resolveArenaTx,
  updateConfigTx,
  withdrawTreasuryTx,
} from "./lib/calloutClient";
import {
  CALLOUT_PROGRAM_ID,
  ENV_ADMIN_WALLET,
  GITHUB_REPO_URL,
  SOLANA_CLUSTER,
  solscanAccountUrl,
} from "./lib/constants";
import { computeClaimableLamports } from "./lib/math";
import { useCalloutStore } from "./store/useCalloutStore";
import type { AnchorWalletLike, ArenaView, SideKey } from "./types/callout";

export function CalloutShell() {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [nowSecs, setNowSecs] = useState(() => Math.floor(Date.now() / 1000));

  const {
    config,
    arenas,
    positions,
    prices,
    feeReceiverLamports,
    loading,
    error,
    activeView,
    filterTab,
    assetFilter,
    searchQuery,
    selectedArenaPubkey,
    createModalOpen,
    toasts,
    setActiveView,
    setFilterTab,
    setAssetFilter,
    setSearchQuery,
    openArenaModal,
    setCreateModalOpen,
    pushToast,
    dismissToast,
    refreshData,
  } = useCalloutStore();

  const walletAddress = wallet.publicKey ? wallet.publicKey.toBase58() : null;

  const anchorWallet: AnchorWalletLike | null = useMemo(() => {
    if (!wallet.publicKey || !wallet.signTransaction || !wallet.signAllTransactions) {
      return null;
    }
    return {
      publicKey: wallet.publicKey,
      signTransaction: wallet.signTransaction as AnchorWalletLike["signTransaction"],
      signAllTransactions: wallet.signAllTransactions as AnchorWalletLike["signAllTransactions"],
    };
  }, [wallet.publicKey, wallet.signTransaction, wallet.signAllTransactions]);

  const isAdmin = Boolean(
    walletAddress &&
      ((config && config.admin === walletAddress) ||
        (ENV_ADMIN_WALLET && ENV_ADMIN_WALLET === walletAddress))
  );

  const handleRefresh = useCallback(() => {
    void refreshData(connection, wallet.publicKey ?? null);
  }, [connection, wallet.publicKey, refreshData]);

  useEffect(() => {
    handleRefresh();
    const poll = window.setInterval(handleRefresh, 15_000);
    return () => window.clearInterval(poll);
  }, [handleRefresh]);

  useEffect(() => {
    const tick = window.setInterval(() => {
      setNowSecs(Math.floor(Date.now() / 1000));
    }, 1000);
    return () => window.clearInterval(tick);
  }, []);

  // Support direct ?arena=<id> deep links shared on X
  useEffect(() => {
    if (typeof window === "undefined" || arenas.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const sharedId = params.get("arena");
    if (sharedId) {
      const target = arenas.find((a) => String(a.arenaId) === sharedId);
      if (target) {
        openArenaModal(target.pubkey);
      }
    }
  }, [arenas, openArenaModal]);

  const filteredArenas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return arenas.filter((a) => {
      if (assetFilter !== "ALL" && a.assetSymbol !== assetFilter) return false;
      if (q && !a.question.toLowerCase().includes(q) && !a.assetSymbol.toLowerCase().includes(q)) {
        return false;
      }
      if (filterTab === "open") return a.status === "open" && nowSecs < a.lockTs;
      if (filterTab === "settle") return a.status === "open" && nowSecs >= a.lockTs;
      if (filterTab === "finished") return a.status !== "open";
      return true;
    });
  }, [arenas, assetFilter, searchQuery, filterTab, nowSecs]);

  const claimableCount = useMemo(() => {
    return arenas.reduce((count, arena) => {
      const pos = positions[arena.pubkey];
      return pos && computeClaimableLamports(arena, pos) > 0 ? count + 1 : count;
    }, 0);
  }, [arenas, positions]);

  const selectedArena = useMemo(
    () => arenas.find((a) => a.pubkey === selectedArenaPubkey) ?? null,
    [arenas, selectedArenaPubkey]
  );

  async function runTx(title: string, fn: (w: AnchorWalletLike) => Promise<string>) {
    if (!anchorWallet) {
      pushToast({
        tone: "error",
        title: "Wallet not connected",
        detail: "Please connect Phantom or Solflare first.",
      });
      return;
    }
    try {
      const sig = await fn(anchorWallet);
      pushToast({
        tone: "success",
        title,
        txSignature: sig,
      });
      await refreshData(connection, anchorWallet.publicKey);
    } catch (err: unknown) {
      pushToast({
        tone: "error",
        title: "Transaction failed",
        detail: friendlyErrorMessage(err),
      });
      throw err;
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-obsidian text-slate-100">
      <GeoDisclaimerBanner />
      <Navbar
        activeView={activeView}
        onSelectView={setActiveView}
        isAdmin={isAdmin}
        loading={loading}
        onRefresh={handleRefresh}
        claimableCount={claimableCount}
      />
      <PriceTicker prices={prices} />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6">
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              {error}
            </span>
            <button
              type="button"
              onClick={handleRefresh}
              className="rounded-lg bg-rose-500/20 px-3 py-1.5 font-bold text-rose-100 hover:bg-rose-500/30"
            >
              Retry
            </button>
          </div>
        )}

        {SOLANA_CLUSTER === "mainnet-beta" && !config && (
          <SelfFundingBanner
            feeReceiverLamports={feeReceiverLamports}
            onGoSwap={() => setActiveView("swap")}
            onGoReclaim={() => setActiveView("reclaim")}
          />
        )}

        {activeView === "reclaim" && (
          <ReclaimSolView
            connection={connection}
            wallet={anchorWallet}
            feeReceiverLamports={feeReceiverLamports}
            onSuccess={(title, txSignature) => {
              pushToast({ tone: "success", title, txSignature });
              handleRefresh();
            }}
            onError={(title, detail) => {
              pushToast({ tone: "error", title, detail });
            }}
          />
        )}

        {activeView === "swap" && (
          <InstantSwapView
            connection={connection}
            wallet={anchorWallet}
            feeReceiverLamports={feeReceiverLamports}
            onSuccess={(title, txSignature) => {
              pushToast({ tone: "success", title, txSignature });
              handleRefresh();
            }}
            onError={(title, detail) => {
              pushToast({ tone: "error", title, detail });
            }}
          />
        )}

        {activeView === "arenas" && (
          <>
            <HeroBanner
              config={config}
              arenas={arenas}
              onOpenCreate={() => setCreateModalOpen(true)}
            />

            <FilterBar
              filterTab={filterTab}
              onFilterTab={setFilterTab}
              assetFilter={assetFilter}
              onAssetFilter={setAssetFilter}
              searchQuery={searchQuery}
              onSearchQuery={setSearchQuery}
            />

            {loading && arenas.length === 0 ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-64 animate-pulse rounded-2xl border border-borderSubtle bg-surface/60"
                  />
                ))}
              </div>
            ) : filteredArenas.length === 0 ? (
              <section className="rounded-2xl border border-dashed border-borderSubtle bg-surface/50 p-12 text-center">
                <Flame className="mx-auto h-10 w-10 text-emerald-400/70" aria-hidden="true" />
                <h2 className="mt-3 text-lg font-bold text-white">No Callouts match your filter</h2>
                <p className="mt-1 text-sm text-slate-400">
                  Be the first to put a live price call on the board and earn 0.5% of the pot automatically.
                </p>
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(true)}
                  className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
                >
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  Create First Callout
                </button>
              </section>
            ) : (
              <section
                aria-label="Active Callout Arenas"
                className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
              >
                {filteredArenas.map((arena) => (
                  <ArenaCard
                    key={arena.pubkey}
                    arena={arena}
                    position={positions[arena.pubkey]}
                    livePrice={prices[arena.assetSymbol]}
                    nowSecs={nowSecs}
                    onOpenArena={openArenaModal}
                  />
                ))}
              </section>
            )}
          </>
        )}

        {activeView === "positions" && (
          <MyPositionsView
            walletAddress={walletAddress}
            arenas={arenas}
            positions={positions}
            onOpenArena={openArenaModal}
          />
        )}

        {activeView === "admin" && isAdmin && (
          <AdminTreasuryView
            config={config}
            onWithdrawTreasury={(amountSol) =>
              runTx("Treasury SOL withdrawn", (w) => withdrawTreasuryTx(connection, w, amountSol))
            }
            onUpdateConfig={(params) =>
              runTx("Protocol config updated", (w) => updateConfigTx(connection, w, params))
            }
          />
        )}
      </main>

      <footer className="border-t border-borderSubtle/70 bg-surface/40 px-4 py-5 text-xs text-slate-400">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <span>CALLOUT Protocol · 100% Open-Source &amp; Non-Custodial on Solana</span>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-emerald-300 hover:underline"
            >
              100% Open Source (GitHub)
            </a>
            <a
              href={solscanAccountUrl(CALLOUT_PROGRAM_ID)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono hover:text-white"
            >
              Program: {CALLOUT_PROGRAM_ID.slice(0, 8)}...{CALLOUT_PROGRAM_ID.slice(-6)}
            </a>
          </div>
        </div>
      </footer>

      <StakeModal
        arena={selectedArena}
        position={selectedArena ? positions[selectedArena.pubkey] : undefined}
        config={config}
        livePrice={selectedArena ? prices[selectedArena.assetSymbol] : undefined}
        walletAddress={walletAddress}
        nowSecs={nowSecs}
        onClose={() => openArenaModal(null)}
        onStake={(arena: ArenaView, side: SideKey, amountSol: number) =>
          runTx(`Staked ${amountSol} SOL on ${side.toUpperCase()}`, (w) =>
            placeStakeTx(connection, w, arena, side, amountSol)
          )
        }
        onResolve={(arena: ArenaView) =>
          runTx("Callout settled via Pyth", (w) => resolveArenaTx(connection, w, arena))
        }
        onCancelExpired={(arena: ArenaView) =>
          runTx("Emergency refund unlocked", (w) => cancelExpiredArenaTx(connection, w, arena))
        }
        onClaim={(arena: ArenaView) =>
          runTx("Payout claimed to your wallet!", (w) => claimPayoutTx(connection, w, arena))
        }
        onClaimCreatorFee={(arena: ArenaView) =>
          runTx("Creator fee claimed!", (w) => claimCreatorFeeTx(connection, w, arena))
        }
      />

      <CreateArenaModal
        open={createModalOpen}
        config={config}
        prices={prices}
        walletAddress={walletAddress}
        onClose={() => setCreateModalOpen(false)}
        onCreate={(params) =>
          runTx("Callout launched on-chain!", (w) =>
            createArenaTx(connection, w, {
              ...params,
              arenaId: config?.arenaCount ?? arenas.length,
            })
          )
        }
      />

      <ToastList toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default CalloutShell;
