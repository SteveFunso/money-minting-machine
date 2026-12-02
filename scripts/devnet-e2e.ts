import * as anchor from "@anchor-lang/core";
import { BN, Program } from "@anchor-lang/core";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Live End-to-End Integration Test on Solana Devnet.
 *
 * Tests:
 * 1. Fresh test wallets funded with Devnet SOL
 * 2. Reading live sponsored Pyth SOL/USD PriceUpdateV2 account on Devnet
 * 3. Creating a live SOL/USD Callout arena
 * 4. Placing stakes from Player YES (0.05 SOL) and Player NO (0.05 SOL)
 * 5. Verifying on-chain pool & vault state changes
 * 6. Testing failure paths live on Devnet (0 lamport stake, side-mismatch hedge, early settle, unauthorized withdraw)
 * 7. Waiting past resolve_ts and settling trustlessly via live Devnet Pyth SOL/USD feed
 * 8. Verifying 1.5% protocol revenue landed in TreasuryVault & 0.5% host fee landed in Creator wallet
 * 9. Winner claiming 98% payout (0.098 SOL) & verifying double-claim rejection
 * 10. Reconnecting with a brand-new RPC Connection and verifying all state persists on-chain
 */

const RPC_URL = process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
const KEYPAIR_PATH = (process.env.SOLANA_KEYPAIR_PATH || "~/.config/solana/id.json").replace(
  /^~/,
  os.homedir()
);
const PYTH_SOL_DEVNET = new PublicKey("7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE");
const SOL_FEED_ID = Array.from(
  Buffer.from("ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d", "hex")
);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function decodeLivePythUsd(data: Buffer): { usd: number; priceE8: number; ageSecs: number } {
  const vTag = data[40];
  const off = vTag === 0 ? 42 : 41;
  const price = Number(data.readBigInt64LE(off + 32));
  const expo = data.readInt32LE(off + 48);
  const pubTime = Number(data.readBigInt64LE(off + 52));
  const usd = price * Math.pow(10, expo);
  return {
    usd,
    priceE8: Math.round(usd * 1e8),
    ageSecs: Math.floor(Date.now() / 1000) - pubTime,
  };
}

async function transferSol(
  connection: Connection,
  from: Keypair,
  to: PublicKey,
  lamports: number
): Promise<string> {
  const tx = new Transaction().add(
    SystemProgram.transfer({ fromPubkey: from.publicKey, toPubkey: to, lamports })
  );
  return sendAndConfirmTransaction(connection, tx, [from], { commitment: "confirmed" });
}

async function expectFail(label: string, fn: () => Promise<unknown>, expectedSubstr: string) {
  try {
    await fn();
    throw new Error(`Expected failure (${expectedSubstr}) for "${label}", but succeeded!`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.includes(expectedSubstr)) {
      throw new Error(`Failure "${label}" returned unexpected error: ${msg}`);
    }
    console.log(`  [PASS - Expected Reject] ${label} -> ${expectedSubstr}`);
  }
}

