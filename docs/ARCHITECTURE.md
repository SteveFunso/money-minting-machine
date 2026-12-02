# CALLOUT — System Architecture & Technical Specification

> **Product:** CALLOUT — *"Put your money where your mouth is, and take theirs."*  
> **Strategy:** Option 1 (Permissionless PvP Prediction & Conviction Duels on Solana)  
> **Version:** 1.0 (MVP — $0.00 Infrastructure Architecture)  
> **Date:** December 2, 2026

---

## 1. System Architecture Diagram

CALLOUT runs with **zero backend servers and zero paid databases**. The Solana blockchain stores 100% of financial state and escrow funds; Pyth Network's free sponsored on-chain price accounts provide trustless settlement; and a static React/Vite SPA hosted on Cloudflare Pages or Vercel free tier talks directly to Solana RPC.

```text
+-----------------------------------------------------------------------------+
|                     USER BROWSER (Desktop / Mobile)                         |
|  +-----------------------------------------------------------------------+  |
|  |       React + Vite + TypeScript + Tailwind SPA (Static Build)         |  |
|  |  Hosted on Cloudflare Pages (Free) or Vercel Hobby (Free)             |  |
|  |                                                                       |  |
|  |  +----------------+  +------------------+  +-----------------------+  |  |
|  |  | Zustand Store  |  | @solana/wallet-  |  | Anchor TS Client      |  |  |
|  |  | (Arenas, Live  |  | adapter (Phantom |  | (Auto-generated IDL   |  |  |
|  |  | Prices, Filter)|  | / Solflare)      |  | & TypeScript Types)   |  |  |
|  |  +-------+--------+  +--------+---------+  +-----------+-----------+  |  |
|  +----------|--------------------|------------------------|--------------+  |
+-------------|--------------------|------------------------|-----------------+
              | Read Accounts      | Sign Transactions      | Send Signed Txs
              v                    v                        v
+-----------------------------------------------------------------------------+
|           FREE SOLANA RPC LAYER (Helius Free Tier / Solana Devnet)          |
|         Devnet: https://api.devnet.solana.com (Free)                        |
|         Mainnet: Helius Free Tier (1M credits/mo) + Public Fallback         |
+------------------------------------+----------------------------------------+
                                     |
                                     v
+-----------------------------------------------------------------------------+
|                         SOLANA BLOCKCHAIN (On-Chain)                        |
|                                                                             |
|  +-----------------------------------------------------------------------+  |
|  |                  CALLOUT ANCHOR PROGRAM (Rust / BPF)                  |  |
|  |                                                                       |  |
|  |  [Config PDA]              [Treasury Vault PDA]                       |  |
|  |   - admin pubkey            - Holds accrued 1.5% protocol fees        |  |
|  |   - protocol_fee_bps (150)  - Withdrawable ONLY by admin wallet       |  |
|  |   - creator_fee_bps (50)                                              |  |
|  |   - paused: bool           [Arena PDA + Arena Vault PDA] (1 per duel) |  |
|  |   - arena_count: u64        - creator, question, feed_id, target_price|  |
|  |                             - lock_ts, resolve_ts, yes_pool, no_pool  |  |
|  |  [Position PDA]             - status (Open / Resolved / Refundable)   |  |
|  |   (1 per user per arena)    - Arena Vault holds 100% of staked SOL    |  |
|  |   - owner, side, amount,                                              |  |
|  |     claimed                                                           |  |
|  +-----------------------------------+-----------------------------------+  |
|                                      | Reads verified price (read-only)     |
|                                      v                                      |
|  +-----------------------------------------------------------------------+  |
|  |        PYTH NETWORK SPONSORED PRICE ACCOUNTS (Free, On-Chain)         |  |
|  |  Owner: rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ (Pyth Receiver)  |  |
|  |  - SOL/USD: 7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE             |  |
|  |  - BTC/USD: 4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo             |  |
|  |  - ETH/USD: 42amVS4KgzR9rA28tkVYqVXjq9Qa8dcZQMbH5EYFX6XC             |  |
|  +-----------------------------------------------------------------------+  |
+-----------------------------------------------------------------------------+
```

---

## 2. Smart Contract Specification (`callout` Anchor Program)

We ship **one single, lean, auditable Anchor program** (`programs/callout/src/lib.rs`). Simplicity minimizes attack surface, deployment rent cost, and maintenance overhead.

### 2.1 On-Chain Accounts & PDA Layout

