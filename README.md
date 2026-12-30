# CredentialMesh

CredentialMesh is an EAS-native credential lifecycle resolver and dashboard. Issuers create revocable, expiring attestations directly through EAS. The resolver enforces issuance policy and reads EAS records for verification.

![Credential overview](docs/screenshots/overview.png)

The screenshots show the dashboard’s synthetic, read-only fixture workspace.

## Showcase

| Workflow                                               | View                                                            |
| ------------------------------------------------------ | --------------------------------------------------------------- |
| Explore expired credentials and filter indexed records | [Credential explorer](docs/screenshots/credential-explorer.png) |
| Inspect a credential and its verification checks       | [Verification](docs/screenshots/verification.png)               |
| Review the resolver’s issuance rules                   | [Resolver policy](docs/screenshots/resolver-policy.png)         |

These views use local development accounts and attestations. [The integration guide](docs/integration-guide.md) also shows how to verify a credential from the CLI and SDK.

## Get started

Install Node.js 22, pnpm 12.10.0 and [Foundry 1.11.0](https://github.com/foundry-rs/foundry/releases/tag/v1.11.0). Then run

```bash
pnpm install
pnpm dev
```

Without deployment configuration the dashboard opens a labeled, read-only fixture workspace. The default port is 3000. Use `pnpm dev --port 3001` if it is occupied.

For a real local chain, run `pnpm chain:start` in one terminal and the following in another

```bash
pnpm contracts:build
pnpm chain:seed
pnpm dev:local
```

The seed script deploys the upstream EAS and SchemaRegistry contracts with Solidity 0.8.29, deploys the resolver with 0.8.39, registers and binds the schema, authorizes eight issuers, and creates 150 real attestations. It writes the local manifest and `apps/web/.env.local`. Start with a fresh Anvil instance for deterministic accounts and addresses. Re-seeding an existing chain creates additional deployments. Anvil must expose at least ten unlocked local accounts. Never use development accounts on a public network.

## Components

- `contracts/src` contains the immutable resolver and access control.
- `contracts/test` exercises real EAS contracts with Foundry.
- `@credentialmesh/sdk` provides typed encoding and read/write helpers.
- `@credentialmesh/chain-indexer` provides incremental event indexing and caching.
- `@credentialmesh/contract-abis` contains the generated resolver ABI used by the SDK.
- `apps/web` provides the responsive operations console.
- `scripts` contains local seeding, deployment and verification tools.
- `deployments` records network configuration and actual local deployment results.

```mermaid
flowchart LR
  I[Issuer wallet] --> E[EAS attest or revoke]
  E --> R[CredentialResolver]
  R -->|policy check| E
  V[Verifier] --> R
  R -->|read attestation| E
```

## Checks

```bash
pnpm contracts:test
pnpm contracts:gas
pnpm abis:generate
pnpm test
pnpm typecheck
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
pnpm deploy:verify
```

Set `BASE_SEPOLIA_RPC` and `OP_SEPOLIA_RPC` to run the optional fork tests. Set `TEST_LIVE=1` for browser verification of seeded local credentials.

The browser tests expect a running production or development server at `TEST_URL`, defaulting to `http://127.0.0.1:3001`. Set `CHROME_PATH` to use an installed Chrome executable. The deployment verification command makes read-only public testnet RPC calls.

## Networks and deployment

Base Sepolia and Optimism Sepolia have official EAS and SchemaRegistry predeploy addresses listed in `deployments`. These files describe protocol addresses only. No public CredentialMesh resolver has been deployed by this project. See [deployment instructions](docs/deployment.md).

## Integration

```ts
import { credentialClient, encodeCredential } from "@credentialmesh/sdk";
import { keccak256, toBytes, zeroHash } from "viem";

const data = encodeCredential(
  keccak256(toBytes("Developer certification")),
  keccak256(toBytes("issuer-local-id")),
  zeroHash,
);
const credentials = credentialClient(publicClient, manifest, walletClient);
const uid = await credentials.issue(recipient, expirationUnixSeconds, data);
const result = await credentials.verify(uid);
```

A verifier needs only a public client. The returned status is evaluated at the queried block. See [integration](docs/integration-guide.md) and [schema](docs/credential-schema.md).

## Security and limitations

EAS is authoritative. Removing an issuer prevents future issuance and preserves existing credentials. Only the original attester can revoke through the normal EAS authorization path. Loss of that key can make revocation impossible. Use a multisignature administrator and independent RPC providers for production deployments. The resolver has not undergone a professional security audit.

The dashboard starts with a window of up to 5,001 blocks, labels partial coverage, and incrementally caches events in IndexedDB with overlapping rescans. It reads current records for observed UIDs. Initial historical coverage can remain partial. Public verification remains available by UID with a configured deployment. Fixture data is synthetic and read-only. The console supports a list of configured deployments through `NEXT_PUBLIC_DEPLOYMENTS`. Fork tests use the pinned blocks in `contracts/test/Fork.t.sol` and require RPC access. Browser tests cover read-only lifecycle verification and navigation; wallet-driven transactions require a connected wallet and a configured deployment.

Read the [threat model](docs/threat-model.md) and [security guidance](docs/security.md) before deployment.

## License & Custom Work

[![Hire me](https://img.shields.io/badge/Open%20to%20work-work%40withrana.com-brightgreen)](mailto:work@withrana.com) [![LinkedIn](https://img.shields.io/badge/LinkedIn-workwithrana-0A66C2?style=flat&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/workwithrana)
[![Upwork](https://img.shields.io/badge/Upwork-Hire%20Me-14A800?style=flat&logo=upwork&logoColor=white)](https://www.upwork.com/freelancers/~01bbcf6edb91a8df5f)
[![Contra](https://img.shields.io/badge/Contra-Hire%20Me-000000?style=flat)](https://contra.com/ranajahanzaib/)

**License:** MIT, see [LICENSE](LICENSE). Free for personal, academic, and commercial use.

**Author:** Rana Jahanzaib

**Need this built for your stack?** Email me what you’re working on: work@withrana.com
