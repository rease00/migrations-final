#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────
# move-gcp-secrets.sh
# Moves GCP API keys from wrangler vars to wrangler secrets.
# Run once before first production deploy, or whenever keys rotate.
#
# Usage:
#   chmod +x scripts/move-gcp-secrets.sh
#   ./scripts/move-gcp-secrets.sh          # default env (default)
#   ./scripts/move-gcp-secrets.sh staging  # staging env
#   ./scripts/move-gcp-secrets.sh production
# ─────────────────────────────────────────────────────────────────────
set -euo pipefail

ENV="${1:-default}"

echo "╔══════════════════════════════════════════════════════╗"
echo "║  V-Flow AI — Move GCP API Keys to Wrangler Secrets  ║"
echo "╚══════════════════════════════════════════════════════╝"
echo ""
echo "Target environment: ${ENV}"
echo ""

# Each entry is "SECRET_NAME:human_description"
declare -a SECRETS=(
  "GCP_PROJECT_1_API_KEY:GCP Project 1 API Key (us-central1)"
  "GCP_PROJECT_2_API_KEY:GCP Project 2 API Key (europe-west1)"
  "GCP_PROJECT_3_API_KEY:GCP Project 3 API Key (asia-east1)"
)

ENV_FLAG=""
if [ "$ENV" != "default" ]; then
  ENV_FLAG="--env $ENV"
fi

SUCCESS=0
FAIL=0

for entry in "${SECRETS[@]}"; do
  IFS=':' read -r NAME DESC <<< "$entry"
  echo "── Setting secret: ${NAME}"
  echo "   Description: ${DESC}"
  if npx wrangler secret put "$NAME" $ENV_FLAG; then
    echo "   ✅ ${NAME} set successfully"
    ((SUCCESS++))
  else
    echo "   ❌ Failed to set ${NAME}"
    ((FAIL++))
  fi
  echo ""
done

echo "════════════════════════════════════════════════════════"
echo "Done. Success: ${SUCCESS}  Failed: ${FAIL}"
echo ""

if [ "$FAIL" -gt 0 ]; then
  echo "⚠️  Some secrets failed. Re-run for any that failed."
  exit 1
fi

echo "Next steps:"
echo "  1. Remove the GCP API key lines from wrangler.jsonc vars (already done by migration script)."
echo "  2. Run: npx wrangler deploy --env ${ENV}"
echo "  3. Verify with: npx wrangler secret list ${ENV}"
