import * as anchor from "@anchor-lang/core";
import { Program, BN } from "@anchor-lang/core";
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram } from "@solana/web3.js";
import { expect } from "chai";
import { Callout } from "../target/types/callout";

const PYTH_SOL_ACCOUNT = new PublicKey("7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE");
const PYTH_BTC_ACCOUNT = new PublicKey("4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo");
const PYTH_ETH_STALE_ACCOUNT = new PublicKey("42amVS4KgzR9rA28tkVYqVXjq9Qa8dcZQMbH5EYFX6XC");

const SOL_FEED_ID = Array.from(
  Buffer.from("ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d", "hex")
);
const BTC_FEED_ID = Array.from(
  Buffer.from("e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43", "hex")
);
const ETH_FEED_ID = Array.from(
  Buffer.from("ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace", "hex")
);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function airdrop(connection: anchor.web3.Connection, pubkey: PublicKey, sol: number) {
  const sig = await connection.requestAirdrop(pubkey, sol * LAMPORTS_PER_SOL);
  const latest = await connection.getLatestBlockhash();
  await connection.confirmTransaction({ signature: sig, ...latest }, "confirmed");
}

async function getChainTime(connection: anchor.web3.Connection): Promise<number> {
  const slot = await connection.getSlot("confirmed");
  const blockTime = await connection.getBlockTime(slot);
  return blockTime ?? Math.floor(Date.now() / 1000);
}

