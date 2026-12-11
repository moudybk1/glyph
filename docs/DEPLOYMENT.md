# Deployment Runbook

## 1. QDay Aevum Testnet Parameters

| Setting | Value |
|---|---|
| Chain ID | `44005` (`0xabe5`) |
| RPC Endpoint | `https://rpc-test.qday.info` |
| Block Explorer | `https://explorer-test.qday.info` |
| Native Gas Token | `tQDAY` ([Faucet](https://faucet.qday.info/en)) |
| `tUSD8` Proxy | `0x456569838f1d43009A91ebA4263147Afd7233483` |
| EVM Version | `shanghai` (QDay rejects Cancun `MCOPY` opcode `0x5e`) |
| `eth_getLogs` Limit | Max `1,000` blocks per request (PWA queries Blockscout API first, then chunks RPC at `900` blocks) |

---

## 2. Deploying `GlyphRouter`

1. Copy the environment template and fill in a funded testnet deployer key:

```bash
cp contracts/.env.example contracts/.env
```

2. Run the deployment script (deploys `GlyphRouter`, updates `web/src/lib/networks.ts` with the new address and `deployBlock`, and submits Blockscout source verification):

```bash
./scripts/deploy-qday.sh
```

3. Verify the live deployment against real `tUSD8` state using Foundry's fork profile:

```bash
cd contracts
FOUNDRY_PROFILE=fork forge test --fork-url https://rpc-test.qday.info -vvv
```

---

## 3. Deploying the Offline-First PWA

### Cloudflare Workers Static Assets (Primary Live Deployment)

GLYPH is deployed on **Cloudflare Workers Static Assets** with split-subdomain routing:
- **Landing Page:** `https://easyglyph.fun/` (and `https://www.easyglyph.fun/`)
- **Interactive Terminal PWA:** `https://app.easyglyph.fun/` (opens directly into the offline-first terminal; installing the PWA from `app.easyglyph.fun` isolates Service Worker + IndexedDB storage to the app origin)
- **Worker Fallback URL:** `https://glyph.bayu9yoga2.workers.dev/`

Served with:
- Pure static-assets routing (`not_found_handling: "single-page-application"`, `html_handling: "auto-trailing-slash"`)
- Custom PWA cache headers via `web/public/_headers` (`no-cache` on `/sw.js` & `/manifest.json`, `immutable` 1-year cache on hashed `/assets/*`)
- Workers Observability logs & traces enabled (`compatibility_date: "2026-12-10"`)

Build for root-domain hosting:

```bash
cd web
npm ci
npm run build
```

### GitHub Pages (Automated Mirror)

Every push to `main` triggers [`.github/workflows/deploy-pages.yml`](../.github/workflows/deploy-pages.yml), which builds `web/` with `VITE_BASE_PATH=/glyph/` and publishes `web/dist/` to `https://moudybk1.github.io/glyph/`.

### Vercel (Optional)

`web/vercel.json` is preconfigured with SPA rewrites and Service Worker cache headers (`Cache-Control: no-cache` on `sw.js`). Set **Root Directory = `web`** and omit `VITE_BASE_PATH`. Relative paths in `web/public/manifest.json` (`"./"`) adapt automatically to either root or subpath deployments.
