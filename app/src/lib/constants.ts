import type { AssetFeedConfig } from "../types/callout";

export const LAMPORTS_PER_SOL = 1_000_000_000;
export const MIN_STAKE_SOL = 0.01;
export const MIN_STAKE_LAMPORTS = 10_000_000;
export const MAX_TOTAL_FEE_BPS = 500;
export const RENT_EXEMPT_EMPTY_LAMPORTS = 890_880;

export const PYTH_RECEIVER_PROGRAM_ID = "rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ";

export const SOLANA_CLUSTER =
  (import.meta.env.VITE_SOLANA_CLUSTER as string | undefined) || "devnet";

export const SOLANA_RPC_URL =
  (import.meta.env.VITE_SOLANA_RPC_URL as string | undefined) ||
  (SOLANA_CLUSTER === "mainnet-beta"
    ? "https://solana-rpc.publicnode.com"
    : "https://api.devnet.solana.com");

export const CALLOUT_PROGRAM_ID =
  (import.meta.env.VITE_CALLOUT_PROGRAM_ID as string | undefined) ||
  "64auQK2s5USoGmyJqTaxKY6LKPhR1XF3eXwC5EUwvaqE";

export const ENV_ADMIN_WALLET =
  (import.meta.env.VITE_ADMIN_WALLET as string | undefined) || "";

/**
 * Mainnet fee receiver wallet for zero-deploy Instant Swap (0.85%) & Reclaim SOL (10%).
 * Every fee flows straight into this wallet on-chain and self-funds the 0.75 SOL Mainnet PvP deploy!
 */
export const FEE_RECEIVER_WALLET =
  (import.meta.env.VITE_FEE_RECEIVER_WALLET as string | undefined) ||
  ENV_ADMIN_WALLET ||
  "E55bvuCVWoVrTRCedqwJS3s6HHfGovbMc5sfui3BTSR9";

export const SWAP_PLATFORM_FEE_BPS = 85; // 0.85% transparent platform fee
export const RECLAIM_SERVICE_FEE_BPS = 500; // 5.00% competitive service fee on reclaimed rent (users keep 95%!)
export const MAINNET_UNLOCK_GOAL_SOL = 0.75; // Self-funded SOL needed to deploy callout.so on Mainnet

export const GITHUB_REPO_URL = "https://github.com/SteveFunso/money-minting-machine";

export const SPL_TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const ASSOCIATED_TOKEN_PROGRAM_ID = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
export const WSOL_MINT = "So11111111111111111111111111111111111111112";

/**
 * Official Pyth Network sponsored on-chain PriceUpdateV2 accounts (identical on Devnet & Mainnet).
 * SOL/USD is actively cranked every ~15-30 seconds for $0 with zero API keys.
 */
export const SUPPORTED_ASSETS: readonly AssetFeedConfig[] = [
  {
    symbol: "SOL/USD",
    label: "Solana (SOL)",
    feedIdHex: "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d",
    pythAccount: "7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE",
    defaultTargetHint: 75,
    featured: true,
  },
  {
    symbol: "BTC/USD",
    label: "Bitcoin (BTC)",
    feedIdHex: "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43",
    pythAccount: "4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo",
    defaultTargetHint: 65000,
    featured: false,
  },
  {
    symbol: "ETH/USD",
    label: "Ethereum (ETH)",
    feedIdHex: "ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace",
    pythAccount: "42amVS4KgzR9rA28tkVYqVXjq9Qa8dcZQMbH5EYFX6XC",
    defaultTargetHint: 2000,
    featured: false,
  },
] as const;

export function getAssetBySymbol(symbol: string): AssetFeedConfig | undefined {
  return SUPPORTED_ASSETS.find((a) => a.symbol === symbol);
}

export function getAssetByFeedId(feedIdHex: string): AssetFeedConfig | undefined {
  const clean = feedIdHex.toLowerCase().replace(/^0x/, "");
  return SUPPORTED_ASSETS.find((a) => a.feedIdHex === clean);
}

export function solscanTxUrl(signature: string): string {
  const suffix = SOLANA_CLUSTER === "mainnet-beta" ? "" : `?cluster=${SOLANA_CLUSTER}`;
  return `https://solscan.io/tx/${signature}${suffix}`;
}

export function solscanAccountUrl(address: string): string {
  const suffix = SOLANA_CLUSTER === "mainnet-beta" ? "" : `?cluster=${SOLANA_CLUSTER}`;
  return `https://solscan.io/account/${address}${suffix}`;
}
