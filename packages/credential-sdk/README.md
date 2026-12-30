# @credentialmesh/sdk

TypeScript helpers for encoding, issuing, and verifying EAS credentials.

```bash
npm install @credentialmesh/sdk
```

Use `encodeCredential` to encode the CredentialMesh schema and `credentialClient` with a viem public client and deployment manifest to read or write credentials. A wallet client is only needed for issuing or revoking.

```ts
import { credentialClient, encodeCredential } from "@credentialmesh/sdk";
```

`@credentialmesh/sdk/eas` is a Node.js ESM adapter that uses the EAS SDK `SchemaEncoder`. Install `@ethereum-attestation-service/eas-sdk` separately only if you use this adapter; the main SDK entry does not require it.

The resolver ABI is provided by the package dependency `@credentialmesh/contract-abis`.
