import type { PublicKey } from "@solana/web3.js";

export type SideKey = "yes" | "no";
export type WinningSideKey = "none" | "yes" | "no";
export type ArenaStatusKey = "open" | "resolved" | "refundable";
export type ArenaFilterTab = "all" | "open" | "settle" | "finished";
export type AppViewTab = "swap" | "reclaim" | "arenas" | "positions" | "admin";

export interface AssetFeedConfig {
  symbol: string;
  label: string;
  feedIdHex: string;
  pythAccount: string;
  defaultTargetHint: number;
  featured: boolean;
}

export interface LivePythPrice {
  symbol: string;
  priceUsd: number;
  priceE8: number;
  confidenceUsd: number;
  publishTime: number;
  ageSecs: number;
}

export interface ProtocolConfigView {
  admin: string;
  protocolFeeBps: number;
  creatorFeeBps: number;
  maxOracleAgeSecs: number;
  minDurationSecs: number;
  expireGraceSecs: number;
  arenaCount: number;
  totalVolumeLamports: number;
  totalProtocolFees: number;
  totalCreatorFees: number;
  paused: boolean;
  treasuryBalanceLamports: number;
  treasuryAvailableLamports: number;
}

export interface ArenaView {
  pubkey: string;
  arenaId: number;
  creator: string;
  assetSymbol: string;
  feedIdHex: string;
  question: string;
  targetPriceE8: number;
  targetPriceUsd: number;
  lockTs: number;
  resolveTs: number;
  yesPoolLamports: number;
  noPoolLamports: number;
  distributablePoolLamports: number;
  resolvedPriceE8: number;
  resolvedPriceUsd: number;
  status: ArenaStatusKey;
  winningSide: WinningSideKey;
  creatorFeePendingLamports: number;
  protocolFeeBps: number;
  creatorFeeBps: number;
}

export interface PositionView {
  pubkey: string;
  arenaPubkey: string;
  owner: string;
  side: SideKey;
  amountLamports: number;
  claimed: boolean;
}

export interface ToastItem {
  id: string;
  tone: "info" | "success" | "error";
  title: string;
  detail?: string;
  txSignature?: string;
}

export interface AnchorWalletLike {
  publicKey: PublicKey;
  signTransaction: <T>(tx: T) => Promise<T>;
  signAllTransactions: <T>(txs: T[]) => Promise<T[]>;
}
