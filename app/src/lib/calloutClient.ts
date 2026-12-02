import { AnchorProvider, BN, Program } from "@anchor-lang/core";
import { Connection, PublicKey, SystemProgram } from "@solana/web3.js";
import calloutIdlJson from "../idl/callout.json";
import type { Callout } from "../idl/calloutTypes";
import {
  CALLOUT_PROGRAM_ID,
  FEE_RECEIVER_WALLET,
  LAMPORTS_PER_SOL,
  RENT_EXEMPT_EMPTY_LAMPORTS,
  SUPPORTED_ASSETS,
  getAssetBySymbol,
} from "./constants";
import { bytesToHex, decodePythPriceUpdateV2, hexToBytes32 } from "./pyth";
import type {
  AnchorWalletLike,
  ArenaStatusKey,
  ArenaView,
  LivePythPrice,
  PositionView,
  ProtocolConfigView,
  SideKey,
  WinningSideKey,
} from "../types/callout";

interface RawProtocolConfigAccount {
  admin: PublicKey;
  protocolFeeBps: number;
  creatorFeeBps: number;
  maxOracleAgeSecs: BN;
  minDurationSecs: BN;
  expireGraceSecs: BN;
  arenaCount: BN;
  totalVolumeLamports: BN;
  totalProtocolFees: BN;
  totalCreatorFees: BN;
  paused: boolean;
  bump: number;
  treasuryBump: number;
}

interface RawArenaAccount {
  arenaId: BN;
  creator: PublicKey;
  assetSymbol: string;
  feedId: number[];
  question: string;
  targetPrice: BN;
  lockTs: BN;
  resolveTs: BN;
  yesPool: BN;
  noPool: BN;
  distributablePool: BN;
  resolvedPrice: BN;
  status: Record<string, unknown>;
  winningSide: Record<string, unknown>;
  creatorFeePending: BN;
  protocolFeeBps: number;
  creatorFeeBps: number;
}

interface RawPositionAccount {
  arena: PublicKey;
  owner: PublicKey;
  side: Record<string, unknown>;
  amount: BN;
  claimed: boolean;
}

function parseStatus(raw: Record<string, unknown>): ArenaStatusKey {
  if ("resolved" in raw) return "resolved";
  if ("refundable" in raw) return "refundable";
  return "open";
}

function parseWinningSide(raw: Record<string, unknown>): WinningSideKey {
  if ("yes" in raw) return "yes";
  if ("no" in raw) return "no";
  return "none";
}

function parsePositionSide(raw: Record<string, unknown>): SideKey {
  return "yes" in raw ? "yes" : "no";
}

export function getProgramId(): PublicKey {
  return new PublicKey(CALLOUT_PROGRAM_ID);
}

export function deriveConfigPda(): PublicKey {
  return PublicKey.findProgramAddressSync([Buffer.from("config")], getProgramId())[0];
}

export function deriveTreasuryPda(): PublicKey {
  return PublicKey.findProgramAddressSync([Buffer.from("treasury")], getProgramId())[0];
}

export function deriveArenaPdas(arenaId: number): { arenaPda: PublicKey; vaultPda: PublicKey } {
  const idBuf = new BN(arenaId).toArrayLike(Buffer, "le", 8);
  const [arenaPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("arena"), idBuf],
    getProgramId()
  );
  const [vaultPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("arena_vault"), arenaPda.toBuffer()],
    getProgramId()
  );
  return { arenaPda, vaultPda };
}

export function derivePositionPda(arenaPda: PublicKey, user: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("position"), arenaPda.toBuffer(), user.toBuffer()],
    getProgramId()
  )[0];
}

function getIdlWithAddress(): Callout {
  const raw = calloutIdlJson as unknown as Callout;
  return { ...raw, address: CALLOUT_PROGRAM_ID } as Callout;
}

function createReadOnlyProgram(connection: Connection): Program<Callout> {
  const dummyWallet: AnchorWalletLike = {
    publicKey: PublicKey.default,
    signTransaction: async <T,>(tx: T) => tx,
    signAllTransactions: async <T,>(txs: T[]) => txs,
  };
  const provider = new AnchorProvider(connection, dummyWallet as never, {
    commitment: "confirmed",
  });
  return new Program<Callout>(getIdlWithAddress(), provider);
}

