# Phase 4: Testnet Deployment & End-to-End Integration Test Report

> **Date:** December 2, 2026  
> **Network:** Solana Devnet (`https://api.devnet.solana.com`)  
> **Total Cost:** **$0.00** (Free Devnet SOL, Free Vercel Hobby Tier, Free GitHub Actions CI, Free On-Chain Pyth Price Feeds)

---

## 1. Live Deployed Endpoints & Addresses

| Component | Live Address / URL |
| :--- | :--- |
| **Live Front-End (Vercel Free Tier)** | https://callout-solana.vercel.app *(HTTP/2 200 verified)* |
| **GitHub Repository** | https://github.com/SteveFunso/money-minting-machine (`CALLOUT CI` passing) |
| **CALLOUT Program ID (Devnet)** | `64auQK2s5USoGmyJqTaxKY6LKPhR1XF3eXwC5EUwvaqE` |
| **Program Deploy TX** | `4uvMG3dN8hhFkhyMpkS2jCGGMLno19E7yNVCwF17dJxuh1RrktMzH8H6q1WmD6G19MtR2BncDMRP81jaUPx7cUJo` |
| **ProtocolConfig PDA** | `DhZ646qoHNSQ7LxAJHonVdewkjaq5kvtzVxaTHn7FKVq` |
| **Init Config TX** | `3P9YUksbyKLYpo37zFK2fQUeqrscU86ZdgxvpaoqEN6jhS84MEf5TomdorhEWwyT7qGh4aARbrvKq15powcEeHX8` |
| **TreasuryVault PDA (1.5% Fees)** | `4xvzHmszrLo35ag2n2edDCuFj7Vwdeint6GL3YuqWwA` |
| **Admin Wallet (Devnet)** | `E55bvuCVWoVrTRCedqwJS3s6HHfGovbMc5sfui3BTSR9` |
| **Live Pyth SOL/USD Feed** | `7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE` (`$72.11`, age 30s) |

---

## 2. Front-End ↔ Contract Verification

Verified directly against the live production Vercel deployment:
- `curl -sI https://callout-solana.vercel.app` $\rightarrow$ **`HTTP/2 200`**
- HTML title confirmed: `CALLOUT — Put your money where your mouth is, and take theirs.`
- Live bundle (`/assets/index-BNS_V8Y2.js`) verified to embed both `64auQK2s5USoGmyJqTaxKY6LKPhR1XF3eXwC5EUwvaqE` (Devnet Program ID) and `https://api.devnet.solana.com` (free Devnet RPC).

---

## 3. Live Devnet 10-Step End-to-End Integration Test Results

Executed via `npx ts-node scripts/devnet-e2e.ts` against real Solana Devnet with freshly generated wallets and the live Devnet Pyth `SOL/USD` account:

