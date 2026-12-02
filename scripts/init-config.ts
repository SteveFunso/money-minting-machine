import * as anchor from "@anchor-lang/core";
import { Program, BN } from "@anchor-lang/core";
import { Connection, Keypair, PublicKey, SystemProgram } from "@solana/web3.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Idempotent initialization script for CALLOUT ProtocolConfig.
 * Usage:
 *   npx ts-node scripts/init-config.ts --cluster devnet
 *   npx ts-node scripts/init-config.ts --cluster mainnet-beta
 */

const args = process.argv.slice(2);
const clusterFlagIdx = args.indexOf("--cluster");
const cluster = clusterFlagIdx >= 0 ? args[clusterFlagIdx + 1] : "devnet";

const rpcUrl =
  process.env.SOLANA_RPC_URL ||
  (cluster === "mainnet-beta"
    ? "https://api.mainnet-beta.solana.com"
    : "https://api.devnet.solana.com");

const keypairPath = (process.env.SOLANA_KEYPAIR_PATH || "~/.config/solana/id.json").replace(
  /^~/,
  os.homedir()
);

async function main() {
  const secretKey = Uint8Array.from(JSON.parse(fs.readFileSync(keypairPath, "utf8")));
  const adminKeypair = Keypair.fromSecretKey(secretKey);
  const connection = new Connection(rpcUrl, "confirmed");
  const wallet = new anchor.Wallet(adminKeypair);
  const provider = new anchor.AnchorProvider(connection, wallet, { commitment: "confirmed" });

  const idlPath = path.resolve(__dirname, "../target/idl/callout.json");
  const idl = JSON.parse(fs.readFileSync(idlPath, "utf8"));
  const program = new Program(idl, provider);

  const [configPda] = PublicKey.findProgramAddressSync([Buffer.from("config")], program.programId);
  const [treasuryPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("treasury")],
    program.programId
  );

  const existing = await connection.getAccountInfo(configPda);
  if (existing) {
    console.log(`ProtocolConfig already initialized at ${configPda.toBase58()} on ${cluster}.`);
    console.log(`TreasuryVault PDA: ${treasuryPda.toBase58()}`);
    return;
  }

  // Mainnet defaults: 1.5% protocol fee, 0.5% creator fee, 300s oracle age, 60s min duration, 24h grace
  // Devnet defaults: same fees, 10s min duration so quick end-to-end tests finish fast!
  const isMainnet = cluster === "mainnet-beta";
  const minDurationSecs = isMainnet ? 60 : 10;
  const expireGraceSecs = isMainnet ? 86_400 : 300;
  const maxOracleAgeSecs = 300;

  console.log(`Initializing CALLOUT ProtocolConfig on ${cluster}...`);
  console.log(`Program ID: ${program.programId.toBase58()}`);
  console.log(`Admin Wallet: ${adminKeypair.publicKey.toBase58()}`);

  const sig = await program.methods
    .initializeConfig(
      150, // 1.50% protocol fee
      50, // 0.50% creator fee
      new BN(maxOracleAgeSecs),
      new BN(minDurationSecs),
      new BN(expireGraceSecs)
    )
    .accounts({
      admin: adminKeypair.publicKey,
      config: configPda,
      treasuryVault: treasuryPda,
      systemProgram: SystemProgram.programId,
    })
    .rpc();

  console.log(`Initialized successfully! Signature: ${sig}`);
  console.log(`Config PDA:        ${configPda.toBase58()}`);
  console.log(`TreasuryVault PDA: ${treasuryPda.toBase58()}`);
}

main().catch((err) => {
  console.error("Failed to initialize config:", err);
  process.exit(1);
});
