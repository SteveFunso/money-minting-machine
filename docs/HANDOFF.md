# CALLOUT — Plain-English Founder Handoff Guide

Welcome to your product! This document is written in plain English with zero unexplained tech jargon. You do not need to read any code to run, monitor, or scale **CALLOUT**.

---

## 1. What You Built

You built **CALLOUT** (*"Put your money where your mouth is, and take theirs"*), a live web app on the Solana blockchain where anyone can turn a price prediction into a timed cash pot in ten seconds. Users pick **YES** or **NO** on live crypto prices (like *"SOL closes above $75 in 1 hour?"*) and lock their SOL into a public digital vault that nobody—not even you—can steal or rig. When the timer ends, an independent public price feed (Pyth Network) decides the winner automatically, and winners split the losers' money proportionally. Every time a match settles, the code automatically sends **1.5%** to your treasury vault and **0.5%** straight to whoever created the match—giving influencers a built-in paycheck to promote your app for free. The entire stack runs with zero servers, zero databases, and **$0.00/month** in hosting costs.

---

## 2. How It Makes Money

Here is the exact money flow, step by step:

1. **Someone starts a match (the "Host"):** Say a trader on X creates a Callout: *"SOL above $75 in 1 hour?"* and drops the link under a heated crypto argument.
2. **Players pick sides:** People click the link, connect their Phantom wallet, and stake SOL on **YES** or **NO**. Suppose YES gets **6 SOL** and NO gets **4 SOL** (total pot = **10 SOL**). All 10 SOL sits inside a locked digital escrow vault created just for that match.
3. **Timer ends & Pyth checks the price:** After 1 hour, anyone clicks **Settle**. The Solana program checks the official live Pyth Network price. Suppose SOL is **$76** — **YES wins!**
4. **Automatic 3-way split happens in under 1 second:**
   - **1.5% (0.15 SOL)** automatically drops into **your Treasury Vault** (this is your profit!).
   - **0.5% (0.05 SOL)** automatically lands in the **Host's wallet** (this rewards them for bringing players!).
   - **98.0% (9.80 SOL)** stays unlocked for the **YES winners** to click **Claim** and split proportionally.
5. **Safety rule (one-sided matches):** If nobody bets on the opposite side (e.g., 5 SOL on YES, 0 SOL on NO), the app charges **0% fee** and refunds everyone 100% of their SOL.
6. **You withdraw your profit:** Whenever you want, open the **Admin** tab using your wallet and click **Withdraw SOL to Admin Wallet** to move your collected SOL into your personal wallet.

**Revenue Math at a Glance (at 1.5% protocol fee):**
- **$10,000/day** in matches → **$150/day** (~$4,500/month)
- **$200,000/day** in matches → **$3,000/day** (~$1.1M/year)
- **$18.5M/day** in matches → **$277,500/day** (**~$100M/year**)

---

## 3. How to Deploy to Mainnet

Your app is **already live on Solana Devnet (free test mode)** at https://callout-solana.vercel.app. When you are ready to switch to real SOL on Mainnet, copy-paste these commands one at a time in your terminal:

**Step 1 — Open your project folder:**
```bash
cd "/Users/stephenadegbola/Documents/Self/Money Minting"
```

