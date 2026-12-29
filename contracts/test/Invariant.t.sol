// SPDX-License-Identifier: MIT
pragma solidity 0.8.29;

import {LifecycleTest, Resolver} from "./Lifecycle.t.sol";
import {StdInvariant} from "forge-std/StdInvariant.sol";
import {Vm} from "forge-std/Vm.sol";
import {EAS} from "@ethereum-attestation-service/eas-contracts/contracts/EAS.sol";
import {
    AttestationRequest,
    AttestationRequestData,
    RevocationRequest,
    RevocationRequestData
} from "@ethereum-attestation-service/eas-contracts/contracts/IEAS.sol";

contract LifecycleHandler {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    EAS immutable eas;
    Resolver immutable resolver;
    bytes32 immutable schema;
    address immutable admin;
    address constant issuer = address(0x1234);
    bytes32[] public ids;
    mapping(bytes32 => bool) public revoked;
    mapping(bytes32 => bool) public expired;

    constructor(EAS e, Resolver r, bytes32 s, address a) {
        eas = e;
        resolver = r;
        schema = s;
        admin = a;
    }

    function issue() external {
        AttestationRequest memory req = AttestationRequest(
            schema,
            AttestationRequestData(
                address(0x5678),
                uint64(block.timestamp + 120),
                true,
                bytes32(0),
                abi.encode(bytes32(uint256(1)), bytes32(uint256(2)), bytes32(0)),
                0
            )
        );
        vm.prank(issuer);
        try eas.attest(req) returns (bytes32 uid) {
            ids.push(uid);
        } catch {}
    }

    function revoke(uint256 seed) external {
        if (ids.length == 0) return;
        bytes32 uid = ids[seed % ids.length];
        vm.prank(issuer);
        try eas.revoke(RevocationRequest(schema, RevocationRequestData(uid, 0))) {
            revoked[uid] = true;
        } catch {}
    }

    function advance(uint32 secondsForward) external {
        vm.warp(block.timestamp + uint256(secondsForward % 300));
        for (uint256 i; i < ids.length; i++) {
            if (resolver.getCredentialStatus(ids[i]) == 3) expired[ids[i]] = true;
        }
    }

    function pause(bool value) external {
        vm.prank(admin);
        resolver.setPaused(value);
    }

    function membership(bool value) external {
        vm.prank(admin);
        if (value) resolver.grantRole(keccak256("ISSUER_ROLE"), issuer);
        else resolver.revokeRole(keccak256("ISSUER_ROLE"), issuer);
    }

    function count() external view returns (uint256) {
        return ids.length;
    }
}

contract LifecycleInvariantTest is LifecycleTest, StdInvariant {
    LifecycleHandler handler;

    function setUp() public override {
        super.setUp();
        handler = new LifecycleHandler(eas, resolver, schema, address(this));
        targetContract(address(handler));
    }

    function invariant_terminalStatesAndHistoricalValidity() public view {
        for (uint256 i; i < handler.count(); i++) {
            bytes32 uid = handler.ids(i);
            uint8 status = resolver.getCredentialStatus(uid);
            require(status == 2 || status == 3 || status == 4);
            if (handler.revoked(uid)) require(status == 4);
            if (handler.expired(uid)) require(status == 3 || status == 4);
        }
    }
}
