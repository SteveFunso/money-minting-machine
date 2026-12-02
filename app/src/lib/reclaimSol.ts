import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  FEE_RECEIVER_WALLET,
  RECLAIM_SERVICE_FEE_BPS,
  RENT_EXEMPT_EMPTY_LAMPORTS,
  SPL_TOKEN_PROGRAM_ID,
  WSOL_MINT,
} from "./constants";
import type { AnchorWalletLike } from "../types/callout";

export interface EmptyTokenAccountInfo {
  accountPubkey: string;
  mint: string;
  symbol: string;
  lamports: number;
}

export interface ReclaimScanResult {
  accounts: EmptyTokenAccountInfo[];
  scanMode: "full-wallet" | "top-25-tokens";
}

export interface ReclaimPayoutBreakdown {
  totalReclaimLamports: number;
  serviceFeeLamports: number;
  userNetLamports: number;
  feeWaivedForRent: boolean;
}

/**
 * Top 25 heavily traded Solana Mainnet SPL tokens.
 * Used as a zero-signup PublicNode fallback (via batched `getMultipleAccountsInfo`)
 * whenever a free public RPC restricts `getTokenAccountsByOwner`.
 */
export const TOP_25_SOLANA_MINTS: readonly { symbol: string; mint: string }[] = [
  { symbol: "WSOL", mint: WSOL_MINT },
  { symbol: "USDC", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" },
  { symbol: "USDT", mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB" },
  { symbol: "JUP", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
  { symbol: "BONK", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
  { symbol: "WIF", mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm" },
  { symbol: "PENGU", mint: "2zMMhcVQEXDtdE4vsFS7S7D5oUodfJHE8vd1gnBouauv" },
  { symbol: "RAY", mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R" },
  { symbol: "ORCA", mint: "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE" },
  { symbol: "PYTH", mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3" },
  { symbol: "JTO", mint: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL" },
  { symbol: "ORE", mint: "oreoU2P8bN6jkk3jbaiVxYnG1dCXcYxwhwyK9jSybcp" },
  { symbol: "POPCAT", mint: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr" },
  { symbol: "MEW", mint: "MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5" },
  { symbol: "BOME", mint: "ukHH6c7mMyiWCf1b9pnWe25TSpkDDt3H5pQZgZ74J82" },
  { symbol: "PNUT", mint: "2qEHjDLDLbuBgRYvsxhc5D6uDWAivNFZGan56P1tpump" },
  { symbol: "MOODENG", mint: "ED5nyyWEzpPPiWimP8vYm7sD7TD3LAt3Q3gRTWHzPJBY" },
  { symbol: "FARTCOIN", mint: "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump" },
  { symbol: "TRUMP", mint: "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN" },
  { symbol: "RENDER", mint: "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof" },
  { symbol: "HNT", mint: "hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux" },
  { symbol: "mSOL", mint: "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So" },
  { symbol: "jitoSOL", mint: "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn" },
  { symbol: "bSOL", mint: "bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1" },
  { symbol: "PUMP", mint: "pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn" },
] as const;

const MINT_SYMBOL_LOOKUP = new Map<string, string>(
  TOP_25_SOLANA_MINTS.map((item) => [item.mint, item.symbol])
);

const TOKEN_PROGRAM_PUBKEY = new PublicKey(SPL_TOKEN_PROGRAM_ID);
const ATA_PROGRAM_PUBKEY = new PublicKey(ASSOCIATED_TOKEN_PROGRAM_ID);

/** Derives standard Associated Token Account (ATA) PDA without needing extra npm packages. */
export function deriveAssociatedTokenAddress(owner: PublicKey, mint: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [
      Uint8Array.from(owner.toBytes()),
      Uint8Array.from(TOKEN_PROGRAM_PUBKEY.toBytes()),
      Uint8Array.from(mint.toBytes()),
    ],
    ATA_PROGRAM_PUBKEY
  )[0];
}

/**
 * Parses a raw 165-byte SPL Token Account buffer to check whether it is safely closeable:
 * - bytes 0..32: mint
 * - bytes 32..64: owner
 * - bytes 64..72: amount (u64 LE) — MUST be 0n
 * - byte 108: state — MUST be 1 (Initialized, NOT Frozen=2)
 */
export function parseRawEmptySplAccount(
  data: Uint8Array,
  expectedOwner: PublicKey
): { mint: string; isSafelyEmpty: boolean } | null {
  if (data.length < 165) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const amount = view.getBigUint64(64, true);
  const state = data[108];
  const ownerPubkey = new PublicKey(data.slice(32, 64));
  const mintPubkey = new PublicKey(data.slice(0, 32));

  const isSafelyEmpty =
    amount === 0n && state === 1 && ownerPubkey.equals(expectedOwner);

  return {
    mint: mintPubkey.toBase58(),
    isSafelyEmpty,
  };
}

/**
 * Pure math for Reclaim Trapped SOL payouts:
 * User keeps 90%, protocol receives 10%. Waives fee if fee wallet currently holds 0 SOL
 * and calculated fee is below Solana's 0.00089 SOL rent minimum so small claims never fail.
 */
export function computeReclaimBreakdown(
  accounts: ReadonlyArray<{ lamports: number }>,
  feeReceiverCurrentLamports: number,
  feeBps: number = RECLAIM_SERVICE_FEE_BPS
): ReclaimPayoutBreakdown {
  const totalReclaimLamports = accounts.reduce((acc, item) => acc + item.lamports, 0);
  if (totalReclaimLamports <= 0) {
    return {
      totalReclaimLamports: 0,
      serviceFeeLamports: 0,
      userNetLamports: 0,
      feeWaivedForRent: false,
    };
  }
  const rawFee = Math.floor((totalReclaimLamports * feeBps) / 10_000);
  const wouldFailRent =
    feeReceiverCurrentLamports + rawFee < RENT_EXEMPT_EMPTY_LAMPORTS;
  const serviceFeeLamports = wouldFailRent ? 0 : rawFee;
  return {
    totalReclaimLamports,
    serviceFeeLamports,
    userNetLamports: totalReclaimLamports - serviceFeeLamports,
    feeWaivedForRent: rawFee > 0 && wouldFailRent,
  };
}

/**
 * Builds a standard SPL Token `CloseAccount` instruction (opcode 9) using zero external crates.
 */
export function buildCloseTokenAccountInstruction(
  tokenAccount: PublicKey,
  destinationOwner: PublicKey
): TransactionInstruction {
  return new TransactionInstruction({
    programId: TOKEN_PROGRAM_PUBKEY,
    keys: [
      { pubkey: tokenAccount, isSigner: false, isWritable: true },
      { pubkey: destinationOwner, isSigner: false, isWritable: true },
      { pubkey: destinationOwner, isSigner: true, isWritable: false },
    ],
    data: Buffer.from([9]), // SPL Token CloseAccount instruction discriminator = 9
  });
}

/**
 * Scans a connected wallet for empty (zero-balance, unfrozen) SPL Token accounts holding trapped SOL rent.
 * Tries full wallet scan first (`getParsedTokenAccountsByOwner`); if the free public RPC restricts
 * indexed scans (HTTP 403), automatically falls back to scanning the Top 25 Solana token ATAs via
 * one batched `getMultipleAccountsInfo` call (100% free on PublicNode!).
 */
export async function scanReclaimableTokenAccounts(
  connection: Connection,
  owner: PublicKey
): Promise<ReclaimScanResult> {
  try {
    const parsed = await connection.getParsedTokenAccountsByOwner(
      owner,
      { programId: TOKEN_PROGRAM_PUBKEY },
      "confirmed"
    );

    const accounts: EmptyTokenAccountInfo[] = [];
    for (const item of parsed.value) {
      const info = item.account.data.parsed as {
        info?: {
          mint?: string;
          state?: string;
          tokenAmount?: { amount?: string };
        };
      };
      const amount = info?.info?.tokenAmount?.amount;
      const state = info?.info?.state;
      const mint = info?.info?.mint ?? "";
      if (amount === "0" && state === "initialized" && item.account.lamports > 0) {
        accounts.push({
          accountPubkey: item.pubkey.toBase58(),
          mint,
          symbol: MINT_SYMBOL_LOOKUP.get(mint) ?? `${mint.slice(0, 4)}...${mint.slice(-4)}`,
          lamports: item.account.lamports,
        });
      }
    }

    return { accounts, scanMode: "full-wallet" };
  } catch {
    // Graceful fallback: derive Top 25 popular ATAs & batch-fetch via `getMultipleAccountsInfo`
    const derived = TOP_25_SOLANA_MINTS.map((token) => ({
      ...token,
      ata: deriveAssociatedTokenAddress(owner, new PublicKey(token.mint)),
    }));

    const infos = await connection.getMultipleAccountsInfo(
      derived.map((d) => d.ata),
      "confirmed"
    );

    const accounts: EmptyTokenAccountInfo[] = [];
    infos.forEach((acc, idx) => {
      if (!acc || !acc.owner.equals(TOKEN_PROGRAM_PUBKEY) || acc.lamports <= 0) return;
      const parsed = parseRawEmptySplAccount(new Uint8Array(acc.data), owner);
      if (parsed?.isSafelyEmpty) {
        accounts.push({
          accountPubkey: derived[idx].ata.toBase58(),
          mint: derived[idx].mint,
          symbol: derived[idx].symbol,
          lamports: acc.lamports,
        });
      }
    });

    return { accounts, scanMode: "top-25-tokens" };
  }
}

/**
 * Closes up to 15 empty SPL Token accounts in one atomic transaction, returning 90% of trapped
 * SOL rent directly to the user and routing 10% transparently to the protocol fee wallet.
 */
export async function executeReclaimSol(params: {
  connection: Connection;
  wallet: AnchorWalletLike;
  accounts: ReadonlyArray<EmptyTokenAccountInfo>;
  feeReceiverCurrentLamports: number;
}): Promise<{ signature: string; closedCount: number; breakdown: ReclaimPayoutBreakdown }> {
  const batch = params.accounts.slice(0, 15);
  if (batch.length === 0) {
    throw new Error("No empty token accounts selected to close.");
  }

  const breakdown = computeReclaimBreakdown(batch, params.feeReceiverCurrentLamports);
  const tx = new Transaction();

  for (const item of batch) {
    tx.add(
      buildCloseTokenAccountInstruction(new PublicKey(item.accountPubkey), params.wallet.publicKey)
    );
  }

  if (breakdown.serviceFeeLamports > 0) {
    tx.add(
      SystemProgram.transfer({
        fromPubkey: params.wallet.publicKey,
        toPubkey: new PublicKey(FEE_RECEIVER_WALLET),
        lamports: breakdown.serviceFeeLamports,
      })
    );
  }

  const latest = await params.connection.getLatestBlockhash("confirmed");
  tx.recentBlockhash = latest.blockhash;
  tx.feePayer = params.wallet.publicKey;

  const signedTx = await params.wallet.signTransaction(tx);
  const sig = await params.connection.sendRawTransaction(signedTx.serialize(), {
    skipPreflight: false,
    maxRetries: 3,
  });

  await params.connection.confirmTransaction(
    {
      signature: sig,
      blockhash: latest.blockhash,
      lastValidBlockHeight: latest.lastValidBlockHeight,
    },
    "confirmed"
  );

  return { signature: sig, closedCount: batch.length, breakdown };
}
