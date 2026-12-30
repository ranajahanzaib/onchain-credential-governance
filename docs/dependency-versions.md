# Dependency versions

Solidity 0.8.39 is pinned in the resolver source. The upstream EAS implementation requires exactly 0.8.29, so local deployment compiles it separately using the solc-eas npm alias. EAS interfaces are imported from eas-contracts 1.9.0. The deployed protocol version is independent of the npm version.

OpenZeppelin Contracts 5.6.1 supplies delayed default-admin transfer. The project uses Foundry 1.11.0. forge-std v1.18.0 is vendored from the official release and supplies the test and deployment cheatcode interfaces.

Npm versions are pinned in package manifests and resolved in pnpm-lock.yaml. Workspace overrides remove the unused Hardhat dependency of the EAS contracts package and update transitive ws, uuid, and tmp dependencies. Run pnpm audit to check the current advisory status. EAS SDK 2.10.0 provides the optional SchemaEncoder adapter, tested against viem encoding. Transaction transport uses viem.

Sources

- https://www.npmjs.com/package/@ethereum-attestation-service/eas-contracts
- https://www.npmjs.com/package/@ethereum-attestation-service/eas-sdk
- https://www.npmjs.com/package/@openzeppelin/contracts
- https://github.com/foundry-rs/foundry/releases/tag/v1.11.0
- https://github.com/foundry-rs/forge-std/releases/tag/v1.18.0
- https://docs.attest.org/docs/quick--start/contracts

Both testnets returned EAS version 1.4.1-beta.3 and registry version 1.3.1-beta.2 during read-only verification. These observations do not assert deployment of CredentialMesh.

The frontend uses wagmi for injected connections, TanStack Query for block-pinned verification, TanStack Table for sorting, Recharts for activity, React Hook Form and Zod for issuance, Radix for dialogs, Tailwind and shadcn-style local components for controls, and Motion for reduced-motion-aware transitions. Exact versions are recorded in the workspace manifests and lockfile. TanStack Table 9.3.1 uses the explicit feature configuration and useTable API.

Slither 0.11.6 analyzes the resolver using the pinned compiler and isolated dependency sources. Timestamp findings are documented in slither-report.txt.
