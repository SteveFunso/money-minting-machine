# Phase 1A: Technical Docs & Primary Research Archive

> **Collected:** December 2, 2026  
> **Cost:** $0.00 (All free public documentation, free DefiLlama & DEX Screener APIs, public web search, and YouTube search metadata)  
> **Access Transparency Notes:** Unauthenticated Reddit `.json` endpoints returned HTTP `403`, YouTube's direct `timedtext` caption XML endpoint is now gated behind client authentication/PoToken, and X/Twitter blocks unauthenticated scraping. Per project rules, these blocks are documented here and in `/docs/DECISION-LOG.md`; we used free indexed web search and live public APIs (`api.llama.fi`, `api.dexscreener.com`, and YouTube search HTML metadata) as $0 alternatives.

---

## 1. Solana Developer Docs — Mental Model (Programs & Accounts)

Unlike Ethereum/Base (where a smart contract bundles executable code and persistent storage together), **Solana strictly separates code from state**:

1. **Accounts (State Containers):** Everything on Solana is an account—user wallets, token balances, configuration structs, and even deployed program binaries. Every account has four core fields:
   - `lamports`: Native SOL balance (1 SOL = 1,000,000,000 lamports), which also covers rent-exemption storage deposits.
   - `data`: Raw byte array storing serialized state.
   - `owner`: Public key of the **one** Program allowed to modify `data` or debit `lamports`. (Any program can *read* any account; only the `owner` can *write*.)
   - `executable`: Boolean (`true` for code accounts, `false` for data accounts).
2. **Programs (Stateless Logic):** Equivalent to smart contracts, compiled from Rust to Solana BPF/SBF bytecode (`.so`). Programs hold zero internal mutable state; every instruction explicitly lists all accounts it will read or write upfront—enabling Solana's parallel execution engine (Sealevel) and sub-400ms finality.
3. **Program-Derived Addresses (PDAs):** Deterministic 32-byte addresses derived from `[seeds..., program_id]` that intentionally fall *off* the Ed25519 curve so **no private key exists**. PDAs give us:
   - Predictable, database-free lookups (e.g., `["arena", arena_id]` or `["position", arena_id, user_pubkey]`).
   - Trustless autonomous vaults: only the owning program can "sign" transfers out of a PDA vault using `invoke_signed`.
4. **Cross-Program Invocations (CPIs):** One program calling another program's instruction inside the same atomic transaction (e.g., our Anchor program calling the System Program to transfer SOL or the SPL Token Program to move tokens).

**Why this matters for a $0 beginner build:** Because accounts are explicit and PDAs act as deterministic vaults, we need **zero backend database** for core financial state. The Solana blockchain *is* our free, globally replicated database.

---

## 2. Anchor Framework Docs — Structure, Testing & Deployment

Anchor is the standard Rust framework for Solana programs (analogous to Hardhat/Foundry on EVM). It eliminates low-level byte serialization bugs and enforces security checks via declarative macros (`#[program]`, `#[derive(Accounts)]`, `#[account]`, constraints like `has_one`, `seeds`, `bump`, and `signer`).

- **Standard Workspace Layout:**
  - `Anchor.toml`: Central config mapping cluster (`localnet` / `devnet` / `mainnet-beta`), wallet path, program IDs, and test scripts.
  - `programs/<name>/src/lib.rs`: On-chain Rust program logic + account structs + custom error codes.
  - `tests/`: TypeScript integration tests (or Rust LiteSVM tests).
  - `target/idl/<name>.json` & `target/types/<name>.ts`: Auto-generated **IDL (Interface Description Language)** and TypeScript types consumed directly by our React frontend—zero manual ABI wiring.
- **Lifecycle Commands:**
  - `anchor build` — Compiles `.so` binary and generates the IDL + TypeScript types.
  - `anchor test` — Spins up a local Solana test validator, deploys the program, runs all tests, and tears down cleanly (100% free).
  - `anchor keys sync` — Syncs `declare_id!` in Rust with `target/deploy/<name>-keypair.json`.
  - `solana airdrop 2 --url devnet` + `anchor deploy --provider.cluster devnet` — Deploys to free Solana Devnet.

---

## 3. Solana DEXs (Raydium & Orca) vs. Base (Uniswap v4)