| Account | PDA Seeds | Owner | Purpose & Key Fields | Approx. Size |
| :--- | :--- | :--- | :--- | :--- |
| **`ProtocolConfig`** | `["config"]` | `callout` | Singleton global state: `admin: Pubkey`, `protocol_fee_bps: u16` (150 = 1.5%), `creator_fee_bps: u16` (50 = 0.5%), `max_oracle_age_secs: u64` (default 300s), `arena_count: u64`, `total_volume_lamports: u64`, `total_fees_collected: u64`, `paused: bool`, `bump: u8`, `treasury_bump: u8`. | ~96 bytes |
| **`TreasuryVault`** | `["treasury"]` | System Program (PDA-signed by `callout`) | Dedicated SOL escrow holding accumulated 1.5% protocol fees. Never commingled with user stakes. | 0 bytes (native SOL PDA) |
| **`Arena`** | `["arena", arena_id.to_le_bytes()]` | `callout` | Metadata & accounting for one PvP duel: `arena_id: u64`, `creator: Pubkey`, `asset_symbol: [u8; 8]` (e.g., `"SOL/USD"`), `feed_id: [u8; 32]`, `question: String` (max 120 chars), `target_price: i64` (scaled $10^{-8}$), `lock_ts: i64`, `resolve_ts: i64`, `yes_pool: u64`, `no_pool: u64`, `distributable_pool: u64`, `resolved_price: i64`, `status: ArenaStatus`, `winning_side: u8`, `creator_fee_pending: u64`, `bump: u8`, `vault_bump: u8`. | ~290 bytes |
| **`ArenaVault`** | `["arena_vault", arena.key()]` | System Program (PDA-signed by `callout`) | Isolated SOL escrow holding 100% of user stakes for that specific Arena. Guarantees zero cross-pool insolvency. | 0 bytes (native SOL PDA) |
| **`Position`** | `["position", arena.key(), user.key()]` | `callout` | One user's stake in one Arena: `arena: Pubkey`, `owner: Pubkey`, `side: Side` (`Yes=1`, `No=2`), `amount: u64`, `claimed: bool`, `bump: u8`. Users may add more SOL to their *existing* side before `lock_ts`. | ~90 bytes |

### 2.2 Program Instructions (External Interface)

| Instruction | Caller | Plain-English Behavior |
| :--- | :--- | :--- |
| **`initialize_config(protocol_fee_bps, creator_fee_bps, max_oracle_age_secs)`** | Deployer / Admin (once) | Sets up the global `ProtocolConfig` and `TreasuryVault` PDAs. Hard-caps combined fee at `<= 500 bps` (5%). |
| **`create_arena(question, asset_symbol, feed_id, target_price, lock_ts, resolve_ts)`** | Anyone (permissionless) | Creates a new `Arena` + `ArenaVault` PDA. Validates non-empty question (≤120 chars), positive `target_price`, whitelisted/valid 32-byte `feed_id`, `lock_ts >= now + 60s`, `resolve_ts >= lock_ts + 60s`, and `resolve_ts <= now + 7 days`. Increments `config.arena_count`. |
| **`place_stake(side, amount_lamports)`** | Anyone (while Open & before `lock_ts`) | Transfers SOL from user's wallet into `ArenaVault` via System Program CPI. Enforces `amount >= 0.01 SOL` (`10_000_000` lamports), protocol not paused, `now < lock_ts`, and single-side commitment per wallet per arena (users can top up their chosen side). Updates `yes_pool` or `no_pool` using checked math. |
| **`resolve_arena()`** | Anyone (permissionless, when `now >= resolve_ts`) | **Case 1 (One-sided / Empty):** If `yes_pool == 0` or `no_pool == 0`, marks `status = Refundable` with **0% fee**. **Case 2 (Two-sided):** Reads & validates the passed Pyth `PriceUpdateV2` account (`owner == rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ`, valid 8-byte Anchor discriminator, `VerificationLevel::Full`, matching `feed_id`, fresh within `max_oracle_age_secs`, `price > 0`). Normalizes price to $10^{-8}$ scale: if `actual_price >= target_price` $\rightarrow$ `Yes` wins, else `No` wins. Deducts `protocol_fee` (1.5%) $\rightarrow$ `TreasuryVault` and `creator_fee` (0.5%) $\rightarrow$ `creator` wallet (if creator wallet cannot accept dust below rent-min, holds safely in `creator_fee_pending` for `claim_creator_fee`). Marks `status = Resolved`. |
| **`cancel_expired_arena()`** | Anyone (permissionless, when `now >= resolve_ts + 86_400`) | **Anti-stuck-funds safety valve:** If an arena remains unresolved 24 hours past `resolve_ts` (e.g., an oracle feed stops publishing), anyone can flip `status = Refundable` so all participants recover 100% of their SOL with 0% fee. |
| **`claim_payout()`** | Position owner (`status == Resolved` or `Refundable`) | Marks `position.claimed = true` and transfers payout from `ArenaVault` $\rightarrow$ user wallet via `invoke_signed`. If `Refundable`, returns 100% of `position.amount`. If `Resolved`, verifies `position.side == arena.winning_side` and pays `floor(position.amount * distributable_pool / winning_pool)` using `u128` overflow-safe math. |
| **`claim_creator_fee()`** | Arena creator | Fallback instruction to sweep `arena.creator_fee_pending` into the creator's wallet if direct payout was deferred during `resolve_arena`. |
| **`withdraw_treasury(amount_lamports)`** | **ADMIN ONLY** | Transfers accrued protocol fees from `TreasuryVault` $\rightarrow$ Admin wallet. Rejects `amount == 0` or `amount > available_balance`. **Can never touch any `ArenaVault` (user stakes).** |
| **`update_config(protocol_fee_bps, creator_fee_bps, max_oracle_age_secs, paused)`** | **ADMIN ONLY** | Updates fees for *future* settlements (still hard-capped at `<= 500 bps`), oracle max age, or emergency pause switch (`paused = true` stops new arenas/stakes while leaving `resolve`, `cancel`, and `claim` 100% open so users can always exit!). |

