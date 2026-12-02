#!/usr/bin/env bash
# ==============================================================================
# CALLOUT — Mainnet Deployment Script (Solana Mainnet-Beta + Vercel Free Tier)
#
# USAGE:
#   ./scripts/deploy-mainnet.sh --dry-run           # Safe preview (spends 0 SOL)
#   ./scripts/deploy-mainnet.sh --confirm-mainnet   # Live mainnet launch
#
# ==============================================================================
# ROLLBACK PLAN (Read this if anything ever goes wrong on Mainnet!)
# ==============================================================================
# 1. EMERGENCY PAUSE (Instant, keeps user claims/refunds 100% open):
#    - Open https://callout-solana.vercel.app -> Admin tab -> click "Emergency Pause"
#      (Stops new Callouts and new stakes immediately; existing pots can still settle & claim!)
#
# 2. ROLL BACK FRONT-END UI (Instant, $0):
#    - List recent Vercel deployments:
#        set -a && source .env && set +a
#        npx -y vercel ls callout-solana --token "$VERCEL_TOKEN"
#    - Roll back to the previous healthy deployment URL:
#        npx -y vercel rollback <PREVIOUS_DEPLOYMENT_URL> --yes --token "$VERCEL_TOKEN"
#
# 3. UPGRADE OR RECOVER SMART CONTRACT (Solana BPF Loader):
#    - To ship a bug fix without changing the Program ID:
#        anchor build
#        solana program deploy target/deploy/callout.so \
#          --program-id target/deploy/callout-keypair.json \
#          --url "$SOLANA_MAINNET_RPC_URL"
#    - To permanently sunset the program (ONLY after all users have claimed their pots)
#      and recover your ~0.70 SOL deployment rent deposit back to your wallet:
#        solana program close <PROGRAM_ID> --bypass-warning --url "$SOLANA_MAINNET_RPC_URL"
# ==============================================================================

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

export PATH="$HOME/.local/bin:$HOME/.local/share/solana/install/active_release/bin:$HOME/.cargo/bin:$PATH"

DRY_RUN=false
CONFIRMED=false

for arg in "$@"; do
  case "$arg" in
    --dry-run)
      DRY_RUN=true
      ;;
    --confirm-mainnet)
      CONFIRMED=true
      ;;
    *)
      echo "Unknown flag: $arg"
      echo "Usage: ./scripts/deploy-mainnet.sh --dry-run | --confirm-mainnet"
      exit 1
      ;;
  esac
done

if [ "$DRY_RUN" = false ] && [ "$CONFIRMED" = false ]; then
  echo "SAFETY STOP: Mainnet deployment spends real SOL for program rent (~0.71 SOL)."
  echo "  1) Preview safely first:   ./scripts/deploy-mainnet.sh --dry-run"
  echo "  2) Deploy for real:        ./scripts/deploy-mainnet.sh --confirm-mainnet"
  exit 1
fi

echo "=================================================================="
if [ "$DRY_RUN" = true ]; then
  echo "  CALLOUT MAINNET DEPLOYMENT — DRY-RUN MODE (ZERO SOL SPENT)"
else
  echo "  CALLOUT MAINNET DEPLOYMENT — LIVE EXECUTION"
fi
echo "=================================================================="

# 1. Load .env cleanly without printing secrets
if [ ! -f ".env" ]; then
  echo "ERROR: .env file not found in $ROOT_DIR."
  echo "Copy .env.example to .env and fill in SOLANA_MAINNET_RPC_URL and VERCEL_TOKEN."
  exit 1
fi

set -a
# shellcheck disable=SC1091
source ".env"
set +a

MAINNET_RPC="${SOLANA_MAINNET_RPC_URL:-https://api.mainnet-beta.solana.com}"
KEYPAIR_PATH="${SOLANA_KEYPAIR_PATH:-$HOME/.config/solana/id.json}"
KEYPAIR_PATH="${KEYPAIR_PATH/#\~/$HOME}"
PROGRAM_KEYPAIR="$ROOT_DIR/target/deploy/callout-keypair.json"
PROGRAM_SO="$ROOT_DIR/target/deploy/callout.so"
MIN_REQUIRED_SOL="1.20"

# 2. Check required local tools & files
for cmd in solana anchor node npm npx; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "ERROR: Required command '$cmd' is not installed or not on PATH."
    exit 1
  fi
done

if [ ! -f "$KEYPAIR_PATH" ]; then
  echo "ERROR: Admin/Deployer keypair not found at $KEYPAIR_PATH"
  exit 1
fi

if [ ! -f "$PROGRAM_KEYPAIR" ]; then
  echo "ERROR: Program keypair not found at $PROGRAM_KEYPAIR. Run 'anchor build' first."
  exit 1
fi

if [ ! -f "$PROGRAM_SO" ]; then
  echo "ERROR: Compiled binary not found at $PROGRAM_SO. Run 'anchor build' first."
  exit 1
fi

if [ -z "${VERCEL_TOKEN:-}" ]; then
  echo "ERROR: VERCEL_TOKEN is missing in .env (required to deploy frontend)."
  exit 1
fi

ADMIN_PUBKEY="$(solana-keygen pubkey "$KEYPAIR_PATH")"
PROGRAM_ID="$(solana-keygen pubkey "$PROGRAM_KEYPAIR")"
SO_BYTES="$(stat -f%z "$PROGRAM_SO" 2>/dev/null || stat -c%s "$PROGRAM_SO")"

