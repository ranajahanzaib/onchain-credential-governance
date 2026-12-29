// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Script} from "forge-std/Script.sol";
import {CredentialResolver} from "../src/CredentialResolver.sol";
import {IEAS} from "@ethereum-attestation-service/eas-contracts/contracts/IEAS.sol";
import {ISchemaResolver} from "@ethereum-attestation-service/eas-contracts/contracts/resolver/ISchemaResolver.sol";

contract DeployResolver is Script {
    function run() external returns (CredentialResolver resolver, bytes32 schema) {
        uint256 expectedChain = vm.envUint("EXPECTED_CHAIN_ID");
        require(block.chainid == expectedChain, "Chain mismatch");
        require(vm.envBool("CONFIRM_RESOLVER_DEPLOYMENT"), "Deployment not confirmed");
        uint256 key = vm.envUint("DEPLOYER_KEY");
        address admin = vm.addr(key);
        IEAS eas = IEAS(vm.envAddress("EAS_ADDRESS"));
        require(address(eas).code.length != 0, "Missing EAS");
        vm.startBroadcast(key);
        resolver = new CredentialResolver(eas, admin, 60, 365 days);
        schema = eas.getSchemaRegistry().register(resolver.SCHEMA(), ISchemaResolver(address(resolver)), true);
        resolver.bindSchema(schema);
        address issuer = vm.envOr("ISSUER_ADDRESS", address(0));
        if (issuer != address(0)) resolver.grantRole(resolver.ISSUER_ROLE(), issuer);
        vm.stopBroadcast();
    }
}