### 2.3 Zero-Dependency On-Chain Pyth Verifier Design
During Phase 2B verification, we confirmed live that:
- Pyth's public `hermes.pyth.network` REST API now returns `HTTP 401` without an API key, **but** Pyth's sponsored on-chain `PriceUpdateV2` accounts live directly on both Solana Devnet and Mainnet for **$0** (with `SOL/USD` updated every ~15–30 seconds!).
- Rather than adding heavy external crate dependencies that risk Anchor version mismatches, `callout` validates Pyth `PriceUpdateV2` bytes directly in ~35 lines of pure audited Rust:
  1. Checks `price_update.owner == PYTH_RECEIVER_PROGRAM_ID` (`rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ`).
  2. Checks 8-byte Anchor account discriminator equals `PriceUpdateV2` (`[34, 241, 35, 99, 157, 126, 244, 205]`).
  3. Checks `verification_level == 1` (`VerificationLevel::Full`).
  4. Reads `feed_id` (32 bytes), `price` (`i64`), `conf` (`u64`), `exponent` (`i32`), and `publish_time` (`i64`).
  5. Verifies `feed_id == arena.feed_id`, `price > 0`, `publish_time <= now + 30` (clock-drift buffer), and `now - publish_time <= config.max_oracle_age_secs`.
  6. Normalizes `price` from `exponent` to canonical $10^{-8}$ precision cleanly using checked `i128` math.
- **Same binary on Localnet, Devnet, and Mainnet:** In `Anchor.toml`, `anchor test` pre-loads deterministic `PriceUpdateV2` account fixtures owned by `rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ`—so our unit tests exercise the **exact** production bytecode with zero test backdoors.

---

## 3. Front-End Architecture (`app/`)

Built with **React 19 + Vite + TypeScript (strict, no `any`) + Tailwind CSS + Zustand + `@solana/wallet-adapter`**.