**Step 2 — Use the built-in $0.00 zero-signup Mainnet RPC (`https://solana-rpc.publicnode.com`)** — already configured as the default in `deploy-mainnet.sh`! *(You do NOT need to pay $49/mo for Helius. Optional free personal key later: Alchemy Free Tier at https://dashboard.alchemy.com.)*

**Step 3 — Fund your admin wallet with `1.20 SOL` (real SOL):**
```bash
solana-keygen pubkey ~/.config/solana/id.json
```
*(Send `1.20 SOL` to the address printed above from Phantom or Coinbase. ~0.71 SOL is a recoverable deposit for storing your program on Solana.)*

**Step 4 — Run the safe dry-run first (spends 0 SOL):**
```bash
./scripts/deploy-mainnet.sh --dry-run
```

**Step 5 — Go live on Mainnet!**
```bash
./scripts/deploy-mainnet.sh --confirm-mainnet
```
That single command deploys your smart contract, initializes your 1.5% / 0.5% fee rules on Mainnet, deploys the updated website to https://callout-solana.vercel.app, and verifies everything is online.

---

## 4. How to Use the Product

1. **Open the App:** Go to https://callout-solana.vercel.app.
   > `[Screenshot Placeholder: Homepage showing the live Pyth SOL/BTC/ETH price bar at the top and Live Arena cards below]`
2. **Connect Your Wallet:** Click the green **Select Wallet** button in the top-right corner and choose **Phantom** or **Solflare**.
3. **Create a Callout (Earn 0.5%):** Click the green **Start a Callout** button → pick **Solana (SOL)** → enter a target price (e.g., `$75`) → write a catchy headline → pick a timer (`15 Mins`, `1 Hour`, or `24 Hours`) → click **Launch Callout On-Chain** and approve in Phantom.
   > `[Screenshot Placeholder: Create Callout modal with SOL/USD live price, target input, and 0.50% host cut banner]`
4. **Share It on X:** Click the little **Share** icon on your new card. It opens X with a pre-written dare and direct link to your duel.
5. **Stake YES or NO:** Click **Pick YES or NO** on any live card → select your side → pick a quick amount (`0.05`, `0.1`, `0.5`, `1 SOL`) → check your live payout multiplier → click **Lock SOL** and approve in Phantom.
   > `[Screenshot Placeholder: Stake modal showing YES/NO selector, estimated payout multiplier, and fee breakdown]`
6. **Settle & Claim Winnings:** Once the timer hits `Ended`, anyone can click **Settle Now** (reads Pyth automatically). Winners then click **Claim** either on the card or under the **My Positions** tab to pull SOL straight into their wallet.
   > `[Screenshot Placeholder: My Positions view showing a green "Claim" button next to a winning Callout]`
7. **Withdraw Your Revenue (Founder Only):** When connected with your Admin wallet, a gold **Admin** tab appears in the top navbar. Click **Admin** → click **Max** → click **Withdraw SOL to Admin Wallet** → approve in Phantom.
   > `[Screenshot Placeholder: Admin Treasury dashboard displaying Available to Withdraw, Lifetime Protocol Revenue, and Emergency Pause toggle]`

---

## 5. Where the Money Goes

| Recipient | Exact Share | Wallet / Vault Address | Where to Check Live |
| :--- | :---: | :--- | :--- |
| **Your Protocol Treasury** | **1.50%** of every 2-sided pot | **Devnet Treasury PDA:** `4xvzHmszrLo35ag2n2edDCuFj7Vwdeint6GL3YuqWwA` *(Mainnet PDA printed automatically on launch)* | Open **Admin** tab in the app, OR check `https://solscan.io/account/<TREASURY_PDA>` |
| **Your Personal Admin Wallet** | Receives SOL whenever you click **Withdraw** | `E55bvuCVWoVrTRCedqwJS3s6HHfGovbMc5sfui3BTSR9` *(or your chosen mainnet wallet)* | Open Phantom wallet or `https://solscan.io/account/<ADMIN_WALLET>` |
| **Match Creator (Host)** | **0.50%** of every 2-sided pot | Sent automatically to whoever created that Callout | Visible in the settlement transaction on Solscan |
| **Winning Players** | **98.00%** of the pot | Held inside each match's isolated `ArenaVault` PDA until claimed | Click **Verify Escrow on Solscan** inside any duel modal |

*Important guarantee:* Your Admin wallet can **only** withdraw from the Treasury Vault. The smart contract makes it mathematically impossible for you (or a hacker) to withdraw players' active bets.

---

## 6. What to Do If Something Breaks

Here are the 5 most likely hiccups and the exact command to fix each one:

1. **Problem: The website says *"Free Solana RPC rate limit reached"* or arenas stop loading.**
   - *Why:* Too many visitors are hitting the free RPC endpoint at once.
   - *Fix:* Grab a free backup RPC URL from Helius (https://dev.helius.xyz) or QuickNode, update `VITE_SOLANA_RPC_URL` in `.env`, and redeploy just the frontend:
     ```bash
     set -a && source .env && set +a && (cd app && npx -y vercel deploy --prod --yes --name callout-solana --token "$VERCEL_TOKEN" -b VITE_SOLANA_CLUSTER="$VITE_SOLANA_CLUSTER" -b VITE_SOLANA_RPC_URL="$VITE_SOLANA_RPC_URL" -b VITE_CALLOUT_PROGRAM_ID="$VITE_CALLOUT_PROGRAM_ID" -b VITE_ADMIN_WALLET="$VITE_ADMIN_WALLET")
     ```

2. **Problem: A match timer ended, but clicking "Settle" says *"Pyth oracle price is stale."***
   - *Why:* You created a BTC or ETH match whose free sponsored Pyth account hasn't updated in the last 5 minutes (`SOL/USD` updates every ~15–30s, so feature `SOL/USD` first!).
   - *Fix:* Either increase `Max Oracle Age` slightly (up to `3600` seconds) in the **Admin** tab, OR wait for the 24-hour safety timer so anyone can click **Trigger 100% Emergency Refund** and nobody loses a cent.

3. **Problem: You spot a bug or unexpected behavior on Mainnet and want to halt new bets immediately.**
   - *Why:* You want time to inspect without risking any new user funds.
   - *Fix:* Open https://callout-solana.vercel.app → **Admin** tab → click **Emergency Pause**. New matches and bets stop immediately, while existing players can still settle and withdraw safely.

4. **Problem: A front-end update broke the website layout or wallet button.**
   - *Why:* A bad push to Vercel.
   - *Fix:* Instantly roll back to the previous working version in 5 seconds:
     ```bash
     set -a && source .env && set +a && npx -y vercel ls callout-solana --token "$VERCEL_TOKEN"
     # Copy the previous healthy URL from that list, then run:
     npx -y vercel rollback <PREVIOUS_URL> --yes --token "$VERCEL_TOKEN"
     ```

5. **Problem: Phantom shows a red *"This site may be malicious"* warning to new users.**
   - *Why:* Brand-new crypto domains get auto-flagged by Blowfish until verified.
   - *Fix:* Email `review@blowfish.xyz` with your URL (`https://callout-solana.vercel.app`), your Program ID (`64auQK2s5USoGmyJqTaxKY6LKPhR1XF3eXwC5EUwvaqE`), and a 2-sentence description of your open-source parimutuel escrow app. Usually cleared in 24–72 hours for free.

---

## 7. How to Add a Feature

You never have to edit code by hand. Everything lives cleanly in two places:
- **Blockchain rules & money math:** `programs/callout/src/lib.rs` (Rust/Anchor)
- **Website look, buttons, and screens:** `app/src/components/` (React + Tailwind)

When you want a new feature, open Claude Code / Antigravity inside this folder and copy-paste a prompt like:
- *UI tweak:* `"In app/src/components/ArenaCard.tsx, add a live 'Hot Pot' flame badge whenever total pool exceeds 5 SOL. Run npm --prefix app test and npm --prefix app run build to prove it works, then deploy to Vercel."`
- *New asset:* `"Add JUP/USD Pyth feed to SUPPORTED_ASSETS in app/src/lib/constants.ts, verify the sponsored Pyth account is fresh on Solana mainnet first, run all tests, and update the app."`
- *Smart contract change:* `"Add a leaderboard event field to programs/callout/src/lib.rs, run npm test (Rust + Anchor + Vitest), and show me all tests passing before touching Devnet."`

---

## 8. The Free-Tier Limits You're Running On

| Free Service | Current Cost | Free Limit | What Breaks First? | Upgrade & Exact Cost |
| :--- | :---: | :--- | :--- | :--- |
| **Helius Solana RPC** | **$0/mo** | 1,000,000 credits/mo (10 req/sec) | **Breaks #1** around ~3,000–5,000 daily visitors (site shows "rate limit reached"). | Helius Developer Plan: **$49/mo** (10M credits, 50 req/sec) — easily covered once you make $500+/mo. |
| **Vercel Hobby Hosting** | **$0/mo** | 100 GB bandwidth/mo | **Breaks #2** around ~100,000 monthly page loads. | Switch to **Cloudflare Pages Free** (unlimited bandwidth, **$0/mo**) or Vercel Pro (**$20/mo**). |
| **On-Chain Arena Loading (`getProgramAccounts`)** | **$0/mo** | Works fast up to ~1,000–2,000 total arenas | **Breaks #3** — homepage loads slower as thousands of old finished duels pile up. | Add a free **Supabase** or **Cloudflare D1** read-cache indexer (**$0–$25/mo**). |
| **Pyth On-Chain Feeds** | **$0/mo** | Unlimited reads of sponsored feeds (`SOL/USD`) | **Breaks #4** if you want 100+ long-tail memecoin feeds that aren't auto-cranked. | Free Cloudflare Worker pulling Pyth Hermes updates on demand (**$0–$5/mo**). |
| **GitHub Actions CI** | **$0/mo** | 2,000 test minutes/mo | Rarely hit (each push uses ~2 minutes). | GitHub Team ($4/mo) only when hiring developers. |

---

## 9. The $100M Path

| Revenue Milestone | Daily Pot Volume Needed (at 1.5%) | What Changes Architecturally | AI-Assisted (You Solo) vs. Needs a Human |
| :--- | :---: | :--- | :--- |
| **$100K / yr** *(~$8.3K/mo)* | ~$18,500 / day | Upgrade to $49/mo Helius RPC; add custom domain (`callout.gg`); ship X-friendly OpenGraph preview cards so every shared link looks awesome in replies. | **100% AI-assisted solo.** Spend 80% of your time recruiting 20 Crypto Twitter loudmouths to host Callouts and collect their 0.5% cut. |
| **$1M / yr** *(~$83K/mo)* | ~$185,000 / day | Add **Solana Blinks** (let people bet directly inside an X tweet without leaving Twitter!); add a lightweight PostgreSQL/Supabase indexer for instant leaderboards & history; add 10+ top Solana token feeds. | **Code stays mostly AI-assisted**, BUT hire **2 humans**: (1) an independent **Solana security auditor** ($15K–$30K, one-time, paid from revenue) so whales trust big pots, and (2) a part-time **community/KOL manager**. |
| **$10M / yr** *(~$833K/mo)* | ~$1.85M / day | Launch multi-outcome arenas (e.g., 4-way tournaments), creator tournaments, dedicated RPC cluster, mobile PWA / Solana Seeker dApp Store app, and formal legal entity + geo-fencing middleware. | **Needs a small core team (3–5 humans):** 1 senior Solana/Rust lead, 1 legal/compliance counsel (crucial at this volume!), 1 growth/KOL partnerships lead. AI accelerates shipping 5x. |
| **$100M / yr** *(~$8.3M/mo)* | ~$18.5M / day *(smaller than Polymarket or Pump.fun today)* | Expand beyond crypto prices into **live sports, esports, streamer duels, and pop-culture events** via permissionless oracle adapters; optionally launch a fair-launch protocol token where 50% of treasury revenue buys back & burns tokens (matching Pump.fun & ORE's valuation flywheel). | **Full company (10–20 humans):** Regulatory/licensing counsel, institutional BD, 24/7 SRE/security team, and global creator network ops. |

---

## 10. The 3 Things to Watch Every Day

Check these three numbers every morning (takes 2 minutes total):

1. **Treasury Vault Balance & Daily Volume**
   - *Where to see it:* Open https://callout-solana.vercel.app → **Admin** tab (or bookmark `https://solscan.io/account/<YOUR_TREASURY_PDA>`).
   - *Red flag:* 0 new arenas created for 48 hours straight → means your X host pipeline stalled; DM 5 active Solana traders and challenge them to host a 1-hour SOL duel for their followers.
2. **Two-Sided Match Fill Rate (% of pots with bets on BOTH YES and NO)**
   - *Where to see it:* Scan the **Live Arenas** feed on the homepage (look for yellow *"Needs opponent"* warnings).
   - *Red flag:* More than 50% of matches ending up one-sided (refunded) → means too many empty rooms are splitting attention. Focus everyone into 1–2 featured hourly SOL matches and seed a small 0.05 SOL bet on the under-backed side to spark action.
3. **Live Pyth Feed Freshness & RPC Health**
   - *Where to see it:* The top **Live On-Chain Pyth Feeds** bar on https://callout-solana.vercel.app + your Helius dashboard (`dev.helius.xyz`).
   - *Red flag:* `SOL/USD` shows `"stale"` (>300s) OR your Helius monthly credit meter crosses **80% (800K / 1M credits)** → upgrade Helius to the $49/mo tier before users ever see a rate-limit error!
