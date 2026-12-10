# GLYPH Smart Contracts (`contracts/`)

Foundry project (`Solc 0.8.24`, `evm_version = "shanghai"`) for the GLYPH Air-Gapped EIP-3009 Payment Protocol on **QDay Aevum Testnet**.

## Deployed Contracts (QDay Aevum · Chain `44005`)

| Contract | Address | Notes |
|---|---|---|
| `GlyphRouter` | [`0x7cf98d82532e3124c89DFc18eBED7a901D4c98d6`](https://explorer-test.qday.info/address/0x7cf98d82532e3124c89DFc18eBED7a901D4c98d6) | Blockscout verified · Block `5310389` · `4,899` B runtime |
| `tUSD8` Proxy | [`0x456569838f1d43009A91ebA4263147Afd7233483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) | `FiatTokenV2` (`decimals: 6`, `version: "2"`) |

## Source Layout

- `src/GlyphRouter.sol` — Deterministic Commitment Nonce router supporting `settleGlyph`, fault-isolated `settleBatch`, pre-settlement `cancelGlyph`, and merchant `refundGlyph`.
- `test/MockTUSD8.sol` — Local EIP-3009 token mock (`receiveWithAuthorization` + `cancelAuthorization`) for offline Foundry and Anvil E2E tests.
- `test/GlyphRouter.t.sol` — 13 unit tests including 256-run fuzzing on `computeCommitmentNonce` integrity and gasless `cancelAuthorization`.
- `test/fork/GlyphRouterQDayFork.t.sol` — Live fork test against the deployed `tUSD8` proxy on QDay Aevum Testnet.
- `script/DeployGlyphRouter.s.sol` & `script/DeployLocalDemo.s.sol` — Deployment scripts for QDay Aevum and Local Anvil.

## Commands

```bash
# Check formatting
forge fmt --check

# Run offline unit & 256-run fuzz tests (0 RPC required)
forge test -vvv --gas-report

# Run live QDay Aevum Testnet fork test against real tUSD8
FOUNDRY_PROFILE=fork forge test --fork-url https://rpc-test.qday.info -vvv

# Deploy to local Anvil demo
forge script script/DeployLocalDemo.s.sol --rpc-url http://127.0.0.1:8545 --broadcast

# Deploy & verify on QDay Aevum Testnet (requires funded contracts/.env)
../scripts/deploy-qday.sh
```
