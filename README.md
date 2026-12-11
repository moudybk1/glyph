<p align="left">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/glyph-lockup-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/brand/glyph-lockup-light.svg" />
    <img alt="GLYPH" src="docs/brand/glyph-lockup-light.svg" height="42" />
  </picture>
</p>

# Zero Internet. Zero Gas. Zero Doubt.

[![CI](https://github.com/moudybk1/glyph/actions/workflows/ci.yml/badge.svg)](https://github.com/moudybk1/glyph/actions/workflows/ci.yml)
[![Deploy PWA](https://github.com/moudybk1/glyph/actions/workflows/deploy-pages.yml/badge.svg)](https://moudybk1.github.io/glyph/)
[![License: MIT](https://img.shields.io/badge/license-MIT-090D16.svg)](LICENSE)
[![Network: QDay Aevum](https://img.shields.io/badge/QDay_Aevum-44005-14B8A6.svg)](https://explorer-test.qday.info/address/0x7cf98d82532e3124c89DFc18eBED7a901D4c98d6)

GLYPH is an air-gapped offline stablecoin payment protocol for **QDay Aevum** (`tUSD8`). Buyers sign EIP-3009 `receiveWithAuthorization` payloads locally into a fixed **186-byte `glyph1:` QR code**, merchants verify the signature and payment terms offline with **0 RPC calls**, and any relayer settles individual or batched receipts atomically on-chain without the buyer ever holding native gas (`tQDAY`).

<p align="center">
  <a href="https://easyglyph.fun/">
    <img src="web/public/og-card.png" alt="GLYPH — Offline 186-byte EIP-3009 QR payment protocol on QDay Aevum" width="100%" />
  </a>
</p>

**Website:** https://easyglyph.fun/ · **App Terminal:** https://app.easyglyph.fun/ · **GitHub Pages Mirror:** https://moudybk1.github.io/glyph/ · **Verified Router:** [`0x7cf9...98d6`](https://explorer-test.qday.info/address/0x7cf98d82532e3124c89DFc18eBED7a901D4c98d6) · **Token (`tUSD8`):** [`0x4565...3483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483)

---

## Try Live (60-Second Verification)

You can verify the offline cryptographic flow and live QDay Aevum state directly at **https://app.easyglyph.fun/** (or start from **https://easyglyph.fun/**) with no wallet installation or faucet required:

1. **Inspect Live Receipts:** Click **Inspect Live Receipts** on the landing page (or open `https://app.easyglyph.fun/#/receipts`). The terminal auto-syncs verified `GlyphSettled` events directly from QDay Aevum Testnet with explorer links.
2. **Test Pure Air-Gap Mode (`0 RPC`):** Click **ONLINE** in the top bar (or turn on OS Airplane Mode) to engage **Air-Gap Lock (`OFFLINE`)**. Every RPC path is blocked at the client layer.
3. **Sign a 186-Byte Offline Payment:** Open **Pay**, enter any merchant `0x...` address and amount, and click **Sign Offline Payment QR**. Inspect the exact 186-byte binary breakdown (`glyph1:`, 255 Base64URL chars).
4. **Verify Locally & Queue:** Click **Verify in POS**, set Step 1 Merchant Address to the same `0x...` address, confirm `CRYPTOGRAPHICALLY VERIFIED (OFFLINE)` (`0 RPC`), and click **Queue for Batch**. Disengaging `OFFLINE` activates the automatic **Hybrid Online Pre-Check** (`authorizationState`, `cancelledNonces`, and `balanceOf`) before settlement.

---

## Protocol Flow

Instead of using a random EIP-3009 nonce, GLYPH derives a **Deterministic Commitment Nonce** from every payment parameter:

```solidity
bytes32 public constant GLYPH_TAG = keccak256("GLYPH_EIP3009_V1");

commitmentNonce = keccak256(
    abi.encode(GLYPH_TAG, merchant, maxRelayerFee, memoHash, salt)
);
```

Because `tUSD8.receiveWithAuthorization` enforces `msg.sender == to` (`GlyphRouter`) and `GlyphRouter` recomputes `commitmentNonce` on-chain, modifying `merchant`, `maxRelayerFee`, `memoHash`, or `salt` changes the signed digest and causes `ecrecover` inside `tUSD8` to fail.

```mermaid
sequenceDiagram
    autonumber
    participant Buyer as Buyer Pocket Key (Offline, 0 tQDAY)
    participant POS as Merchant POS (Offline / Hybrid)
    participant Router as GlyphRouter (QDay 44005)
    participant Token as tUSD8 (EIP-3009)

    Buyer->>Buyer: Sign EIP-712 ReceiveWithAuthorization(to=Router, nonce=commitmentNonce)
    Buyer-->>POS: Display 186-byte glyph1: QR code
    POS->>POS: Verify ecrecover, merchant lock, TTL & local nonce (0 RPC)
    opt POS is Online (Hybrid Mode)
        POS->>Token: Pre-check authorizationState & balanceOf
        POS->>Router: Pre-check cancelledNonces
    end
    POS->>Router: settleGlyph(...) or settleBatch([...])
    Router->>Router: Recompute commitmentNonce & enforce fee bounds
    Router->>Token: receiveWithAuthorization(from, Router, amount, ..., commitmentNonce)
    Router->>Token: Transfer (amount - fee) to Merchant & fee to Relayer
    Router-->>POS: Emit GlyphSettled(receiptId, ...)
```

---

## Live Deployment (QDay Aevum Testnet)

| Parameter | Value |
|---|---|
| Network | QDay Aevum Testnet (`Chain ID 44005` / `0xabe5`) |
| RPC / Explorer | `https://rpc-test.qday.info` · `https://explorer-test.qday.info` |
| EVM Compiler Target | Solidity `0.8.24`, `evm_version = "shanghai"` (no Cancun `MCOPY`) |
| `tUSD8` Proxy (`FiatTokenV2`) | [`0x456569838f1d43009A91ebA4263147Afd7233483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) (`decimals: 6`, `version: "2"`) |
| `GlyphRouter` (Blockscout Verified) | [`0x7cf98d82532e3124c89DFc18eBED7a901D4c98d6`](https://explorer-test.qday.info/address/0x7cf98d82532e3124c89DFc18eBED7a901D4c98d6) (Block `5310389`) |

### On-Chain Proof Transactions

All payments below were signed offline by a **0-`tQDAY` Pocket Key** (`0x5f76478648BF259a8B28154f98670642A91894eB`) and settled on QDay Aevum Testnet:

| Operation | Verified Result | Transaction |
|---|---|---|
| Deploy `GlyphRouter` | Verified on Blockscout (`4,899` bytes runtime) | [`0x834725ff...cb6cc8a9`](https://explorer-test.qday.info/tx/0x834725ff3f916621b8d5263f42777692753de78502657d50a2f892bacb6cc8a9) |
| `settleGlyph` | `0.20 tUSD8` settled atomically (`0` fee) | [`0x7791c1a6...1f42cabcc`](https://explorer-test.qday.info/tx/0x7791c1a661493c69f278ca184c31ed4e62f65c4a5663d850a9234571f42cabcc) |
| 0-Gas `cancelAuthorization` | Cancelled unused batch item #2 with `0 tQDAY` in Pocket Key | [`0x9843b3c4...1b46b8b445`](https://explorer-test.qday.info/tx/0x9843b3c4de2507edbafa0c7af2696d1edbbe468b82df873cae2f951b46b8b445) |
| Fault-Isolated `settleBatch` | `2` succeeded, `1` isolated cleanly (`GlyphBatchItemFailed`) | [`0x62b91609...1628c35d46`](https://explorer-test.qday.info/tx/0x62b91609232c86ead5c59b8e2a9757a2065a33454bb1651c74cae81628c35d46) |
| Merchant `refundGlyph` | `0.20 tUSD8` refunded on-chain to buyer | [`0x38cdd6c2...1eaeb13189e`](https://explorer-test.qday.info/tx/0x38cdd6c2c8c8614fccd45acdc10fd4528a245385d984515a3c5f1eaeb13189e) |
| 0-Gas Pocket Sweep | Swept `0.20 tUSD8` back via EIP-3009 (`0 tQDAY` in Pocket Key) | [`0x067823e8...bb7aee279`](https://explorer-test.qday.info/tx/0x067823e86a67a80df2a3b6bcad4a0a623f8fa49bb1c4c85b368511fbb7aee279) |

---

## Repository Structure

| Path | Description |
|---|---|
| [`contracts/`](contracts/README.md) | Foundry project: `GlyphRouter.sol`, `MockTUSD8.sol`, 13 unit/fuzz tests, live QDay fork test, and deploy scripts. |
| [`web/`](web/README.md) | React 19 + Vite + Workbox offline-first PWA: 186B codec, EIP-3009 signer/verifier, IndexedDB queue, EIP-6963 wallets, and Vitest/Anvil E2E suite. |
| [`scripts/`](scripts/) | Automation scripts for QDay deployment + Blockscout verification (`deploy-qday.sh`) and local Anvil E2E runs (`test-e2e-anvil.sh`). |
| [`docs/`](docs/) | Protocol wire specification, deployment runbook, and official SVG brand lockups. |
| [`.github/workflows/`](.github/workflows/) | CI (Foundry + Anvil E2E + PWA build) and automated GitHub Pages HTTPS deployment. |

---

## Local Development & Testing

### Smart Contracts (Foundry)

```bash
cd contracts
forge fmt --check
forge test -vvv --gas-report

# Live fork test against deployed FiatTokenV2 tUSD8 on QDay Aevum Testnet
FOUNDRY_PROFILE=fork forge test --fork-url https://rpc-test.qday.info -vvv
```

### Offline-First PWA (`web/`)

```bash
cd web
npm ci
npm run test       # Unit tests (186B codec, EIP-3009, active spend math, chunking)
npm run test:e2e   # Spins up local Anvil, deploys contracts, runs 12 TypeScript -> Solidity E2E tests
npm run build      # Type-check + code-split production bundle + Workbox sw.js precache
npm run dev        # Local development server
```

---

## Documentation

- [Protocol Specification (`docs/PROTOCOL.md`)](docs/PROTOCOL.md) — 186-byte `glyph1:` binary format, `glyphreq1:` URI spec, EIP-712 domain & commitment nonce derivation, gasless cancel/sweep, and batch chunking.
- [Deployment Runbook (`docs/DEPLOYMENT.md`)](docs/DEPLOYMENT.md) — QDay Aevum contract deployment, Blockscout verification, and GitHub Pages / Vercel PWA builds.
- [Security & Threat Model (`SECURITY.md`)](SECURITY.md) — Replay protection, relayer tampering resistance, Hybrid vs. Dual-Offline guarantees, and vulnerability reporting.
- [License (`LICENSE`)](LICENSE) — MIT.