| Step | Action Tested | Result | Proof / Transaction Signature |
| :--- | :--- | :---: | :--- |
| 1 | Read live Pyth `SOL/USD` `PriceUpdateV2` on Devnet | **PASS** | `$72.11` (published 30s prior) |
| 2 | Generate & fund 3 fresh Devnet test wallets (`Creator`, `PlayerYES`, `PlayerNO`) | **PASS** | `EXjBV4cR...`, `3rnxhtid...`, `3ajPdBn5...` |
| 3 | Create live Callout Arena #0 (`"SOL stays above $57?"`) | **PASS** | Arena `9YHnWBojjy92ZMqRfpexSDBkT9pcA8ZJDhH6q7b1vzFL` · TX `37fe3jivA6VZFqX89uvydJCTQTso2Bs6UGaoYmV92YZy4VdbNk6R4AwTUGGBZh7HFwVeV6RrtnovCt4CZZSr5Uz6` |
| 4 | Core action: `PlayerYES` stakes 0.05 SOL & `PlayerNO` stakes 0.05 SOL | **PASS** | YES TX `27sH48NuGvmuLPvPPbk7LakmNd6y2xv6h6urQRVoMHYHN5VR4jDmmwGBAasDugXHtjx97T9qgvngK2tGfE5NdZ4m` · NO TX `n4wc7Xj9WC6G7VLHYgBp5XzCdJQ6LhgcMraf9QrR8VVDfFkHfQDVyAYfBYYyrK1EMoSXKtKhEaKibG8zPxA91pz` |
| 5 | Verify on-chain pool state changed accurately | **PASS** | `yesPool = 50,000,000` lamports, `noPool = 50,000,000` lamports |
| 6 | Live failure-path checks (0 SOL stake, side-mismatch hedge, early settle, unauthorized admin withdraw) | **PASS** | All 4 rejected on-chain: `StakeTooSmall`, `SideMismatch`, `TooEarlyToResolve`, `UnauthorizedAdmin` |
| 7 | Wait past `resolve_ts` & trigger permissionless `resolve_arena` via live Pyth `SOL/USD` | **PASS** | TX `GEoPVBYz1TxHXRw1es73JyHi2DTanTzNXLeDJ2Awz17wqZCPLtCA68b92owyZ2hMH5iQmGaRJyfKXqp44Qz5GEo` |
| 8 | Verify automatic revenue collection (`1.5%` Treasury + `0.5%` Creator) | **PASS** | `TreasuryVault` **+1,500,000 lamports (1.50%)**, `Creator` **+500,000 lamports (0.50%)** |
| 9 | Winner claims 98% payout (`0.098 SOL`); verify loser & double-claim blocked | **PASS** | Claim TX `2S7EezBcZ67PrXtKLmoHwMbaVHmP5NNvWWsj3CzYu9ZkDqCH9xp9K3BtqtxFM2u6wXs4XPkjYxSbF5yZZjsiC66r` · Rejected `NotAWinner` & `AlreadyClaimed` |
| 10 | Disconnect & reconnect with fresh RPC `Connection` and verify persisted state | **PASS** | `status=resolved`, `winningSide=yes`, `claimed=true`, `totalVolume=100,000,000`, `totalProtocolFees=1,500,000` |

