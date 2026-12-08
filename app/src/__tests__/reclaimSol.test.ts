// @vitest-environment node
import { describe, expect, it } from "vitest";
import { Keypair, PublicKey } from "@solana/web3.js";
import {
  buildCloseTokenAccountInstruction,
  computeReclaimBreakdown,
  deriveAssociatedTokenAddress,
  parseRawEmptySplAccount,
} from "../lib/reclaimSol";

function makeSplTokenAccountBytes(
  mint: PublicKey,
  owner: PublicKey,
  amount: bigint,
  state: number
): Uint8Array {
  const buf = new Uint8Array(165);
  buf.set(mint.toBytes(), 0);
  buf.set(owner.toBytes(), 32);
  const view = new DataView(buf.buffer);
  view.setBigUint64(64, amount, true);
  buf[108] = state;
  return buf;
}

describe("Mainnet Reclaim Trapped SOL utilities", () => {
  it("computes 95% user / 5% protocol split cleanly for 10+ accounts from 0 SOL treasury", () => {
    const tenAccounts = Array.from({ length: 10 }, () => ({ lamports: 2_039_280 }));
    const res = computeReclaimBreakdown(tenAccounts, 0);
    expect(res.totalReclaimLamports).toBe(20_392_800);
    expect(res.serviceFeeLamports).toBe(1_019_640); // 5% > 890,880 rent min!
    expect(res.userNetLamports).toBe(19_373_160);
    expect(res.feeWaivedForRent).toBe(false);
  });

  it("waives fee on tiny 1-account reclaim if treasury has 0 SOL so tx never fails rent", () => {
    const oneAccount = [{ lamports: 2_039_280 }];
    const res = computeReclaimBreakdown(oneAccount, 0);
    expect(res.serviceFeeLamports).toBe(0);
    expect(res.userNetLamports).toBe(2_039_280);
    expect(res.feeWaivedForRent).toBe(true);

    // Once treasury has >= 0.0009 SOL, 1-account reclaim collects 5% cleanly
    const funded = computeReclaimBreakdown(oneAccount, 1_000_000);
    expect(funded.serviceFeeLamports).toBe(101_964);
    expect(funded.userNetLamports).toBe(1_937_316);
  });

  it("only marks 0-balance, initialized, owner-matched SPL accounts as safely closeable", () => {
    const owner = Keypair.generate().publicKey;
    const other = Keypair.generate().publicKey;
    const mint = Keypair.generate().publicKey;

    const empty = makeSplTokenAccountBytes(mint, owner, 0n, 1);
    expect(parseRawEmptySplAccount(empty, owner)?.isSafelyEmpty).toBe(true);

    // Non-zero balance MUST NOT be closeable
    const nonZero = makeSplTokenAccountBytes(mint, owner, 1n, 1);
    expect(parseRawEmptySplAccount(nonZero, owner)?.isSafelyEmpty).toBe(false);

    // Frozen account (state=2) MUST NOT be closeable
    const frozen = makeSplTokenAccountBytes(mint, owner, 0n, 2);
    expect(parseRawEmptySplAccount(frozen, owner)?.isSafelyEmpty).toBe(false);

    // Wrong owner MUST NOT be closeable
    expect(parseRawEmptySplAccount(empty, other)?.isSafelyEmpty).toBe(false);
  });

  it("derives valid ATA pubkeys and builds SPL Token CloseAccount opcode 9 instruction", () => {
    const owner = Keypair.generate().publicKey;
    const mint = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
    const ata = deriveAssociatedTokenAddress(owner, mint);
    const ix = buildCloseTokenAccountInstruction(ata, owner);
    expect(ix.data[0]).toBe(9);
    expect(ix.keys).toHaveLength(3);
    expect(ix.keys[2].isSigner).toBe(true);
  });
});
