# Security & Threat Model

## Threat Model Matrix

| Threat | Mitigation |
|---|---|
| **Relayer Parameter Tampering** | `GlyphRouter` recomputes `commitmentNonce = keccak256(abi.encode(GLYPH_TAG, merchant, maxRelayerFee, memoHash, salt))` on-chain. Any modification changes the nonce and invalidates the buyer's EIP-712 signature inside `tUSD8.receiveWithAuthorization`. |
| **Direct Router Bypass** | `ReceiveWithAuthorization.to` is signed as `GlyphRouter`. EIP-3009 enforces `msg.sender == to`, preventing anyone from claiming funds outside `GlyphRouter` settlement accounting. |
| **Replay Attacks** | Enforced on-chain by `tUSD8.authorizationState[from][nonce]` (set on settlement and EIP-3009 `cancelAuthorization`) and `GlyphRouter.cancelledNonces[from][nonce]`, plus locally by POS IndexedDB deduplication. |
| **Relayer Fee Overcharging** | `GlyphRouter` strictly enforces `actualRelayerFee <= maxRelayerFee` and `actualRelayerFee < amount` (merchant always receives strictly positive net payout). |
| **Batch Griefing / DoS** | `settleBatch` wraps each settlement in a self-call `try/catch` (`GlyphBatchItemFailed`), isolating expired, cancelled, or underfunded items without reverting valid payments. Reentrancy is blocked via a lock guard. |
| **Offline Clock Skew** | Pay signing defaults to `validAfter = now - 300` (5-minute skew buffer) and `validBefore = now + 3600` (1-hour TTL). |
| **Accidental Local Overspend** | The buyer's Pocket Key tracks active offline spend strictly from unsettled, non-cancelled, non-expired outbox glyphs (`computeActiveOfflineSpent`) and warns before over-committing balance. |

---

## Hybrid Mode vs. Dual-Offline Mode

- **Hybrid Mode (Buyer Offline, Merchant POS Online):** Local cryptographic verification runs instantly (`0 RPC`). When online, the POS automatically executes an on-chain pre-check (`authorizationState`, `cancelledNonces`, `balanceOf`) and settles atomically before handing over goods — eliminating double-spend risk.
- **Dual-Offline Mode (Both Devices Offline):** Cryptographic integrity, merchant binding, TTL bounds, and local nonce uniqueness are guaranteed with `0 RPC`. Because neither device can inspect live chain state while air-gapped, double-spend across two separate offline merchants cannot be prevented by cryptography alone; risk is bounded operationally through short TTL windows, isolated low-balance Pocket Keys, and fault-isolated batch settlement upon reconnection.

---

## Key Storage & Scope

- The browser Pocket Key is intended as a **low-balance spending account** (analogous to physical cash in a wallet), stored locally in IndexedDB (`glyph_db`). Users should fund it with spending amounts only and sweep surplus funds back to a primary wallet via 0-gas EIP-3009 withdraw.
- Never commit `.env` files or production private keys to this repository. `contracts/.env` is excluded via `.gitignore`.

---

## Reporting a Vulnerability

If you discover a smart contract, cryptographic, or PWA security issue, please open a private security advisory on GitHub (`Security -> Advisories -> Report a vulnerability`) rather than disclosing exploit details in a public issue.
