# Security guidance

Use a multisignature as the default administrator. The OpenZeppelin default-admin transfer delay is two days. Protect issuer keys separately. Removing a role affects future issuance only. An administrator cannot revoke another issuer's attestation. Lost issuer keys can leave credentials active until expiration.

The resolver rejects unexpected value, mismatched schemas, invalid payloads and out-of-policy lifetimes. It relies on EAS to authenticate callbacks and original attesters. Revocation remains available during a pause and after role removal.

Treat RPC responses and indexed data as untrusted. Verify against an independently operated RPC and inspect the chain ID, resolver code and schema binding. The project has not received a professional audit. Review and audit before production use.

Slither 0.11.6 reports two timestamp findings. The resolver intentionally uses
block timestamps for expiration and lifetime enforcement. Validator influence
over timestamps remains a limitation of this policy. See
`docs/slither-report.txt` and run `pnpm contracts:slither` with the pinned
compiler and Slither installed.
