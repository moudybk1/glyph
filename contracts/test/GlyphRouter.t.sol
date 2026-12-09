// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../src/GlyphRouter.sol";
import "./MockTUSD8.sol";

contract GlyphRouterTest is Test {
    MockTUSD8 internal token;
    GlyphRouter internal router;

    uint256 internal buyerKey = 0xA11CE;
    address internal buyer;
    address internal merchant = makeAddr("merchant");
    address internal relayer = makeAddr("relayer");
    address internal attacker = makeAddr("attacker");

    uint256 internal constant ONE_USD8 = 1e8;

    function setUp() public {
        vm.warp(1_700_000_000);
        buyer = vm.addr(buyerKey);
        token = new MockTUSD8();
        router = new GlyphRouter(address(token));
        token.mint(buyer, 1_000 * ONE_USD8);
    }

    function _signGlyph(
        address _merchant,
        uint256 _amount,
        uint256 _maxRelayerFee,
        uint256 _actualRelayerFee,
        bytes32 _memoHash,
        bytes16 _salt,
        uint256 _validAfter,
        uint256 _validBefore
    ) internal view returns (GlyphRouter.GlyphPayload memory payload, bytes32 nonce) {
        nonce = router.computeCommitmentNonce(_merchant, _maxRelayerFee, _memoHash, _salt);
        payload.from = buyer;
        payload.merchant = _merchant;
        payload.amount = _amount;
        payload.maxRelayerFee = _maxRelayerFee;
        payload.actualRelayerFee = _actualRelayerFee;
        payload.memoHash = _memoHash;
        payload.salt = _salt;
        payload.validAfter = _validAfter;
        payload.validBefore = _validBefore;

        bytes32 structHash = keccak256(
            abi.encode(
                token.RECEIVE_WITH_AUTHORIZATION_TYPEHASH(),
                buyer,
                address(router),
                _amount,
                _validAfter,
                _validBefore,
                nonce
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", token.DOMAIN_SEPARATOR(), structHash));
        (payload.v, payload.r, payload.s) = vm.sign(buyerKey, digest);
    }

    // 1. Merchant self-relays with actualRelayerFee = 0; receives 100% of amount and records Receipt.
    function test_SettleSingleGlyph_ZeroFee() public {
        uint256 amount = 25 * ONE_USD8;
        bytes32 memoHash = keccak256("Espresso #42");
        bytes16 salt = bytes16(keccak256("salt-1"));

        (GlyphRouter.GlyphPayload memory p, bytes32 nonce) =
            _signGlyph(merchant, amount, 1 * ONE_USD8, 0, memoHash, salt, block.timestamp - 300, block.timestamp + 3600);

        uint256 buyerBefore = token.balanceOf(buyer);
        vm.prank(merchant);
        bytes32 receiptId = router.settleGlyph(p);

        assertEq(receiptId, router.computeReceiptId(buyer, nonce));
        assertEq(token.balanceOf(buyer), buyerBefore - amount);
        assertEq(token.balanceOf(merchant), amount);

        (
            address rFrom,
            address rMerchant,
            uint256 rAmount,
            uint256 rFee,
            bytes32 rMemo,
            uint64 rSettledAt,
            bool rRefunded
        ) = router.receipts(receiptId);

        assertEq(rFrom, buyer);
        assertEq(rMerchant, merchant);
        assertEq(rAmount, amount);
        assertEq(rFee, 0);
        assertEq(rMemo, memoHash);
        assertEq(rSettledAt, uint64(block.timestamp));
        assertFalse(rRefunded);
    }

    // 2. Third-party relayer executes glyph; receives actualRelayerFee <= maxRelayerFee, merchant gets remainder.
    function test_SettleSingleGlyph_WithRelayerFee() public {
        uint256 amount = 50 * ONE_USD8;
        uint256 maxFee = 2 * ONE_USD8;
        uint256 actualFee = 150_000_000; // 1.5 tUSD8
        bytes32 memoHash = keccak256("Flight Snack");
        bytes16 salt = bytes16(keccak256("salt-2"));

        (GlyphRouter.GlyphPayload memory p,) = _signGlyph(
            merchant, amount, maxFee, actualFee, memoHash, salt, block.timestamp - 300, block.timestamp + 3600
        );

        vm.prank(relayer);
        bytes32 receiptId = router.settleGlyph(p);

        assertEq(token.balanceOf(relayer), actualFee);
        assertEq(token.balanceOf(merchant), amount - actualFee);
        (,,, uint256 rFee,,,) = router.receipts(receiptId);
        assertEq(rFee, actualFee);
    }

    // 3. Relayer substitutes their own address as merchant; reverts because commitmentNonce mismatches signature.
    function test_RevertIf_TamperedMerchant() public {
        (GlyphRouter.GlyphPayload memory p,) = _signGlyph(
            merchant,
            10 * ONE_USD8,
            1 * ONE_USD8,
            0,
            keccak256("Coffee"),
            bytes16(keccak256("salt-3")),
            block.timestamp - 300,
            block.timestamp + 3600
        );

        p.merchant = attacker;

        vm.prank(attacker);
        vm.expectRevert("Invalid signature");
        router.settleGlyph(p);
    }

    // 4. Relayer alters maxRelayerFee or memoHash; reverts inside tUSD8.receiveWithAuthorization.
    function test_RevertIf_TamperedMaxFeeOrMemo() public {
        (GlyphRouter.GlyphPayload memory p1,) = _signGlyph(
            merchant,
            10 * ONE_USD8,
            1 * ONE_USD8,
            0,
            keccak256("Order A"),
            bytes16(keccak256("salt-4a")),
            block.timestamp - 300,
            block.timestamp + 3600
        );
        p1.maxRelayerFee = 5 * ONE_USD8;

        vm.prank(relayer);
        vm.expectRevert("Invalid signature");
        router.settleGlyph(p1);

        (GlyphRouter.GlyphPayload memory p2,) = _signGlyph(
            merchant,
            10 * ONE_USD8,
            1 * ONE_USD8,
            0,
            keccak256("Order A"),
            bytes16(keccak256("salt-4b")),
            block.timestamp - 300,
            block.timestamp + 3600
        );
        p2.memoHash = keccak256("Tampered Order");

        vm.prank(relayer);
        vm.expectRevert("Invalid signature");
        router.settleGlyph(p2);
    }

    // 5. Relayer submits actualRelayerFee > maxRelayerFee; reverts with FeeExceedsMax().
    function test_RevertIf_ActualFeeExceedsMax() public {
        (GlyphRouter.GlyphPayload memory p,) = _signGlyph(
            merchant,
            10 * ONE_USD8,
            1 * ONE_USD8,
            2 * ONE_USD8,
            keccak256("Fee Cap"),
            bytes16(keccak256("salt-5")),
            block.timestamp - 300,
            block.timestamp + 3600
        );

        vm.prank(relayer);
        vm.expectRevert(GlyphRouter.FeeExceedsMax.selector);
        router.settleGlyph(p);
    }

    // 6. Relayer submits actualRelayerFee >= amount; reverts with FeeExceedsAmount().
    function test_RevertIf_FeeExceedsAmount() public {
        uint256 amount = 5 * ONE_USD8;
        (GlyphRouter.GlyphPayload memory p,) = _signGlyph(
            merchant,
            amount,
            10 * ONE_USD8,
            amount,
            keccak256("Fee >= Amount"),
            bytes16(keccak256("salt-6")),
            block.timestamp - 300,
            block.timestamp + 3600
        );

        vm.prank(relayer);
        vm.expectRevert(GlyphRouter.FeeExceedsAmount.selector);
        router.settleGlyph(p);
    }

    // 7. Submitting an already settled glyph reverts via authorizationState tracking.
    function test_RevertIf_ReplayAttack() public {
        (GlyphRouter.GlyphPayload memory p,) = _signGlyph(
            merchant,
            15 * ONE_USD8,
            1 * ONE_USD8,
            0,
            keccak256("No Replay"),
            bytes16(keccak256("salt-7")),
            block.timestamp - 300,
            block.timestamp + 3600
        );

        vm.prank(relayer);
        router.settleGlyph(p);

        vm.prank(relayer);
        vm.expectRevert("Authorization already used");
        router.settleGlyph(p);
    }

    // 8. vm.warp before validAfter and after validBefore; both revert cleanly.
    function test_RevertIf_ExpiredOrNotYetValid() public {
        uint256 validAfter = block.timestamp + 600;
        uint256 validBefore = block.timestamp + 1200;

        (GlyphRouter.GlyphPayload memory p,) = _signGlyph(
            merchant,
            10 * ONE_USD8,
            1 * ONE_USD8,
            0,
            keccak256("Time Window"),
            bytes16(keccak256("salt-8")),
            validAfter,
            validBefore
        );

        vm.warp(validAfter - 1);
        vm.prank(relayer);
        vm.expectRevert("Authorization not yet valid");
        router.settleGlyph(p);

        vm.warp(validBefore + 1);
        vm.prank(relayer);
        vm.expectRevert("Authorization expired");
        router.settleGlyph(p);
    }

    // 9. Batch of 3 glyphs (2 valid, 1 expired/cancelled); succeeds with succeeded=2, failed=1 and emits GlyphBatchItemFailed.
    function test_SettleBatch_PartialFailure() public {
        (GlyphRouter.GlyphPayload memory p1,) = _signGlyph(
            merchant,
            10 * ONE_USD8,
            1 * ONE_USD8,
            0,
            keccak256("Item 1"),
            bytes16(keccak256("salt-9a")),
            block.timestamp - 300,
            block.timestamp + 3600
        );

        (GlyphRouter.GlyphPayload memory p2, bytes32 nonce2) = _signGlyph(
            merchant,
            20 * ONE_USD8,
            1 * ONE_USD8,
            0,
            keccak256("Item 2 Cancelled"),
            bytes16(keccak256("salt-9b")),
            block.timestamp - 300,
            block.timestamp + 3600
        );
        vm.prank(buyer);
        router.cancelGlyph(nonce2);

        (GlyphRouter.GlyphPayload memory p3,) = _signGlyph(
            merchant,
            30 * ONE_USD8,
            1 * ONE_USD8,
            50_000_000,
            keccak256("Item 3"),
            bytes16(keccak256("salt-9c")),
            block.timestamp - 300,
            block.timestamp + 3600
        );

        GlyphRouter.GlyphPayload[] memory batch = new GlyphRouter.GlyphPayload[](3);
        batch[0] = p1;
        batch[1] = p2;
        batch[2] = p3;

        vm.expectEmit(true, true, true, true);
        emit GlyphRouter.GlyphBatchItemFailed(
            1, nonce2, buyer, abi.encodeWithSelector(GlyphRouter.GlyphAlreadyCancelled.selector)
        );

        vm.prank(relayer);
        (uint256 succeeded, uint256 failed) = router.settleBatch(batch);

        assertEq(succeeded, 2);
        assertEq(failed, 1);
        assertEq(token.balanceOf(merchant), 10 * ONE_USD8 + (30 * ONE_USD8 - 50_000_000));
        assertEq(token.balanceOf(relayer), 50_000_000);
    }

    // 10. Buyer calls cancelGlyph(nonce); subsequent settlement reverts with GlyphAlreadyCancelled().
    function test_CancelBeforeSettle() public {
        (GlyphRouter.GlyphPayload memory p, bytes32 nonce) = _signGlyph(
            merchant,
            12 * ONE_USD8,
            1 * ONE_USD8,
            0,
            keccak256("Lost QR"),
            bytes16(keccak256("salt-10")),
            block.timestamp - 300,
            block.timestamp + 3600
        );

        vm.prank(buyer);
        router.cancelGlyph(nonce);
        assertTrue(router.cancelledNonces(buyer, nonce));

        vm.prank(relayer);
        vm.expectRevert(GlyphRouter.GlyphAlreadyCancelled.selector);
        router.settleGlyph(p);
    }

    // 11. Merchant approves router and calls refundGlyph(receiptId); buyer receives refund; second call reverts.
    function test_MerchantRefund_And_NoDoubleRefund() public {
        uint256 amount = 40 * ONE_USD8;
        (GlyphRouter.GlyphPayload memory p,) = _signGlyph(
            merchant,
            amount,
            1 * ONE_USD8,
            0,
            keccak256("Refundable Order"),
            bytes16(keccak256("salt-11")),
            block.timestamp - 300,
            block.timestamp + 3600
        );

        vm.prank(merchant);
        bytes32 receiptId = router.settleGlyph(p);

        uint256 buyerAfterSettle = token.balanceOf(buyer);
        assertEq(token.balanceOf(merchant), amount);

        vm.startPrank(merchant);
        token.approve(address(router), amount);
        router.refundGlyph(receiptId);
        vm.stopPrank();

        assertEq(token.balanceOf(buyer), buyerAfterSettle + amount);
        assertEq(token.balanceOf(merchant), 0);

        vm.prank(merchant);
        vm.expectRevert(GlyphRouter.AlreadyRefunded.selector);
        router.refundGlyph(receiptId);
    }

    // 12. Fuzz mutating merchant, maxRelayerFee, memoHash, or salt across 256 runs.
    function testFuzz_CommitmentNonceIntegrity(
        address fuzzedMerchant,
        uint256 fuzzedMaxFee,
        bytes32 fuzzedMemoHash,
        bytes16 fuzzedSalt
    ) public {
        vm.assume(fuzzedMerchant != address(0));
        vm.assume(fuzzedMerchant != merchant);

        uint256 amount = 10 * ONE_USD8;
        uint256 origMaxFee = 1 * ONE_USD8;
        bytes32 origMemo = keccak256("Fuzz Original");
        bytes16 origSalt = bytes16(keccak256("fuzz-orig-salt"));

        (GlyphRouter.GlyphPayload memory orig, bytes32 origNonce) = _signGlyph(
            merchant, amount, origMaxFee, 0, origMemo, origSalt, block.timestamp - 300, block.timestamp + 3600
        );

        bytes32 mutatedNonce = router.computeCommitmentNonce(fuzzedMerchant, fuzzedMaxFee, fuzzedMemoHash, fuzzedSalt);
        assertNotEq(mutatedNonce, origNonce);

        // Mutating merchant in payload causes ecrecover mismatch
        GlyphRouter.GlyphPayload memory tampered = orig;
        tampered.merchant = fuzzedMerchant;
        vm.expectRevert("Invalid signature");
        router.settleGlyph(tampered);

        // Mutating maxRelayerFee causes ecrecover mismatch (unless by miracle equal to origMaxFee, then test memo/salt)
        if (fuzzedMaxFee != origMaxFee) {
            GlyphRouter.GlyphPayload memory tamperedFee = orig;
            tamperedFee.maxRelayerFee = fuzzedMaxFee;
            vm.expectRevert("Invalid signature");
            router.settleGlyph(tamperedFee);
        }

        if (fuzzedMemoHash != origMemo) {
            GlyphRouter.GlyphPayload memory tamperedMemo = orig;
            tamperedMemo.memoHash = fuzzedMemoHash;
            vm.expectRevert("Invalid signature");
            router.settleGlyph(tamperedMemo);
        }

        if (fuzzedSalt != origSalt) {
            GlyphRouter.GlyphPayload memory tamperedSalt = orig;
            tamperedSalt.salt = fuzzedSalt;
            vm.expectRevert("Invalid signature");
            router.settleGlyph(tamperedSalt);
        }
    }

    // 13. Buyer signs EIP-3009 cancelAuthorization offline (0 gas); relayer submits it and subsequent settlement reverts.
    function test_GaslessCancelAuthorization_ViaToken() public {
        (GlyphRouter.GlyphPayload memory p, bytes32 nonce) = _signGlyph(
            merchant,
            18 * ONE_USD8,
            1 * ONE_USD8,
            0,
            keccak256("Gasless Cancel"),
            bytes16(keccak256("salt-13")),
            block.timestamp - 300,
            block.timestamp + 3600
        );

        bytes32 cancelStructHash = keccak256(abi.encode(token.CANCEL_AUTHORIZATION_TYPEHASH(), buyer, nonce));
        bytes32 cancelDigest = keccak256(abi.encodePacked("\x19\x01", token.DOMAIN_SEPARATOR(), cancelStructHash));
        (uint8 cv, bytes32 cr, bytes32 cs) = vm.sign(buyerKey, cancelDigest);

        // Relayer pays gas on behalf of zero-gas Pocket Key
        vm.prank(relayer);
        token.cancelAuthorization(buyer, nonce, cv, cr, cs);
        assertTrue(token.authorizationState(buyer, nonce));

        vm.prank(relayer);
        vm.expectRevert("Authorization already used");
        router.settleGlyph(p);
    }
}
