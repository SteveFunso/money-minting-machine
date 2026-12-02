import type { LivePythPrice } from "../types/callout";

/** Anchor 8-byte discriminator for Pyth PriceUpdateV2 accounts */
export const PRICE_UPDATE_V2_DISC = new Uint8Array([34, 241, 35, 99, 157, 126, 244, 205]);

/**
 * Decodes an on-chain Pyth `PriceUpdateV2` account byte buffer directly in the browser.
 * Eliminates any need for paid price APIs or Hermes API keys.
 */
export function decodePythPriceUpdateV2(
  data: Uint8Array,
  symbol: string,
  nowSecs: number = Math.floor(Date.now() / 1000)
): LivePythPrice | null {
  if (data.length < 101) return null;

  for (let i = 0; i < 8; i += 1) {
    if (data[i] !== PRICE_UPDATE_V2_DISC[i]) return null;
  }

  const verificationTag = data[40];
  // 0 = Partial (2 bytes), 1 = Full (1 byte)
  const msgOffset = verificationTag === 0 ? 42 : verificationTag === 1 ? 41 : -1;
  if (msgOffset < 0 || data.length < msgOffset + 60) return null;

  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const rawPrice = Number(view.getBigInt64(msgOffset + 32, true));
  const rawConf = Number(view.getBigUint64(msgOffset + 40, true));
  const exponent = view.getInt32(msgOffset + 48, true);
  const publishTime = Number(view.getBigInt64(msgOffset + 52, true));

  if (!Number.isFinite(rawPrice) || rawPrice <= 0) return null;

  const scale = Math.pow(10, exponent);
  const priceUsd = rawPrice * scale;
  const confidenceUsd = rawConf * scale;
  const priceE8 = Math.round(priceUsd * 1e8);
  const ageSecs = Math.max(0, nowSecs - publishTime);

  return {
    symbol,
    priceUsd,
    priceE8,
    confidenceUsd,
    publishTime,
    ageSecs,
  };
}

export function hexToBytes32(hex: string): number[] {
  const clean = hex.toLowerCase().replace(/^0x/, "");
  if (clean.length !== 64) {
    throw new Error("Feed ID hex string must be exactly 64 hex characters (32 bytes).");
  }
  const out: number[] = [];
  for (let i = 0; i < 64; i += 2) {
    out.push(parseInt(clean.slice(i, i + 2), 16));
  }
  return out;
}

export function bytesToHex(bytes: ReadonlyArray<number> | Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