function createSignedProgram(connection: Connection, wallet: AnchorWalletLike): Program<Callout> {
  const provider = new AnchorProvider(connection, wallet as never, {
    commitment: "confirmed",
  });
  return new Program<Callout>(getIdlWithAddress(), provider);
}

/**
 * Translates raw Anchor / Solana RPC errors into plain English for beginners.
 */
export function friendlyErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("User rejected") || raw.includes("rejected the request")) {
    return "Transaction cancelled in your wallet.";
  }
  if (raw.includes("Attempt to debit an account") || raw.includes("insufficient lamports")) {
    return "Your wallet does not have enough SOL to cover this stake and network fee.";
  }
  const anchorMsgMatch = raw.match(/Error Message:\s*([^.\n]+(?:\.)?)/);
  if (anchorMsgMatch?.[1]) {
    return anchorMsgMatch[1].trim();
  }
  if (raw.includes("429") || raw.includes("Too Many Requests")) {
    return "Free Solana RPC rate limit reached — wait a few seconds and click Refresh.";
  }
  return raw.length > 180 ? `${raw.slice(0, 177)}...` : raw;
}

/**
 * Batches Pyth price accounts + TreasuryVault into ONE `getMultipleAccountsInfo` RPC call
 * to stay dramatically under free-tier RPC credit ceilings.
 */
export async function fetchPricesAndTreasury(connection: Connection): Promise<{
  prices: Record<string, LivePythPrice>;
  treasuryLamports: number;
  feeReceiverLamports: number;
}> {
  const pythKeys = SUPPORTED_ASSETS.map((a) => new PublicKey(a.pythAccount));
  const treasuryKey = deriveTreasuryPda();
  const feeReceiverKey = new PublicKey(FEE_RECEIVER_WALLET);
  const infos = await connection.getMultipleAccountsInfo(
    [...pythKeys, treasuryKey, feeReceiverKey],
    "confirmed"
  );

  const prices: Record<string, LivePythPrice> = {};
  const nowSecs = Math.floor(Date.now() / 1000);
  SUPPORTED_ASSETS.forEach((asset, idx) => {
    const info = infos[idx];
    if (info?.data) {
      const decoded = decodePythPriceUpdateV2(new Uint8Array(info.data), asset.symbol, nowSecs);
      if (decoded) {
        prices[asset.symbol] = decoded;
      }
    }
  });

  const treasuryInfo = infos[SUPPORTED_ASSETS.length];
  const feeReceiverInfo = infos[SUPPORTED_ASSETS.length + 1];
  const treasuryLamports = treasuryInfo?.lamports ?? 0;
  const feeReceiverLamports = feeReceiverInfo?.lamports ?? 0;

  return { prices, treasuryLamports, feeReceiverLamports };
}

