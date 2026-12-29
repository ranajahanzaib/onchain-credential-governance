# Credential encoding

The exact revocable EAS schema is

```text
bytes32 credentialType, bytes32 credentialId, bytes32 metadataHash
```

Type and ID must be nonzero. IDs are issuer-defined and need not be globally unique. The optional metadata commitment may be zero. Recipient, attester, expiration, revocation, reference and creation time come from EAS.

Solidity

```solidity
bytes memory data = abi.encode(bytes32(uint256(1)), bytes32(uint256(2)), bytes32(0));
```

TypeScript

```ts
import { encodeAbiParameters, parseAbiParameters, zeroHash, toHex } from "viem";
const data = encodeAbiParameters(
  parseAbiParameters("bytes32, bytes32, bytes32"),
  [toHex(1n, { size: 32 }), toHex(2n, { size: 32 }), zeroHash],
);
```

The result is 96 bytes. Never put personal records on-chain. Hashing predictable personal information does not make it private. Use a high-entropy random salt in an off-chain commitment scheme when appropriate and protect the salt and evidence.