### 3.1 Page & Route Structure
Single-page app with lightweight client-side navigation (zero server routes needed):
1. **Arena Feed (`/` — Home):** Live ticker bar (SOL/USD, BTC/USD, ETH/USD decoded directly from on-chain Pyth accounts via Solana RPC—zero paid price APIs!), filter pills (`All`, `Live Open`, `Locked / Ready to Settle`, `Resolved`), search bar, and responsive grid of **Arena Cards** showing YES/NO pool bars, implied payout multipliers (e.g., `YES 1.4x | NO 3.2x`), countdown timers, and quick-action buttons.
2. **Arena Detail & Stake Drawer/Modal (`/arena/:id` or modal view):** Full match details, live asset price vs. target line, YES/NO toggle, quick-stake chips (`0.05`, `0.1`, `0.5`, `1 SOL` + custom input), real-time estimated payout preview (after 2% fee), 1-click **"Share Callout to X"** button (pre-filled tweet with direct match URL), and permissionless **"Settle Now"** / **"Claim Winnings"** buttons when eligible.
3. **Create Callout Modal (`+ New Callout`):** 3-step dead-simple form: pick Asset (`SOL/USD` featured, `BTC/USD`, `ETH/USD`), enter Target Price & Catchy Question (with 1-click preset templates like *"SOL closes above $75 in 15 mins"*), pick Lock & Settlement duration (`15m`, `1h`, `24h`, plus `2m` quick-test mode on Devnet), and confirm in wallet. Shows explicit reminder: *"You earn 0.5% of the entire pot automatically when settled."*
4. **My Positions (`/positions`):** Displays all arenas where the connected wallet has staked or hosted, highlighting unclaimed winnings/refunds with 1-click **Claim** buttons and transaction links to Solscan.
5. **Admin Treasury (`/admin` — visible only when connected wallet == `config.admin`):** Live `TreasuryVault` balance, total protocol volume, total fees earned, 1-click **Withdraw Fees to Wallet**, fee/staleness config editor, and Emergency Pause toggle.

### 3.2 Component Tree
```text
App
├── SolanaProviders (ConnectionProvider, WalletProvider [Phantom, Solflare], WalletModalProvider)
└── Layout
    ├── Navbar (Logo, Live Pyth Ticker, Nav Tabs, Network Badge [Devnet/Mainnet], WalletMultiButton)
    ├── GeoDisclaimerBanner (Dismissible non-custodial terms notice)
    ├── MainView
    │   ├── HeroBanner (One-liner + Live Stats: Total Volume, Active Pots, Fees Shared + "+ New Callout" CTA)
    │   ├── ArenaFeed
    │   │   ├── FilterBar (Status filters + Asset filter)
    │   │   └── ArenaCard[] (Progress bar, YES/NO multipliers, Countdown, Stake / Settle / Share CTAs)
    │   ├── MyPositionsView (Active bets, Claimable Wins/Refunds, Hosted Arenas)
    │   └── AdminTreasuryView (Admin-only: Withdraw SOL, Pause/Unpause, Update Config)
    ├── StakeModal (YES/NO selector, Amount input, Payout calculator, Tx status stepper)
    ├── CreateArenaModal (Asset picker, Target price, Duration selector, Creator 0.5% badge)
    └── ToastNotifications (Tx pending / confirmed w/ Solscan link / friendly error messages)
```

### 3.3 State Management & Wallet Flow
- **Zustand Store (`src/store/useCalloutStore.ts`):** Holds `config`, `arenas[]`, `userPositions` (map by arena pubkey), `livePrices` (decoded directly from Pyth on-chain accounts), `loading`, `error`, and `lastUpdated`.
- **RPC-Minimal Polling:** One batched `getMultipleAccountsInfo` call fetches all 3 Pyth price accounts + `ProtocolConfig` + `TreasuryVault` in **a single RPC request** every 15 seconds (saving ~80% of free-tier RPC credits!). `getProgramAccounts` fetches arenas on mount and after any confirmed user transaction (plus manual Refresh button).
- **Transaction UX Flow (Every Action):**
  `Wallet Connected?` $\rightarrow$ `Client-side Input Validation` $\rightarrow$ `Build Instruction via Anchor Program` $\rightarrow$ `Wallet Approve Prompt ("Sign in Phantom...")` $\rightarrow$ `Confirming On-Chain Spinner` $\rightarrow$ `Success Toast w/ Solscan Link + Auto-Refresh On-Chain State` (or friendly plain-English error banner if user cancels / insufficient SOL / deadline passed).

---

## 4. Data & Money Flow

Every single lamport is strictly accounted for on-chain. **No money ever touches a backend server or the founder's personal wallet while a match is active.**

