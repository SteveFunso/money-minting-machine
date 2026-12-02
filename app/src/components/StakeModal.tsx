import { useId, useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, Share2 } from "lucide-react";
import { MIN_STAKE_SOL, solscanAccountUrl } from "../lib/constants";
import {
  buildShareToXUrl,
  computeClaimableLamports,
  estimateParimutuelPayout,
  formatCountdown,
  formatSol,
  formatUsd,
  shortenAddress,
} from "../lib/math";
import type { ArenaView, LivePythPrice, PositionView, ProtocolConfigView, SideKey } from "../types/callout";
import { ModalDialog } from "./ModalDialog";

interface StakeModalProps {
  arena: ArenaView | null;
  position?: PositionView;
  config: ProtocolConfigView | null;
  livePrice?: LivePythPrice;
  walletAddress: string | null;
  nowSecs: number;
  onClose: () => void;
  onStake: (arena: ArenaView, side: SideKey, amountSol: number) => Promise<void>;
  onResolve: (arena: ArenaView) => Promise<void>;
  onCancelExpired: (arena: ArenaView) => Promise<void>;
  onClaim: (arena: ArenaView) => Promise<void>;
  onClaimCreatorFee: (arena: ArenaView) => Promise<void>;
}

const QUICK_AMOUNTS = [0.05, 0.1, 0.5, 1];

