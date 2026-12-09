// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../../src/GlyphRouter.sol";

interface ILiveTUSD8 is IERC3009Token {
    function name() external view returns (string memory);
    function symbol() external view returns (string memory);
    function decimals() external view returns (uint8);
    function version() external view returns (string memory);
    function DOMAIN_SEPARATOR() external view returns (bytes32);
    function RECEIVE_WITH_AUTHORIZATION_TYPEHASH() external view returns (bytes32);
    function CANCEL_AUTHORIZATION_TYPEHASH() external view returns (bytes32);
    function balanceOf(address account) external view returns (uint256);
    function approve(address spender, uint256 amount) external returns (bool);
    function cancelAuthorization(address authorizer, bytes32 nonce, uint8 v, bytes32 r, bytes32 s) external;
}

/**
 * @title GlyphRouterQDayForkTest
 * @notice Verifies GlyphRouter against the live FiatTokenV2 tUSD8 proxy on QDay Aevum Testnet (chainId 44005).
 * @dev Run with: FOUNDRY_PROFILE=fork forge test --fork-url https://rpc-test.qday.info -vvv
 */
contract GlyphRouterQDayForkTest is Test {
    address internal constant LIVE_TUSD8 = 0x456569838f1d43009A91ebA4263147Afd7233483;

    ILiveTUSD8 internal tusd8;
    GlyphRouter internal router;

    uint256 internal buyerKey = 0xB0B1;
    address internal buyer;
    address internal merchant = makeAddr("qdayMerchant");
    address internal relayer = makeAddr("qdayRelayer");

    uint256 internal constant ONE_TUSD8 = 1e6; // Live tUSD8 uses 6 decimals

    function setUp() public {
        require(block.chainid == 44005, "Must run with --fork-url https://rpc-test.qday.info");
        tusd8 = ILiveTUSD8(LIVE_TUSD8);
        router = new GlyphRouter(LIVE_TUSD8);
        buyer = vm.addr(buyerKey);

        deal(LIVE_TUSD8, buyer, 1_000 * ONE_TUSD8);
        assertEq(tusd8.balanceOf(buyer), 1_000 * ONE_TUSD8);
    }

    function _signForLiveTUSD8(
        address _merchant,
        uint256 _amount,
        uint256 _maxRelayerFee,
        uint256 _actualRelayerFee,
        bytes32 _memoHash,
        bytes16 _salt
    ) internal view returns (GlyphRouter.GlyphPayload memory p, bytes32 nonce) {
        nonce = router.computeCommitmentNonce(_merchant, _maxRelayerFee, _memoHash, _salt);
        p.from = buyer;
        p.merchant = _merchant;
        p.amount = _amount;
        p.maxRelayerFee = _maxRelayerFee;
        p.actualRelayerFee = _actualRelayerFee;
        p.memoHash = _memoHash;
        p.salt = _salt;
        p.validAfter = block.timestamp - 300;
        p.validBefore = block.timestamp + 3600;

        bytes32 structHash = keccak256(
            abi.encode(
                tusd8.RECEIVE_WITH_AUTHORIZATION_TYPEHASH(),
                buyer,
                address(router),
                _amount,
                p.validAfter,
                p.validBefore,
                nonce
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", tusd8.DOMAIN_SEPARATOR(), structHash));
        (p.v, p.r, p.s) = vm.sign(buyerKey, digest);
    }

    function testFork_LiveTUSD8_SettleBatchCancelAndRefund() public {
        assertEq(tusd8.decimals(), 6);
        assertEq(keccak256(bytes(tusd8.name())), keccak256(bytes("tUSD8")));
        assertEq(keccak256(bytes(tusd8.version())), keccak256(bytes("2")));

        // 1. Single settleGlyph on live FiatTokenV2 tUSD8
        (GlyphRouter.GlyphPayload memory single,) = _signForLiveTUSD8(
            merchant, 25 * ONE_TUSD8, 1 * ONE_TUSD8, 0, keccak256("QDay Espresso"), bytes16(keccak256("qday-1"))
        );
        vm.prank(merchant);
        bytes32 receiptId = router.settleGlyph(single);
        assertEq(tusd8.balanceOf(merchant), 25 * ONE_TUSD8);

        // 2. Merchant refundGlyph on live tUSD8
        vm.startPrank(merchant);
        tusd8.approve(address(router), 25 * ONE_TUSD8);
        router.refundGlyph(receiptId);
        vm.stopPrank();
        assertEq(tusd8.balanceOf(merchant), 0);
        assertEq(tusd8.balanceOf(buyer), 1_000 * ONE_TUSD8);

        // 3. Fault-isolated settleBatch with 2 valid + 1 gasless EIP-3009 cancelAuthorization
        (GlyphRouter.GlyphPayload memory b1,) = _signForLiveTUSD8(
            merchant, 10 * ONE_TUSD8, 1 * ONE_TUSD8, 0, keccak256("Batch 1"), bytes16(keccak256("qday-b1"))
        );
        (GlyphRouter.GlyphPayload memory b2, bytes32 nonce2) = _signForLiveTUSD8(
            merchant, 15 * ONE_TUSD8, 1 * ONE_TUSD8, 0, keccak256("Batch 2 Cancelled"), bytes16(keccak256("qday-b2"))
        );
        (GlyphRouter.GlyphPayload memory b3,) = _signForLiveTUSD8(
            merchant,
            20 * ONE_TUSD8,
            1 * ONE_TUSD8,
            500_000, // 0.5 tUSD8 relayer fee
            keccak256("Batch 3"),
            bytes16(keccak256("qday-b3"))
        );

        // Gasless cancelAuthorization signed by buyer and submitted by relayer
        bytes32 cancelHash = keccak256(abi.encode(tusd8.CANCEL_AUTHORIZATION_TYPEHASH(), buyer, nonce2));
        bytes32 cancelDigest = keccak256(abi.encodePacked("\x19\x01", tusd8.DOMAIN_SEPARATOR(), cancelHash));
        (uint8 cv, bytes32 cr, bytes32 cs) = vm.sign(buyerKey, cancelDigest);
        vm.prank(relayer);
        tusd8.cancelAuthorization(buyer, nonce2, cv, cr, cs);

        GlyphRouter.GlyphPayload[] memory batch = new GlyphRouter.GlyphPayload[](3);
        batch[0] = b1;
        batch[1] = b2;
        batch[2] = b3;

        vm.prank(relayer);
        (uint256 succeeded, uint256 failed) = router.settleBatch(batch);

        assertEq(succeeded, 2);
        assertEq(failed, 1);
        assertEq(tusd8.balanceOf(merchant), 10 * ONE_TUSD8 + (20 * ONE_TUSD8 - 500_000));
        assertEq(tusd8.balanceOf(relayer), 500_000);
    }
}