```text
  YES Bettors (SOL) ──┐
                      ├──► [ArenaVault PDA] (Isolated Escrow per Match)
  NO Bettors (SOL)  ──┘           │
                                  │  (At resolve_ts, permissionless resolve_arena)
                                  │
                  ┌───────────────┴───────────────────────────────┐
                  │                                               │
        [One Side == 0 SOL]                            [Both Sides > 0 SOL]
        status = Refundable                            status = Resolved
                  │                                    (Pyth determines winner)
                  ▼                                               │
        100% of SOL returned                      ┌───────────────┼───────────────┐
        to each bettor on claim                   │               │               │
        (0% fee charged)                          ▼               ▼               ▼
                                           1.5% Protocol    0.5% Creator    98.0% Distributable
                                                Fee             Fee            Winner Pool
                                                 │               │               │
                                                 ▼               ▼               ▼
                                        [TreasuryVault PDA]  [Host Wallet]  [Stays in ArenaVault]
                                                 │                          Winners call claim_payout()
                                                 ▼                          payout = stake * pool / win_pool
                                        Admin calls
                                        withdraw_treasury()
                                                 │
                                                 ▼
                                         [Founder Wallet]
```

**Revenue Collection Summary:**
- **Where does revenue collect?** On-chain, automatically, inside the `TreasuryVault` PDA (`["treasury"]`) at the exact second every two-sided match resolves.
- **How do you withdraw it?** Connect your admin Phantom wallet on `/admin`, click **Withdraw Treasury**, sign the transaction, and native SOL transfers directly into your wallet.
- **Dust / Rounding safety:** Payouts use `floor((stake * distributable_pool) / winning_pool)` in `u128`. Maximum rounding dust per arena is `< N lamports` (fractions of $0.000001), guaranteeing the vault can **never** run short for the last winner claiming.

---

## 5. Free-Tier Dependency Map

| Service / Layer | Free Tier Chosen | Exact Free-Tier Limit | What Happens When We Outgrow It (Migration Plan) |
| :--- | :--- | :--- | :--- |
| **Blockchain Testnet** | Solana Devnet (`api.devnet.solana.com`) | Unlimited testing; faucet ~2 SOL per request | Only used for staging; Mainnet runs live users. |
| **Mainnet Solana RPC** | **Helius Free Tier** (fallback: QuickNode Free / Public Solana RPC) | **1,000,000 credits/month**, 10 req/sec | At ~3,000–5,000 DAU (~$10K+/mo revenue), upgrade to Helius Developer Plan (**$49/mo**, 10M credits, 50 req/sec). |
| **Price Oracle** | **Pyth Network On-Chain Sponsored Accounts** (read directly via Solana RPC) | **$0 forever** (zero Hermes API key needed for sponsored feeds like SOL/USD) | At $1M+ ARR, optionally add a lightweight Cloudflare Worker pulling Pyth Hermes updates for 500+ long-tail memecoin feeds. |
| **Front-End Hosting** | **Cloudflare Pages Free Tier** (alternative: Vercel Hobby Free) | **Unlimited bandwidth**, 500 builds/month (Vercel: 100GB/mo) | Scales to 100K+ monthly visitors at $0; upgrade to Cloudflare Pro (**$20/mo**) only for enterprise WAF/analytics. |
| **Source Control & CI/CD** | **GitHub Free + GitHub Actions** | Unlimited public/private repos; 2,000 CI minutes/month | Plenty through $10M+ ARR; upgrade to GitHub Team ($4/user/mo) when hiring engineers. |
| **State / Database** | **Solana On-Chain PDAs + Zustand Client State** | **$0** (users pay tiny ~0.002 SOL rent per arena/position) | At >2,000 historical arenas (~$1M+ ARR), add a free-tier Supabase/Cloudflare D1 read-cache indexer so UI loads historical arenas instantaneously. |

---

## 6. Security Model & Edge-Case Matrix

### Access Control Matrix
| Function | Regular User | Arena Creator | Protocol Admin | Anyone Else |
| :--- | :---: | :---: | :---: | :---: |
| `initialize_config` | No | No | **Yes (once)** | No |
| `create_arena` | **Yes** | **Yes** | **Yes** | **Yes** |
| `place_stake` | **Yes** | **Yes** | **Yes** | **Yes** |
| `resolve_arena` | **Yes** | **Yes** | **Yes** | **Yes** (permissionless) |
| `cancel_expired_arena` | **Yes** | **Yes** | **Yes** | **Yes** (after +24h) |
| `claim_payout` | **Own position only** | **Own position only** | No | No |
| `claim_creator_fee` | No | **Own arena only** | No | No |
| `withdraw_treasury` | No | No | **ADMIN ONLY** | No |
| `update_config` | No | No | **ADMIN ONLY** | No |