export function StakeModal({
  arena,
  position,
  config,
  livePrice,
  walletAddress,
  nowSecs,
  onClose,
  onStake,
  onResolve,
  onCancelExpired,
  onClaim,
  onClaimCreatorFee,
}: StakeModalProps) {
  const titleId = useId();
  const amountId = useId();
  const errorId = useId();

  const [side, setSide] = useState<SideKey>(position?.side ?? "yes");
  const [amountText, setAmountText] = useState("0.1");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!arena) return null;

  const effectiveSide: SideKey = position ? position.side : side;
  const parsedAmount = Number.parseFloat(amountText);
  const estimate = estimateParimutuelPayout(
    arena.yesPoolLamports,
    arena.noPoolLamports,
    effectiveSide,
    Number.isFinite(parsedAmount) ? parsedAmount : 0,
    arena.protocolFeeBps,
    arena.creatorFeeBps
  );

  const isOpenForBets = arena.status === "open" && nowSecs < arena.lockTs;
  const isReadyToResolve = arena.status === "open" && nowSecs >= arena.resolveTs;
  const expireGrace = config?.expireGraceSecs ?? 86_400;
  const isExpiredCancelable =
    arena.status === "open" && nowSecs >= arena.resolveTs + expireGrace;
  const claimableLamports = position ? computeClaimableLamports(arena, position) : 0;
  const isCreatorWithPendingFee =
    walletAddress === arena.creator && arena.creatorFeePendingLamports > 0;

  async function handleStakeSubmit(e: FormEvent) {
    e.preventDefault();
    if (!arena) return;

    if (!walletAddress) {
      setValidationError("Connect your Phantom or Solflare wallet first.");
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount < MIN_STAKE_SOL) {
      setValidationError(`Minimum stake is ${MIN_STAKE_SOL} SOL.`);
      return;
    }

    setValidationError(null);
    setSubmitting(true);
    try {
      await onStake(arena, effectiveSide, parsedAmount);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  async function runAction(fn: () => Promise<void>) {
    setSubmitting(true);
    try {
      await fn();
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  const shareUrl = buildShareToXUrl(
    arena,
    typeof window !== "undefined" ? window.location.origin : "https://callout.app"
  );

  return (
    <ModalDialog
      open={Boolean(arena)}
      onClose={onClose}
      titleId={titleId}
      title={arena.question}
      subtitle={`Callout #${arena.arenaId} · ${arena.assetSymbol} target ${formatUsd(arena.targetPriceUsd)} · Host ${shortenAddress(arena.creator)}`}
    >
      <div className="space-y-5">
        {/* Live status summary */}
        <div className="grid grid-cols-2 gap-3 rounded-xl bg-obsidian p-4 text-xs ring-1 ring-borderSubtle">
          <div>
            <span className="block text-slate-400">YES Pool</span>
            <span className="font-mono text-sm font-bold text-emerald-400">
              {formatSol(arena.yesPoolLamports, 3)}
            </span>
          </div>
          <div>
            <span className="block text-slate-400">NO Pool</span>
            <span className="font-mono text-sm font-bold text-rose-400">
              {formatSol(arena.noPoolLamports, 3)}
            </span>
          </div>
          <div>
            <span className="block text-slate-400">
              {arena.status === "resolved" ? "Final Pyth Price" : "Live Pyth Price"}
            </span>
            <span className="font-mono text-sm font-bold text-white">
              {arena.status === "resolved"
                ? formatUsd(arena.resolvedPriceUsd)
                : livePrice
                  ? formatUsd(livePrice.priceUsd)
                  : "Loading..."}
            </span>
          </div>
          <div>
            <span className="block text-slate-400">Timer</span>
            <span className="font-mono text-sm font-bold text-slate-100">
              {isOpenForBets
                ? `Locks: ${formatCountdown(arena.lockTs, nowSecs)}`
                : arena.status === "open"
                  ? `Settles: ${formatCountdown(arena.resolveTs, nowSecs)}`
                  : arena.status === "resolved"
                    ? `Winner: ${arena.winningSide.toUpperCase()}`
                    : "100% Refundable"}
            </span>
          </div>
        </div>

        {/* Open betting form */}
        {isOpenForBets && (
          <form onSubmit={handleStakeSubmit} className="space-y-4" noValidate>
            <fieldset className="space-y-2">
              <legend className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Choose Your Side {position ? "(Locked to your existing side)" : ""}
              </legend>
              <div className="grid grid-cols-2 gap-2.5">
                <label
                  className={`flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-xl border text-sm font-bold transition ${
                    effectiveSide === "yes"
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                      : "border-borderSubtle bg-obsidian text-slate-400 hover:text-white"
                  } ${position && position.side !== "yes" ? "cursor-not-allowed opacity-40" : ""}`}
                >
                  <input
                    type="radio"
                    name="side"
                    value="yes"
                    checked={effectiveSide === "yes"}
                    disabled={Boolean(position && position.side !== "yes")}
                    onChange={() => setSide("yes")}
                    className="sr-only"
                  />
                  <span>YES (≥ {formatUsd(arena.targetPriceUsd)})</span>
                </label>

                <label
                  className={`flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-xl border text-sm font-bold transition ${
                    effectiveSide === "no"
                      ? "border-rose-400 bg-rose-500/20 text-rose-200"
                      : "border-borderSubtle bg-obsidian text-slate-400 hover:text-white"
                  } ${position && position.side !== "no" ? "cursor-not-allowed opacity-40" : ""}`}
                >
                  <input
                    type="radio"
                    name="side"
                    value="no"
                    checked={effectiveSide === "no"}
                    disabled={Boolean(position && position.side !== "no")}
                    onChange={() => setSide("no")}
                    className="sr-only"
                  />
                  <span>NO (&lt; {formatUsd(arena.targetPriceUsd)})</span>
                </label>
              </div>
            </fieldset>

            <div className="space-y-1.5">
              <label htmlFor={amountId} className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                Stake Amount (SOL) *
              </label>
              <input
                id={amountId}
                name="amountSol"
                type="text"
                inputMode="decimal"
                required
                value={amountText}
                aria-invalid={validationError ? "true" : undefined}
                aria-describedby={validationError ? errorId : undefined}
                onChange={(e) => {
                  setAmountText(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                onBlur={() => {
                  const n = Number.parseFloat(amountText);
                  if (!Number.isFinite(n) || n < MIN_STAKE_SOL) {
                    setValidationError(`Minimum stake is ${MIN_STAKE_SOL} SOL.`);
                  }
                }}
                placeholder="0.10"
                className="min-h-[48px] w-full rounded-xl border border-borderSubtle bg-obsidian px-3.5 font-mono text-white"
              />
              <div className="flex flex-wrap gap-2 pt-1">
                {QUICK_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setAmountText(String(amt));
                      setValidationError(null);
                    }}
                    className="min-h-[36px] rounded-lg border border-borderSubtle bg-obsidian px-3 font-mono text-xs font-semibold text-slate-300 hover:border-slate-500 hover:text-white"
                  >
                    {amt} SOL
                  </button>
                ))}
              </div>
              {validationError && (
                <p id={errorId} role="alert" className="text-xs font-medium text-rose-400">
                  {validationError}
                </p>
              )}
            </div>

            {/* Live Payout Preview */}
            <div className="space-y-1 rounded-xl border border-borderSubtle/80 bg-obsidian/70 p-3.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Estimated Payout (if {effectiveSide.toUpperCase()} wins)</span>
                <span className="font-mono font-bold text-emerald-300">
                  {estimate.estimatedPayoutSol.toFixed(4)} SOL ({estimate.multiplier.toFixed(2)}x)
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Settlement Fee ({((arena.protocolFeeBps + arena.creatorFeeBps) / 100).toFixed(2)}% total)</span>
                <span className="font-mono">
                  {(arena.protocolFeeBps / 100).toFixed(2)}% Treasury · {(arena.creatorFeeBps / 100).toFixed(2)}% Host
                </span>
              </div>
              <p className="pt-1 text-[11px] text-slate-500">
                If nobody takes the opposite side before lock, 100% of your SOL refunds with 0% fee.
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting || config?.paused}
              className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition disabled:opacity-50 ${
                effectiveSide === "yes"
                  ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                  : "bg-rose-500 text-white hover:bg-rose-400"
              }`}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>
                {submitting
                  ? "Confirming in Wallet..."
                  : `Lock ${Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0} SOL on ${effectiveSide.toUpperCase()}`}
              </span>
            </button>
          </form>
        )}

        {/* Permissionless Settlement Action */}
        {isReadyToResolve && (
          <div className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-950/20 p-4">
            <p className="text-xs text-amber-100">
              Timer finished! Anyone can trigger trustless Pyth settlement right now.{" "}
              {arena.yesPoolLamports === 0 || arena.noPoolLamports === 0
                ? "Because one side is empty, settling will unlock 100% fee-free refunds."
                : "Settlement automatically pays the host 0.5% and unlocks winner claims."}
            </p>
            <button
              type="button"
              disabled={submitting || !walletAddress}
              onClick={() => runAction(() => onResolve(arena))}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{walletAddress ? "Settle Callout via Pyth" : "Connect Wallet to Settle"}</span>
            </button>

            {isExpiredCancelable && (
              <button
                type="button"
                disabled={submitting || !walletAddress}
                onClick={() => runAction(() => onCancelExpired(arena))}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 text-xs font-bold text-rose-200 hover:bg-rose-900/50 disabled:opacity-50"
              >
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <span>Oracle Offline? Trigger 100% Emergency Refund</span>
              </button>
            )}
          </div>
        )}

        {/* Winner / Refund Claim */}
        {claimableLamports > 0 && (
          <div className="space-y-3 rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              <span>
                {arena.status === "refundable"
                  ? `100% Refund Ready: ${formatSol(claimableLamports, 4)}`
                  : `You Won! Payout Ready: ${formatSol(claimableLamports, 4)}`}
              </span>
            </div>
            <button
              type="button"
              disabled={submitting || !walletAddress}
              onClick={() => runAction(() => onClaim(arena))}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>Claim {formatSol(claimableLamports, 4)} to Wallet</span>
            </button>
          </div>
        )}

        {/* Deferred Creator Fee Claim (fallback if auto-transfer skipped) */}
        {isCreatorWithPendingFee && (
          <button
            type="button"
            disabled={submitting}
            onClick={() => runAction(() => onClaimCreatorFee(arena))}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500/20 px-4 text-xs font-bold text-amber-200 ring-1 ring-amber-500/40 hover:bg-amber-500/30"
          >
            Claim Pending Host Cut ({formatSol(arena.creatorFeePendingLamports, 4)})
          </button>
        )}

        {/* Footer audit & share links */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-borderSubtle pt-3 text-xs">
          <a
            href={solscanAccountUrl(arena.pubkey)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
          >
            Verify Escrow on Solscan
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <a
            href={shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-obsidian px-3 py-2 font-semibold text-slate-200 ring-1 ring-borderSubtle hover:text-white"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            Share Challenge on X
          </a>
        </div>
      </div>
    </ModalDialog>
  );
}
