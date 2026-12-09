// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import "../src/GlyphRouter.sol";

contract DeployGlyphRouter is Script {
    function run() external {
        address tusd8 = vm.envAddress("TUSD8_ADDRESS");
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");

        vm.startBroadcast(deployerKey);
        GlyphRouter router = new GlyphRouter(tusd8);
        vm.stopBroadcast();

        console2.log("GlyphRouter deployed at:", address(router));
    }
}
