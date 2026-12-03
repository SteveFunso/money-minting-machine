import { useId, useState } from "react";
import { Connection } from "@solana/web3.js";
import {
  CheckCircle2,
  Coins,
  ExternalLink,
  Loader2,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  FEE_RECEIVER_WALLET,
  GITHUB_REPO_URL,
  RECLAIM_SERVICE_FEE_BPS,
  solscanAccountUrl,
} from "../lib/constants";
import { formatSol } from "../lib/math";
import {
  computeReclaimBreakdown,
  executeReclaimSol,
  scanReclaimableTokenAccounts,
  type EmptyTokenAccountInfo,
  type ReclaimScanResult,
} from "../lib/reclaimSol";
import type { AnchorWalletLike } from "../types/callout";

interface ReclaimSolViewProps {
  connection: Connection;
  wallet: AnchorWalletLike | null;
  feeReceiverLamports: number;
  onSuccess: (title: string, txSignature: string) => void;
  onError: (title: string, detail: string) => void;
}

export function ReclaimSolView({
  connection,
  wallet,
  feeReceiverLamports,
  onSuccess,
  onError,
}: ReclaimSolViewProps) {
  const customRpcId = useId();
  const [scanning, setScanning] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [scanResult, setScanResult] = useState<ReclaimScanResult | null>(null);
  const [selectedPubkeys, setSelectedPubkeys] = useState<Set<string>>(new Set());
  const [customRpcUrl, setCustomRpcUrl] = useState("");
  const [showCustomRpc, setShowCustomRpc] = useState(false);

  const activeConnection = customRpcUrl.trim().startsWith("http")
    ? new Connection(customRpcUrl.trim(), "confirmed")
    : connection;

  const selectedAccounts: EmptyTokenAccountInfo[] = (scanResult?.accounts ?? []).filter((a) =>
    selectedPubkeys.has(a.accountPubkey)
  );
  const breakdown = computeReclaimBreakdown(selectedAccounts, feeReceiverLamports);

  async function handleScan() {
    if (!wallet) {
      onError("Wallet not connected", "Connect Phantom or Solflare to scan for trapped SOL.");
      return;
    }
    setScanning(true);
    try {
      const result = await scanReclaimableTokenAccounts(activeConnection, wallet.publicKey);
      setScanResult(result);
      setSelectedPubkeys(new Set(result.accounts.slice(0, 15).map((a) => a.accountPubkey)));
    } catch (err: unknown) {
      onError(
        "Scan failed",
        err instanceof Error ? err.message : "Could not scan wallet token accounts."
      );
    } finally {
      setScanning(false);
    }
  }

  function toggleAccount(pubkey: string) {
    setSelectedPubkeys((prev) => {
      const next = new Set(prev);
      if (next.has(pubkey)) next.delete(pubkey);
      else if (next.size < 15) next.add(pubkey);
      return next;
    });
  }

  async function handleReclaim() {
    if (!wallet || selectedAccounts.length === 0) return;
    setClaiming(true);
    try {
      const res = await executeReclaimSol({
        connection: activeConnection,
        wallet,
        accounts: selectedAccounts,
        feeReceiverCurrentLamports: feeReceiverLamports,
      });
      onSuccess(
        `Reclaimed ${formatSol(res.breakdown.userNetLamports, 4)} from ${res.closedCount} dead token accounts!`,
        res.signature
      );
      // Re-scan to clear closed accounts from list
      const updated = await scanReclaimableTokenAccounts(activeConnection, wallet.publicKey);
      setScanResult(updated);
      setSelectedPubkeys(new Set(updated.accounts.slice(0, 15).map((a) => a.accountPubkey)));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onError(
        "Reclaim failed",
        msg.includes("User rejected")
          ? "Transaction cancelled in your wallet."
          : msg.slice(0, 180)
      );
    } finally {
      setClaiming(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <div className="rounded-2xl border border-borderSubtle bg-surface p-6 shadow-xl">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-300 ring-1 ring-amber-500/30">
            <Coins className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Free Money Hidden in Your Solana Wallet</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
            Reclaim Trapped SOL Rent
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Every empty memecoin or token left over in your wallet locks{" "}
            <strong className="font-mono text-white">~0.00204 SOL</strong> in Solana rent. Close
            only verified <strong className="text-emerald-300">0-balance</strong> accounts in 1
            click—you keep <strong>{100 - RECLAIM_SERVICE_FEE_BPS / 100}%</strong> free, and a{" "}
            <strong>{RECLAIM_SERVICE_FEE_BPS / 100}%</strong> service fee supports CALLOUT.
          </p>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={scanning}
            onClick={handleScan}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {scanning ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {!wallet
                ? "Connect Wallet to Scan for Free SOL"
                : scanning
                  ? "Scanning Wallet..."
                  : scanResult
                    ? "Re-Scan Wallet"
                    : "Scan My Wallet for Trapped SOL"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowCustomRpc((v) => !v)}
            className="min-h-[48px] rounded-xl border border-borderSubtle bg-obsidian px-4 text-xs font-bold text-slate-300 hover:text-white"
          >
            {showCustomRpc ? "Hide Deep-Scan RPC" : "Deep-Scan RPC"}
          </button>
        </div>

        {showCustomRpc && (
          <div className="mt-4 space-y-1.5 rounded-xl border border-borderSubtle bg-obsidian p-4 text-xs">
            <label htmlFor={customRpcId} className="block font-bold text-slate-200">
              Optional Free Alchemy / QuickNode RPC URL (Scans 100% of obscure memecoins)
            </label>
            <input
              id={customRpcId}
              type="url"
              value={customRpcUrl}
              onChange={(e) => setCustomRpcUrl(e.target.value)}
              placeholder="https://solana-mainnet.g.alchemy.com/v2/YOUR_FREE_KEY"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className="min-h-[44px] w-full rounded-xl border border-borderSubtle bg-surface px-3 font-mono text-xs text-white"
            />
            <p className="text-slate-400">
              Leave blank to scan the Top 25 popular Solana tokens for $0 with zero signup.
            </p>
          </div>
        )}

        {/* Scan results */}
        {scanResult && (
          <div className="mt-6 space-y-4 border-t border-borderSubtle pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-white">
                Found {scanResult.accounts.length} empty account
                {scanResult.accounts.length === 1 ? "" : "s"}
              </span>
              <span className="rounded-full bg-obsidian px-2.5 py-1 font-mono text-[11px] text-slate-300 ring-1 ring-borderSubtle">
                Mode:{" "}
                {scanResult.scanMode === "full-wallet"
                  ? "Full Wallet Scan"
                  : "Top 25 Solana Tokens (Zero-Signup)"}
              </span>
            </div>

            {scanResult.accounts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-borderSubtle bg-obsidian/60 p-6 text-center text-xs text-slate-300">
                <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" aria-hidden="true" />
                <p className="mt-2 font-bold text-white">Your wallet is sparkling clean!</p>
                <p className="mt-1 text-slate-400">
                  No empty zero-balance token accounts found in{" "}
                  {scanResult.scanMode === "full-wallet"
                    ? "your wallet."
                    : "the Top 25 tokens. Paste a free Alchemy RPC URL above to scan obscure memecoins too."}
                </p>
              </div>
            ) : (
              <>
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {scanResult.accounts.map((acc) => {
                    const checked = selectedPubkeys.has(acc.accountPubkey);
                    return (
                      <label
                        key={acc.accountPubkey}
                        className={`flex min-h-[48px] cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2 text-xs transition ${
                          checked
                            ? "border-emerald-500/50 bg-emerald-500/10"
                            : "border-borderSubtle bg-obsidian"
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAccount(acc.accountPubkey)}
                          />
                          <span>
                            <strong className="block text-white">{acc.symbol}</strong>
                            <span className="font-mono text-[11px] text-slate-400">
                              {acc.accountPubkey.slice(0, 8)}...{acc.accountPubkey.slice(-6)}
                            </span>
                          </span>
                        </span>
                        <span className="font-mono font-bold text-emerald-300">
                          +{formatSol(acc.lamports, 5)}
                        </span>
                      </label>
                    );
                  })}
                </div>

                {/* Transparent Payout Summary */}
                <div className="space-y-1.5 rounded-xl bg-obsidian p-4 text-xs ring-1 ring-borderSubtle">
                  <div className="flex justify-between">
                    <span className="text-slate-400">
                      Selected Accounts ({selectedAccounts.length} / max 15 per tx)
                    </span>
                    <span className="font-mono font-bold text-white">
                      {formatSol(breakdown.totalReclaimLamports, 5)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">
                      Service Fee ({RECLAIM_SERVICE_FEE_BPS / 100}%)
                    </span>
                    <span className="font-mono text-amber-300">
                      {breakdown.serviceFeeLamports > 0
                        ? formatSol(breakdown.serviceFeeLamports, 5)
                        : breakdown.feeWaivedForRent
                          ? "0 SOL (waived on small batch)"
                          : "0 SOL"}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-borderSubtle pt-2 text-sm font-black">
                    <span className="text-emerald-300">You Receive Instantly</span>
                    <span className="font-mono text-emerald-400">
                      +{formatSol(breakdown.userNetLamports, 5)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={claiming || selectedAccounts.length === 0}
                  onClick={handleReclaim}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50"
                >
                  {claiming && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>
                    {claiming
                      ? "Reclaiming SOL in Wallet..."
                      : `Reclaim +${formatSol(breakdown.userNetLamports, 4)} Now`}
                  </span>
                </button>
              </>
            )}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-borderSubtle/70 pt-3 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            Only closes 0-balance accounts · Never touches tokens with value
          </span>
          <div className="flex items-center gap-3">
            <a
              href={`${GITHUB_REPO_URL}/blob/main/app/src/lib/reclaimSol.ts`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:underline"
            >
              Inspect Source Code
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <a
              href={solscanAccountUrl(FEE_RECEIVER_WALLET)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono hover:text-white"
            >
              <Sparkles className="h-3 w-3 text-amber-400" aria-hidden="true" />
              Fee Treasury
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
