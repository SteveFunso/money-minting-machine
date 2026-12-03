import { useEffect, useId, useState, type FormEvent } from "react";
import type { Connection } from "@solana/web3.js";
import { ArrowDownUp, ExternalLink, Loader2, RefreshCw, Sparkles, Zap } from "lucide-react";
import {
  FEE_RECEIVER_WALLET,
  GITHUB_REPO_URL,
  SOLANA_CLUSTER,
  SWAP_PLATFORM_FEE_BPS,
  solscanAccountUrl,
} from "../lib/constants";
import {
  POPULAR_MAINNET_TOKENS,
  computeSwapFeePlan,
  executeMainnetSwap,
  fetchJupiterQuote,
  fetchJupiterUserBalances,
  type JupiterQuoteResponse,
  type SwapTokenInfo,
} from "../lib/jupiterSwap";
import { formatSol } from "../lib/math";
import type { AnchorWalletLike } from "../types/callout";

interface InstantSwapViewProps {
  connection: Connection;
  wallet: AnchorWalletLike | null;
  feeReceiverLamports: number;
  onSuccess: (title: string, txSignature: string) => void;
  onError: (title: string, detail: string) => void;
}

const SLIPPAGE_OPTIONS = [
  { label: "0.5%", bps: 50 },
  { label: "1.0%", bps: 100 },
  { label: "2.0%", bps: 200 },
];

