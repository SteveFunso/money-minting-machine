import { create } from "zustand";
import type { Connection, PublicKey } from "@solana/web3.js";
import { fetchProtocolSnapshot, friendlyErrorMessage } from "../lib/calloutClient";
import { SOLANA_CLUSTER } from "../lib/constants";
import type {
  AppViewTab,
  ArenaFilterTab,
  ArenaView,
  LivePythPrice,
  PositionView,
  ProtocolConfigView,
  ToastItem,
} from "../types/callout";

interface CalloutState {
  config: ProtocolConfigView | null;
  arenas: ArenaView[];
  positions: Record<string, PositionView>;
  prices: Record<string, LivePythPrice>;
  feeReceiverLamports: number;
  loading: boolean;
  error: string | null;
  lastUpdated: number | null;

  activeView: AppViewTab;
  filterTab: ArenaFilterTab;
  assetFilter: string;
  searchQuery: string;
  selectedArenaPubkey: string | null;
  createModalOpen: boolean;
  toasts: ToastItem[];

  setActiveView: (view: AppViewTab) => void;
  setFilterTab: (tab: ArenaFilterTab) => void;
  setAssetFilter: (symbol: string) => void;
  setSearchQuery: (q: string) => void;
  openArenaModal: (pubkey: string | null) => void;
  setCreateModalOpen: (open: boolean) => void;
  pushToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;
  refreshData: (connection: Connection, walletPubkey: PublicKey | null) => Promise<void>;
  hydrateForTest: (partial: Partial<CalloutState>) => void;
}

export const useCalloutStore = create<CalloutState>((set) => ({
  config: null,
  arenas: [],
  positions: {},
  prices: {},
  feeReceiverLamports: 0,
  loading: false,
  error: null,
  lastUpdated: null,

  activeView: SOLANA_CLUSTER === "mainnet-beta" ? "reclaim" : "arenas",
  filterTab: "all",
  assetFilter: "ALL",
  searchQuery: "",
  selectedArenaPubkey: null,
  createModalOpen: false,
  toasts: [],

  setActiveView: (activeView) => set({ activeView }),
  setFilterTab: (filterTab) => set({ filterTab }),
  setAssetFilter: (assetFilter) => set({ assetFilter }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  openArenaModal: (selectedArenaPubkey) => set({ selectedArenaPubkey }),
  setCreateModalOpen: (createModalOpen) => set({ createModalOpen }),

  pushToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
  },

  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  refreshData: async (connection, walletPubkey) => {
    set({ loading: true, error: null });
    try {
      const snapshot = await fetchProtocolSnapshot(connection, walletPubkey);
      set({
        config: snapshot.config,
        arenas: snapshot.arenas,
        positions: snapshot.positions,
        prices: snapshot.prices,
        feeReceiverLamports: snapshot.feeReceiverLamports ?? 0,
        loading: false,
        error: null,
        lastUpdated: Date.now(),
      });
    } catch (err: unknown) {
      set({
        loading: false,
        error: friendlyErrorMessage(err),
      });
    }
  },

  hydrateForTest: (partial) => set(partial),
}));
