import { describe, expect, it } from "vitest";
import { PRICE_UPDATE_V2_DISC, bytesToHex, decodePythPriceUpdateV2, hexToBytes32 } from "../lib/pyth";

function makePythBuffer(priceE8: number, expo: number, publishTime: number, verificationTag = 1): Uint8Array {
  const buf = new Uint8Array(134);
  buf.set(PRICE_UPDATE_V2_DISC, 0);
  buf[40] = verificationTag;
  const off = verificationTag === 0 ? 42 : 41;
  const view = new DataView(buf.buffer);
  view.setBigInt64(off + 32, BigInt(priceE8), true);
  view.setBigUint64(off + 40, BigInt(100_000), true);
  view.setInt32(off + 48, expo, true);
  view.setBigInt64(off + 52, BigInt(publishTime), true);
  return buf;
}

describe("Client-side Pyth PriceUpdateV2 decoder", () => {
  it("decodes valid Full-verified PriceUpdateV2 buffer accurately", () => {
    const now = 1_796_220_000;
    const raw = makePythBuffer(7_171_000_000, -8, now - 25, 1);
    const decoded = decodePythPriceUpdateV2(raw, "SOL/USD", now);
    expect(decoded).not.toBeNull();
    expect(decoded?.priceUsd).toBeCloseTo(71.71, 4);
    expect(decoded?.priceE8).toBe(7_171_000_000);
    expect(decoded?.ageSecs).toBe(25);
  });

  it("rejects buffers with wrong discriminator or short length", () => {
    const bad = new Uint8Array(134);
    expect(decodePythPriceUpdateV2(bad, "SOL/USD", 1_796_220_000)).toBeNull();
    expect(decodePythPriceUpdateV2(new Uint8Array(20), "SOL/USD", 1_796_220_000)).toBeNull();
  });

  it("converts 32-byte feed IDs cleanly between hex and byte arrays", () => {
    const hex = "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d";
    const bytes = hexToBytes32(hex);
    expect(bytes).toHaveLength(32);
    expect(bytesToHex(bytes)).toBe(hex);
  });
});
