# Threat model

| Threat                     | Control and residual risk                                                                    |
| -------------------------- | -------------------------------------------------------------------------------------------- |
| Unauthorized issuance      | EAS-only callbacks and issuer role check                                                     |
| Unauthorized revocation    | EAS checks the original attester; resolver checks schema                                     |
| Direct callback invocation | Official onlyEAS modifier                                                                    |
| Schema substitution        | One-time binding checks registry UID, resolver, revocability and exact definition            |
| Malformed payload          | Exact 96-byte encoding and nonzero fields                                                    |
| Expiration bypass          | Immutable bounds and timestamp comparison; block timestamps have limited validator influence |
| Replay                     | EAS UID identifies each attestation; opaque IDs may repeat                                   |
| Role escalation            | OpenZeppelin access control and delayed admin transfer                                       |
| Admin compromise           | Multisig and operational key controls; compromised admin can authorize issuers               |
| Wrong protocol             | Verify chain, code, registry and schema before deployment                                    |
| ETH transfers              | Nonpayable resolver policy rejects value                                                     |
| Batch failure              | EAS and resolver callbacks execute atomically                                                |
| Cross-chain confusion      | Identify records by chain ID and UID                                                         |
| RPC manipulation           | Independent RPC verification and block-pinned reads                                          |
| Privacy exposure           | Avoid personal data and predictable commitments                                              |
