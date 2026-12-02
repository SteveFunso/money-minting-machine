import { Activity } from "lucide-react";
import { SUPPORTED_ASSETS } from "../lib/constants";
import { formatUsd } from "../lib/math";
import type { LivePythPrice } from "../types/callout";

interface PriceTickerProps {
  prices: Record<string, LivePythPrice>;
}

export function PriceTicker({ prices }: PriceTickerProps) {
  return (
    <div className="border-b border-borderSubtle/70 bg-surface/70">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs">
        <div className="flex items-center gap-1.5 font-semibold text-slate-400">
          <Activity className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          <span>Live On-Chain Pyth Feeds</span>
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono">
          {SUPPORTED_ASSETS.map((asset) => {
            const p = prices[asset.symbol];
            const isFresh = p ? p.ageSecs <= 300 : false;
            return (
              <div key={asset.symbol} className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-300">{asset.symbol}</span>
                <span className="text-white">{p ? formatUsd(p.priceUsd) : "Loading..."}</span>
                {p && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] ${
                      isFresh
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-slate-700/70 text-slate-400"
                    }`}
                  >
                    {p.ageSecs < 120 ? `${p.ageSecs}s ago` : "stale"}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
