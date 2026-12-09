#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.foundry/bin:$PATH"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANVIL_PORT="${ANVIL_PORT:-8546}"
ANVIL_URL="http://127.0.0.1:${ANVIL_PORT}"

anvil --port "$ANVIL_PORT" --silent &
ANVIL_PID=$!
trap 'kill "$ANVIL_PID" 2>/dev/null || true' EXIT

# Wait for Anvil RPC to be ready
for _ in $(seq 1 30); do
  if cast chain-id --rpc-url "$ANVIL_URL" >/dev/null 2>&1; then
    break
  fi
  sleep 0.2
done

cd "$ROOT_DIR/contracts"
DEPLOY_OUT=$(forge script script/DeployLocalDemo.s.sol --rpc-url "$ANVIL_URL" --broadcast)
TOKEN_ADDR=$(echo "$DEPLOY_OUT" | grep "MockTUSD8 deployed at:" | awk '{print $NF}' | tr -d '\r')
ROUTER_ADDR=$(echo "$DEPLOY_OUT" | grep "GlyphRouter deployed at:" | awk '{print $NF}' | tr -d '\r')

echo "Anvil E2E targets: token=$TOKEN_ADDR router=$ROUTER_ADDR"

cd "$ROOT_DIR/web"
ANVIL_RPC_URL="$ANVIL_URL" \
ANVIL_TOKEN_ADDRESS="$TOKEN_ADDR" \
ANVIL_ROUTER_ADDRESS="$ROUTER_ADDR" \
npm run test
