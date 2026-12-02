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
