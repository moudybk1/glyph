# GLYPH Offline-First PWA (`web/`)

React 19 + TypeScript + Vite + Workbox Progressive Web App implementing buyer offline signing, 0-RPC Merchant POS verification, Hybrid online pre-checks, IndexedDB batch queuing, and on-chain receipt auditing.

## Modules (`src/lib/`)

| File | Responsibility |
|---|---|
| `glyphCodec.ts` | Exact 186-byte binary encoder/decoder (`glyph1:`) and merchant invoice URI parser (`glyphreq1:`). |
| `eip3009.ts` | Deterministic commitment nonce, offline EIP-712 signing/verification (`ecrecover`), 0-gas `cancelAuthorization`, and 0-gas Pocket Key sweep. |
| `pocketKey.ts` | IndexedDB (`glyph_db`) storage scoped by network key, ephemeral Pocket Key lifecycle, and `computeActiveOfflineSpent` reservation math. |
| `settlement.ts` | Blockscout + chunked RPC (`<= 900` blocks) log sync, Hybrid online pre-check (`checkGlyphOnChainPreflight`), single & chunked batch settlement (`MAX_BATCH_SETTLE_SIZE = 30`), refunds, and 0-gas cancel/sweep submission. |
| `wallet.ts` | EIP-6963 multi-wallet auto-discovery, chain switching (`44005` / `31337`), and ERC-20 funding helpers. |
| `networks.ts` | QDay Aevum Testnet (`44005`) and Local Anvil (`31337`) presets and ABIs. |

## Scripts

```bash
npm ci             # Install locked dependencies
npm run dev        # Start local Vite dev server
npm run test       # Run unit tests (Vitest)
npm run test:e2e   # Spin up local Anvil, deploy contracts, run 12 TypeScript -> Solidity E2E tests
npm run build      # Type-check (tsc -b) + code-split bundle + Workbox sw.js precache
npm run preview    # Preview production bundle locally
```

## Offline & PWA Behavior

- **Workbox Precache:** All JS chunks, CSS, self-hosted variable fonts (`Space Grotesk`, `Inter`, `JetBrains Mono`), manifest, and icons are precached by `sw.js` (`vite-plugin-pwa`).
- **Air-Gap Lock (`OFFLINE`):** Blocks every RPC/network read or write inside `settlement.ts` so offline flows can be audited deterministically even while connected to Wi-Fi.
- **Subpath Compatibility:** Set `VITE_BASE_PATH=/glyph/` for GitHub Pages subpath hosting, or omit it for root-domain deployments (`vercel.json` included).
