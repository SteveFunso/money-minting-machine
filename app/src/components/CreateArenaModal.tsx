import { useId, useState, type FormEvent } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { SOLANA_CLUSTER, SUPPORTED_ASSETS, getAssetBySymbol } from "../lib/constants";
import { formatUsd } from "../lib/math";
import type { LivePythPrice, ProtocolConfigView } from "../types/callout";
import { ModalDialog } from "./ModalDialog";

interface CreateArenaModalProps {
  open: boolean;
  config: ProtocolConfigView | null;
  prices: Record<string, LivePythPrice>;
  walletAddress: string | null;
  onClose: () => void;
  onCreate: (params: {
    question: string;
    assetSymbol: string;
    targetPriceUsd: number;
    lockInSecs: number;
    resolveAfterLockSecs: number;
  }) => Promise<void>;
}

interface DurationPreset {
  id: string;
  label: string;
  lockSecs: number;
  resolveAfterLockSecs: number;
}

const MAINNET_PRESETS: readonly DurationPreset[] = [
  { id: "15m", label: "15 Mins (10m bet / 5m lock)", lockSecs: 600, resolveAfterLockSecs: 300 },
  { id: "1h", label: "1 Hour (45m bet / 15m lock)", lockSecs: 2700, resolveAfterLockSecs: 900 },
  { id: "24h", label: "24 Hours (22h bet / 2h lock)", lockSecs: 79200, resolveAfterLockSecs: 7200 },
];

const DEVNET_PRESETS: readonly DurationPreset[] = [
  { id: "fast", label: "2 Mins Quick Test (60s bet / 60s lock)", lockSecs: 60, resolveAfterLockSecs: 60 },
  ...MAINNET_PRESETS,
];

export function CreateArenaModal({
  open,
  config,
  prices,
  walletAddress,
  onClose,
  onCreate,
}: CreateArenaModalProps) {
  const titleId = useId();
  const assetId = useId();
  const targetId = useId();
  const questionId = useId();
  const errorId = useId();

  const presets = SOLANA_CLUSTER === "mainnet-beta" ? MAINNET_PRESETS : DEVNET_PRESETS;
  const [assetSymbol, setAssetSymbol] = useState("SOL/USD");
  const [targetPriceText, setTargetPriceText] = useState("75");
  const [question, setQuestion] = useState("SOL closes above $75 before timer ends?");
  const [presetId, setPresetId] = useState(presets[0].id);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedLivePrice = prices[assetSymbol];
  const creatorFeePct = config ? (config.creatorFeeBps / 100).toFixed(2) : "0.50";

  function handleAssetChange(nextSymbol: string) {
    setAssetSymbol(nextSymbol);
    const live = prices[nextSymbol]?.priceUsd;
    const asset = getAssetBySymbol(nextSymbol);
    const suggested = live ? Math.round(live * 1.02 * 100) / 100 : (asset?.defaultTargetHint ?? 100);
    setTargetPriceText(String(suggested));
    setQuestion(`${nextSymbol.replace("/USD", "")} closes above ${formatUsd(suggested)}?`);
    setFormError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!walletAddress) {
      setFormError("Connect your Phantom or Solflare wallet to launch a Callout.");
      return;
    }

    const trimmedQ = question.trim();
    if (trimmedQ.length < 5 || trimmedQ.length > 120) {
      setFormError("Headline must be between 5 and 120 characters.");
      return;
    }

    const parsedTarget = Number.parseFloat(targetPriceText);
    if (!Number.isFinite(parsedTarget) || parsedTarget <= 0) {
      setFormError("Enter a valid positive target price in USD.");
      return;
    }

    const preset = presets.find((p) => p.id === presetId) ?? presets[0];
    setFormError(null);
    setSubmitting(true);
    try {
      await onCreate({
        question: trimmedQ,
        assetSymbol,
        targetPriceUsd: parsedTarget,
        lockInSecs: preset.lockSecs,
        resolveAfterLockSecs: preset.resolveAfterLockSecs,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId={titleId}
      title="Start a New Callout"
      subtitle={`You automatically earn ${creatorFeePct}% of the entire SOL pot when settled.`}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <label htmlFor={assetId} className="block text-xs font-bold uppercase tracking-wider text-slate-300">
            Price Feed Asset
          </label>
          <select
            id={assetId}
            name="assetSymbol"
            value={assetSymbol}
            onChange={(e) => handleAssetChange(e.target.value)}
            className="min-h-[48px] w-full rounded-xl border border-borderSubtle bg-obsidian px-3.5 text-sm text-white"
          >
            {SUPPORTED_ASSETS.map((a) => (
              <option key={a.symbol} value={a.symbol}>
                {a.label} ({a.symbol}){a.featured ? " — Recommended Live Feed" : ""}
              </option>
            ))}
          </select>
          {selectedLivePrice && (
            <p className="font-mono text-xs text-slate-400">
              Current Pyth price: <strong className="text-emerald-300">{formatUsd(selectedLivePrice.priceUsd)}</strong>{" "}
              (updated {selectedLivePrice.ageSecs}s ago)
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor={targetId} className="block text-xs font-bold uppercase tracking-wider text-slate-300">
            Target Price (USD) *
          </label>
          <input
            id={targetId}
            name="targetPriceUsd"
            type="text"
            inputMode="decimal"
            required
            value={targetPriceText}
            onChange={(e) => {
              setTargetPriceText(e.target.value);
              if (formError) setFormError(null);
            }}
            className="min-h-[48px] w-full rounded-xl border border-borderSubtle bg-obsidian px-3.5 font-mono text-white"
          />
          <p className="text-[11px] text-slate-400">
            YES wins if the Pyth price at settlement is <strong>&ge;</strong> this target; NO wins if below.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={questionId} className="block text-xs font-bold uppercase tracking-wider text-slate-300">
            Callout Headline (max 120 chars) *
          </label>
          <input
            id={questionId}
            name="question"
            type="text"
            maxLength={120}
            required
            value={question}
            onChange={(e) => {
              setQuestion(e.target.value);
              if (formError) setFormError(null);
            }}
            className="min-h-[48px] w-full rounded-xl border border-borderSubtle bg-obsidian px-3.5 text-white"
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Duel Duration
          </legend>
          <div className="grid grid-cols-1 gap-2">
            {presets.map((p) => (
              <label
                key={p.id}
                className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border px-3.5 text-xs font-semibold transition ${
                  presetId === p.id
                    ? "border-emerald-400 bg-emerald-500/15 text-emerald-200"
                    : "border-borderSubtle bg-obsidian text-slate-300 hover:border-slate-500"
                }`}
              >
                <input
                  type="radio"
                  name="durationPreset"
                  value={p.id}
                  checked={presetId === p.id}
                  onChange={() => setPresetId(p.id)}
                />
                <span>{p.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 p-3 text-xs text-amber-200 ring-1 ring-amber-500/30">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <span>
            As host, you earn <strong>{creatorFeePct}%</strong> of the total pot automatically upon
            settlement. Creation requires ~0.004 SOL standard Solana account rent.
          </span>
        </div>

        {formError && (
          <p id={errorId} role="alert" className="text-xs font-semibold text-rose-400">
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          <span>{submitting ? "Creating Callout..." : "Launch Callout On-Chain"}</span>
        </button>
      </form>
    </ModalDialog>
  );
}
