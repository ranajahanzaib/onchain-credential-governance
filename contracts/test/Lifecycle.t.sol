// SPDX-License-Identifier: MIT
pragma solidity 0.8.29;

import {EAS} from "@ethereum-attestation-service/eas-contracts/contracts/EAS.sol";
import {SchemaRegistry} from "@ethereum-attestation-service/eas-contracts/contracts/SchemaRegistry.sol";
import {ISchemaRegistry} from "@ethereum-attestation-service/eas-contracts/contracts/ISchemaRegistry.sol";
import {
    IEAS,
    MultiAttestationRequest,
    MultiRevocationRequest,
    AttestationRequest,
    AttestationRequestData,
    RevocationRequest,
    RevocationRequestData
} from "@ethereum-attestation-service/eas-contracts/contracts/IEAS.sol";

import {Attestation} from "@ethereum-attestation-service/eas-contracts/contracts/Common.sol";
import {ISchemaResolver} from "@ethereum-attestation-service/eas-contracts/contracts/resolver/ISchemaResolver.sol";

import {Vm} from "forge-std/Vm.sol";

interface Resolver {
    function bindSchema(bytes32) external;
    function grantRole(bytes32, address) external;
    function revokeRole(bytes32, address) external;
    function setPaused(bool) external;
    function getCredentialStatus(bytes32) external view returns (uint8);
}

contract LifecycleTest {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    EAS eas;
    SchemaRegistry registry;
    Resolver resolver;
    bytes32 schema;
    address constant issuer = address(0x1234);
    bytes32 constant role = keccak256("ISSUER_ROLE");

    function setUp() public virtual {
        registry = new SchemaRegistry();
        eas = new EAS(ISchemaRegistry(address(registry)));
        bytes memory code = abi.encodePacked(
            vm.getCode("CredentialResolver.sol:CredentialResolver"),
            abi.encode(address(eas), address(this), uint64(60), uint64(365 days))
        );
        address deployed;
        assembly { deployed := create(0, add(code, 32), mload(code)) }
        require(deployed != address(0));
        resolver = Resolver(deployed);
        schema = registry.register(
            "bytes32 credentialType, bytes32 credentialId, bytes32 metadataHash", ISchemaResolver(deployed), true
        );
        resolver.bindSchema(schema);
        resolver.grantRole(role, issuer);
    }

    function request() internal view returns (AttestationRequest memory) {
        return AttestationRequest(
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
    }

    function testLifecycle() public {
        vm.prank(issuer);
        bytes32 uid = eas.attest(request());
        require(resolver.getCredentialStatus(uid) == 2);
        resolver.revokeRole(role, issuer);
        require(resolver.getCredentialStatus(uid) == 2);
        resolver.setPaused(true);
        vm.prank(issuer);
        eas.revoke(RevocationRequest(schema, RevocationRequestData(uid, 0)));
        require(resolver.getCredentialStatus(uid) == 4);
        vm.prank(issuer);
        vm.expectRevert();
        eas.revoke(RevocationRequest(schema, RevocationRequestData(uid, 0)));
    }

    function testExpirationBoundary() public {
        vm.prank(issuer);
        bytes32 uid = eas.attest(request());
        vm.warp(block.timestamp + 120);
        require(resolver.getCredentialStatus(uid) == 3);
    }

    function testUnauthorizedAndPaused() public {
        vm.expectRevert();
        eas.attest(request());
        resolver.setPaused(true);
        vm.prank(issuer);
        vm.expectRevert();
        eas.attest(request());
    }

    function testFuzzLifetime(uint32 lifetime) public {
        AttestationRequest memory req = request();
        uint256 duration = uint256(lifetime) % (400 days);
        req.data.expirationTime = uint64(block.timestamp + duration);
        vm.prank(issuer);
        if (duration < 60 || duration > 365 days) {
            vm.expectRevert();
            eas.attest(req);
        } else {
            bytes32 uid = eas.attest(req);
            require(resolver.getCredentialStatus(uid) == 2);
            vm.warp(block.timestamp + duration);
            require(resolver.getCredentialStatus(uid) == 3);
        }
    }

    function testFuzzUnauthorized(address actor) public {
        if (actor == issuer) return;
        vm.prank(actor);
        vm.expectRevert();
        eas.attest(request());
    }

    function testFuzzRecipient(address recipient) public {
        if (recipient == address(0)) return;
        AttestationRequest memory req = request();
        req.data.recipient = recipient;
        vm.prank(issuer);
        bytes32 uid = eas.attest(req);
        require(resolver.getCredentialStatus(uid) == 2);
    }

    function testBindingAndMissing() public {
        vm.expectRevert();
        resolver.bindSchema(schema);
        require(resolver.getCredentialStatus(bytes32(uint256(1))) == 0);
    }

    function testBatchLifecycle() public {
        AttestationRequestData[] memory entries = new AttestationRequestData[](2);
        entries[0] = request().data;
        entries[1] = request().data;
        entries[1].recipient = address(0x9876);
        MultiAttestationRequest[] memory requests = new MultiAttestationRequest[](1);
        requests[0] = MultiAttestationRequest(schema, entries);
        vm.prank(issuer);
        bytes32[] memory uids = eas.multiAttest(requests);
        require(uids.length == 2 && resolver.getCredentialStatus(uids[0]) == 2);
        RevocationRequestData[] memory revocations = new RevocationRequestData[](2);
        revocations[0] = RevocationRequestData(uids[0], 0);
        revocations[1] = RevocationRequestData(uids[1], 0);
        MultiRevocationRequest[] memory batch = new MultiRevocationRequest[](1);
        batch[0] = MultiRevocationRequest(schema, revocations);
        vm.prank(issuer);
        eas.multiRevoke(batch);
        require(resolver.getCredentialStatus(uids[0]) == 4 && resolver.getCredentialStatus(uids[1]) == 4);
    }

    function testBatchInvalidIsAtomic() public {
        AttestationRequestData[] memory entries = new AttestationRequestData[](2);
        entries[0] = request().data;
        entries[1] = request().data;
        entries[1].revocable = false;
        MultiAttestationRequest[] memory requests = new MultiAttestationRequest[](1);
        requests[0] = MultiAttestationRequest(schema, entries);
        vm.prank(issuer);
        vm.expectRevert();
        eas.multiAttest(requests);
    }

    function testWrongSchemaAndDirectCallback() public {
        bytes32 other = registry.register("bytes32 other", ISchemaResolver(address(uint160(address(resolver)))), true);
        AttestationRequest memory r = request();
        r.schema = other;
        vm.prank(issuer);
        vm.expectRevert();
        eas.attest(r);
        Attestation memory empty;
        (bool ok, bytes memory reason) = address(resolver)
            .call(
                abi.encodeWithSignature(
                    "attest((bytes32,bytes32,uint64,uint64,uint64,bytes32,address,address,bool,bytes))", empty
                )
            );
        require(reason.length >= 4 && bytes4(reason) == bytes4(keccak256("AccessDenied()")));
        require(!ok);
    }

    function testFuzzInvalidPayload(bytes calldata payload) public {
        if (payload.length == 96) return;
        AttestationRequest memory r = request();
        r.data.data = payload;
        vm.prank(issuer);
        vm.expectRevert();
        eas.attest(r);
    }
}
