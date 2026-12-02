import { Search } from "lucide-react";
import { SUPPORTED_ASSETS } from "../lib/constants";
import type { ArenaFilterTab } from "../types/callout";

interface FilterBarProps {
  filterTab: ArenaFilterTab;
  onFilterTab: (tab: ArenaFilterTab) => void;
  assetFilter: string;
  onAssetFilter: (asset: string) => void;
  searchQuery: string;
  onSearchQuery: (q: string) => void;
}

const TABS: readonly { id: ArenaFilterTab; label: string }[] = [
  { id: "all", label: "All Duels" },
  { id: "open", label: "Live Open" },
  { id: "settle", label: "Locked / Settle" },
  { id: "finished", label: "Settled & Refunds" },
];

export function FilterBar({
  filterTab,
  onFilterTab,
  assetFilter,
  onAssetFilter,
  searchQuery,
  onSearchQuery,
}: FilterBarProps) {
  return (
    <search aria-label="Filter Callout arenas" className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Status filter">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onFilterTab(t.id)}
            aria-pressed={filterTab === t.id}
            className={`min-h-[40px] rounded-xl px-3.5 text-xs font-semibold transition ${
              filterTab === t.id
                ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40"
                : "bg-surface text-slate-400 ring-1 ring-borderSubtle hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="asset-filter" className="sr-only">
          Filter by asset
        </label>
        <select
          id="asset-filter"
          name="asset"
          value={assetFilter}
          onChange={(e) => onAssetFilter(e.target.value)}
          className="min-h-[44px] rounded-xl border border-borderSubtle bg-surface px-3 text-sm text-slate-200"
        >
          <option value="ALL">All Assets</option>
          {SUPPORTED_ASSETS.map((a) => (
            <option key={a.symbol} value={a.symbol}>
              {a.symbol}
            </option>
          ))}
        </select>

        <div className="relative flex-1 sm:w-56">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <label htmlFor="arena-search" className="sr-only">
            Search Callouts
          </label>
          <input
            id="arena-search"
            type="search"
            name="q"
            value={searchQuery}
            onChange={(e) => onSearchQuery(e.target.value)}
            placeholder="Search calls..."
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            className="min-h-[44px] w-full rounded-xl border border-borderSubtle bg-surface pl-9 pr-3 text-sm text-white placeholder:text-slate-500"
          />
        </div>
      </div>
    </search>
  );
}
