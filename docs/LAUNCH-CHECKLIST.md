# CALLOUT — Mainnet Launch Checklist

Complete every box in order before running `./scripts/deploy-mainnet.sh --confirm-mainnet`.

---

## 1. Wallet & Gas Funding (Exact Amount Required)

- [ ] **Decide your Mainnet Admin Wallet:**
  - Option A (Easiest): Use your existing local deployer wallet (`E55bvuCVWoVrTRCedqwJS3s6HHfGovbMc5sfui3BTSR9`) and import its keypair into Phantom so you can click **Withdraw** in the Admin tab.
  - Option B (Best Security): Generate a brand-new hardware/Phantom wallet, export its keypair JSON safely (never commit to Git!), and set `SOLANA_KEYPAIR_PATH` in `.env`.
- [ ] **Fund your Mainnet Admin Wallet with `1.20 SOL` (~$86 at $72/SOL):**
  - `~0.71 SOL` — One-time **recoverable** Solana rent deposit for `callout.so` (272 KB). *(If you ever close the program, Solana gives this SOL back!)*
  - `~0.01 SOL` — `initialize_config` rent + `TreasuryVault` rent cushion + transaction fees.
  - `~0.20 SOL` — Seed 2–3 exciting opening Callout pots (e.g., 0.05–0.10 SOL each) so Day-1 visitors never see an empty room.
  - `~0.28 SOL` — Buffer for future upgrades or creating flagship pots.
  - *How to get it cheaply or free:* Buy SOL directly on Coinbase/Kraken/Phantom with lowest fees (~0.1%–0.5%), OR apply for **Superteam / Solana Foundation micro-grants** ($500–$2,500 free for live Solana apps with working Devnet MVPs!).

---

## 2. $0.00 Zero-Signup Mainnet RPC Setup (No Paid Helius Plan Needed!)

- [ ] **Skip Helius's paid $49/mo onboarding screen!** Because CALLOUT reads Arenas via deterministic `getMultipleAccounts` (not `getProgramAccounts`), it runs **100% free with zero signup and zero credit card** on **PublicNode**:
  ```env
  SOLANA_MAINNET_RPC_URL=https://solana-rpc.publicnode.com
  SOLANA_KEYPAIR_PATH=~/.config/solana/id.json
  VITE_SOLANA_CLUSTER=mainnet-beta
  VITE_SOLANA_RPC_URL=https://solana-rpc.publicnode.com
  VITE_CALLOUT_PROGRAM_ID=64auQK2s5USoGmyJqTaxKY6LKPhR1XF3eXwC5EUwvaqE
  VITE_ADMIN_WALLET=<YOUR_MAINNET_ADMIN_PUBKEY>
  ```
  *(Optional free upgrade later: **Alchemy Free Tier** at https://dashboard.alchemy.com gives 300M free compute units/mo with no credit card required.)*
- [ ] **Run the safe dry-run first:**
  ```bash
  ./scripts/deploy-mainnet.sh --dry-run
  ```
  Verify every check passes and your Mainnet balance shows `>= 1.20 SOL`.

---

## 3. Wallet Switch & Security Hygiene

- [ ] **Switch Phantom / Solflare out of Devnet:** Open Phantom → Settings → Developer Settings → turn **OFF** Testnet Mode so you are connected to **Solana Mainnet**.
- [ ] **Disconnect any Devnet test wallets** from `https://callout-solana.vercel.app` and reconnect with your real Mainnet wallet.
- [ ] **Submit Domain Whitelist to Blowfish / Phantom (Free, prevents scary red warning popups):**
  - Email `review@blowfish.xyz` (or submit via Phantom's dApp verification form) with `https://callout-solana.vercel.app`, your GitHub repo/open-source note, and your Program ID `64auQK2s5USoGmyJqTaxKY6LKPhR1XF3eXwC5EUwvaqE`.
- [ ] **Back up your two critical keypair files offline** (USB drive or password manager — NEVER upload to GitHub or Google Drive):
  1. `~/.config/solana/id.json` (your Admin wallet that withdraws treasury revenue)
  2. `target/deploy/callout-keypair.json` (your Program ID keypair)

---

## 4. Launch Day Execution & First Live Pot

- [ ] **Run the live deployment:**
  ```bash
  ./scripts/deploy-mainnet.sh --confirm-mainnet
  ```
- [ ] **Smoke-test with a real micro-pot (0.02 SOL):** Create one 15-minute `SOL/USD` Callout, stake 0.01 SOL on YES from Wallet A and 0.01 SOL on NO from Wallet B, settle it via Pyth after 15 minutes, verify `TreasuryVault` received `0.0003 SOL` (1.5%), and verify the Admin tab displays your balance cleanly.
- [ ] **Seed 2 flagship Callouts before tweeting** (e.g., *"SOL closes above $75 by midnight?"* with 0.1 SOL on YES, and *"SOL drops below $70 in 1 hour?"* with 0.05 SOL on NO) so the very first visitor sees live action and attractive odds multipliers.

---

## 5. Social & Community Placeholders (Fill In Before Posting)

- [ ] **X (Twitter) Account:** `@______________________` *(Warm up with 3–5 days of replies before posting your launch thread from [PACKAGE.md](file:///Users/stephenadegbola/Documents/Self/Money%20Minting/narrative/PACKAGE.md))*
- [ ] **Telegram / Discord Community Link:** `https://t.me/______________________`
- [ ] **Custom Domain (Optional later — $10/yr):** `https://callout.____` *(Current free URL: `https://callout-solana.vercel.app`)*
- [ ] **Support / Contact Email:** `______________________`

---

## 6. The ONE Thing to Screenshot for Your Community Launch Post

> **Take a clean desktop screenshot of your live flagship Callout card on `https://callout-solana.vercel.app` right after seeding it, showing:**
> 1. The **Live On-Chain Pyth Ticker** at the top (`SOL/USD $72.xx · 15s ago`),
> 2. The **emerald YES vs. crimson NO tug-of-war bar** with a real live SOL pot and payout multiplier (e.g., `NO 2.94x est.`), and
> 3. The gold badge **`No House Edge · 0.50% Automatic Host Cut`**.
>
> Attach that ONE screenshot to Tweet #1 of your 5-tweet launch thread in [PACKAGE.md](file:///Users/stephenadegbola/Documents/Self/Money%20Minting/narrative/PACKAGE.md), and reply to Tweet #5 with the direct Solscan link to your escrow vault so skeptical traders can verify in 2 seconds that nobody can touch the pot.
