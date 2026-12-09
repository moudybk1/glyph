#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.foundry/bin:$PATH"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT_DIR/contracts/.env"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE. Copy contracts/.env.example to contracts/.env and populate PRIVATE_KEY." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

DEPLOYER_ADDR="${DEPLOYER_ADDRESS:-$(cast wallet address --private-key "$PRIVATE_KEY")}"
BAL=$(cast balance "$DEPLOYER_ADDR" --rpc-url "$QDAY_RPC_URL")
TUSD8_BAL=$(cast call "$TUSD8_ADDRESS" "balanceOf(address)(uint256)" "$DEPLOYER_ADDR" --rpc-url "$QDAY_RPC_URL" 2>/dev/null || echo "0")
echo "Deployer $DEPLOYER_ADDR balances:"
echo "  tQDAY: $BAL wei"
echo "  tUSD8: $TUSD8_BAL raw units (6 decimals)"

if [[ "$BAL" == "0" ]]; then
  echo "Deployer has 0 tQDAY. Claim gas tokens at https://faucet.qday.info/en first." >&2
  exit 1
fi

PRE_BLOCK=$(cast block-number --rpc-url "$QDAY_RPC_URL")

cd "$ROOT_DIR/contracts"
DEPLOY_OUT=$(forge script script/DeployGlyphRouter.s.sol --rpc-url "$QDAY_RPC_URL" --broadcast)
echo "$DEPLOY_OUT"

ROUTER_ADDR=$(echo "$DEPLOY_OUT" | grep "GlyphRouter deployed at:" | awk '{print $NF}' | tr -d '\r')
if [[ -z "$ROUTER_ADDR" ]]; then
  echo "Failed to extract deployed GlyphRouter address" >&2
  exit 1
fi

DEPLOY_BLOCK=$(python3 - "$ROOT_DIR/contracts/broadcast/DeployGlyphRouter.s.sol/44005/run-latest.json" "$PRE_BLOCK" <<'PY'
import json, pathlib, sys
p = pathlib.Path(sys.argv[1])
fallback = int(sys.argv[2])
try:
    data = json.loads(p.read_text(encoding="utf-8"))
    for r in data.get("receipts", []):
        bn = r.get("blockNumber")
        if bn:
            print(int(bn, 16) if isinstance(bn, str) and bn.startswith("0x") else int(bn))
            sys.exit(0)
except Exception:
    pass
print(fallback)
PY
)

python3 - "$ROOT_DIR/web/src/lib/networks.ts" "$ROUTER_ADDR" "$DEPLOY_BLOCK" <<'PY'
import pathlib, re, sys
p = pathlib.Path(sys.argv[1])
addr = sys.argv[2]
deploy_block = int(sys.argv[3])
txt = p.read_text(encoding="utf-8")
updated = re.sub(
    r"(export const QDAY_AEVUM_TESTNET: NetworkProfile = \{[\s\S]*?routerAddress:\s*)(ZERO_ADDRESS|'0x[0-9a-fA-F]{40}')",
    rf"\1'{addr}'",
    txt,
    count=1,
)
updated = re.sub(
    r"(export const QDAY_AEVUM_TESTNET: NetworkProfile = \{[\s\S]*?deployBlock:\s*)(\d+)",
    rf"\g<1>{deploy_block}",
    updated,
    count=1,
)
p.write_text(updated, encoding="utf-8")
print(f"Updated QDAY_AEVUM_TESTNET.routerAddress = {addr} (deployBlock = {deploy_block})")
PY

echo "Attempting Blockscout source verification on QDay Aevum Explorer..."
if forge verify-contract \
  --chain-id 44005 \
  --verifier blockscout \
  --verifier-url "https://explorer-test.qday.info/api/" \
  --evm-version shanghai \
  --num-of-optimizations 200 \
  --compiler-version 0.8.24 \
  --watch \
  "$ROUTER_ADDR" \
  src/GlyphRouter.sol:GlyphRouter; then
  echo "Verified GlyphRouter at https://explorer-test.qday.info/address/$ROUTER_ADDR"
else
  echo "Warning: Automatic Blockscout verification did not complete. You can verify manually on https://explorer-test.qday.info/address/$ROUTER_ADDR" >&2
fi