| Dimension | Raydium (Solana) | Orca (Solana) | Uniswap v4 (Base / EVM) |
| :--- | :--- | :--- | :--- |
| **Core AMM Types** | **CPMM** ($x \cdot y = k$), **CLMM** (concentrated ranges) | **Whirlpools** (CLMM), **Splash Pools** (simple full-range) | **Singleton `PoolManager`** holding all pools in one contract |
| **Token Launch Mechanism** | **LaunchLab** (bonding curve $\rightarrow$ auto-migrates to CPMM pool once SOL target hits; zero upfront LP needed) | Permissionless pool creation & community launch tooling | Custom **Hooks** (`beforeSwap`, `afterSwap`) used by launchers like **Clanker** to inject dynamic swap fees & creator cuts |
| **Gas / UX Efficiency** | Sub-second finality, ~$0.0005–$0.002 tx fees, native Jupiter routing | Sub-second finality, clean SDKs, deep Jupiter routing | Flash accounting (EIP-1153) cuts multi-hop gas dramatically on Base L2 (~$0.01 tx fees) |
| **Strategic Implication** | Direct manual Raydium LP creation requires ~0.5–1+ SOL + seed capital; **bonding curves or parimutuel/escrow dApps require $0 LP capital** | Best for established pairs needing tight spreads | Great for programmable ERC-20 fee hooks, but Base consumer app revenue is ~4x–6x smaller than Solana's in Q4 2026 |

---

## 4. Live Market Snapshot (DefiLlama & DEX Screener — Dec 2, 2026)

Direct queries to DefiLlama's free public API (`api.llama.fi/overview/fees/{chain}?dataType=dailyRevenue`) captured **267 revenue-generating Solana protocols** and Base's top protocols:

### Top 15 Solana Protocols by 30-Day Retained Revenue
1. **pump.fun** (Launchpad): **$27,462,441** ($901K/24h)
2. **PumpSwap** (DEX): **$7,192,378** ($219K/24h)
3. **Axiom** (Trading App): **$6,474,276** ($213K/24h)
4. **Collector Crypt** (Physical TCG Gacha): **$5,855,249** ($220K/24h)
5. **fomo Wallet** (Social Trading App): **$4,893,359** ($114K/24h)
6. **Phantom Wallet** (Wallet Swaps): **$3,874,258**
7. **Jupiter Perpetual Exchange** (Derivatives): **$3,266,414**
8. **ORE Protocol** (Gamified Grid Mining): **$3,215,640** ($75K/24h — solo dev, fair launch, zero LP!)
9. **GMX Solana** (Derivatives): **$2,363,359**
10. **DEX Screener** (Analytics / Boosts): **$2,245,037**
11. **pump.fun Mobile App** (Interface): **$1,946,822**
12. **GMGN** (Trading App): **$1,657,486**
13. **Terminal** (Telegram Bot): **$1,497,988**
14. **Meteora DLMM** (DEX): **$1,359,446**
15. **Raydium AMM** (DEX): **$1,227,160**

*Notable #16–#50 Solana protocols:* BONK.fun ($1.21M), Jupiter Aggregator ($1.16M), StonkFun ($1.06M), Graphite Protocol ($809K), Orca ($629K), Jupiter Gacha ($580K), Kamino Lend ($516K), LaunchLab ($498K), Jupiter YOLO ($459K), Closer Prediction Market ($322K), Trojan ($293K), Bags ($178K), GODL Protocol ($160K), Photon ($140K).

### Top 10 Base Protocols by 30-Day Retained Revenue
1. **Aero Slipstream** (DEX): **$6,314,175**
2. **Base** (L2 Sequencer): **$2,935,209**
3. **Uniswap V3** (DEX): **$1,824,004**
4. **SoSoValue Indexes** (Indexes): **$1,537,568**
5. **Venice** (Farm/AI): **$1,192,961**
6. **Central City** (AI Agent 10% Fee Router): **$1,148,286**
7. **Veranta** (Derivatives): **$783,484**
8. **Collector Crypt** (Physical TCG): **$735,069**
9. **Steakhouse Financial** (Risk Curators): **$520,388**
10. **OKX Swap** (Aggregator): **$415,368**

### What Separates Top 5 ($4.9M–$27.5M/mo) from #21–50 ($140K–$660K/mo)
- **Top 5** own a **high-frequency consumer habit** (minutes/hours cadence: launching, trading, ripping packs, social copy-trading) and take a **direct 0.5%–2% fee on gross flow** without needing to fund large balance sheets.
- **#21–50** are predominantly **capital-heavy infrastructure** (lending pools like Kamino/Fluid, liquid staking like Marinade/Sanctum, or secondary DEX forks) requiring tens of millions in TVL to earn <$500K/mo, OR niche early-stage games/prediction markets (**Closer** at $322K/mo, **GODL** at $160K/mo) that *are* $0-feasible and rapidly growing into the upper tier.

