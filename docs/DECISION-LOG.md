# Decision Log

Every non-trivial technical, research, or strategic decision made during this project is recorded here with its reasoning so the founder can trace every "why" without reading source code.

---

## [Phase 1] Research & Strategic Foundation — December 2, 2026

### Decision 1: Commit to Solana (Do Not Switch to Base)
- **Choice:** Primary chain remains **Solana** (Rust + Anchor, React + Vite + TypeScript + Tailwind, `@solana/wallet-adapter`).
- **Why:** Live DefiLlama revenue data (Dec 2, 2026) confirms Solana dApps generate **4x–6x more monthly consumer revenue** than Base (~$85.6M–$180M/mo on Solana across 267 protocols vs. ~$18M across Base's top 15). Solana also offers sub-400ms finality, ~$0.001 transaction fees, free Devnet SOL faucets, free on-chain Pyth price feeds, and proven solo-founder breakouts (ORE Protocol at $3.22M/mo, Closer at $322K/mo).
- **Trade-off:** Rust/Anchor has a slightly steeper initial toolchain setup than Solidity/Hardhat (local machine currently has Node v24 + Python 3.9, and will need Rust + Solana CLI + Anchor installed for free in Phase 3), which is easily worth the 5x larger consumer revenue market.

### Decision 2: Free Data Alternatives for Gated Endpoints (YouTube, Reddit, X)
- **Choice:** Combined live free APIs (`api.llama.fi` and `api.dexscreener.com`) with direct YouTube search HTML extraction (`curl`) and indexed public web search (`search_web`) for Reddit, X/Twitter, and YouTube video breakdowns.
- **Why:** During Phase 1a data collection, unauthenticated Reddit `.json` endpoints returned `HTTP 403`, YouTube's direct `timedtext` XML endpoint returned empty/gated responses without client PoToken auth, and X/Twitter blocks unauthenticated scraping. Node's built-in `fetch` also hit `UND_ERR_HEADERS_OVERFLOW` on YouTube search headers, so we switched to `curl` for YouTube search metadata. Per project rules, no paid scraping APIs or workarounds were introduced; all limitations are explicitly logged.

### Decision 3: Reject Capital-Heavy Token/LP Models in Favor of Zero-LP Fee-on-Flow Architecture
- **Choice:** Recommend a **zero-LP, non-custodial Solana PvP / Parimutuel consumer protocol** (flagship narrative concept: **CALLOUT**) rather than launching a standalone memecoin with a manual Raydium LP pool or a lending/DEX fork.
- **Why:** Phase 1 research showed manual Raydium token launches require 0.5–1+ SOL plus $5K–$50K+ in initial liquidity to survive sniper bots—violating our $0.00 constraint and exposing a beginner founder to immediate Day-1 failure. In contrast, parimutuel arenas (proven by ORE Protocol at $3.22M/mo and Closer at $322K/mo) and creator fee-split apps (proven by Bags.fm) require **$0 in LP capital**, carry **zero house solvency risk**, and earn real SOL revenue from transaction #1.

---

## [Phase 2] Strategy Selection & System Architecture — December 2, 2026

### Decision 4: Selected Strategy — Option 1 (`CALLOUT`)
- **Choice:** Founder approved CTO recommendation **Option 1 (`CALLOUT`)** — permissionless PvP prediction & conviction duels on Solana with a 2.0% settlement fee (1.5% protocol treasury + 0.5% match creator cut) and flagship one-liner *"Put your money where your mouth is, and take theirs."*
- **Why:** Fastest path to Day-1 on-chain revenue, $0 LP requirement, zero house insolvency risk, and self-funding X viral distribution via the 0.5% host fee.

### Decision 5: Read Pyth Sponsored On-Chain `PriceUpdateV2` Accounts Directly (Zero API Keys, Zero Hermes Dependency)
- **Choice:** Parse Pyth Network's free, sponsored on-chain `PriceUpdateV2` accounts directly inside both our Anchor program (~35 lines of zero-dependency Rust verifying owner `rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ`, Anchor discriminator, `VerificationLevel::Full`, `feed_id`, and freshness) and our React frontend (via batched `getMultipleAccountsInfo` RPC calls).
- **Why:** Live verification on Dec 2, 2026 revealed that Pyth's public `hermes.pyth.network` REST endpoint now returns `HTTP 401` without an API key, whereas Pyth's sponsored on-chain Solana `PriceUpdateV2` accounts (especially `SOL/USD` at `7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE`) are live, free, and updated every ~15–30 seconds on BOTH Devnet and Mainnet with zero API keys. Eliminating external Rust oracle crate dependencies also prevents Anchor version-conflict headaches while keeping localnet tests bit-for-bit identical to mainnet bytecode.

### Decision 6: Zero Backend Architecture + 24-Hour Anti-Stuck-Funds Safety Valve
- **Choice:** Skip building a backend server or database entirely (100% Solana PDAs + Zustand client state), and add a permissionless `cancel_expired_arena` instruction triggering 100% fee-free refunds if any match goes 24 hours past `resolve_ts` without settling.
- **Why:** Keeps hosting cost strictly $0.00 forever, eliminates server failure modes for a beginner operator, and guarantees user funds can never be permanently trapped even during an oracle pause.

---

## [Phase 3] Build & Local Verification — December 2, 2026

### Decision 7: Rent-Exempt Vault Cushion (`~0.00089 SOL`) on `TreasuryVault` and `ArenaVault`
- **Choice:** Seed both `TreasuryVault` (at `initialize_config`) and each `ArenaVault` (at `create_arena`) with Solana's 0-byte rent-exempt minimum (~890,880 lamports) and exclude that cushion from `withdraw_treasury`.
- **Why:** Solana rejects transactions that leave a System-owned 0-byte account with between `1` and `890,879` lamports. Seeding the tiny rent cushion guarantees that micro-fee deposits (even from 0.01 SOL bets) and 1-lamport integer rounding dust on final winner claims NEVER trigger `InsufficientFundsForRent` errors.

### Decision 8: Configurable `min_duration_secs` and `expire_grace_secs` in `ProtocolConfig`
- **Choice:** Store `min_duration_secs` (60s mainnet, 10s devnet, 2s localnet) and `expire_grace_secs` (24h mainnet, 5m devnet, 3s localnet) inside `ProtocolConfig` rather than compile-time feature flags.
- **Why:** Allows the exact same compiled BPF binary to pass fast end-to-end tests on localnet and Devnet while enforcing production-safe 60-second minimums and 24-hour anti-stuck-funds grace periods on Mainnet.

### Decision 9: Anchor 1.2.2 + Agave 4.4.2 Toolchain Compatibility
- **Choice:** Adopted Anchor 1.2.2 (`CpiContext::new` taking `Pubkey`, `.accountsStrict()` in TypeScript, and `--validator legacy` for `solana-test-validator`), with `vite-plugin-node-polyfills` for browser `Buffer` support and native `<dialog>` / semantic `<form>` patterns from Modern Web Guidance.
- **Why:** Matches the latest 2026 official Solana Agave 4.4.2 and Anchor 1.2.2 releases with zero TypeScript `any` types and zero paid dependencies.

---

## [Phase 4] Testnet Deployment & Live Integration Verification — December 2, 2026

### Decision 10: Deploy Frontend on Vercel Free Tier (`https://callout-solana.vercel.app`) & Push to Private Repo `SteveFunso/money-minting-machine`
- **Choice:** Deployed the Vite SPA directly to Vercel Hobby Free Tier using the founder's `VERCEL_TOKEN` from `.env` (never committed) and pushed the repository to `SteveFunso/money-minting-machine` using ephemeral `http.extraheader` auth so `GITHUB_TOKEN` is never persisted in `.git/config`.
- **Why:** Gives the founder an instant, production-grade HTTPS URL with automatic GitHub Actions CI (`CALLOUT CI` passing) at $0.00 cost while keeping all credentials strictly out of Git history.

### Decision 11: Live Devnet Verification Against Official Sponsored Pyth SOL/USD Feed
- **Choice:** Deployed `callout.so` (`64auQK2s5USoGmyJqTaxKY6LKPhR1XF3eXwC5EUwvaqE`) to Solana Devnet (using only `0.704 Devnet SOL` rent) and ran a live 10-step E2E test settling directly against Pyth's live Devnet `SOL/USD` account (`7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE`).
- **Why:** Proves end-to-end that real SOL escrows, live Pyth oracle verification, automatic 1.5% treasury fee collection, 0.5% creator fee payouts, winner claims, and all 6 security rejections work identically on a live public Solana cluster.

---

## [Phase 5] Mainnet Prep & Founder Handoff — December 2, 2026

### Decision 12: Explicit `--confirm-mainnet` Safety Gate + Secret Redaction in `deploy-mainnet.sh`
- **Choice:** Require explicit `--dry-run` (default safe preview) or `--confirm-mainnet` plus an on-chain balance guard (`>= 1.20 SOL`) before executing any Mainnet write, while redacting API keys and tokens from all console output and embedding a 3-layer rollback plan (Admin Emergency Pause, Vercel Rollback, BPF upgrade/close).
- **Why:** Protects a beginner founder from accidental Mainnet spends or leaked RPC/Vercel secrets while making launch day a single copy-paste command.

### Decision 13: Switch Arena Fetching from `getProgramAccounts` to Deterministic `fetchMultiple` + Default to Zero-Signup PublicNode Mainnet RPC
- **Choice:** Replaced `program.account.arena.all()` (`getProgramAccounts`) with deterministic PDA batching (`program.account.arena.fetchMultiple(...)`) and set `https://solana-rpc.publicnode.com` as the default $0.00 Mainnet RPC.
- **Why:** Helius's onboarding flow now gates new signups behind a $49/month plan, violating our $0.00 constraint. Live testing confirmed `https://solana-rpc.publicnode.com` returns HTTP 200 with `CORS: *` for Solana CLI, Pyth reads, and `getMultipleAccounts` completely free with zero signup or credit card—only blocking `getProgramAccounts`, which CALLOUT doesn't even need because Arenas use sequential IDs.

### Decision 14: Launch Zero-Deploy Mainnet Revenue Engines (Instant Swap 0.85% + Reclaim Trapped SOL 10%) to Self-Fund Custom PvP Arena Mainnet Deploy
- **Choice:** Shipped two live Solana Mainnet revenue products inside `https://callout-solana.vercel.app` using Solana's already-deployed Mainnet programs (Jupiter Aggregator + SPL Token Program + System Program) at **$0.00 deploy cost**, paired with a live `0.75 SOL` Self-Funding Unlock Progress Bar.
- **Why:** Allows the founder to start collecting real Mainnet SOL/dollars today with $0.00 upfront and zero grant wait time—and automatically accumulates the ~0.71 SOL rent needed to deploy the custom `callout.so` PvP Arena contract on Mainnet without ever spending out of pocket.