### Raw Console Transcript
```text
=== CALLOUT LIVE DEVNET END-TO-END INTEGRATION TEST ===
RPC:         https://api.devnet.solana.com
Program ID:  64auQK2s5USoGmyJqTaxKY6LKPhR1XF3eXwC5EUwvaqE
Admin:       E55bvuCVWoVrTRCedqwJS3s6HHfGovbMc5sfui3BTSR9
Config PDA:  DhZ646qoHNSQ7LxAJHonVdewkjaq5kvtzVxaTHn7FKVq
Treasury:    4xvzHmszrLo35ag2n2edDCuFj7Vwdeint6GL3YuqWwA

[Step 1] Live Devnet Pyth SOL/USD: $72.11 (age=30s)

[Step 2] Funding 3 fresh Devnet test wallets...
  Creator   (9ajajeVAFVPxkBPwwZvMJr4vB3hNCtvVJdpH5eawnk65): funded 0.08 SOL | tx=EXjBV4cRJm3Jooybcn3J4BNQqmgAMWXK8RVBMHxtAsbxWFCKkzYo7e8bXXz2xdpWosdVoyzcFutExsQdPiZ8YBq
  PlayerYES (4NEGdegoXNethsmBbabGCkMmp6H6K8c4i6BipdasiU1R): funded 0.10 SOL | tx=3rnxhtid9TaMAKCb8SPBeg8jJTNDYrsuPkRcZuPnAacYbhnMJgcWxGfKVWuGKzu3GXoL9Qy8Ym5aa9t7M27h6Sw4
  PlayerNO  (EAua8rVX7Dd7W1gn7WGaphP9CK6BLWW8azwxzTokMmp): funded 0.10 SOL | tx=3ajPdBn5hAvsgt4xnd7wXegBzV4NjifHBzCw7z8uDtj9gz2igwipPYFnVvjeyTro9rgXb56tCnwRZsPj9QFtNDng

[Step 3] Creating Arena #0: "SOL stays above $57?"
  Arena PDA: 9YHnWBojjy92ZMqRfpexSDBkT9pcA8ZJDhH6q7b1vzFL
  Create TX: 37fe3jivA6VZFqX89uvydJCTQTso2Bs6UGaoYmV92YZy4VdbNk6R4AwTUGGBZh7HFwVeV6RrtnovCt4CZZSr5Uz6

[Step 4] Placing stakes (0.05 SOL YES + 0.05 SOL NO)...
  PlayerYES staked 0.05 SOL | tx=27sH48NuGvmuLPvPPbk7LakmNd6y2xv6h6urQRVoMHYHN5VR4jDmmwGBAasDugXHtjx97T9qgvngK2tGfE5NdZ4m
  PlayerNO  staked 0.05 SOL | tx=n4wc7Xj9WC6G7VLHYgBp5XzCdJQ6LhgcMraf9QrR8VVDfFkHfQDVyAYfBYYyrK1EMoSXKtKhEaKibG8zPxA91pz

[Step 5] Verified On-Chain State: yesPool=50000000 lamports, noPool=50000000 lamports

[Step 6] Testing Failure Paths LIVE on Devnet...
  [PASS - Expected Reject] Stake 0 lamports -> StakeTooSmall
  [PASS - Expected Reject] PlayerYES hedging onto NO side -> SideMismatch
  [PASS - Expected Reject] Early resolve before resolve_ts -> TooEarlyToResolve
  [PASS - Expected Reject] Non-admin attempting withdraw_treasury -> UnauthorizedAdmin

[Step 7] Waiting for resolve_ts to pass for live Pyth settlement...
  Settled via LIVE Pyth SOL/USD! tx=GEoPVBYz1TxHXRw1es73JyHi2DTanTzNXLeDJ2Awz17wqZCPLtCA68b92owyZ2hMH5iQmGaRJyfKXqp44Qz5GEo

[Step 8] Verified Revenue Collection: Treasury +1500000 lamports (1.50%), Creator +500000 lamports (0.50%)

[Step 9] Claiming winner payout & testing claim guards...
  [PASS - Expected Reject] Loser (PlayerNO) attempting claim -> NotAWinner
  PlayerYES claimed payout (+98000000 net lamports) | tx=2S7EezBcZ67PrXtKLmoHwMbaVHmP5NNvWWsj3CzYu9ZkDqCH9xp9K3BtqtxFM2u6wXs4XPkjYxSbF5yZZjsiC66r
  [PASS - Expected Reject] PlayerYES double-claim attempt -> AlreadyClaimed

[Step 10] Simulating disconnect/reconnect with fresh RPC Connection...
  Persisted Arena status:       {"resolved":{}}
  Persisted Winning Side:       {"yes":{}}
  Persisted PlayerYES claimed:  true
  Persisted Total Volume:       100000000 lamports
  Persisted Protocol Revenue:   1500000 lamports

=== ALL 10 DEVNET INTEGRATION STEPS PASSED! ===
```

---

## 4. Errors Encountered & Resolved During Phase 4

1. **Solana Devnet RPC Faucet Closed (`HTTP 410`):** Public `solana airdrop` now returns `The RPC faucet is closed on this cluster`. Resolved by funding the deployer wallet cleanly via Solana's official free web faucet (`https://faucet.solana.com`), with zero bypasses or paid services.
2. **Vercel CLI Interactive Upgrade Prompt:** After completing deployment (`✓ Ready in 1m` and aliasing `https://callout-solana.vercel.app`), the CLI paused on an interactive upgrade prompt; verified live HTTP/2 200 status directly and excluded local `.vercel/` metadata via `.gitignore`.
