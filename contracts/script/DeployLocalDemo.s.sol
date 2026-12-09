// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import "../src/GlyphRouter.sol";
import "../test/MockTUSD8.sol";

contract DeployLocalDemo is Script {
    function run() external {
        // Use ANVIL_PRIVATE_KEY or Anvil Account #0 so QDay .env PRIVATE_KEY does not override local demo
        uint256 deployerKey =
            vm.envOr("ANVIL_PRIVATE_KEY", uint256(0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80));

        vm.startBroadcast(deployerKey);
        MockTUSD8 token = new MockTUSD8();
        GlyphRouter router = new GlyphRouter(address(token));

        // Mint 10,000 tUSD8 (8 decimals) to Anvil accounts #0, #1, #2
        uint256 mintAmount = 10_000 * 1e8;
        token.mint(0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266, mintAmount);
        token.mint(0x70997970C51812dc3A010C7d01b50e0d17dc79C8, mintAmount);
        token.mint(0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC, mintAmount);
        vm.stopBroadcast();

        console2.log("MockTUSD8 deployed at:", address(token));
        console2.log("GlyphRouter deployed at:", address(router));
    }
}
