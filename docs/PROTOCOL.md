# GLYPH Protocol Specification (v1)

This document defines the cryptographic commitments, binary wire format, and settlement mechanics shared bit-for-bit between `contracts/src/GlyphRouter.sol` and `web/src/lib/`.

---

## 1. Deterministic Commitment Nonce

Standard EIP-3009 uses an opaque random `bytes32 nonce`. GLYPH replaces that random value with a deterministic commitment over every payment term:

```solidity
bytes32 public constant GLYPH_TAG = keccak256("GLYPH_EIP3009_V1");

bytes32 commitmentNonce = keccak256(
    abi.encode(
        GLYPH_TAG,
        merchant,       // address (padded to 32 bytes)
        maxRelayerFee,  // uint256
        memoHash,       // bytes32 = keccak256(utf8Bytes(memo))
        salt            // bytes16 (right-padded to bytes32 in abi.encode)
    )
);
```

- **Receipt ID:** `keccak256(abi.encode(from, commitmentNonce))`.
- **EIP-712 Target (`to`):** Always set to `GlyphRouter` (never the merchant directly).
- **Tamper Resistance:** `tUSD8.receiveWithAuthorization` requires `msg.sender == to` and validates the EIP-712 signature over `(from, GlyphRouter, amount, validAfter, validBefore, commitmentNonce)`. `GlyphRouter` recomputes `commitmentNonce` from the submitted struct; altering `merchant`, `maxRelayerFee`, `memoHash`, or `salt` changes `commitmentNonce` and causes `ecrecover` inside `tUSD8` to revert.

---

## 2. EIP-712 Domain (`tUSD8` on QDay Aevum)

| Field | Value |
|---|---|
| `name` | `"tUSD8"` |
| `version` | `"2"` |
| `chainId` | `44005` |
| `verifyingContract` | `0x456569838f1d43009A91ebA4263147Afd7233483` |
| `DOMAIN_SEPARATOR` | `0x7838e6c46f8f9874236c9747d9896552a03d22c7c3e701b198879de2cb658022` |

The PWA caches the EIP-712 domain parameters in IndexedDB (`glyph_db`) per network so signing and verification execute with 0 RPC calls while offline.

---

## 3. Binary QR Wire Format (`glyph1:`)

Every offline payment authorization is serialized into an exact **186-byte** big-endian binary buffer, encoded with unpadded Base64URL (`248` chars), and prefixed with `glyph1:` (`255` chars total, QR Error Correction Level `M`).

| Byte Offset | Field | Type / Size | Encoding |
|---|---|---|---|
| `0..0` | `version` | `uint8` (1 B) | Constant `0x01` |
| `1..20` | `from` | `address` (20 B) | Buyer Pocket Key address |
| `21..40` | `merchant` | `address` (20 B) | Non-zero receiving merchant address |
| `41..52` | `amount` | `uint96` (12 B) | Big-endian token base units (`> 0`) |
| `53..60` | `maxRelayerFee` | `uint64` (8 B) | Big-endian fee ceiling (`< amount`) |
| `61..66` | `validAfter` | `uint48` (6 B) | Big-endian UNIX timestamp (seconds, defaults to `now - 300`) |
| `67..72` | `validBefore` | `uint48` (6 B) | Big-endian UNIX timestamp (seconds, defaults to `now + 3600`) |
| `73..104` | `memoHash` | `bytes32` (32 B) | `keccak256(utf8Bytes(memo))` |
| `105..120` | `salt` | `bytes16` (16 B) | 128-bit CSPRNG entropy |
| `121..152` | `r` | `bytes32` (32 B) | ECDSA signature `r` |
| `153..184` | `s` | `bytes32` (32 B) | ECDSA signature `s` (low-S normalized) |
| `185..185` | `v` | `uint8` (1 B) | Recovery ID (`27` or `28`) |

Total: `1 + 20 + 20 + 12 + 8 + 6 + 6 + 32 + 16 + 32 + 32 + 1 = 186 bytes`.

---

## 4. Merchant Invoice Request URI (`glyphreq1:`)

Optional merchant-to-buyer invoice QR format for pre-filling the buyer's Pay screen:

```text
glyphreq1:<merchant>:<amountBaseUnits>:<maxRelayerFeeBaseUnits>:<ttlSeconds>:<optionalMemo>
```

Validation rules enforced on both encode and decode:
- `<merchant>` must be a valid non-zero EVM address.
- `<amountBaseUnits>` must be `> 0` and fit within `uint96`.
- `<maxRelayerFeeBaseUnits>` must be `>= 0`, `< amount`, and fit within `uint64`.
- `<ttlSeconds>` must be a positive integer.
- `<optionalMemo>` may contain colons (`:`); only the first 5 colon-delimited segments are split.

---

## 5. Gasless Pocket Key Operations

A buyer's Air-Gapped Pocket Key never needs native gas (`tQDAY`) for its entire lifecycle:

1. **Offline Payment:** Buyer signs `ReceiveWithAuthorization(from=pocket, to=GlyphRouter, ...)` offline; merchant or relayer pays gas to call `GlyphRouter.settleGlyph` or `settleBatch`.
2. **0-Gas Cancellation:** Buyer signs EIP-3009 `CancelAuthorization(authorizer=pocket, nonce=commitmentNonce)` locally; any connected wallet submits `tUSD8.cancelAuthorization(...)` to invalidate the unused QR before settlement.
3. **0-Gas Sweep / Withdraw:** Buyer signs `ReceiveWithAuthorization(from=pocket, to=connectedWallet, value=amount, ...)` locally; the connected wallet submits `tUSD8.receiveWithAuthorization(...)` directly and pays gas.

---

## 6. Fault-Isolated Batch Settlement

`GlyphRouter.settleBatch(GlyphPayload[] calldata payloads)` iterates through each payload using an internal self-call (`this._settleSingleInternal(payload, msg.sender)`) wrapped in `try/catch`:

- Valid items settle atomically and emit `GlyphSettled`.
- Invalid, expired, cancelled, already-settled, or underfunded items emit `GlyphBatchItemFailed(index, from, commitmentNonce, reason)` without reverting the remaining batch.
- The PWA automatically splits large offline queues into gas-safe chunks of at most `30` glyphs per transaction (`MAX_BATCH_SETTLE_SIZE = 30`).
