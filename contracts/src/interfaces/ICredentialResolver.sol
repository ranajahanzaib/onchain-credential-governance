// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Attestation} from "@ethereum-attestation-service/eas-contracts/contracts/Common.sol";

interface ICredentialResolver {
    enum Status {
        NOT_FOUND,
        WRONG_SCHEMA,
        VALID,
        EXPIRED,
        REVOKED,
        INVALID
    }

    function getCredentialStatus(bytes32 uid) external view returns (Status);
    function getCredentialDetails(bytes32 uid) external view returns (Status, Attestation memory);
    function isValidCredential(bytes32 uid) external view returns (bool);
    function isAuthorizedIssuer(address issuer) external view returns (bool);
    function getPolicy() external view returns (bytes32, uint64, uint64, bool);
}
