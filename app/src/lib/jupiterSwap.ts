import {
  AddressLookupTableAccount,
  Connection,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import {
  FEE_RECEIVER_WALLET,
  RENT_EXEMPT_EMPTY_LAMPORTS,
  SWAP_PLATFORM_FEE_BPS,
  WSOL_MINT,
} from "./constants";
import type { AnchorWalletLike } from "../types/callout";

export interface SwapTokenInfo {
  symbol: string;
  name: string;
  mint: string;
  decimals: number;
}

export const POPULAR_MAINNET_TOKENS: readonly SwapTokenInfo[] = [
  { symbol: "SOL", name: "Solana", mint: WSOL_MINT, decimals: 9 },
  { symbol: "USDC", name: "USD Coin", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", decimals: 6 },
  { symbol: "USDT", name: "Tether USD", mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", decimals: 6 },
  { symbol: "JUP", name: "Jupiter", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", decimals: 6 },
  { symbol: "BONK", name: "Bonk", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", decimals: 5 },
  { symbol: "WIF", name: "dogwifhat", mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", decimals: 6 },
  { symbol: "PENGU", name: "Pudgy Penguins", mint: "2zMMhcVQEXDtdE4vsFS7S7D5oUodfJHE8vd1gnBouauv", decimals: 6 },
  { symbol: "RAY", name: "Raydium", mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", decimals: 6 },
  { symbol: "PYTH", name: "Pyth Network", mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3", decimals: 6 },
  { symbol: "ORE", name: "ORE Protocol", mint: "oreoU2P8bN6jkk3jbaiVxYnG1dCXcYxwhwyK9jSybcp", decimals: 11 },
] as const;

interface RawJupiterAccountMeta {
  pubkey: string;
  isSigner: boolean;
  isWritable: boolean;
}

interface RawJupiterInstruction {
  programId: string;
  accounts: RawJupiterAccountMeta[];
  data: string;
}

export interface JupiterQuoteResponse {
  inputMint: string;
  inAmount: string;
  outputMint: string;
  outAmount: string;
  otherAmountThreshold: string;
  swapMode: string;
  slippageBps: number;
  priceImpactPct: string;
  routePlan: Array<{
    swapInfo: {
      label?: string;
      ammKey: string;
    };
    percent: number;
  }>;
}

interface JupiterSwapInstructionsResponse {
  tokenLedgerInstruction?: RawJupiterInstruction | null;
  computeBudgetInstructions: RawJupiterInstruction[];
  setupInstructions: RawJupiterInstruction[];
  swapInstruction: RawJupiterInstruction;
  cleanupInstruction?: RawJupiterInstruction | null;
  otherInstructions?: RawJupiterInstruction[];
  addressLookupTableAddresses: string[];
}

export interface SwapFeePlan {
  grossAmountAtomic: bigint;
  swapAmountAtomic: bigint;
  feeLamports: number;
  feeWaivedForRent: boolean;
  feeMode: "sol-input" | "sol-output" | "token-to-token";
}

const JUPITER_LITE_API = "https://lite-api.jup.ag/swap/v1";

/**
 * Pure deterministic fee math for zero-deploy Mainnet swaps.
 * - SOL -> Token: deducts 0.85% from input SOL before quoting Jupiter.
 * - Token -> SOL: deducts 0.85% from received SOL output inside the same atomic tx.
 * - Rent guard: if the fee wallet currently has 0 SOL and the fee is below Solana's
 *   0.00089 SOL rent-exempt threshold, waives the fee so tiny swaps never fail!
 */
export function computeSwapFeePlan(params: {
  inputMint: string;
  outputMint: string;
  inputAmountAtomic: bigint;
  estimatedOutputLamports?: bigint;
  feeReceiverCurrentLamports: number;
  feeBps?: number;
}): SwapFeePlan {
  const feeBps = params.feeBps ?? SWAP_PLATFORM_FEE_BPS;
  const isSolIn = params.inputMint === WSOL_MINT;
  const isSolOut = params.outputMint === WSOL_MINT;

  if (isSolIn) {
    const rawFee = Number((params.inputAmountAtomic * BigInt(feeBps)) / 10_000n);
    const wouldFailRent =
      params.feeReceiverCurrentLamports + rawFee < RENT_EXEMPT_EMPTY_LAMPORTS;
    const feeLamports = wouldFailRent ? 0 : rawFee;
    return {
      grossAmountAtomic: params.inputAmountAtomic,
      swapAmountAtomic: params.inputAmountAtomic - BigInt(feeLamports),
      feeLamports,
      feeWaivedForRent: rawFee > 0 && wouldFailRent,
      feeMode: "sol-input",
    };
  }

  if (isSolOut) {
    const outLamports = params.estimatedOutputLamports ?? 0n;
    const rawFee = Number((outLamports * BigInt(feeBps)) / 10_000n);
    const wouldFailRent =
      params.feeReceiverCurrentLamports + rawFee < RENT_EXEMPT_EMPTY_LAMPORTS;
    const feeLamports = wouldFailRent ? 0 : rawFee;
    return {
      grossAmountAtomic: params.inputAmountAtomic,
      swapAmountAtomic: params.inputAmountAtomic,
      feeLamports,
      feeWaivedForRent: rawFee > 0 && wouldFailRent,
      feeMode: "sol-output",
    };
  }

  return {
    grossAmountAtomic: params.inputAmountAtomic,
    swapAmountAtomic: params.inputAmountAtomic,
    feeLamports: 0,
    feeWaivedForRent: false,
    feeMode: "token-to-token",
  };
}

function deserializeInstruction(raw: RawJupiterInstruction): TransactionInstruction {
  return new TransactionInstruction({
    programId: new PublicKey(raw.programId),
    keys: raw.accounts.map((acc) => ({
      pubkey: new PublicKey(acc.pubkey),
      isSigner: acc.isSigner,
      isWritable: acc.isWritable,
    })),
    data: Buffer.from(raw.data, "base64"),
  });
}

export async function fetchJupiterQuote(params: {
  inputMint: string;
  outputMint: string;
  amountAtomic: bigint;
  slippageBps: number;
}): Promise<JupiterQuoteResponse> {
  const url = `${JUPITER_LITE_API}/quote?inputMint=${encodeURIComponent(
    params.inputMint
  )}&outputMint=${encodeURIComponent(params.outputMint)}&amount=${params.amountAtomic.toString()}&slippageBps=${params.slippageBps}`;
  const res = await fetch(url);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Jupiter quote error (${res.status}): ${text.slice(0, 120)}`);
  }
  return (await res.json()) as JupiterQuoteResponse;
}

export async function fetchJupiterUserBalances(
  walletAddress: string
): Promise<Record<string, { amount: string; uiAmount: number }>> {
  try {
    const res = await fetch(
      `https://lite-api.jup.ag/ultra/v1/balances/${encodeURIComponent(walletAddress)}`
    );
    if (!res.ok) return {};
    return (await res.json()) as Record<string, { amount: string; uiAmount: number }>;
  } catch {
    return {};
  }
}

/**
 * Builds, signs, and sends an atomic Mainnet Jupiter swap + transparent native SOL fee transfer.
 */
export async function executeMainnetSwap(params: {
  connection: Connection;
  wallet: AnchorWalletLike;
  quote: JupiterQuoteResponse;
  feeLamports: number;
  feeMode: SwapFeePlan["feeMode"];
}): Promise<string> {
  const swapRes = await fetch(`${JUPITER_LITE_API}/swap-instructions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      quoteResponse: params.quote,
      userPublicKey: params.wallet.publicKey.toBase58(),
      wrapAndUnwrapSol: true,
    }),
  });

  if (!swapRes.ok) {
    const text = await swapRes.text();
    throw new Error(`Jupiter swap build failed (${swapRes.status}): ${text.slice(0, 120)}`);
  }

  const swapData = (await swapRes.json()) as JupiterSwapInstructionsResponse;

  const lookupTables: AddressLookupTableAccount[] = [];
  if (swapData.addressLookupTableAddresses.length > 0) {
    const altKeys = swapData.addressLookupTableAddresses.map((addr) => new PublicKey(addr));
    const altInfos = await params.connection.getMultipleAccountsInfo(altKeys, "confirmed");
    altInfos.forEach((info, idx) => {
      if (info?.data) {
        lookupTables.push(
          new AddressLookupTableAccount({
            key: altKeys[idx],
            state: AddressLookupTableAccount.deserialize(info.data),
          })
        );
      }
    });
  }

  const instructions: TransactionInstruction[] = [];
  swapData.computeBudgetInstructions.forEach((ix) =>
    instructions.push(deserializeInstruction(ix))
  );
  swapData.setupInstructions.forEach((ix) => instructions.push(deserializeInstruction(ix)));
  if (swapData.tokenLedgerInstruction) {
    instructions.push(deserializeInstruction(swapData.tokenLedgerInstruction));
  }
  instructions.push(deserializeInstruction(swapData.swapInstruction));
  if (swapData.cleanupInstruction) {
    instructions.push(deserializeInstruction(swapData.cleanupInstruction));
  }
  if (swapData.otherInstructions) {
    swapData.otherInstructions.forEach((ix) => instructions.push(deserializeInstruction(ix)));
  }

  // Append transparent native SOL platform fee transfer in the exact same atomic transaction
  if (params.feeLamports > 0 && params.feeMode !== "token-to-token") {
    instructions.push(
      SystemProgram.transfer({
        fromPubkey: params.wallet.publicKey,
        toPubkey: new PublicKey(FEE_RECEIVER_WALLET),
        lamports: params.feeLamports,
      })
    );
  }

  const latest = await params.connection.getLatestBlockhash("confirmed");
  const messageV0 = new TransactionMessage({
    payerKey: params.wallet.publicKey,
    recentBlockhash: latest.blockhash,
    instructions,
  }).compileToV0Message(lookupTables);

  const tx = new VersionedTransaction(messageV0);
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

  return sig;
}