export async function fetchProtocolSnapshot(
  connection: Connection,
  walletPubkey: PublicKey | null
): Promise<{
  config: ProtocolConfigView | null;
  arenas: ArenaView[];
  positions: Record<string, PositionView>;
  prices: Record<string, LivePythPrice>;
  feeReceiverLamports: number;
}> {
  const program = createReadOnlyProgram(connection);
  const [{ prices, treasuryLamports, feeReceiverLamports }, rawConfigInfo] = await Promise.all([
    fetchPricesAndTreasury(connection),
    program.account.protocolConfig
      .fetchNullable(deriveConfigPda())
      .then((res) => res as unknown as RawProtocolConfigAccount | null)
      .catch(() => null),
  ]);

  const config: ProtocolConfigView | null = rawConfigInfo
    ? {
        admin: rawConfigInfo.admin.toBase58(),
        protocolFeeBps: rawConfigInfo.protocolFeeBps,
        creatorFeeBps: rawConfigInfo.creatorFeeBps,
        maxOracleAgeSecs: rawConfigInfo.maxOracleAgeSecs.toNumber(),
        minDurationSecs: rawConfigInfo.minDurationSecs.toNumber(),
        expireGraceSecs: rawConfigInfo.expireGraceSecs.toNumber(),
        arenaCount: rawConfigInfo.arenaCount.toNumber(),
        totalVolumeLamports: rawConfigInfo.totalVolumeLamports.toNumber(),
        totalProtocolFees: rawConfigInfo.totalProtocolFees.toNumber(),
        totalCreatorFees: rawConfigInfo.totalCreatorFees.toNumber(),
        paused: rawConfigInfo.paused,
        treasuryBalanceLamports: treasuryLamports,
        treasuryAvailableLamports: Math.max(0, treasuryLamports - RENT_EXEMPT_EMPTY_LAMPORTS),
      }
    : null;

  // Fetch up to the 100 most recent arenas via deterministic PDA `fetchMultiple` (getMultipleAccounts)
  // instead of `getProgramAccounts`. Works 100% free on zero-signup RPCs like PublicNode & uses 10x fewer credits.
  const totalCount = config?.arenaCount ?? 0;
  const arenas: ArenaView[] = [];
  if (totalCount > 0) {
    const startId = Math.max(0, totalCount - 100);
    const arenaKeys: PublicKey[] = [];
    for (let id = totalCount - 1; id >= startId; id -= 1) {
      arenaKeys.push(deriveArenaPdas(id).arenaPda);
    }
    const rawArenaList = await program.account.arena
      .fetchMultiple(arenaKeys)
      .then((list) => list as unknown as Array<RawArenaAccount | null>)
      .catch(() => [] as Array<RawArenaAccount | null>);

    rawArenaList.forEach((account, idx) => {
      if (!account) return;
      arenas.push({
        pubkey: arenaKeys[idx].toBase58(),
        arenaId: account.arenaId.toNumber(),
        creator: account.creator.toBase58(),
        assetSymbol: account.assetSymbol,
        feedIdHex: bytesToHex(account.feedId),
        question: account.question,
        targetPriceE8: account.targetPrice.toNumber(),
        targetPriceUsd: account.targetPrice.toNumber() / 1e8,
        lockTs: account.lockTs.toNumber(),
        resolveTs: account.resolveTs.toNumber(),
        yesPoolLamports: account.yesPool.toNumber(),
        noPoolLamports: account.noPool.toNumber(),
        distributablePoolLamports: account.distributablePool.toNumber(),
        resolvedPriceE8: account.resolvedPrice.toNumber(),
        resolvedPriceUsd: account.resolvedPrice.toNumber() / 1e8,
        status: parseStatus(account.status),
        winningSide: parseWinningSide(account.winningSide),
        creatorFeePendingLamports: account.creatorFeePending.toNumber(),
        protocolFeeBps: account.protocolFeeBps,
        creatorFeeBps: account.creatorFeeBps,
      });
    });
  }

  const positions: Record<string, PositionView> = {};
  if (walletPubkey && arenas.length > 0) {
    const posKeys = arenas.map((a) => derivePositionPda(new PublicKey(a.pubkey), walletPubkey));
    const rawPositions = await program.account.position.fetchMultiple(posKeys).catch(() => []);
    rawPositions.forEach((raw, idx) => {
      if (raw) {
        const typed = raw as unknown as RawPositionAccount;
        const arenaPubkey = arenas[idx].pubkey;
        positions[arenaPubkey] = {
          pubkey: posKeys[idx].toBase58(),
          arenaPubkey,
          owner: typed.owner.toBase58(),
          side: parsePositionSide(typed.side),
          amountLamports: typed.amount.toNumber(),
          claimed: typed.claimed,
        };
      }
    });
  }

  return { config, arenas, positions, prices, feeReceiverLamports };
}

