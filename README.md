# CALLOUT

> **Put your money where your mouth is, and take theirs.**

CALLOUT is a 100% non-custodial, zero-house-edge PvP prediction & conviction arena built on **Solana** at **$0.00 infrastructure cost**. Anyone can spin up a timed YES/NO price callout in 10 seconds, share the link on X, and automatically collect **0.5%** of the entire pot while the protocol treasury collects **1.5%**—settled trustlessly by Pyth Network's free on-chain price feeds.

---

## Quick Start (3 Steps)

### 1. Copy the free environment config
```bash
cp .env.example app/.env
```

### 2. Install everything & build the web app
```bash
npm install
npm run build
```

### 3. Run the web app locally
```bash
npm run dev
```
Open the local URL shown in your terminal (usually `http://localhost:5173`), click **Select Wallet**, connect Phantom or Solflare on **Devnet**, and try creating or staking in a Callout!

---

## Running Tests

| Command | What It Tests | Cost |
| :--- | :--- | :--- |
| `npm run test:app` | React UI integration tests, payout math, and Pyth price decoder (Vitest) | $0 |
| `npm run test:rust` | Pure Rust oracle parser & parimutuel math unit tests (`cargo test`) | $0 |
| `npm run test:contracts` | Full Solana smart contract tests on a local validator (`anchor test`) | $0 |
| `npm test` | Runs **all** of the above back-to-back | $0 |

---

## Project Map

- `programs/callout/` — The Solana smart contract (Rust + Anchor) that holds escrows, verifies Pyth prices, pays winners, and collects the 1.5% treasury fee.
- `tests/` — Automated smart contract tests & localnet Pyth oracle fixtures.
- `app/` — The web app (React + Vite + TypeScript + Tailwind CSS + Phantom/Solflare wallet connect).
- `docs/ARCHITECTURE.md` — Full system diagram, money flow, security model, and free-tier limits.
- `docs/DECISION-LOG.md` — Plain-English record of every technical & strategic choice.
- `narrative/PACKAGE.md` — One-liners, 3-sentence pitch, and launch tweet thread.
- `research/market-intel.md` — Q4 2026 Solana & Base market research.