### Edge-Case & Attack Protection Matrix
| Edge Case / Threat | How the Smart Contract Handles It |
| :--- | :--- |
| **User sends `0` lamports or dust** | Rejected with `StakeTooSmall` (`amount < 10_000_000` lamports / 0.01 SOL). |
| **One side of pool is empty (`yes == 0` or `no == 0`)** | `resolve_arena` transitions arena to `Refundable`, charges **0% fee**, and lets every bettor withdraw 100% of their stake. |
| **Both sides empty (`total == 0`)** | `resolve_arena` cleanly marks `Refundable` with zero transfers (no division-by-zero panic). |
| **User tries to bet on BOTH sides of same arena** | Rejected with `SideMismatch` (`Position` PDA is uniquely keyed by `[arena, user]`). |
| **User stakes after `lock_ts`** | Rejected with `ArenaLocked` (`Clock::get()?.unix_timestamp >= arena.lock_ts`). |
| **Someone resolves before `resolve_ts`** | Rejected with `TooEarlyToResolve` (`now < arena.resolve_ts`). |
| **Fake / spoofed oracle account passed** | Rejected with `InvalidOracleOwner` (must be `rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ`), `InvalidOracleDiscriminator`, `OracleNotFullyVerified`, or `OracleFeedMismatch`. |
| **Stale oracle price or clock drift** | Enforces `publish_time <= now + 30` (30s forward clock-drift tolerance) and `now - publish_time <= max_oracle_age_secs`; otherwise rejects with `StaleOraclePrice`. |
| **Oracle feed stops updating permanently** | After `resolve_ts + 86_400` (24h grace window), anyone can call `cancel_expired_arena` $\rightarrow$ `Refundable` $\rightarrow$ 100% refunds. Funds can **never** be permanently locked. |
| **Double-claim attempt** | Rejected with `AlreadyClaimed` (`position.claimed == true`). |
| **Loser attempts to claim payout** | Rejected with `NotAWinner` (`position.side != arena.winning_side`). |
| **Admin attempts to steal user stakes** | **Cryptographically impossible:** `withdraw_treasury` signs ONLY for `["treasury"]`, never `["arena_vault", arena]`. |
| **Admin attempts to raise fees to 99%** | Hard-coded `MAX_TOTAL_FEE_BPS = 500` (5%) enforced on-chain; rejects with `FeeTooHigh`. |
| **Drained creator wallet blocks settlement** | If transferring `creator_fee` would fail Solana's rent-exemption minimum on an empty creator account, fee is stored in `arena.creator_fee_pending` so `resolve_arena` succeeds without griefing. |
| **Integer overflow** | All arithmetic uses Rust `checked_add`, `checked_sub`, `checked_mul`, `checked_div` with `u128` intermediates. |

---

## 7. Deployment Pipeline (Localnet $\rightarrow$ Devnet $\rightarrow$ Mainnet)

### Stage 1: Localnet Build & Full Test Suite (Phase 3)
```bash
# 1. Build Anchor program & generate IDL/types
anchor build

# 2. Run Anchor contract unit & edge-case tests on local validator
anchor test

# 3. Copy generated IDL/types into frontend & run Vitest UI integration tests
cd app && npm install && npm test && npm run build
```

### Stage 2: Free Testnet Deployment — Solana Devnet + Cloudflare Pages / Vercel (Phase 4)
```bash
# 1. Configure Solana CLI to Devnet & fund deployer wallet with free Devnet SOL
solana config set --url https://api.devnet.solana.com
solana airdrop 2

# 2. Sync Program ID, rebuild, and deploy to Devnet
anchor keys sync
anchor build
anchor deploy --provider.cluster devnet

# 3. Initialize ProtocolConfig on Devnet (1.5% protocol fee, 0.5% creator fee, 300s oracle age)
npx ts-node scripts/init-config.ts --cluster devnet

# 4. Build & deploy frontend pointing to Devnet RPC + Devnet Program ID
cd app && npm run build
# Deploy via Cloudflare Pages (`npx wrangler pages deploy dist`) or Vercel (`npx vercel --prod`)
```

### Stage 3: Mainnet Launch (Phase 5 — Automated via `/scripts/deploy-mainnet.sh`, ONLY on founder's explicit "go")
```bash
# 1. Preview every step safely without spending SOL
./scripts/deploy-mainnet.sh --dry-run

# 2. Populate .env with MAINNET RPC (Helius Free Tier), funded mainnet wallet (~2.5 SOL rent), and deploy
./scripts/deploy-mainnet.sh
```