echo "[Check 1/6] Configuration Summary"
echo "  Network:          Solana mainnet-beta"
echo "  Mainnet RPC:      $(echo "$MAINNET_RPC" | sed 's/api-key=[^&]*/api-key=***REDACTED***/')"
echo "  Admin Wallet:     $ADMIN_PUBKEY"
echo "  Program ID:       $PROGRAM_ID"
echo "  Binary Size:      $SO_BYTES bytes (~0.71 SOL recoverable rent)"
echo "  Vercel Token:     present (redacted)"

echo ""
echo "[Check 2/6] Checking Admin Wallet Mainnet Balance..."
if BALANCE_OUT="$(solana balance "$ADMIN_PUBKEY" --url "$MAINNET_RPC" 2>/dev/null)"; then
  BALANCE_NUM="$(echo "$BALANCE_OUT" | awk '{print $1}')"
  echo "  Current Mainnet Balance: $BALANCE_OUT (recommended minimum: $MIN_REQUIRED_SOL SOL)"
else
  BALANCE_OUT="Unavailable on public RPC (set free Helius SOLANA_MAINNET_RPC_URL in .env)"
  BALANCE_NUM="0"
  echo "  Current Mainnet Balance: $BALANCE_OUT"
fi

if [ "$DRY_RUN" = true ]; then
  echo ""
  echo "[Dry-Run 3/6] Would verify compiled binary & sync IDL to app/src/idl/callout.json"
  echo "  CMD: cp target/idl/callout.json app/src/idl/callout.json"

  echo ""
  echo "[Dry-Run 4/6] Would deploy Anchor program to Solana Mainnet-Beta"
  echo "  CMD: solana program deploy target/deploy/callout.so --program-id target/deploy/callout-keypair.json --url <MAINNET_RPC> --keypair $KEYPAIR_PATH --commitment confirmed"

  echo ""
  echo "[Dry-Run 5/6] Would initialize ProtocolConfig on Mainnet (1.5% treasury, 0.5% host, 300s Pyth age, 60s min duration, 24h refund grace)"
  echo "  CMD: SOLANA_RPC_URL=<MAINNET_RPC> SOLANA_KEYPAIR_PATH=$KEYPAIR_PATH npx ts-node scripts/init-config.ts --cluster mainnet-beta"

  echo ""
  echo "[Dry-Run 6/6] Would deploy React/Vite frontend to Vercel Production pointing to Mainnet"
  echo "  CMD: (cd app && npx -y vercel deploy --prod --yes --name callout-solana --token <VERCEL_TOKEN> -b VITE_SOLANA_CLUSTER=mainnet-beta -b VITE_SOLANA_RPC_URL=<MAINNET_RPC> -b VITE_CALLOUT_PROGRAM_ID=$PROGRAM_ID -b VITE_ADMIN_WALLET=$ADMIN_PUBKEY)"
  echo "  VERIFY: curl -sI https://callout-solana.vercel.app (expect HTTP/2 200)"

  echo ""
  echo "=================================================================="
  echo "  DRY-RUN PASSED! All checks, tools, keys, and binaries are ready."
  echo "  Nothing was deployed and 0 SOL was spent."
  echo "=================================================================="
  exit 0
fi

# Live mainnet balance check
IS_ENOUGH="$(node -e "console.log(Number('${BALANCE_NUM}') >= Number('${MIN_REQUIRED_SOL}') ? 'yes' : 'no')")"
if [ "$IS_ENOUGH" != "yes" ]; then
  echo "ERROR: Insufficient Mainnet SOL ($BALANCE_OUT). Fund $ADMIN_PUBKEY with at least $MIN_REQUIRED_SOL SOL first."
  exit 1
fi

echo ""
echo "[Step 3/6] Syncing IDL & running frontend unit tests..."
cp target/idl/callout.json app/src/idl/callout.json
npm --prefix app test

echo ""
echo "[Step 4/6] Deploying CALLOUT program to Solana Mainnet-Beta..."
solana program deploy "$PROGRAM_SO" \
  --program-id "$PROGRAM_KEYPAIR" \
  --url "$MAINNET_RPC" \
  --keypair "$KEYPAIR_PATH" \
  --commitment confirmed

echo ""
echo "[Step 5/6] Initializing ProtocolConfig on Solana Mainnet-Beta..."
SOLANA_RPC_URL="$MAINNET_RPC" SOLANA_KEYPAIR_PATH="$KEYPAIR_PATH" \
  npx ts-node scripts/init-config.ts --cluster mainnet-beta

echo ""
echo "[Step 6/6] Deploying production front-end to Vercel Free Tier..."
(
  cd app
  npx -y vercel deploy --prod --yes --name callout-solana --token "$VERCEL_TOKEN" \
    -b VITE_SOLANA_CLUSTER=mainnet-beta \
    -b "VITE_SOLANA_RPC_URL=$MAINNET_RPC" \
    -b "VITE_CALLOUT_PROGRAM_ID=$PROGRAM_ID" \
    -b "VITE_ADMIN_WALLET=$ADMIN_PUBKEY"
)

echo ""
echo "[Verification] Checking live front-end HTTP status & on-chain program..."
HTTP_STATUS="$(curl -s -o /dev/null -w "%{http_code}" https://callout-solana.vercel.app)"
echo "  Front-end HTTP Status: $HTTP_STATUS (https://callout-solana.vercel.app)"
solana program show "$PROGRAM_ID" --url "$MAINNET_RPC"

echo ""
echo "=================================================================="
echo "  MAINNET LAUNCH COMPLETE!"
echo "  Live App:   https://callout-solana.vercel.app"
echo "  Program ID: $PROGRAM_ID"
echo "  Solscan:    https://solscan.io/account/$PROGRAM_ID"
echo "=================================================================="