export function InstantSwapView({
  connection,
  wallet,
  feeReceiverLamports,
  onSuccess,
  onError,
}: InstantSwapViewProps) {
  const fromSelectId = useId();
  const toSelectId = useId();
  const amountId = useId();

  const [fromToken, setFromToken] = useState<SwapTokenInfo>(POPULAR_MAINNET_TOKENS[0]); // SOL
  const [toToken, setToToken] = useState<SwapTokenInfo>(POPULAR_MAINNET_TOKENS[1]); // USDC
  const [amountText, setAmountText] = useState("0.25");
  const [slippageBps, setSlippageBps] = useState(50);
  const [balances, setBalances] = useState<Record<string, { amount: string; uiAmount: number }>>({});
  const [quote, setQuote] = useState<JupiterQuoteResponse | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [swapping, setSwapping] = useState(false);

  const isMainnet = SOLANA_CLUSTER === "mainnet-beta";

  useEffect(() => {
    if (!wallet || !isMainnet) return;
    void fetchJupiterUserBalances(wallet.publicKey.toBase58()).then(setBalances);
  }, [wallet, isMainnet]);

  const parsedAmount = Number.parseFloat(amountText);
  const atomicInput =
    Number.isFinite(parsedAmount) && parsedAmount > 0
      ? BigInt(Math.floor(parsedAmount * Math.pow(10, fromToken.decimals)))
      : 0n;

  const initialFeePlan = computeSwapFeePlan({
    inputMint: fromToken.mint,
    outputMint: toToken.mint,
    inputAmountAtomic: atomicInput,
    feeReceiverCurrentLamports: feeReceiverLamports,
  });

  useEffect(() => {
    if (!isMainnet) {
      setQuote(null);
      return;
    }
    if (atomicInput <= 0n || initialFeePlan.swapAmountAtomic <= 0n || fromToken.mint === toToken.mint) {
      setQuote(null);
      setQuoteError(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setQuoting(true);
      setQuoteError(null);
      try {
        const q = await fetchJupiterQuote({
          inputMint: fromToken.mint,
          outputMint: toToken.mint,
          amountAtomic: initialFeePlan.swapAmountAtomic,
          slippageBps,
        });
        if (!cancelled) setQuote(q);
      } catch (err: unknown) {
        if (!cancelled) {
          setQuote(null);
          setQuoteError(err instanceof Error ? err.message : "Could not load live Jupiter quote.");
        }
      } finally {
        if (!cancelled) setQuoting(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    isMainnet,
    fromToken.mint,
    toToken.mint,
    atomicInput,
    initialFeePlan.swapAmountAtomic,
    slippageBps,
  ]);

  const finalFeePlan = computeSwapFeePlan({
    inputMint: fromToken.mint,
    outputMint: toToken.mint,
    inputAmountAtomic: atomicInput,
    estimatedOutputLamports: quote ? BigInt(quote.outAmount) : 0n,
    feeReceiverCurrentLamports: feeReceiverLamports,
  });

  const outputUiAmount = quote
    ? (() => {
        const rawOut = Number(quote.outAmount);
        const netOut =
          finalFeePlan.feeMode === "sol-output"
            ? Math.max(0, rawOut - finalFeePlan.feeLamports)
            : rawOut;
        return netOut / Math.pow(10, toToken.decimals);
      })()
    : null;

  const fromBalance =
    fromToken.symbol === "SOL"
      ? balances["SOL"]?.uiAmount
      : balances[fromToken.mint]?.uiAmount;

  function handleFlip() {
    setFromToken(toToken);
    setToToken(fromToken);
    setQuote(null);
  }

  async function handleSwapSubmit(e: FormEvent) {
    e.preventDefault();
    if (!wallet) {
      onError("Connect wallet first", "Connect Phantom or Solflare on Solana Mainnet to swap.");
      return;
    }
    if (!quote) {
      onError("No live quote", "Wait for a live Jupiter price quote before swapping.");
      return;
    }

    setSwapping(true);
    try {
      const sig = await executeMainnetSwap({
        connection,
        wallet,
        quote,
        feeLamports: finalFeePlan.feeLamports,
        feeMode: finalFeePlan.feeMode,
      });
      onSuccess(
        `Swapped ${amountText} ${fromToken.symbol} → ${toToken.symbol}`,
        sig
      );
      void fetchJupiterUserBalances(wallet.publicKey.toBase58()).then(setBalances);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onError(
        "Swap failed",
        msg.includes("User rejected")
          ? "Transaction cancelled in your wallet."
          : msg.slice(0, 180)
      );
    } finally {
      setSwapping(false);
    }
  }

  const routeLabels = quote?.routePlan
    .map((r) => r.swapInfo.label)
    .filter((label): label is string => Boolean(label))
    .slice(0, 3)
    .join(" → ");

  return (
    <section className="mx-auto max-w-xl space-y-5">
      <div className="rounded-2xl border border-borderSubtle bg-surface p-6 shadow-xl">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300 ring-1 ring-emerald-500/30">
              <Zap className="h-3 w-3" aria-hidden="true" />
              <span>Jupiter Best-Route Mainnet Swap</span>
            </div>
            <h1 className="mt-2 text-2xl font-black tracking-tight text-white">
              Instant Solana Swap
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Aggregates Raydium, Orca, Meteora &amp; PumpSwap in 1 click. Flat{" "}
              {(SWAP_PLATFORM_FEE_BPS / 100).toFixed(2)}% transparent platform fee funds the CALLOUT
              Mainnet PvP Arena.
            </p>
          </div>
        </div>

        {!isMainnet && (
          <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-xs text-amber-200">
            Jupiter Mainnet liquidity only routes on <strong>Solana Mainnet</strong>. Switch your
            deployment to <code className="font-mono">mainnet-beta</code> to execute real swaps.
          </div>
        )}

        <form onSubmit={handleSwapSubmit} className="space-y-4" noValidate>
          {/* You Pay */}
          <div className="space-y-2 rounded-xl border border-borderSubtle bg-obsidian p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <label htmlFor={amountId} className="font-semibold">
                You Pay
              </label>
              {fromBalance !== undefined && (
                <button
                  type="button"
                  onClick={() =>
                    setAmountText(
                      String(Math.max(0, Math.floor((fromBalance - (fromToken.symbol === "SOL" ? 0.01 : 0)) * 10000) / 10000))
                    )
                  }
                  className="font-mono text-emerald-300 hover:underline"
                >
                  Balance: {fromBalance.toFixed(4)} {fromToken.symbol}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <label htmlFor={fromSelectId} className="sr-only">
                Input token
              </label>
              <select
                id={fromSelectId}
                value={fromToken.mint}
                onChange={(e) => {
                  const found = POPULAR_MAINNET_TOKENS.find((t) => t.mint === e.target.value);
                  if (found) {
                    if (found.mint === toToken.mint) setToToken(fromToken);
                    setFromToken(found);
                  }
                }}
                className="min-h-[48px] rounded-xl border border-borderSubtle bg-surface px-3 font-bold text-white"
              >
                {POPULAR_MAINNET_TOKENS.map((t) => (
                  <option key={t.mint} value={t.mint}>
                    {t.symbol}
                  </option>
                ))}
              </select>

              <input
                id={amountId}
                type="text"
                inputMode="decimal"
                required
                value={amountText}
                onChange={(e) => setAmountText(e.target.value)}
                placeholder="0.25"
                className="min-h-[48px] w-full rounded-xl border border-borderSubtle bg-surface px-3.5 text-right font-mono text-lg font-bold text-white"
              />
            </div>
          </div>

          {/* Flip button */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleFlip}
              aria-label="Swap input and output tokens"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-borderSubtle bg-obsidian text-slate-300 transition hover:border-emerald-500/50 hover:text-emerald-300"
            >
              <ArrowDownUp className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* You Receive */}
          <div className="space-y-2 rounded-xl border border-borderSubtle bg-obsidian p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="font-semibold">You Receive (Estimated)</span>
              {quoting && (
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
                  Fetching best route...
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <label htmlFor={toSelectId} className="sr-only">
                Output token
              </label>
              <select
                id={toSelectId}
                value={toToken.mint}
                onChange={(e) => {
                  const found = POPULAR_MAINNET_TOKENS.find((t) => t.mint === e.target.value);
                  if (found) {
                    if (found.mint === fromToken.mint) setFromToken(toToken);
                    setToToken(found);
                  }
                }}
                className="min-h-[48px] rounded-xl border border-borderSubtle bg-surface px-3 font-bold text-white"
              >
                {POPULAR_MAINNET_TOKENS.map((t) => (
                  <option key={t.mint} value={t.mint}>
                    {t.symbol}
                  </option>
                ))}
              </select>

              <div className="flex min-h-[48px] flex-1 items-center justify-end rounded-xl border border-borderSubtle bg-surface/60 px-3.5 font-mono text-lg font-bold text-emerald-300">
                {outputUiAmount !== null
                  ? outputUiAmount.toLocaleString("en-US", { maximumFractionDigits: 6 })
                  : "—"}
              </div>
            </div>
          </div>

          {/* Slippage & Transparent Fee Breakdown */}
          <div className="space-y-2 rounded-xl border border-borderSubtle/80 bg-obsidian/70 p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Max Slippage</span>
              <div className="flex gap-1.5">
                {SLIPPAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.bps}
                    type="button"
                    onClick={() => setSlippageBps(opt.bps)}
                    className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-bold transition ${
                      slippageBps === opt.bps
                        ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                        : "bg-surface text-slate-400 hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {routeLabels && (
              <div className="flex items-center justify-between text-slate-400">
                <span>Best Route</span>
                <span className="font-mono text-slate-200">{routeLabels}</span>
              </div>
            )}

            <div className="flex items-center justify-between text-slate-400">
              <span>Platform Fee ({(SWAP_PLATFORM_FEE_BPS / 100).toFixed(2)}%)</span>
              <span className="font-mono text-amber-300">
                {finalFeePlan.feeLamports > 0
                  ? formatSol(finalFeePlan.feeLamports, 5)
                  : finalFeePlan.feeWaivedForRent
                    ? "0 SOL (waived on micro-swap)"
                    : finalFeePlan.feeMode === "token-to-token"
                      ? "0% on token-to-token"
                      : "—"}
              </span>
            </div>
          </div>

          {quoteError && (
            <p role="alert" className="text-xs font-semibold text-rose-400">
              {quoteError}
            </p>
          )}

          <button
            type="submit"
            disabled={!isMainnet || swapping || quoting || !quote}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {swapping && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>
              {!wallet
                ? "Connect Phantom / Solflare to Swap"
                : swapping
                  ? "Confirming Swap on Solana Mainnet..."
                  : `Swap ${amountText || "0"} ${fromToken.symbol} → ${toToken.symbol}`}
            </span>
          </button>
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-borderSubtle/70 pt-3 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            100% Non-Custodial · Atomic TX
          </span>
          <div className="flex items-center gap-3">
            <a
              href={`${GITHUB_REPO_URL}/blob/main/app/src/lib/jupiterSwap.ts`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:underline"
            >
              Inspect Swap Code
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <a
              href={solscanAccountUrl(FEE_RECEIVER_WALLET)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono hover:text-white"
            >
              Verify Fee Wallet
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
