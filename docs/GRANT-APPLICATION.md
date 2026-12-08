# Superteam Instagrant Application — CALLOUT (Copy-Paste Ready)

> **Where to submit (Free):** https://earn.superteam.fun/grants  
> *(Pick your local Superteam chapter or the Global Solana Foundation / Superteam Instagrant track — Instagrants between $1,000–$2,500 have the fastest turnaround, typically 3–10 days!)*

---

## Form Field 1: Project Name
**CALLOUT**

## Form Field 2: One-Line Pitch
**"Put your money where your mouth is, and take theirs."** — Permissionless 15-minute to 24-hour player-vs-player price & conviction duels on Solana with zero house edge, Pyth settlement, and an automatic 0.50% on-chain cut for match hosts.

## Form Field 3: Live Links & Proof of Work
- **Live Mainnet Web App (Swap + Reclaim SOL + Unlock Tracker):** https://callout-solana.vercel.app
- **Public Open-Source GitHub Repository (Rust/Anchor + React/Vite + CI passing):** https://github.com/SteveFunso/money-minting-machine
- **Deployed Solana Devnet Anchor Program ID:** `64auQK2s5USoGmyJqTaxKY6LKPhR1XF3eXwC5EUwvaqE`
- **Verified Live Devnet Pyth `SOL/USD` Settlement TX:** `GEoPVBYz1TxHXRw1es73JyHi2DTanTzNXLeDJ2Awz17wqZCPLtCA68b92owyZ2hMH5iQmGaRJyfKXqp44Qz5GEo`
- **Verified Live Devnet Winner Claim TX:** `2S7EezBcZ67PrXtKLmoHwMbaVHmP5NNvWWsj3CzYu9ZkDqCH9xp9K3BtqtxFM2u6wXs4XPkjYxSbF5yZZjsiC66r`
- **Mainnet Receiving Wallet:** `E55bvuCVWoVrTRCedqwJS3s6HHfGovbMc5sfui3BTSR9`

---

## Form Field 4: What Problem Are You Solving?
Crypto Twitter argues every single minute about short-term Solana and crypto prices, yet existing prediction markets (like Polymarket) take weeks to settle and require centralized market makers, while perpetual DEXs liquidate retail users on 2-second wicks and pit traders against house pools. Meanwhile, solo Solana builders who want to monetize real consumer engagement are pushed toward sniper-infested memecoins.

## Form Field 5: What Have You Already Built? (Proof Over Promises)
Unlike pitch-deck proposals, **CALLOUT is already built, tested, and deployed end-to-end as a 100% open-source Solana protocol:**

1. **Auditable, Zero-Dependency Anchor Smart Contract (`programs/callout/src/`):**
   - 9 documented instructions (`initialize_config`, `create_arena`, `place_stake`, `resolve_arena`, `cancel_expired_arena`, `claim_payout`, `claim_creator_fee`, `withdraw_treasury`, `update_config`).
   - Reads official Pyth Network on-chain `PriceUpdateV2` accounts directly (`rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ`) with zero external crate bloat and zero API keys.
   - **Zero house insolvency risk & anti-rug design:** Isolated `ArenaVault` PDAs per match, hard-coded 5% max fee cap, automatic 100% fee-free refunds on one-sided pots, and a 24-hour permissionless emergency refund hatch so user funds can never be trapped.
   - **Built-in creator distribution flywheel:** Anyone can host a match, share the link under a hot take on X, and automatically receive **0.50%** of the total pot in native SOL upon settlement (1.50% goes to the protocol treasury PDA).
2. **Production React + Vite + TypeScript + Tailwind SPA (`app/`):**
   - Live on Vercel (`https://callout-solana.vercel.app`) with Phantom & Solflare support, live on-chain Pyth price ticker, plus working Mainnet Jupiter Instant Swap and SPL Token Rent Reclaimer utilities.
3. **Full Automated Verification:**
   - **31 automated tests passing** (4 pure Rust unit tests, 7 Anchor localnet validator integration tests, 20 Vitest frontend/utility tests) plus a verified 10-step live Solana Devnet E2E run settling against real Pyth `SOL/USD` prices.

---

## Form Field 6: Requested Grant Amount & Exact Budget Breakdown
**Requested Amount:** **$1,000 USD** (in SOL or USDC)

| Milestone | Deliverables (Verifiable On-Chain) | Cost Allocation |
| :--- | :--- | :---: |
| **Milestone 1: Mainnet Program Launch & Security Hygiene (Week 1)** | Deploy `callout.so` to Solana Mainnet-Beta (~0.75 SOL rent + config init), complete Blowfish/Phantom domain whitelisting, configure dedicated Mainnet RPC tier, and seed 10 flagship hourly/daily `SOL/USD` Callout pots so early users immediately have two-sided liquidity. | **$400** |
| **Milestone 2: Solana Actions / Blinks & First 100 Settled Mainnet Duels (Weeks 2–4)** | Ship native **Solana Blinks** support so traders can bet YES/NO directly inside X replies, onboard 15+ Solana community hosts earning their 0.50% on-chain cut, and publish a public Dune/Solscan transparency report upon hitting 100 settled Mainnet arenas. | **$600** |

---

## Form Field 7: Why Solana?
Sub-400ms finality, sub-cent transaction fees, native sponsored on-chain Pyth price feeds, and Solana's unmatched consumer app velocity (~41% of all Web3 dApp revenue) make 15-minute player-vs-player prediction pots impossible anywhere else.

## Form Field 8: About the Founder
Solo indie builder shipping fast, open-source Solana consumer apps (`GitHub: SteveFunso`). Built and deployed CALLOUT end-to-end on $0 budget—now ready to push the custom Anchor program from Devnet to Solana Mainnet and scale community-hosted duels.