export async function createArenaTx(
  connection: Connection,
  wallet: AnchorWalletLike,
  params: {
    arenaId: number;
    question: string;
    assetSymbol: string;
    targetPriceUsd: number;
    lockInSecs: number;
    resolveAfterLockSecs: number;
  }
): Promise<string> {
  const asset = getAssetBySymbol(params.assetSymbol);
  if (!asset) throw new Error(`Unsupported asset: ${params.assetSymbol}`);

  const program = createSignedProgram(connection, wallet);
  const now = Math.floor(Date.now() / 1000);
  const lockTs = now + params.lockInSecs;
  const resolveTs = lockTs + params.resolveAfterLockSecs;
  const targetPriceE8 = Math.round(params.targetPriceUsd * 1e8);
  const { arenaPda, vaultPda } = deriveArenaPdas(params.arenaId);

  return program.methods
    .createArena(
      params.question.trim(),
      asset.symbol,
      hexToBytes32(asset.feedIdHex),
      new BN(targetPriceE8),
      new BN(lockTs),
      new BN(resolveTs)
    )
    .accountsStrict({
      creator: wallet.publicKey,
      config: deriveConfigPda(),
      arena: arenaPda,
      arenaVault: vaultPda,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
}

export async function placeStakeTx(
  connection: Connection,
  wallet: AnchorWalletLike,
  arena: ArenaView,
  side: SideKey,
  amountSol: number
): Promise<string> {
  const program = createSignedProgram(connection, wallet);
  const arenaPda = new PublicKey(arena.pubkey);
  const { vaultPda } = deriveArenaPdas(arena.arenaId);
  const positionPda = derivePositionPda(arenaPda, wallet.publicKey);
  const lamports = Math.round(amountSol * LAMPORTS_PER_SOL);
  const sideArg = side === "yes" ? { yes: {} } : { no: {} };

  return program.methods
    .placeStake(sideArg, new BN(lamports))
    .accountsStrict({
      player: wallet.publicKey,
      config: deriveConfigPda(),
      arena: arenaPda,
      arenaVault: vaultPda,
      position: positionPda,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
}

export async function resolveArenaTx(
  connection: Connection,
  wallet: AnchorWalletLike,
  arena: ArenaView
): Promise<string> {
  const asset = getAssetBySymbol(arena.assetSymbol);
  if (!asset) throw new Error(`Unknown Pyth price account for ${arena.assetSymbol}`);

  const program = createSignedProgram(connection, wallet);
  const arenaPda = new PublicKey(arena.pubkey);
  const { vaultPda } = deriveArenaPdas(arena.arenaId);

  return program.methods
    .resolveArena()
    .accountsStrict({
      resolver: wallet.publicKey,
      config: deriveConfigPda(),
      arena: arenaPda,
      arenaVault: vaultPda,
      treasuryVault: deriveTreasuryPda(),
      creator: new PublicKey(arena.creator),
      pythPriceUpdate: new PublicKey(asset.pythAccount),
      systemProgram: SystemProgram.programId,
    })
    .rpc();
}

export async function cancelExpiredArenaTx(
  connection: Connection,
  wallet: AnchorWalletLike,
  arena: ArenaView
): Promise<string> {
  const program = createSignedProgram(connection, wallet);
  return program.methods
    .cancelExpiredArena()
    .accountsStrict({
      caller: wallet.publicKey,
      config: deriveConfigPda(),
      arena: new PublicKey(arena.pubkey),
    })
    .rpc();
}

export async function claimPayoutTx(
  connection: Connection,
  wallet: AnchorWalletLike,
  arena: ArenaView
): Promise<string> {
  const program = createSignedProgram(connection, wallet);
  const arenaPda = new PublicKey(arena.pubkey);
  const { vaultPda } = deriveArenaPdas(arena.arenaId);
  const positionPda = derivePositionPda(arenaPda, wallet.publicKey);

  return program.methods
    .claimPayout()
    .accountsStrict({
      player: wallet.publicKey,
      arena: arenaPda,
      arenaVault: vaultPda,
      position: positionPda,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
}

export async function claimCreatorFeeTx(
  connection: Connection,
  wallet: AnchorWalletLike,
  arena: ArenaView
): Promise<string> {
  const program = createSignedProgram(connection, wallet);
  const arenaPda = new PublicKey(arena.pubkey);
  const { vaultPda } = deriveArenaPdas(arena.arenaId);

  return program.methods
    .claimCreatorFee()
    .accountsStrict({
      creator: wallet.publicKey,
      arena: arenaPda,
      arenaVault: vaultPda,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
}

export async function withdrawTreasuryTx(
  connection: Connection,
  wallet: AnchorWalletLike,
  amountSol: number
): Promise<string> {
  const program = createSignedProgram(connection, wallet);
  const lamports = Math.round(amountSol * LAMPORTS_PER_SOL);

  return program.methods
    .withdrawTreasury(new BN(lamports))
    .accountsStrict({
      admin: wallet.publicKey,
      config: deriveConfigPda(),
      treasuryVault: deriveTreasuryPda(),
      systemProgram: SystemProgram.programId,
    })
    .rpc();
}

export async function updateConfigTx(
  connection: Connection,
  wallet: AnchorWalletLike,
  params: {
    protocolFeeBps: number;
    creatorFeeBps: number;
    maxOracleAgeSecs: number;
    paused: boolean;
  }
): Promise<string> {
  const program = createSignedProgram(connection, wallet);
  return program.methods
    .updateConfig(
      params.protocolFeeBps,
      params.creatorFeeBps,
      new BN(params.maxOracleAgeSecs),
      params.paused
    )
    .accountsStrict({
      admin: wallet.publicKey,
      config: deriveConfigPda(),
    })
    .rpc();
}
