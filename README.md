<p align="left">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/glyph-lockup-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/brand/glyph-lockup-light.svg" />
    <img alt="GLYPH — Air-Gapped Offline tUSD8 Payments" src="docs/brand/glyph-lockup-light.svg" height="44" />
  </picture>
</p>

# Zero Internet. Zero Gas. Zero Doubt.

Air-gapped offline stablecoin payment protocol for **QDay Aevum** combining **EIP-3009 (`receiveWithAuthorization` + `cancelAuthorization`)** with a **Deterministic Commitment Nonce** and a compact **186-byte `glyph1:` binary QR protocol**.

- **Live HTTPS Offline-First PWA:** https://moudybk1.github.io/glyph/
- **Verified `GlyphRouter` (QDay Aevum Testnet):** [`0x7cf98d82532e3124c89DFc18eBED7a901D4c98d6`](https://explorer-test.qday.info/address/0x7cf98d82532e3124c89DFc18eBED7a901D4c98d6)
- **Token (`tUSD8` Proxy, Chain `44005`):** [`0x456569838f1d43009A91ebA4263147Afd7233483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483)
- **License:** [MIT](LICENSE)

## Key Capabilities

- **Zero-Gas Air-Gapped Pocket Key:** Browser-local signing key isolated in IndexedDB (`glyph_db`) with exact active offline-spend reservation, 0-gas `cancelAuthorization`, and 0-gas EIP-3009 sweep back to any connected wallet.
- **Instant Local POS Verification (`0 RPC`) + Hybrid Pre-Check:** Verifies EIP-712 signature, merchant lock, TTL window, and local nonce uniqueness locally in milliseconds with 0 RPC calls. When the POS terminal is online, it automatically runs a non-blocking on-chain pre-check (`authorizationState`, `cancelledNonces`, `balanceOf`) before settlement.
- **Fault-Isolated Batch Settlement:** Queues verified offline `glyph1:` payloads in IndexedDB and settles up to 30 items per chunk via `GlyphRouter.settleBatch` with per-item `try/catch` fault isolation (`GlyphBatchItemFailed`).
- **Auto-Synced On-Chain Audit Log & Merchant Refunds:** Automatically loads verified `GlyphSettled` receipts when online (via Blockscout Explorer API + chunked `<= 900` block RPC fallback) while preserving strict `0 RPC` silence in Offline / Air-Gap Lock mode.
- **Multi-Wallet EIP-6963 + QR Funding + Installable PWA:** Supports EIP-6963 auto-discovery (MetaMask, Rabby, Trust, OKX, Coinbase, etc.), wallet-less Pocket Key QR funding (`ethereum:<tUSD8>@44005/transfer`), Workbox full offline precaching, and 1-click PWA installation.

## Architecture

```text
aevum/
├── .github/workflows/
│   ├── ci.yml                              # Foundry + Web unit/E2E + PWA build CI
│   └── deploy-pages.yml                    # Automatic HTTPS GitHub Pages PWA deployment
├── docs/brand/
│   ├── glyph-lockup-dark.svg               # Official dark-mode SVG lockup (Brand Guidelines v1.0)
│   └── glyph-lockup-light.svg              # Official light-mode SVG lockup (Brand Guidelines v1.0)
├── scripts/
│   ├── deploy-qday.sh                      # QDay Aevum deploy, networks.ts sync & Blockscout verify
│   └── test-e2e-anvil.sh                   # Automated local Anvil + Vitest E2E runner
├── contracts/
│   ├── foundry.toml                        # Solc 0.8.24, evm_version = "shanghai", offline & fork profiles
│   ├── src/GlyphRouter.sol                 # EIP-3009 commitment router, batching, cancel, refund
│   ├── test/
│   │   ├── MockTUSD8.sol                   # Local EIP-3009 token mock (receive + cancelAuthorization)
│   │   ├── GlyphRouter.t.sol               # 13 unit & 256-run fuzz tests
│   │   └── fork/GlyphRouterQDayFork.t.sol  # Live QDay Aevum fork test against real tUSD8 proxy
│   └── script/
│       ├── DeployGlyphRouter.s.sol         # QDay Aevum deployment script
│       └── DeployLocalDemo.s.sol           # Local Anvil MockTUSD8 + GlyphRouter demo script
└── web/
    ├── vite.config.ts                      # vite-plugin-pwa Workbox precache + vendor code splitting
    ├── vercel.json                         # Optional Vercel HTTPS PWA headers & SPA rewrites
    ├── public/
    │   ├── manifest.json                   # PWA install manifest
    │   ├── og-card.png                     # 1200x630 Open Graph / Twitter social preview card
    │   └── icons/                          # Official GLYPH monogram PWA icons (SVG, 192px, 512px)
    └── src/
        ├── lib/
        │   ├── networks.ts                 # QDay Aevum (44005) & Local Anvil (31337) ABIs + presets
        │   ├── glyphCodec.ts               # Exact 186-byte binary codec (glyph1:) & glyphreq1: URI
        │   ├── eip3009.ts                  # Bit-identical commitmentNonce, offline sign/verify, 0-gas cancel & sweep
        │   ├── pocketKey.ts                # Air-Gapped Pocket Signer, IndexedDB (glyph_db), active spend reservation
        │   ├── settlement.ts               # Blockscout + chunked RPC log sync, hybrid pre-check, settle/batch/refund
        │   └── wallet.ts                   # EIP-6963 multi-wallet discovery & chain switching
        └── components/                     # LandingPage, PayTab, PosTab, QueueTab, ReceiptsTab, GlyphLogo, Modals
```

## Deterministic Commitment Nonce

Instead of filling the EIP-3009 `bytes32 nonce` with plain randomness, GLYPH binds all payment terms into a single hash:

```solidity
bytes32 public constant GLYPH_TAG = keccak256("GLYPH_EIP3009_V1");

commitmentNonce = keccak256(
    abi.encode(GLYPH_TAG, merchant, maxRelayerFee, memoHash, salt)
);
```

Because the buyer signs `ReceiveWithAuthorization(from, GlyphRouter, amount, validAfter, validBefore, commitmentNonce)`:
- `tUSD8.receiveWithAuthorization` enforces `msg.sender == to` (`GlyphRouter`), preventing direct bypass.
- `GlyphRouter` independently recomputes `commitmentNonce` from submitted parameters; any tampering with `merchant`, `maxRelayerFee`, `memoHash`, or `salt` alters `commitmentNonce` and causes `ecrecover` inside `tUSD8` to mismatch `from`.
- Buyer cancellation and Pocket Key sweep/withdraw back to a connected wallet both use native EIP-3009 (`cancelAuthorization` and direct `receiveWithAuthorization`), so the **Air-Gapped Pocket Key never needs native gas (`tQDAY`)** for paying, cancelling, or sweeping funds back.

## Compact 186-Byte Binary QR (`glyph1:`)

| Byte Offset | Field | Type / Size | Specification |
|---|---|---|---|
| `0..0` | `version` | `uint8` (1 B) | `0x01` |
| `1..20` | `from` | `address` (20 B) | Raw 20-byte buyer address |
| `21..40` | `merchant` | `address` (20 B) | Raw 20-byte merchant address |
| `41..52` | `amount` | `uint96` (12 B) | Big-endian token base units |
| `53..60` | `maxRelayerFee` | `uint64` (8 B) | Big-endian fee ceiling |
| `61..66` | `validAfter` | `uint48` (6 B) | Big-endian UNIX timestamp (seconds) |
| `67..72` | `validBefore` | `uint48` (6 B) | Big-endian UNIX timestamp (seconds) |
| `73..104` | `memoHash` | `bytes32` (32 B) | `keccak256(utf8Bytes(memo))` |
| `105..120` | `salt` | `bytes16` (16 B) | 128-bit CSPRNG entropy |
| `121..185` | `signature` | `r + s + v` (65 B) | `r` (32 B) + `s` (32 B) + `v` (`27` or `28`) |

Encoded as unpadded Base64URL prefixed with `glyph1:` (255 characters total, rendered at QR Error Correction Level `M`).

## Live QDay Aevum Testnet Deployment & On-Chain Proofs

Verified live on **QDay Aevum Testnet** (`https://rpc-test.qday.info`):
- **Chain ID:** `44005` (`0xabe5`)
- **RPC URL:** `https://rpc-test.qday.info` (supports `eth_getLogs` max 1,000 blocks/request; PWA chunks automatically at 900 blocks)
- **Block Explorer:** `https://explorer-test.qday.info`
- **Native Token:** `tQDAY`
- **EVM Version:** `shanghai` (configured in `contracts/foundry.toml` to avoid Cancun `MCOPY`)
- **tUSD8 Proxy Address:** [`0x456569838f1d43009A91ebA4263147Afd7233483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) (`name: "tUSD8"`, `version: "2"`, `decimals: 6`)
- **Verified `GlyphRouter` Address:** [`0x7cf98d82532e3124c89DFc18eBED7a901D4c98d6`](https://explorer-test.qday.info/address/0x7cf98d82532e3124c89DFc18eBED7a901D4c98d6) (Block `5310389`, Blockscout verified)

### Live Testnet Proof Transactions

All payments below were signed offline by a **0-tQDAY Air-Gapped Pocket Key** (`0x5f76478648BF259a8B28154f98670642A91894eB`) and settled on QDay Aevum Testnet:

| Action | Result | Explorer Transaction |
|---|---|---|
| Deploy `GlyphRouter` | Verified on Blockscout (`shanghai`, `0.8.24`) | [`0x834725ff...cb6cc8a9`](https://explorer-test.qday.info/tx/0x834725ff3f916621b8d5263f42777692753de78502657d50a2f892bacb6cc8a9) |
| Single `settleGlyph` | `0.20 tUSD8` settled atomically (`0` fee) | [`0x7791c1a6...1f42cabcc`](https://explorer-test.qday.info/tx/0x7791c1a661493c69f278ca184c31ed4e62f65c4a5663d850a9234571f42cabcc) |
| 0-Gas `cancelAuthorization` | Cancelled batch item #2 without gas in Pocket Key | [`0x9843b3c4...1b46b8b445`](https://explorer-test.qday.info/tx/0x9843b3c4de2507edbafa0c7af2696d1edbbe468b82df873cae2f951b46b8b445) |
| Fault-Isolated `settleBatch` | **2 succeeded, 1 failed safely** (`GlyphBatchItemFailed`) | [`0x62b91609...1628c35d46`](https://explorer-test.qday.info/tx/0x62b91609232c86ead5c59b8e2a9757a2065a33454bb1651c74cae81628c35d46) |
| Merchant `refundGlyph` | `0.20 tUSD8` refunded on-chain to buyer | [`0x38cdd6c2...1eaeb13189e`](https://explorer-test.qday.info/tx/0x38cdd6c2c8c8614fccd45acdc10fd4528a245385d984515a3c5f1eaeb13189e) |
| 0-Gas EIP-3009 Pocket Sweep | Swept `0.20 tUSD8` back to wallet (`0 tQDAY` in Pocket Key) | [`0x067823e8...bb7aee279`](https://explorer-test.qday.info/tx/0x067823e86a67a80df2a3b6bcad4a0a623f8fa49bb1c4c85b368511fbb7aee279) |

## Threat Model & Physical Constraints

- **Relayer Tampering / Front-Running:** Prevented by `commitmentNonce` binding and `msg.sender == GlyphRouter` enforcement.
- **Replay Attack:** Prevented on-chain by `tUSD8.authorizationState[from][nonce]` (set on settlement and EIP-3009 `cancelAuthorization`) and router `cancelledNonces`, and locally by POS IndexedDB deduplication.
- **Offline Clock Skew:** Signing sets `validAfter = now - 300` (5-minute grace buffer) and defaults `validBefore = now + 3600` (1-hour TTL).
- **Hybrid Mode vs Dual-Offline Mode:** Online POS runs an automatic on-chain pre-check and settles immediately before handing over goods (0% double-spend risk). Dual-offline mode bounds exposure via short TTLs, local nonce deduplication, fault-isolated `settleBatch` (`try/catch` per item), and isolated low-balance Pocket Keys.

## Verification & Development Commands

### 1. Smart Contracts (Foundry)

```bash
cd contracts
forge fmt --check
forge test -vvv --gas-report

# Live fork verification against real FiatTokenV2 tUSD8 on QDay Aevum Testnet:
FOUNDRY_PROFILE=fork forge test --fork-url https://rpc-test.qday.info -vvv
```

Test summary (`forge test -vvv --gas-report`):
- **13 passed, 0 failed, 0 skipped** (including 256-run fuzz test on `computeCommitmentNonce` integrity + gasless `cancelAuthorization`)
- **Deployment size:** `4,899` bytes (`1,083,541` gas)
- **Live QDay Aevum fork test:** `testFork_LiveTUSD8_SettleBatchCancelAndRefund` **PASSED**

Deploy & verify `GlyphRouter` on QDay Aevum Testnet:

```bash
cp contracts/.env.example contracts/.env
# Populate PRIVATE_KEY in contracts/.env and claim tQDAY from https://faucet.qday.info/en
./scripts/deploy-qday.sh
```

### 2. Offline-First PWA (`web/`)

```bash
cd web
npm install
npm run test      # Unit tests (186B codec, EIP-3009 verify, active spend reservation, chunked RPC, pre-check)
npm run test:e2e  # Automated Anvil deploy + full TypeScript -> Solidity E2E test suite
npm run build     # Type-check + code-split Vite bundle + Workbox sw.js precache
npm run dev       # Local development server
```