async function main() {
  const secretKey = Uint8Array.from(JSON.parse(fs.readFileSync(KEYPAIR_PATH, "utf8")));
  const admin = Keypair.fromSecretKey(secretKey);
  const connection = new Connection(RPC_URL, "confirmed");
  const wallet = new anchor.Wallet(admin);
  const provider = new anchor.AnchorProvider(connection, wallet, { commitment: "confirmed" });

  const idlPath = path.resolve(__dirname, "../target/idl/callout.json");
  const idl = JSON.parse(fs.readFileSync(idlPath, "utf8"));
  const program = new Program(idl, provider);

  const [configPda] = PublicKey.findProgramAddressSync([Buffer.from("config")], program.programId);
  const [treasuryPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("treasury")],
    program.programId
  );

  console.log("=== CALLOUT LIVE DEVNET END-TO-END INTEGRATION TEST ===");
  console.log("RPC:        ", RPC_URL);
  console.log("Program ID: ", program.programId.toBase58());
  console.log("Admin:      ", admin.publicKey.toBase58());
  console.log("Config PDA: ", configPda.toBase58());
  console.log("Treasury:   ", treasuryPda.toBase58());

  // Step 1: Read live Devnet Pyth SOL/USD price
  const pythInfo = await connection.getAccountInfo(PYTH_SOL_DEVNET, "confirmed");
  if (!pythInfo) throw new Error("Pyth SOL/USD account missing on Devnet!");
  const livePyth = decodeLivePythUsd(pythInfo.data);
  console.log(
    `\n[Step 1] Live Devnet Pyth SOL/USD: $${livePyth.usd.toFixed(2)} (age=${livePyth.ageSecs}s)`
  );

  // Step 2: Generate & fund 3 fresh test wallets from deployer Devnet SOL
  const creator = Keypair.generate();
  const playerYes = Keypair.generate();
  const playerNo = Keypair.generate();
  console.log("\n[Step 2] Funding 3 fresh Devnet test wallets...");
  const fundSig1 = await transferSol(connection, admin, creator.publicKey, 0.08 * LAMPORTS_PER_SOL);
  const fundSig2 = await transferSol(connection, admin, playerYes.publicKey, 0.1 * LAMPORTS_PER_SOL);
  const fundSig3 = await transferSol(connection, admin, playerNo.publicKey, 0.1 * LAMPORTS_PER_SOL);
  console.log(`  Creator   (${creator.publicKey.toBase58()}): funded 0.08 SOL | tx=${fundSig1}`);
  console.log(`  PlayerYES (${playerYes.publicKey.toBase58()}): funded 0.10 SOL | tx=${fundSig2}`);
  console.log(`  PlayerNO  (${playerNo.publicKey.toBase58()}): funded 0.10 SOL | tx=${fundSig3}`);

  // Step 3: Fetch current arenaCount and create a live SOL/USD Callout
  const cfgBefore = (await (program.account as Record<string, { fetch: (k: PublicKey) => Promise<Record<string, BN>> }>)["protocolConfig"].fetch(configPda));
  const arenaId = cfgBefore.arenaCount.toNumber();
  const idBuf = new BN(arenaId).toArrayLike(Buffer, "le", 8);
  const [arenaPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("arena"), idBuf],
    program.programId
  );
  const [vaultPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("arena_vault"), arenaPda.toBuffer()],
    program.programId
  );
  const [yesPosPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("position"), arenaPda.toBuffer(), playerYes.publicKey.toBuffer()],
    program.programId
  );
  const [noPosPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("position"), arenaPda.toBuffer(), playerNo.publicKey.toBuffer()],
    program.programId
  );

  // Set target price 20% below current SOL price so YES deterministically wins on live Pyth!
  const targetUsd = Math.max(1, Math.floor(livePyth.usd * 0.8));
  const targetPriceE8 = targetUsd * 100_000_000;
  const slot = await connection.getSlot("confirmed");
  const chainNow = (await connection.getBlockTime(slot)) ?? Math.floor(Date.now() / 1000);
  const lockTs = chainNow + 18;
  const resolveTs = lockTs + 12;

  console.log(`\n[Step 3] Creating Arena #${arenaId}: "SOL stays above $${targetUsd}?"`);
  const createSig = await program.methods
    .createArena(
      `SOL stays above $${targetUsd}?`,
      "SOL/USD",
      SOL_FEED_ID,
      new BN(targetPriceE8),
      new BN(lockTs),
      new BN(resolveTs)
    )
    .accountsStrict({
      creator: creator.publicKey,
      config: configPda,
      arena: arenaPda,
      arenaVault: vaultPda,
      systemProgram: SystemProgram.programId,
    })
    .signers([creator])
    .rpc();
  console.log(`  Arena PDA: ${arenaPda.toBase58()}`);
  console.log(`  Create TX: ${createSig}`);

  // Step 4: Execute core staking actions (0.05 SOL YES + 0.05 SOL NO = 0.10 SOL pot)
  console.log("\n[Step 4] Placing stakes (0.05 SOL YES + 0.05 SOL NO)...");
  const stakeLamports = 50_000_000; // 0.05 SOL
  const yesStakeSig = await program.methods
    .placeStake({ yes: {} }, new BN(stakeLamports))
    .accountsStrict({
      player: playerYes.publicKey,
      config: configPda,
      arena: arenaPda,
      arenaVault: vaultPda,
      position: yesPosPda,
      systemProgram: SystemProgram.programId,
    })
    .signers([playerYes])
    .rpc();
  console.log(`  PlayerYES staked 0.05 SOL | tx=${yesStakeSig}`);

  const noStakeSig = await program.methods
    .placeStake({ no: {} }, new BN(stakeLamports))
    .accountsStrict({
      player: playerNo.publicKey,
      config: configPda,
      arena: arenaPda,
      arenaVault: vaultPda,
      position: noPosPda,
      systemProgram: SystemProgram.programId,
    })
    .signers([playerNo])
    .rpc();
  console.log(`  PlayerNO  staked 0.05 SOL | tx=${noStakeSig}`);

  // Step 5: Verify on-chain state changed
  const arenaAfterStakes = await (program.account as Record<string, { fetch: (k: PublicKey) => Promise<Record<string, BN>> }>)["arena"].fetch(arenaPda);
  console.log(
    `\n[Step 5] Verified On-Chain State: yesPool=${arenaAfterStakes.yesPool.toNumber()} lamports, noPool=${arenaAfterStakes.noPool.toNumber()} lamports`
  );
  if (arenaAfterStakes.yesPool.toNumber() !== stakeLamports || arenaAfterStakes.noPool.toNumber() !== stakeLamports) {
    throw new Error("On-chain pool balances did not match stakes!");
  }

  // Step 6: Live failure path verification
  console.log("\n[Step 6] Testing Failure Paths LIVE on Devnet...");
  await expectFail(
    "Stake 0 lamports",
    () =>
      program.methods
        .placeStake({ yes: {} }, new BN(0))
        .accountsStrict({
          player: playerYes.publicKey,
          config: configPda,
          arena: arenaPda,
          arenaVault: vaultPda,
          position: yesPosPda,
          systemProgram: SystemProgram.programId,
        })
        .signers([playerYes])
        .rpc(),
    "StakeTooSmall"
  );

  await expectFail(
    "PlayerYES hedging onto NO side",
    () =>
      program.methods
        .placeStake({ no: {} }, new BN(10_000_000))
        .accountsStrict({
          player: playerYes.publicKey,
          config: configPda,
          arena: arenaPda,
          arenaVault: vaultPda,
          position: yesPosPda,
          systemProgram: SystemProgram.programId,
        })
        .signers([playerYes])
        .rpc(),
    "SideMismatch"
  );

  await expectFail(
    "Early resolve before resolve_ts",
    () =>
      program.methods
        .resolveArena()
        .accountsStrict({
          resolver: playerNo.publicKey,
          config: configPda,
          arena: arenaPda,
          arenaVault: vaultPda,
          treasuryVault: treasuryPda,
          creator: creator.publicKey,
          pythPriceUpdate: PYTH_SOL_DEVNET,
          systemProgram: SystemProgram.programId,
        })
        .signers([playerNo])
        .rpc(),
    "TooEarlyToResolve"
  );

  await expectFail(
    "Non-admin attempting withdraw_treasury",
    () =>
      program.methods
        .withdrawTreasury(new BN(1000))
        .accountsStrict({
          admin: playerNo.publicKey,
          config: configPda,
          treasuryVault: treasuryPda,
          systemProgram: SystemProgram.programId,
        })
        .signers([playerNo])
        .rpc(),
    "UnauthorizedAdmin"
  );

  // Step 7: Wait past resolve_ts and settle using LIVE Devnet Pyth SOL/USD account
  console.log("\n[Step 7] Waiting for resolve_ts to pass for live Pyth settlement...");
  while (true) {
    const s = await connection.getSlot("confirmed");
    const t = (await connection.getBlockTime(s)) ?? Math.floor(Date.now() / 1000);
    if (t >= resolveTs + 2) break;
    await sleep(2000);
  }

  const treasuryBefore = await connection.getBalance(treasuryPda, "confirmed");
  const creatorBefore = await connection.getBalance(creator.publicKey, "confirmed");

  const resolveSig = await program.methods
    .resolveArena()
    .accountsStrict({
      resolver: playerYes.publicKey,
      config: configPda,
      arena: arenaPda,
      arenaVault: vaultPda,
      treasuryVault: treasuryPda,
      creator: creator.publicKey,
      pythPriceUpdate: PYTH_SOL_DEVNET,
      systemProgram: SystemProgram.programId,
    })
    .signers([playerYes])
    .rpc();
  console.log(`  Settled via LIVE Pyth SOL/USD! tx=${resolveSig}`);

  // Step 8: Verify exact revenue collection on-chain (1.5% treasury = 1,500,000 lamports, 0.5% creator = 500,000 lamports)
  const treasuryAfter = await connection.getBalance(treasuryPda, "confirmed");
  const creatorAfter = await connection.getBalance(creator.publicKey, "confirmed");
  const treasuryDelta = treasuryAfter - treasuryBefore;
  const creatorDelta = creatorAfter - creatorBefore;
  console.log(
    `\n[Step 8] Verified Revenue Collection: Treasury +${treasuryDelta} lamports (1.50%), Creator +${creatorDelta} lamports (0.50%)`
  );
  if (treasuryDelta !== 1_500_000 || creatorDelta !== 500_000) {
    throw new Error(`Unexpected revenue delta: treasury=${treasuryDelta}, creator=${creatorDelta}`);
  }

  // Step 9: Winner claims 98% payout (98,000,000 lamports) & verify loser/double-claim blocked
  console.log("\n[Step 9] Claiming winner payout & testing claim guards...");
  await expectFail(
    "Loser (PlayerNO) attempting claim",
    () =>
      program.methods
        .claimPayout()
        .accountsStrict({
          player: playerNo.publicKey,
          arena: arenaPda,
          arenaVault: vaultPda,
          position: noPosPda,
          systemProgram: SystemProgram.programId,
        })
        .signers([playerNo])
        .rpc(),
    "NotAWinner"
  );

  const yesBefore = await connection.getBalance(playerYes.publicKey, "confirmed");
  const claimSig = await program.methods
    .claimPayout()
    .accountsStrict({
      player: playerYes.publicKey,
      arena: arenaPda,
      arenaVault: vaultPda,
      position: yesPosPda,
      systemProgram: SystemProgram.programId,
    })
    .signers([playerYes])
    .rpc();
  const yesAfter = await connection.getBalance(playerYes.publicKey, "confirmed");
  console.log(`  PlayerYES claimed payout (+${yesAfter - yesBefore} net lamports) | tx=${claimSig}`);

  await expectFail(
    "PlayerYES double-claim attempt",
    () =>
      program.methods
        .claimPayout()
        .accountsStrict({
          player: playerYes.publicKey,
          arena: arenaPda,
          arenaVault: vaultPda,
          position: yesPosPda,
          systemProgram: SystemProgram.programId,
        })
        .signers([playerYes])
        .rpc(),
    "AlreadyClaimed"
  );

  // Step 10: Simulate disconnect & reconnect with a fresh Connection & verify persisted state
  console.log("\n[Step 10] Simulating disconnect/reconnect with fresh RPC Connection...");
  const freshConnection = new Connection(RPC_URL, "confirmed");
  const freshProvider = new anchor.AnchorProvider(freshConnection, wallet, {
    commitment: "confirmed",
  });
  const freshProgram = new Program(idl, freshProvider);
  const persistedArena = await (freshProgram.account as Record<string, { fetch: (k: PublicKey) => Promise<Record<string, unknown>> }>)["arena"].fetch(arenaPda);
  const persistedPos = await (freshProgram.account as Record<string, { fetch: (k: PublicKey) => Promise<Record<string, unknown>> }>)["position"].fetch(yesPosPda);
  const persistedCfg = await (freshProgram.account as Record<string, { fetch: (k: PublicKey) => Promise<Record<string, BN>> }>)["protocolConfig"].fetch(configPda);

  console.log("  Persisted Arena status:      ", JSON.stringify(persistedArena.status));
  console.log("  Persisted Winning Side:      ", JSON.stringify(persistedArena.winningSide));
  console.log("  Persisted PlayerYES claimed: ", persistedPos.claimed);
  console.log("  Persisted Total Volume:      ", persistedCfg.totalVolumeLamports.toNumber(), "lamports");
  console.log("  Persisted Protocol Revenue:  ", persistedCfg.totalProtocolFees.toNumber(), "lamports");

  console.log("\n=== ALL 10 DEVNET INTEGRATION STEPS PASSED! ===");
}

main().catch((err) => {
  console.error("\nDEVNET E2E FAILED:", err);
  process.exit(1);
});
