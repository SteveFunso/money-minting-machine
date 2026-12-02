import { useId, useState, type FormEvent } from "react";
import { Loader2, PauseCircle, PlayCircle, ShieldCheck, Wallet } from "lucide-react";
import { LAMPORTS_PER_SOL, MAX_TOTAL_FEE_BPS } from "../lib/constants";
import { formatSol } from "../lib/math";
import type { ProtocolConfigView } from "../types/callout";

interface AdminTreasuryViewProps {
  config: ProtocolConfigView | null;
  onWithdrawTreasury: (amountSol: number) => Promise<void>;
  onUpdateConfig: (params: {
    protocolFeeBps: number;
    creatorFeeBps: number;
    maxOracleAgeSecs: number;
    paused: boolean;
  }) => Promise<void>;
}

export function AdminTreasuryView({
  config,
  onWithdrawTreasury,
  onUpdateConfig,
}: AdminTreasuryViewProps) {
  const withdrawId = useId();
  const protoFeeId = useId();
  const creatorFeeId = useId();
  const oracleAgeId = useId();

  const [withdrawText, setWithdrawText] = useState("");
  const [protoBps, setProtoBps] = useState(String(config?.protocolFeeBps ?? 150));
  const [creatorBps, setCreatorBps] = useState(String(config?.creatorFeeBps ?? 50));
  const [oracleAge, setOracleAge] = useState(String(config?.maxOracleAgeSecs ?? 300));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!config) {
    return (
      <section className="rounded-2xl border border-amber-500/40 bg-surface p-6 text-sm text-amber-200">
        ProtocolConfig is not yet initialized on this cluster. Run{" "}
        <code className="rounded bg-obsidian px-1.5 py-0.5 font-mono">npm run init:devnet</code>{" "}
        from the repo root first.
      </section>
    );
  }

  const maxWithdrawSol = config.treasuryAvailableLamports / LAMPORTS_PER_SOL;

  async function handleWithdraw(e: FormEvent) {
    e.preventDefault();
    const amt = Number.parseFloat(withdrawText);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError("Enter a withdrawal amount greater than 0 SOL.");
      return;
    }
    if (amt > maxWithdrawSol) {
      setError(`Max withdrawable is ${maxWithdrawSol.toFixed(6)} SOL.`);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onWithdrawTreasury(amt);
      setWithdrawText("");
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateSettings(e: FormEvent) {
    e.preventDefault();
    if (!config) return;
    const p = Number.parseInt(protoBps, 10);
    const c = Number.parseInt(creatorBps, 10);
    const age = Number.parseInt(oracleAge, 10);
    if (Number.isNaN(p) || Number.isNaN(c) || p < 0 || c < 0 || p + c > MAX_TOTAL_FEE_BPS) {
      setError("Combined protocol + creator fee cannot exceed 500 bps (5.00%).");
      return;
    }
    if (Number.isNaN(age) || age < 10 || age > 3600) {
      setError("Oracle max age must be between 10 and 3600 seconds.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onUpdateConfig({
        protocolFeeBps: p,
        creatorFeeBps: c,
        maxOracleAgeSecs: age,
        paused: config.paused,
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleTogglePause() {
    if (!config) return;
    setBusy(true);
    try {
      await onUpdateConfig({
        protocolFeeBps: config.protocolFeeBps,
        creatorFeeBps: config.creatorFeeBps,
        maxOracleAgeSecs: config.maxOracleAgeSecs,
        paused: !config.paused,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-amber-500/30 bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-7 w-7 text-amber-400" aria-hidden="true" />
            <div>
              <h2 className="text-xl font-black text-white">Admin Treasury & Protocol Controls</h2>
              <p className="text-xs text-slate-400">
                Only callable from your admin wallet. Cannot touch user stakes inside Arena vaults.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleTogglePause}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition ${
              config.paused
                ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                : "bg-rose-500/20 text-rose-200 ring-1 ring-rose-500/40 hover:bg-rose-500/30"
            }`}
          >
            {config.paused ? (
              <>
                <PlayCircle className="h-4 w-4" aria-hidden="true" />
                Unpause Protocol
              </>
            ) : (
              <>
                <PauseCircle className="h-4 w-4" aria-hidden="true" />
                Emergency Pause
              </>
            )}
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-obsidian p-4 ring-1 ring-borderSubtle">
            <div className="text-xs text-slate-400">Available to Withdraw</div>
            <div className="mt-1 font-mono text-xl font-black text-emerald-400">
              {formatSol(config.treasuryAvailableLamports, 4)}
            </div>
          </div>
          <div className="rounded-xl bg-obsidian p-4 ring-1 ring-borderSubtle">
            <div className="text-xs text-slate-400">Lifetime Protocol Revenue</div>
            <div className="mt-1 font-mono text-xl font-black text-white">
              {formatSol(config.totalProtocolFees, 4)}
            </div>
          </div>
          <div className="rounded-xl bg-obsidian p-4 ring-1 ring-borderSubtle">
            <div className="text-xs text-slate-400">Lifetime Settled Volume</div>
            <div className="mt-1 font-mono text-xl font-black text-sky-300">
              {formatSol(config.totalVolumeLamports, 2)}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs font-semibold text-rose-300">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form onSubmit={handleWithdraw} className="space-y-4 rounded-2xl border border-borderSubtle bg-surface p-6">
          <h3 className="flex items-center gap-2 text-base font-bold text-white">
            <Wallet className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            Withdraw Revenue to Wallet
          </h3>
          <div className="space-y-1.5">
            <label htmlFor={withdrawId} className="block text-xs font-semibold text-slate-300">
              Amount (SOL)
            </label>
            <div className="flex gap-2">
              <input
                id={withdrawId}
                type="text"
                inputMode="decimal"
                value={withdrawText}
                onChange={(e) => setWithdrawText(e.target.value)}
                placeholder="0.05"
                className="min-h-[48px] flex-1 rounded-xl border border-borderSubtle bg-obsidian px-3.5 font-mono text-white"
              />
              <button
                type="button"
                onClick={() => setWithdrawText(maxWithdrawSol.toFixed(6))}
                className="min-h-[48px] rounded-xl border border-borderSubtle bg-obsidian px-3 text-xs font-bold text-emerald-300 hover:text-white"
              >
                Max
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={busy || config.treasuryAvailableLamports === 0}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>Withdraw SOL to Admin Wallet</span>
          </button>
        </form>

        <form onSubmit={handleUpdateSettings} className="space-y-4 rounded-2xl border border-borderSubtle bg-surface p-6">
          <h3 className="text-base font-bold text-white">Fee & Oracle Settings (Future Duels)</h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor={protoFeeId} className="block text-xs font-semibold text-slate-300">
                Protocol Fee (bps)
              </label>
              <input
                id={protoFeeId}
                type="text"
                inputMode="numeric"
                value={protoBps}
                onChange={(e) => setProtoBps(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-borderSubtle bg-obsidian px-3 font-mono text-white"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor={creatorFeeId} className="block text-xs font-semibold text-slate-300">
                Creator Cut (bps)
              </label>
              <input
                id={creatorFeeId}
                type="text"
                inputMode="numeric"
                value={creatorBps}
                onChange={(e) => setCreatorBps(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-borderSubtle bg-obsidian px-3 font-mono text-white"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor={oracleAgeId} className="block text-xs font-semibold text-slate-300">
              Max Oracle Age (seconds)
            </label>
            <input
              id={oracleAgeId}
              type="text"
              inputMode="numeric"
              value={oracleAge}
              onChange={(e) => setOracleAge(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-borderSubtle bg-obsidian px-3 font-mono text-white"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-surfaceHover px-4 text-sm font-bold text-white ring-1 ring-borderSubtle hover:bg-slate-700 disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>Save Protocol Config</span>
          </button>
        </form>
      </div>
    </section>
  );
}
