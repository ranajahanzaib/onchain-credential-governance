// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {SchemaResolver} from "@ethereum-attestation-service/eas-contracts/contracts/resolver/SchemaResolver.sol";
import {IEAS} from "@ethereum-attestation-service/eas-contracts/contracts/IEAS.sol";
import {Attestation} from "@ethereum-attestation-service/eas-contracts/contracts/Common.sol";
import {SchemaRecord} from "@ethereum-attestation-service/eas-contracts/contracts/ISchemaRegistry.sol";
import {
    AccessControlDefaultAdminRules
} from "@openzeppelin/contracts/access/extensions/AccessControlDefaultAdminRules.sol";

contract CredentialResolver is SchemaResolver, AccessControlDefaultAdminRules {
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");
    string public constant SCHEMA = "bytes32 credentialType, bytes32 credentialId, bytes32 metadataHash";
    uint64 public immutable minLifetime;
    uint64 public immutable maxLifetime;
    bytes32 public schemaUID;
    bool public paused;

    enum Status {
        NOT_FOUND,
        WRONG_SCHEMA,
        VALID,
        EXPIRED,
        REVOKED,
        INVALID
    }
    error InvalidPolicy();
    error InvalidSchema();
    error AlreadyBound();
    error InvalidCredential();
    error UnauthorizedIssuer();
    error IssuancePaused();
    error UnexpectedValue();
    event SchemaBound(bytes32 indexed uid);
    event IssuancePauseChanged(bool paused);

    constructor(IEAS eas, address admin, uint64 minimum, uint64 maximum)
        SchemaResolver(eas)
        AccessControlDefaultAdminRules(2 days, admin)
    {
        if (minimum == 0 || maximum < minimum || address(eas).code.length == 0) {
            revert InvalidPolicy();
        }
        minLifetime = minimum;
        maxLifetime = maximum;
    }

    function bindSchema(bytes32 uid) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (schemaUID != bytes32(0)) revert AlreadyBound();
        SchemaRecord memory record = _eas.getSchemaRegistry().getSchema(uid);
        if (
            uid == bytes32(0) || record.uid != uid || address(record.resolver) != address(this) || !record.revocable
                || keccak256(bytes(record.schema)) != keccak256(bytes(SCHEMA))
        ) revert InvalidSchema();
        schemaUID = uid;
        emit SchemaBound(uid);
    }

    function setPaused(bool value) external onlyRole(DEFAULT_ADMIN_ROLE) {
        paused = value;
        emit IssuancePauseChanged(value);
    }

    function isAuthorizedIssuer(address issuer) external view returns (bool) {
        return hasRole(ISSUER_ROLE, issuer);
    }

    function getPolicy() external view returns (bytes32, uint64, uint64, bool) {
        return (schemaUID, minLifetime, maxLifetime, paused);
    }

    function onAttest(Attestation calldata a, uint256 value) internal view override returns (bool) {
        if (value != 0) revert UnexpectedValue();
        if (schemaUID == bytes32(0) || a.schema != schemaUID) revert InvalidSchema();
        if (paused) revert IssuancePaused();
        if (!hasRole(ISSUER_ROLE, a.attester)) revert UnauthorizedIssuer();
        if (!validFields(a) || a.expirationTime <= block.timestamp) revert InvalidCredential();
        uint256 lifetime = uint256(a.expirationTime) - block.timestamp;
        if (lifetime < minLifetime || lifetime > maxLifetime) revert InvalidCredential();
        return true;
    }

    function onRevoke(Attestation calldata a, uint256 value) internal view override returns (bool) {
        if (value != 0) revert UnexpectedValue();
        if (schemaUID == bytes32(0) || a.schema != schemaUID) revert InvalidSchema();
        return true;
    }

    function validFields(Attestation memory a) internal pure returns (bool) {
        if (
            a.recipient == address(0) || a.attester == address(0) || !a.revocable || a.expirationTime == 0
                || a.expirationTime <= a.time || a.data.length != 96
        ) return false;
        (bytes32 kind, bytes32 id,) = abi.decode(a.data, (bytes32, bytes32, bytes32));
        return kind != bytes32(0) && id != bytes32(0);
    }

    function getCredentialDetails(bytes32 uid) public view returns (Status status, Attestation memory a) {
        a = _eas.getAttestation(uid);
        if (a.uid == bytes32(0)) return (Status.NOT_FOUND, a);
        if (schemaUID == bytes32(0) || a.schema != schemaUID) return (Status.WRONG_SCHEMA, a);
        if (a.revocationTime != 0) return (Status.REVOKED, a);
        if (
            !validFields(a) || uint256(a.expirationTime) - a.time < minLifetime
                || uint256(a.expirationTime) - a.time > maxLifetime
        ) return (Status.INVALID, a);
        if (block.timestamp >= a.expirationTime) return (Status.EXPIRED, a);
        return (Status.VALID, a);
    }

    function getCredentialStatus(bytes32 uid) external view returns (Status status) {
        (status,) = getCredentialDetails(uid);
    }

    function isValidCredential(bytes32 uid) external view returns (bool) {
        (Status status,) = getCredentialDetails(uid);
        return status == Status.VALID;
    }
}
