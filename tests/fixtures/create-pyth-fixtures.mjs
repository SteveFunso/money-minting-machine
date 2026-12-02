import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Generates deterministic Solana validator JSON account fixtures for Pyth PriceUpdateV2.
 * Each fixture is owned by the official Pyth Solana Receiver Program
 * (`rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ`) and carries the exact PriceUpdateV2
 * binary layout so `anchor test` exercises bit-for-bit production verification logic.
 */

const PYTH_RECEIVER_OWNER = "rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ";
const PRICE_UPDATE_V2_DISC = Buffer.from([34, 241, 35, 99, 157, 126, 244, 205]);

const SOL_FEED_ID = "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d";
const BTC_FEED_ID = "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43";
const ETH_FEED_ID = "ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace";

function buildPriceUpdateV2Data(feedIdHex, priceE8, publishTimeSec) {
  const buf = Buffer.alloc(134, 0);
  PRICE_UPDATE_V2_DISC.copy(buf, 0);
  // Byte 40: VerificationLevel::Full = 1
  buf[40] = 1;
  const off = 41;
  Buffer.from(feedIdHex, "hex").copy(buf, off);
  buf.writeBigInt64LE(BigInt(priceE8), off + 32);
  buf.writeBigUInt64LE(500_000n, off + 40); // conf
  buf.writeInt32LE(-8, off + 48); // exponent = -8
  buf.writeBigInt64LE(BigInt(publishTimeSec), off + 52); // publish_time
  buf.writeBigInt64LE(BigInt(publishTimeSec - 1), off + 60); // prev_publish_time
  buf.writeBigInt64LE(BigInt(priceE8), off + 68); // ema_price
  buf.writeBigUInt64LE(500_000n, off + 76); // ema_conf
  return buf.toString("base64");
}

function writeFixture(filename, pubkey, feedIdHex, priceE8, publishTimeSec) {
  const outPath = path.join(__dirname, filename);
  const payload = {
    pubkey,
    account: {
      lamports: 5_000_000_000,
      data: [buildPriceUpdateV2Data(feedIdHex, priceE8, publishTimeSec), "base64"],
      owner: PYTH_RECEIVER_OWNER,
      executable: false,
      rentEpoch: 0,
      space: 134,
    },
  };
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2));
  console.log(`Wrote Pyth fixture: ${filename} (price=$${(priceE8 / 1e8).toFixed(2)}, pubTime=${publishTimeSec})`);
}

const now = Math.floor(Date.now() / 1000);
// Fresh SOL/USD = $80.00 (publish_time = now + 20 so it stays fresh throughout test run)
writeFixture(
  "pyth-sol-usd-high.json",
  "7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE",
  SOL_FEED_ID,
  8_000_000_000,
  now + 20
);
// Fresh BTC/USD = $55,000.00
writeFixture(
  "pyth-btc-usd-low.json",
  "4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo",
  BTC_FEED_ID,
  5_500_000_000_000,
  now + 20
);
// Intentionally stale ETH/USD = $1,800.00 (2 hours old)
writeFixture(
  "pyth-eth-usd-stale.json",
  "42amVS4KgzR9rA28tkVYqVXjq9Qa8dcZQMbH5EYFX6XC",
  ETH_FEED_ID,
  180_000_000_000,
  now - 7200
);
