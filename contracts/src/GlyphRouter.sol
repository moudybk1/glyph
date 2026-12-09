// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC3009Token {
    function receiveWithAuthorization(
        address from,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external;

    function transfer(address to, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
    function authorizationState(address authorizer, bytes32 nonce) external view returns (bool);
}

/**
 * @title GlyphRouter
 * @notice Air-gapped EIP-3009 settlement router using Deterministic Commitment Nonces.
 * @dev Binds merchant, maxRelayerFee, memoHash, and 128-bit salt into the EIP-3009 nonce
 *      so any relayer tampering invalidates the buyer's EIP-712 signature.
 */
contract GlyphRouter {
    bytes32 public constant GLYPH_TAG = keccak256("GLYPH_EIP3009_V1");
    IERC3009Token public immutable token;
    uint256 private _locked = 1;

    struct GlyphPayload {
        address from;
        address merchant;
        uint256 amount;
        uint256 maxRelayerFee;
        uint256 actualRelayerFee;
        bytes32 memoHash;
        bytes16 salt;
        uint256 validAfter;
        uint256 validBefore;
        uint8 v;
        bytes32 r;
        bytes32 s;
    }

    struct Receipt {
        address from;
        address merchant;
        uint256 amount;
        uint256 relayerFee;
        bytes32 memoHash;
        uint64 settledAt;
        bool refunded;
    }

    mapping(bytes32 => Receipt) public receipts;
    mapping(address => mapping(bytes32 => bool)) public cancelledNonces;

    error ZeroAddress();
    error FeeExceedsMax();
    error FeeExceedsAmount();
    error GlyphAlreadyCancelled();
    error GlyphAlreadySettled();
    error AlreadyRefunded();
    error ReceiptNotFound();
    error UnauthorizedMerchant();
    error TransferFailed();
    error OnlySelf();
    error Reentrancy();

    event GlyphSettled(
        bytes32 indexed receiptId,
        address indexed from,
        address indexed merchant,
        bytes32 nonce,
        uint256 amount,
        uint256 relayerFee,
        address relayer,
        bytes32 memoHash
    );

    event GlyphBatchItemFailed(uint256 indexed index, bytes32 indexed nonce, address indexed from, bytes reason);

    event GlyphCancelled(address indexed authorizer, bytes32 indexed nonce);
    event GlyphRefunded(bytes32 indexed receiptId, address indexed merchant, address indexed buyer, uint256 amount);

    modifier nonReentrant() {
        if (_locked != 1) revert Reentrancy();
        _locked = 2;
        _;
        _locked = 1;
    }

    constructor(address _token) {
        if (_token == address(0)) revert ZeroAddress();
        token = IERC3009Token(_token);
    }

    function computeCommitmentNonce(address merchant, uint256 maxRelayerFee, bytes32 memoHash, bytes16 salt)
        public
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(GLYPH_TAG, merchant, maxRelayerFee, memoHash, salt));
    }

    function computeReceiptId(address from, bytes32 nonce) public pure returns (bytes32) {
        return keccak256(abi.encode(from, nonce));
    }

    function settleGlyph(GlyphPayload calldata p) external nonReentrant returns (bytes32 receiptId) {
        return _settle(p, msg.sender);
    }

    function settleBatch(GlyphPayload[] calldata payloads)
        external
        nonReentrant
        returns (uint256 succeeded, uint256 failed)
    {
        uint256 len = payloads.length;
        for (uint256 i = 0; i < len;) {
            try this.executeBatchItem(payloads[i], msg.sender) returns (bytes32) {
                unchecked {
                    ++succeeded;
                }
            } catch (bytes memory reason) {
                unchecked {
                    ++failed;
                }
                bytes32 nonce = computeCommitmentNonce(
                    payloads[i].merchant, payloads[i].maxRelayerFee, payloads[i].memoHash, payloads[i].salt
                );
                emit GlyphBatchItemFailed(i, nonce, payloads[i].from, reason);
            }
            unchecked {
                ++i;
            }
        }
    }

    function executeBatchItem(GlyphPayload calldata p, address relayer) external returns (bytes32) {
        if (msg.sender != address(this)) revert OnlySelf();
        return _settle(p, relayer);
    }

    function cancelGlyph(bytes32 nonce) external {
        if (cancelledNonces[msg.sender][nonce]) revert GlyphAlreadyCancelled();
        if (token.authorizationState(msg.sender, nonce)) revert GlyphAlreadySettled();
        cancelledNonces[msg.sender][nonce] = true;
        emit GlyphCancelled(msg.sender, nonce);
    }

    function refundGlyph(bytes32 receiptId) external nonReentrant {
        Receipt storage r = receipts[receiptId];
        if (r.settledAt == 0) revert ReceiptNotFound();
        if (msg.sender != r.merchant) revert UnauthorizedMerchant();
        if (r.refunded) revert AlreadyRefunded();

        r.refunded = true;
        if (!token.transferFrom(msg.sender, r.from, r.amount)) revert TransferFailed();

        emit GlyphRefunded(receiptId, msg.sender, r.from, r.amount);
    }

    function _settle(GlyphPayload calldata p, address relayer) internal returns (bytes32 receiptId) {
        if (p.from == address(0) || p.merchant == address(0)) revert ZeroAddress();
        if (p.actualRelayerFee > p.maxRelayerFee) revert FeeExceedsMax();
        if (p.actualRelayerFee >= p.amount) revert FeeExceedsAmount();

        bytes32 nonce = computeCommitmentNonce(p.merchant, p.maxRelayerFee, p.memoHash, p.salt);
        if (cancelledNonces[p.from][nonce]) revert GlyphAlreadyCancelled();

        token.receiveWithAuthorization(
            p.from, address(this), p.amount, p.validAfter, p.validBefore, nonce, p.v, p.r, p.s
        );

        receiptId = computeReceiptId(p.from, nonce);
        receipts[receiptId] = Receipt({
            from: p.from,
            merchant: p.merchant,
            amount: p.amount,
            relayerFee: p.actualRelayerFee,
            memoHash: p.memoHash,
            settledAt: uint64(block.timestamp),
            refunded: false
        });

        uint256 merchantPayout = p.amount - p.actualRelayerFee;
        if (!token.transfer(p.merchant, merchantPayout)) revert TransferFailed();

        if (p.actualRelayerFee > 0) {
            if (!token.transfer(relayer, p.actualRelayerFee)) revert TransferFailed();
        }

        emit GlyphSettled(receiptId, p.from, p.merchant, nonce, p.amount, p.actualRelayerFee, relayer, p.memoHash);
    }
}
