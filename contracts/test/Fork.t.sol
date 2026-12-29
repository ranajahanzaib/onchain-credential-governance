// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {CredentialResolver} from "../src/CredentialResolver.sol";
import {
    IEAS,
    AttestationRequest,
    AttestationRequestData,
    RevocationRequest,
    RevocationRequestData
} from "@ethereum-attestation-service/eas-contracts/contracts/IEAS.sol";
import {ISchemaRegistry} from "@ethereum-attestation-service/eas-contracts/contracts/ISchemaRegistry.sol";
import {ISchemaResolver} from "@ethereum-attestation-service/eas-contracts/contracts/resolver/ISchemaResolver.sol";

interface ForkVm {
    function envOr(string calldata, string calldata) external returns (string memory);
    function createSelectFork(string calldata, uint256) external returns (uint256);
    function skip(bool) external;
}

contract ForkTest {
    ForkVm constant vm = ForkVm(address(uint160(uint256(keccak256("hevm cheat code")))));
    address constant EAS = 0x4200000000000000000000000000000000000021;
    address constant REGISTRY = 0x4200000000000000000000000000000000000020;

    function testBaseSepolia() public {
        run("BASE_SEPOLIA_RPC", 74099206, 84532);
    }

    function testOptimismSepolia() public {
        run("OP_SEPOLIA_RPC", 52969586, 11155420);
    }

    function run(string memory env, uint256 blockNumber, uint256 chain) internal {
        string memory rpc = vm.envOr(env, string(""));
        if (bytes(rpc).length == 0) {
            vm.skip(true);
            return;
        }
        vm.createSelectFork(rpc, blockNumber);
        require(block.chainid == chain && EAS.code.length > 0 && REGISTRY.code.length > 0);
        IEAS eas = IEAS(EAS);
        require(address(eas.getSchemaRegistry()) == REGISTRY);
        CredentialResolver resolver = new CredentialResolver(eas, address(this), 60, 365 days);
        bytes32 schema = ISchemaRegistry(REGISTRY).register(resolver.SCHEMA(), ISchemaResolver(address(resolver)), true);
        resolver.bindSchema(schema);
        resolver.grantRole(resolver.ISSUER_ROLE(), address(this));
        bytes memory payload = abi.encode(bytes32(uint256(1)), bytes32(uint256(2)), bytes32(0));
        AttestationRequestData memory data =
            AttestationRequestData(address(0x1234), uint64(block.timestamp + 120), true, bytes32(0), payload, 0);
        bytes32 uid = eas.attest(AttestationRequest(schema, data));
        require(resolver.isValidCredential(uid));
        eas.revoke(RevocationRequest(schema, RevocationRequestData(uid, 0)));
        require(resolver.getCredentialStatus(uid) == CredentialResolver.Status.REVOKED);
    }
}