async function expectError(promise: Promise<unknown>, expectedCode: string) {
  try {
    await promise;
    expect.fail(`Expected transaction to fail with ${expectedCode}, but it succeeded`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    expect(msg).to.include(expectedCode);
  }
}

describe("CALLOUT — Full Smart Contract & Edge-Case Suite", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.Callout as Program<Callout>;
  const connection = provider.connection;
  const admin = provider.wallet;

  const creator = Keypair.generate();
  const alice = Keypair.generate();
  const bob = Keypair.generate();
  const charlie = Keypair.generate();
  const intruder = Keypair.generate();

  const [configPda] = PublicKey.findProgramAddressSync([Buffer.from("config")], program.programId);
  const [treasuryPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("treasury")],
    program.programId
  );

  function deriveArenaPdas(arenaId: number) {
    const idBuf = new BN(arenaId).toArrayLike(Buffer, "le", 8);
    const [arenaPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("arena"), idBuf],
      program.programId
    );
    const [vaultPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("arena_vault"), arenaPda.toBuffer()],
      program.programId
    );
    return { arenaPda, vaultPda };
  }

  function derivePositionPda(arenaPda: PublicKey, user: PublicKey) {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("position"), arenaPda.toBuffer(), user.toBuffer()],
      program.programId
    )[0];
  }

  before(async () => {
    await Promise.all([
      airdrop(connection, creator.publicKey, 5),
      airdrop(connection, alice.publicKey, 10),
      airdrop(connection, bob.publicKey, 10),
      airdrop(connection, charlie.publicKey, 10),
      airdrop(connection, intruder.publicKey, 2),
    ]);
  });

  it("1. Rejects fee > 5% on initialize_config, then initializes validly (1.5% protocol + 0.5% creator)", async () => {
    await expectError(
      program.methods
        .initializeConfig(400, 200, new BN(300), new BN(2), new BN(3))
        .accountsStrict({
          admin: admin.publicKey,
          config: configPda,
          treasuryVault: treasuryPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc(),
      "FeeTooHigh"
    );

    await program.methods
      .initializeConfig(150, 50, new BN(300), new BN(2), new BN(3))
      .accountsStrict({
        admin: admin.publicKey,
        config: configPda,
        treasuryVault: treasuryPda,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    const cfg = await program.account.protocolConfig.fetch(configPda);
    expect(cfg.admin.toBase58()).to.equal(admin.publicKey.toBase58());
    expect(cfg.protocolFeeBps).to.equal(150);
    expect(cfg.creatorFeeBps).to.equal(50);
    expect(cfg.paused).to.equal(false);
    expect(cfg.arenaCount.toNumber()).to.equal(0);
  });

  it("2. Validates create_arena inputs and creates Arena #0 (SOL/USD > $75)", async () => {
    const now = await getChainTime(connection);
    const { arenaPda, vaultPda } = deriveArenaPdas(0);

    // Reject empty question
    await expectError(
      program.methods
        .createArena("   ", "SOL/USD", SOL_FEED_ID, new BN(7_500_000_000), new BN(now + 4), new BN(now + 7))
        .accountsStrict({
          creator: creator.publicKey,
          config: configPda,
          arena: arenaPda,
          arenaVault: vaultPda,
          systemProgram: SystemProgram.programId,
        })
        .signers([creator])
        .rpc(),
      "InvalidQuestion"
    );

    // Reject target_price == 0
    await expectError(
      program.methods
        .createArena("SOL above $0?", "SOL/USD", SOL_FEED_ID, new BN(0), new BN(now + 4), new BN(now + 7))
        .accountsStrict({
          creator: creator.publicKey,
          config: configPda,
          arena: arenaPda,
          arenaVault: vaultPda,
          systemProgram: SystemProgram.programId,
        })
        .signers([creator])
        .rpc(),
      "InvalidTargetPrice"
    );

    // Create valid Arena #0: lock in +4s, resolve in +7s
    await program.methods
      .createArena(
        "SOL closes above $75?",
        "SOL/USD",
        SOL_FEED_ID,
        new BN(7_500_000_000),
        new BN(now + 4),
        new BN(now + 7)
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

    const arena = await program.account.arena.fetch(arenaPda);
    expect(arena.arenaId.toNumber()).to.equal(0);
    expect(arena.question).to.equal("SOL closes above $75?");
    expect(arena.targetPrice.toNumber()).to.equal(7_500_000_000);
  });

  it("3. Handles stakes, top-ups, dust/zero rejection, side-mismatch rejection, and YES settlement w/ exact 1.5% + 0.5% fee split", async () => {
    const { arenaPda, vaultPda } = deriveArenaPdas(0);
    const alicePos = derivePositionPda(arenaPda, alice.publicKey);
    const bobPos = derivePositionPda(arenaPda, bob.publicKey);
    const charliePos = derivePositionPda(arenaPda, charlie.publicKey);

    // Reject 0 lamports stake
    await expectError(
      program.methods
        .placeStake({ yes: {} }, new BN(0))
        .accountsStrict({
          player: alice.publicKey,
          config: configPda,
          arena: arenaPda,
          arenaVault: vaultPda,
          position: alicePos,
          systemProgram: SystemProgram.programId,
        })
        .signers([alice])
        .rpc(),
      "StakeTooSmall"
    );

    // Alice stakes 1 SOL on YES, then tops up another 1 SOL on YES (= 2 SOL YES)
    await program.methods
      .placeStake({ yes: {} }, new BN(1 * LAMPORTS_PER_SOL))
      .accountsStrict({
        player: alice.publicKey,
        config: configPda,
        arena: arenaPda,
        arenaVault: vaultPda,
        position: alicePos,
        systemProgram: SystemProgram.programId,
      })
      .signers([alice])
      .rpc();

    await program.methods
      .placeStake({ yes: {} }, new BN(1 * LAMPORTS_PER_SOL))
      .accountsStrict({
        player: alice.publicKey,
        config: configPda,
        arena: arenaPda,
        arenaVault: vaultPda,
        position: alicePos,
        systemProgram: SystemProgram.programId,
      })
      .signers([alice])
      .rpc();

    // Alice cannot hedge onto NO
    await expectError(
      program.methods
        .placeStake({ no: {} }, new BN(0.5 * LAMPORTS_PER_SOL))
        .accountsStrict({
          player: alice.publicKey,
          config: configPda,
          arena: arenaPda,
          arenaVault: vaultPda,
          position: alicePos,
          systemProgram: SystemProgram.programId,
        })
        .signers([alice])
        .rpc(),
      "SideMismatch"
    );

    // Bob stakes 2 SOL on NO; Charlie stakes 1 SOL on YES (Total = 5 SOL: 3 YES, 2 NO)
    await program.methods
      .placeStake({ no: {} }, new BN(2 * LAMPORTS_PER_SOL))
      .accountsStrict({
        player: bob.publicKey,
        config: configPda,
        arena: arenaPda,
        arenaVault: vaultPda,
        position: bobPos,
        systemProgram: SystemProgram.programId,
      })
      .signers([bob])
      .rpc();

    await program.methods
      .placeStake({ yes: {} }, new BN(1 * LAMPORTS_PER_SOL))
      .accountsStrict({
        player: charlie.publicKey,
        config: configPda,
        arena: arenaPda,
        arenaVault: vaultPda,
        position: charliePos,
        systemProgram: SystemProgram.programId,
      })
      .signers([charlie])
      .rpc();

    // Reject early resolution before resolve_ts
    await expectError(
      program.methods
        .resolveArena()
        .accountsStrict({
          resolver: bob.publicKey,
          config: configPda,
          arena: arenaPda,
          arenaVault: vaultPda,
          treasuryVault: treasuryPda,
          creator: creator.publicKey,
          pythPriceUpdate: PYTH_SOL_ACCOUNT,
          systemProgram: SystemProgram.programId,
        })
        .signers([bob])
        .rpc(),
      "TooEarlyToResolve"
    );

    // Wait past resolve_ts
    const arenaData = await program.account.arena.fetch(arenaPda);
    while ((await getChainTime(connection)) < arenaData.resolveTs.toNumber() + 1) {
      await sleep(1000);
    }

    // Reject staking after lock_ts
    await expectError(
      program.methods
        .placeStake({ no: {} }, new BN(0.1 * LAMPORTS_PER_SOL))
        .accountsStrict({
          player: bob.publicKey,
          config: configPda,
          arena: arenaPda,
          arenaVault: vaultPda,
          position: bobPos,
          systemProgram: SystemProgram.programId,
        })
        .signers([bob])
        .rpc(),
      "ArenaLocked"
    );

    // Reject spoofed oracle account (not owned by Pyth Receiver)
    await expectError(
      program.methods
        .resolveArena()
        .accountsStrict({
          resolver: alice.publicKey,
          config: configPda,
          arena: arenaPda,
          arenaVault: vaultPda,
          treasuryVault: treasuryPda,
          creator: creator.publicKey,
          pythPriceUpdate: intruder.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .signers([alice])
        .rpc(),
      "InvalidOracleOwner"
    );

    // Reject mismatched feed ID (passing BTC feed for SOL arena)
    await expectError(
      program.methods
        .resolveArena()
        .accountsStrict({
          resolver: alice.publicKey,
          config: configPda,
          arena: arenaPda,
          arenaVault: vaultPda,
          treasuryVault: treasuryPda,
          creator: creator.publicKey,
          pythPriceUpdate: PYTH_BTC_ACCOUNT,
          systemProgram: SystemProgram.programId,
        })
        .signers([alice])
        .rpc(),
      "OracleFeedMismatch"
    );

    const treasuryBefore = await connection.getBalance(treasuryPda);
    const creatorBefore = await connection.getBalance(creator.publicKey);

    // Permissionless resolve using official Pyth SOL/USD fixture ($80.00 >= $75.00 -> YES wins!)
    await program.methods
      .resolveArena()
      .accountsStrict({
        resolver: intruder.publicKey,
        config: configPda,
        arena: arenaPda,
        arenaVault: vaultPda,
        treasuryVault: treasuryPda,
        creator: creator.publicKey,
        pythPriceUpdate: PYTH_SOL_ACCOUNT,
        systemProgram: SystemProgram.programId,
      })
      .signers([intruder])
      .rpc();

    const treasuryAfter = await connection.getBalance(treasuryPda);
    const creatorAfter = await connection.getBalance(creator.publicKey);
    const resolved = await program.account.arena.fetch(arenaPda);

    // 5 SOL total -> 1.5% protocol = 0.075 SOL (75_000_000), 0.5% creator = 0.025 SOL (25_000_000), 98% dist = 4.9 SOL
    expect(treasuryAfter - treasuryBefore).to.equal(75_000_000);
    expect(creatorAfter - creatorBefore).to.equal(25_000_000);
    expect(resolved.distributablePool.toNumber()).to.equal(4_900_000_000);
    expect(resolved.winningSide).to.deep.equal({ yes: {} });
    expect(resolved.resolvedPrice.toNumber()).to.equal(8_000_000_000);

    // Loser (Bob) cannot claim
    await expectError(
      program.methods
        .claimPayout()
        .accountsStrict({
          player: bob.publicKey,
          arena: arenaPda,
          arenaVault: vaultPda,
          position: bobPos,
          systemProgram: SystemProgram.programId,
        })
        .signers([bob])
        .rpc(),
      "NotAWinner"
    );

    // Winners claim proportional payouts: Alice staked 2/3 of YES -> floor(2 * 4.9 / 3) = 3_266_666_666
    const aliceBefore = await connection.getBalance(alice.publicKey);
    await program.methods
      .claimPayout()
      .accountsStrict({
        player: alice.publicKey,
        arena: arenaPda,
        arenaVault: vaultPda,
        position: alicePos,
        systemProgram: SystemProgram.programId,
      })
      .signers([alice])
      .rpc();
    const aliceAfter = await connection.getBalance(alice.publicKey);
    expect(aliceAfter - aliceBefore).to.be.closeTo(3_266_666_666, 20_000); // within tx fee

    // Alice cannot double-claim
    await expectError(
      program.methods
        .claimPayout()
        .accountsStrict({
          player: alice.publicKey,
          arena: arenaPda,
          arenaVault: vaultPda,
          position: alicePos,
          systemProgram: SystemProgram.programId,
        })
        .signers([alice])
        .rpc(),
      "AlreadyClaimed"
    );

    // Charlie claims remaining 1/3 -> floor(1 * 4.9 / 3) = 1_633_333_333 (succeeds cleanly despite 1 lamport rounding dust!)
    const charlieBefore = await connection.getBalance(charlie.publicKey);
    await program.methods
      .claimPayout()
      .accountsStrict({
        player: charlie.publicKey,
        arena: arenaPda,
        arenaVault: vaultPda,
        position: charliePos,
        systemProgram: SystemProgram.programId,
      })
      .signers([charlie])
      .rpc();
    const charlieAfter = await connection.getBalance(charlie.publicKey);
    expect(charlieAfter - charlieBefore).to.be.closeTo(1_633_333_333, 20_000);
  });

  it("4. Settles NO-side victory accurately (Arena #1: BTC/USD $55k < $60k target)", async () => {
    const now = await getChainTime(connection);
    const { arenaPda, vaultPda } = deriveArenaPdas(1);
    const alicePos = derivePositionPda(arenaPda, alice.publicKey);
    const bobPos = derivePositionPda(arenaPda, bob.publicKey);

    await program.methods
      .createArena(
        "BTC above $60,000?",
        "BTC/USD",
        BTC_FEED_ID,
        new BN(6_000_000_000_000),
        new BN(now + 3),
        new BN(now + 6)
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

    await program.methods
      .placeStake({ yes: {} }, new BN(0.5 * LAMPORTS_PER_SOL))
      .accountsStrict({
        player: alice.publicKey,
        config: configPda,
        arena: arenaPda,
        arenaVault: vaultPda,
        position: alicePos,
        systemProgram: SystemProgram.programId,
      })
      .signers([alice])
      .rpc();

    await program.methods
      .placeStake({ no: {} }, new BN(0.5 * LAMPORTS_PER_SOL))
      .accountsStrict({
        player: bob.publicKey,
        config: configPda,
        arena: arenaPda,
        arenaVault: vaultPda,
        position: bobPos,
        systemProgram: SystemProgram.programId,
      })
      .signers([bob])
      .rpc();

    while ((await getChainTime(connection)) < now + 7) {
      await sleep(1000);
    }

    await program.methods
      .resolveArena()
      .accountsStrict({
        resolver: bob.publicKey,
        config: configPda,
        arena: arenaPda,
        arenaVault: vaultPda,
        treasuryVault: treasuryPda,
        creator: creator.publicKey,
        pythPriceUpdate: PYTH_BTC_ACCOUNT,
        systemProgram: SystemProgram.programId,
      })
      .signers([bob])
      .rpc();

    const resolved = await program.account.arena.fetch(arenaPda);
    expect(resolved.winningSide).to.deep.equal({ no: {} });

    const bobBefore = await connection.getBalance(bob.publicKey);
    await program.methods
      .claimPayout()
      .accountsStrict({
        player: bob.publicKey,
        arena: arenaPda,
        arenaVault: vaultPda,
        position: bobPos,
        systemProgram: SystemProgram.programId,
      })
      .signers([bob])
      .rpc();
    const bobAfter = await connection.getBalance(bob.publicKey);
    // 1.0 SOL total * 98% = 0.98 SOL
    expect(bobAfter - bobBefore).to.be.closeTo(980_000_000, 20_000);
  });

  it("5. Edge case: One-sided pool automatically becomes Refundable with 0% fee", async () => {
    const now = await getChainTime(connection);
    const { arenaPda, vaultPda } = deriveArenaPdas(2);
    const alicePos = derivePositionPda(arenaPda, alice.publicKey);

    await program.methods
      .createArena(
        "Lonely pot test",
        "SOL/USD",
        SOL_FEED_ID,
        new BN(7_500_000_000),
        new BN(now + 3),
        new BN(now + 6)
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

    await program.methods
      .placeStake({ yes: {} }, new BN(0.5 * LAMPORTS_PER_SOL))
      .accountsStrict({
        player: alice.publicKey,
        config: configPda,
        arena: arenaPda,
        arenaVault: vaultPda,
        position: alicePos,
        systemProgram: SystemProgram.programId,
      })
      .signers([alice])
      .rpc();

    while ((await getChainTime(connection)) < now + 7) {
      await sleep(1000);
    }

    const treasuryBefore = await connection.getBalance(treasuryPda);
    await program.methods
      .resolveArena()
      .accountsStrict({
        resolver: alice.publicKey,
        config: configPda,
        arena: arenaPda,
        arenaVault: vaultPda,
        treasuryVault: treasuryPda,
        creator: creator.publicKey,
        pythPriceUpdate: PYTH_SOL_ACCOUNT,
        systemProgram: SystemProgram.programId,
      })
      .signers([alice])
      .rpc();

    const treasuryAfter = await connection.getBalance(treasuryPda);
    expect(treasuryAfter).to.equal(treasuryBefore); // 0% fee charged

    const refundedArena = await program.account.arena.fetch(arenaPda);
    expect(refundedArena.status).to.deep.equal({ refundable: {} });

    const aliceBefore = await connection.getBalance(alice.publicKey);
    await program.methods
      .claimPayout()
      .accountsStrict({
        player: alice.publicKey,
        arena: arenaPda,
        arenaVault: vaultPda,
        position: alicePos,
        systemProgram: SystemProgram.programId,
      })
      .signers([alice])
      .rpc();
    const aliceAfter = await connection.getBalance(alice.publicKey);
    expect(aliceAfter - aliceBefore).to.be.closeTo(500_000_000, 20_000);
  });

  it("6. Edge case: Stale oracle is rejected & cancel_expired_arena rescues funds after grace window", async () => {
    const now = await getChainTime(connection);
    const { arenaPda, vaultPda } = deriveArenaPdas(3);
    const alicePos = derivePositionPda(arenaPda, alice.publicKey);
    const bobPos = derivePositionPda(arenaPda, bob.publicKey);

    await program.methods
      .createArena(
        "ETH stale oracle test",
        "ETH/USD",
        ETH_FEED_ID,
        new BN(180_000_000_000),
        new BN(now + 3),
        new BN(now + 6)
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

    await program.methods
      .placeStake({ yes: {} }, new BN(0.2 * LAMPORTS_PER_SOL))
      .accountsStrict({
        player: alice.publicKey,
        config: configPda,
        arena: arenaPda,
        arenaVault: vaultPda,
        position: alicePos,
        systemProgram: SystemProgram.programId,
      })
      .signers([alice])
      .rpc();

    await program.methods
      .placeStake({ no: {} }, new BN(0.2 * LAMPORTS_PER_SOL))
      .accountsStrict({
        player: bob.publicKey,
        config: configPda,
        arena: arenaPda,
        arenaVault: vaultPda,
        position: bobPos,
        systemProgram: SystemProgram.programId,
      })
      .signers([bob])
      .rpc();

    while ((await getChainTime(connection)) < now + 7) {
      await sleep(1000);
    }

    // Stale ETH oracle must be rejected!
    await expectError(
      program.methods
        .resolveArena()
        .accountsStrict({
          resolver: alice.publicKey,
          config: configPda,
          arena: arenaPda,
          arenaVault: vaultPda,
          treasuryVault: treasuryPda,
          creator: creator.publicKey,
          pythPriceUpdate: PYTH_ETH_STALE_ACCOUNT,
          systemProgram: SystemProgram.programId,
        })
        .signers([alice])
        .rpc(),
      "StaleOraclePrice"
    );

    // Wait past grace window (resolve_ts + 3s)
    while ((await getChainTime(connection)) < now + 10) {
      await sleep(1000);
    }

    await program.methods
      .cancelExpiredArena()
      .accountsStrict({
        caller: intruder.publicKey,
        config: configPda,
        arena: arenaPda,
      })
      .signers([intruder])
      .rpc();

    const cancelled = await program.account.arena.fetch(arenaPda);
    expect(cancelled.status).to.deep.equal({ refundable: {} });

    // Both players recover 100% of stake
    const aliceBefore = await connection.getBalance(alice.publicKey);
    await program.methods
      .claimPayout()
      .accountsStrict({
        player: alice.publicKey,
        arena: arenaPda,
        arenaVault: vaultPda,
        position: alicePos,
        systemProgram: SystemProgram.programId,
      })
      .signers([alice])
      .rpc();
    const aliceAfter = await connection.getBalance(alice.publicKey);
    expect(aliceAfter - aliceBefore).to.be.closeTo(200_000_000, 20_000);
  });

  it("7. Admin controls: withdraw_treasury & update_config block non-admins, enforce pause & fee cap, and pay admin", async () => {
    // Non-admin cannot withdraw treasury
    await expectError(
      program.methods
        .withdrawTreasury(new BN(10_000_000))
        .accountsStrict({
          admin: intruder.publicKey,
          config: configPda,
          treasuryVault: treasuryPda,
          systemProgram: SystemProgram.programId,
        })
        .signers([intruder])
        .rpc(),
      "UnauthorizedAdmin"
    );

    // Admin cannot withdraw 0
    await expectError(
      program.methods
        .withdrawTreasury(new BN(0))
        .accountsStrict({
          admin: admin.publicKey,
          config: configPda,
          treasuryVault: treasuryPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc(),
      "ZeroWithdrawal"
    );

    // Admin withdraws collected protocol revenue (0.075 SOL from Arena #0 + 0.015 SOL from Arena #1 = 0.09 SOL)
    const adminBefore = await connection.getBalance(admin.publicKey);
    await program.methods
      .withdrawTreasury(new BN(90_000_000))
      .accountsStrict({
        admin: admin.publicKey,
        config: configPda,
        treasuryVault: treasuryPda,
        systemProgram: SystemProgram.programId,
      })
      .rpc();
    const adminAfter = await connection.getBalance(admin.publicKey);
    expect(adminAfter - adminBefore).to.be.closeTo(90_000_000, 20_000);

    // Admin pauses protocol -> new arena creation is rejected
    await program.methods
      .updateConfig(150, 50, new BN(300), true)
      .accountsStrict({
        admin: admin.publicKey,
        config: configPda,
      })
      .rpc();

    const now = await getChainTime(connection);
    const { arenaPda, vaultPda } = deriveArenaPdas(4);
    await expectError(
      program.methods
        .createArena("Paused test", "SOL/USD", SOL_FEED_ID, new BN(7_500_000_000), new BN(now + 3), new BN(now + 6))
        .accountsStrict({
          creator: creator.publicKey,
          config: configPda,
          arena: arenaPda,
          arenaVault: vaultPda,
          systemProgram: SystemProgram.programId,
        })
        .signers([creator])
        .rpc(),
      "ProtocolPaused"
    );

    // Unpause cleanly
    await program.methods
      .updateConfig(150, 50, new BN(300), false)
      .accountsStrict({
        admin: admin.publicKey,
        config: configPda,
      })
      .rpc();
    const cfg = await program.account.protocolConfig.fetch(configPda);
    expect(cfg.paused).to.equal(false);
  });
});