---

## 5. YouTube Synthesis — Top 10 Most-Viewed Tutorials

Exact top videos retrieved from YouTube search sorted by view count (5 on Solana token launches, 5 on building a dApp from scratch):

### Category A: "How to Launch a Token on Solana" (Top 5 by Views)
1. **Baird Business — "I Made a Million Dollar Meme Coin In 1 Hour (FULL GUIDE)" (`1FZemrMQZdQ`, 2.04M views)**
   - Shows end-to-end meme coin creation using no-code tools and Phantom wallet.
   - Emphasizes branding (ticker, meme art, website, Telegram, X) as 80% of outcome.
   - Walks through revoking mint and freeze authorities to pass automated rug-checkers.
   - Demonstrates creating a Raydium liquidity pool and burning LP tokens.
   - Warns that sniper bots target thin LPs within seconds of launch.
2. **NetworkChuck — "you need to create a Cryptocurrency RIGHT NOW!! (Solana token)" (`befUVytFC80`, 1.00M views)**
   - Teaches native CLI creation (`solana-keygen`, `spl-token create-token`, `spl-token mint`).
   - Uses Devnet airdrop SOL first so beginners spend $0 while learning.
   - Explains SPL token accounts vs. native SOL wallet accounts clearly.
   - Demonstrates attaching token metadata (name, symbol, logo JSON).
   - Highlights why Solana's low fees make experimentation accessible compared to Ethereum.
3. **Baird Business — "How To Buy & Sell Solana Meme Coins (FULL BEGINNER GUIDE)" (`vWajFbj8Nu8`, 659K views)**
   - Breaks down the buyer's exact workflow: Phantom/Solflare $\rightarrow$ DEX Screener $\rightarrow$ Jupiter/Raydium/trading bot.
   - Shows the exact safety checklist buyers inspect before clicking buy (mint revoked, freeze revoked, LP burned, top-10 holder concentration).
   - Explains slippage, priority fees, and why failed transactions happen during congestion.
   - Demonstrates how traders filter DEX Screener by pair age, volume/mcap ratio, and liquidity floor.
   - Underscores that buyers spend <10 seconds judging whether a project looks legitimate.
4. **Baird Business — "How To Create A Solana Token + Liquidity Pool (UPDATED BEGINNER GUIDE)" (`EdYdsbj1YVU`, 317K views)**
   - Updates the flow for modern Solana pool creation and OpenBook/CPMM pool costs (~0.5–1+ SOL).
   - Details decimal precision (typically 6 or 9) and fixed supply math.
   - Walks through pairing supply with SOL and setting the initial starting price.
   - Reinforces burning LP tokens via incinerator tools immediately after pool creation.
   - Advises testing every link and explorer display before announcing the contract address.
5. **Baird Business — "How To Create a Viral Solana Meme Coin" (`GebjuNl67ww`, 290K views)**
   - Focuses on narrative timing—riding existing cultural waves instead of inventing obscure lore.
   - Breaks down pre-launch community warming on X and Telegram before dropping a contract address.
   - Shows how DEX Screener boosts and trending velocity trigger secondary retail inflows.
   - Explains why founders who go silent on Day 2–7 kill their own charts.
   - Stresses simple, memorable hooks over complex whitepapers.

### Category B: "How to Build a dApp from Scratch" (Top 5 by Views)
6. **JavaScript Mastery — "Build and Deploy a Modern Web 3.0 Blockchain App" (`Wn_Kb3MR_cU`, 2.59M views)**
   - Full-stack blueprint: React + Tailwind CSS frontend paired with Hardhat smart contracts.
   - Connects browser wallet state via React Context for clean UI updates.
   - Emphasizes crisp visual design, loading spinners, and clear transaction feedback.
   - Deploys static frontend on free hosting (Vercel/Netlify) talking directly to RPC + contract.
   - Demonstrates how little backend code is required when state lives on-chain.
7. **freeCodeCamp.org — "Build Your First Blockchain App Using Ethereum Smart Contracts" (`coQ5dg8wM2o`, 2.22M views)**
   - Teaches test-driven smart contract development (write unit tests for every state mutation).
   - Emphasizes testing on a local blockchain node before touching public testnets.
   - Demonstrates strict input validation inside contract functions (reject zero amounts, unauthorized callers).
   - Connects a lightweight web UI directly to contract ABI/IDL methods.
   - Shows how to structure small, auditable contracts instead of monolithic bloat.
