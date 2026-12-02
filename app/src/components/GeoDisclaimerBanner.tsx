import { useState } from "react";
import { Info, X } from "lucide-react";

export function GeoDisclaimerBanner() {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <aside
      aria-label="Protocol notice"
      className="border-b border-borderSubtle/60 bg-amber-950/25 px-4 py-2 text-xs text-amber-100/90"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <p className="flex items-center gap-2">
          <Info className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <span>
            CALLOUT is open-source, non-custodial Solana software. Funds are locked purely in public
            escrow vaults and settled by Pyth price feeds. Not available in restricted jurisdictions;
            verify local laws before staking real SOL.
          </span>
        </p>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss notice"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-amber-200/80 hover:bg-amber-500/15 hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
