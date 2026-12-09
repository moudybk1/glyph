# Glyph Smart Contracts (Foundry)

Solidity `0.8.24` (`evm_version = "shanghai"`) contracts for the **Glyph Air-Gapped EIP-3009 Payment Protocol** on **QDay Aevum Testnet**.

## Contracts

- `src/GlyphRouter.sol`: Production settlement router implementing Deterministic Commitment Nonces, single settlement (`settleGlyph`), fault-isolated batch settlement (`settleBatch`), buyer pre-settlement cancellation (`cancelGlyph`), and merchant refunds (`refundGlyph`).
- `test/MockTUSD8.sol`: Local EIP-3009 (`receiveWithAuthorization` + `cancelAuthorization`) test token for offline Foundry & Anvil testing.
- `test/GlyphRouter.t.sol`: 13 offline unit & 256-run fuzz tests.
- `test/fork/GlyphRouterQDayFork.t.sol`: Live fork integration test against the real `FiatTokenV2` `tUSD8` proxy on QDay Aevum Testnet (`0x456569838f1d43009A91ebA4263147Afd7233483`).

## Commands

```bash
# Run offline unit & fuzz tests (0 RPC required)
forge test -vvv --gas-report

# Check formatting
forge fmt --check

# Run live QDay Aevum Testnet fork test against real tUSD8
FOUNDRY_PROFILE=fork forge test --fork-url https://rpc-test.qday.info -vvv

# Deploy to local Anvil demo
forge script script/DeployLocalDemo.s.sol --rpc-url http://127.0.0.1:8545 --broadcast

# Deploy & verify on QDay Aevum Testnet (requires funded .env)
../scripts/deploy-qday.sh
```
