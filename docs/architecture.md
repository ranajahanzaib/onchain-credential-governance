# Architecture

EAS stores attestations and enforces attester revocation permissions. CredentialResolver inherits the official SchemaResolver callback guards. Its immutable lifetime bounds and one-time schema binding define the policy. OpenZeppelin default-admin rules enforce a two-day delayed admin transfer.

```mermaid
sequenceDiagram
  participant I as Issuer
  participant E as EAS
  participant R as Resolver
  I->>E: attest(schema, payload, expiration)
  E->>R: protected attest callback
  R->>R: Check role, schema, fields and lifetime
  R-->>E: Accepted
  E-->>I: UID
  I->>E: revoke(schema, UID)
  E->>E: Check original attester
  E->>R: protected revoke callback
  R-->>E: Accepted
```

The web application queries logs for discovery and reads resolver state for status. Logs can be incomplete or reorganized. RPC failure is reported as unavailable. Direct verification does not depend on indexed discovery.

The browser index caches checkpoints by chain, EAS, resolver and schema in IndexedDB. It rescans a 12-block overlap and uses bounded 1,000-block ranges with retry. Public networks default to two confirmations. Initial scans are limited to 5,001 blocks and report partial coverage when appropriate.