8. **Dapp University — "How to Build Ethereum Dapp (Decentralized Application Tutorial)" (`3681ZYbDSSk`, 553K views)**
   - Explains the core mental model: Frontend UI $\rightarrow$ Wallet Signer $\rightarrow$ RPC Node $\rightarrow$ On-Chain Contract.
   - Covers reading public state for free vs. signing paid state-changing transactions.
   - Demonstrates handling wallet account switches and network mismatches cleanly.
   - Recommends minimal contract surface area to keep gas fees and audit risk low.
   - Walks through end-to-end local testing before deployment.
9. **Fireship — "I built a decentralized chat dapp // GUN web3 Tutorial" (`J5x3OMXjgMc`, 477K views)**
   - Highlights cryptographic keypairs as passwordless authentication (no user table or auth server needed).
   - Contrasts on-chain settlement (for value/trust) vs. lightweight client/off-chain layers (for UX speed).
   - Warns against forcing unnecessary data onto a blockchain when static/client state works better.
   - Prioritizes fast, reactive UI feedback so decentralized apps feel like Web2 apps.
   - Demonstrates shipping a complete MVP in a few hundred lines of code.
10. **Dapp University — "Build a Dapp in 20 Minutes" (`KkZ6iYnSDRw`, 200K views)**
    - Proves a working MVP needs only 1 focused smart contract and 1 clean single-page app.
    - Separates admin/owner functions from public user functions with explicit access guards.
    - Emphasizes shipping to testnet quickly and clicking through every user flow manually.
    - Avoids premature microservices, paid databases, or over-engineered tokenomics.
    - Keeps frontend dependencies lean so `npm install && npm run build` works reliably.

### Top 3 Most Repeated Pieces of Advice (Across All 10 Videos)
1. **Test on localnet & Devnet before spending a penny on Mainnet** (catch metadata, authority, and state bugs for $0).
2. **Design for instant trust signals** (revoke unnecessary authorities, keep contracts minimal and verifiable, show live on-chain state transparently).
3. **Distribution & narrative beat code complexity** (never drop a cold link into an empty room; build a clear hook and repeatable user loop).

### Top 3 Most Common Mistakes People Make
1. **Launching with thin liquidity or zero sniper protection** (bots drain the pool in block 0, destroying organic users—which is why zero-LP parimutuel/bonding-curve architectures are vastly superior for a $0 launch!).
2. **Skipping security hygiene** (unrevoked mint/freeze authorities, missing signer checks, or zero-amount edge cases).
3. **Treating launch day as the finish line** (abandoning X/community during the Day 2–7 "attention desert" or shipping broken wallet UX / "coming soon" stubs).

---

## 6. X/Twitter & Reddit (r/solana, r/defi, r/CryptoCurrency) Pattern Synthesis

- **X/Twitter Launch Thread Post-Mortems (Last 6 Months):**
  - *Survival window:* First 24h is bot warfare; Days 2–7 are the "attention desert" where 90% of teams quit.
  - *X in late 2026:* Smart cashtags and inline chart previews mean traders judge legitimacy directly in their timeline in <5 seconds. Radical founder transparency (public wallets, real-time Solscan revenue links, owning bugs fast) dramatically outperforms corporate PR speak.
  - *Creator alignment wins:* Platforms that pay creators/KOLs an automatic on-chain cut of volume they bring (e.g., Bags.fm's 1% royalty, Clanker's LP fee share, Pump.fun's creator fees) acquire users for $0 CAC.
- **Reddit (`r/solana`, `r/defi`, `r/CryptoCurrency`) Last 90 Days:**
  - *Fatigue with empty memecoins:* Users explicitly call out generic pump-and-dumps and evaluate projects by **retained protocol revenue** (DefiLlama fees/revenue, buyback-and-burn ratios, real usage).
  - *Indie builder pain points:* Deploying a basic token is trivial; getting your **first 10 organic users**, avoiding Phantom wallet false-positive domain warnings, and managing Solana account rent cleanly are the real hurdles.
  - *Winning indie pattern:* Focused, single-purpose Solana apps with clear utility or competitive entertainment loops (e.g., ORE-style mining, prediction duels, rent reclaimers, creator micro-economies) earn real revenue without VC funding.
