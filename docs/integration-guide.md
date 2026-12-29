# Integration

## Verify locally with the CLI or SDK

Start Anvil and seed the local deployment as described in the [README](../README.md). Open a credential in the dashboard and copy its attestation UID. Use it with either read only command below.

```bash
node scripts/credential.mjs verify local "$UID_VALUE"
node --experimental-strip-types examples/verify.mjs "$UID_VALUE" local
```

Set `UID_VALUE` to the copied UID before running the commands. Both commands read the local deployment manifest and query the resolver. The SDK example prints the chain ID, UID and status. During a local run, both commands returned `VALID` for the same attestation on chain 31337. UIDs can change when the chain is reseeded.

For a configured public deployment, replace `local` with the manifest name and set `RPC_URL` to an endpoint for that chain.

## Read a credential at a block

Import the generated resolver ABI and call `getCredentialDetails(uid)` through a public client on the intended chain. Pin a block number when producing a report. Status precedence is missing, wrong schema, revoked, invalid properties, expired, then valid. Enum values are 0 through 5 in the order NOT_FOUND, WRONG_SCHEMA, VALID, EXPIRED, REVOKED, INVALID.

```ts
const blockNumber = await publicClient.getBlockNumber();
const [status, attestation] = await publicClient.readContract({
  address: resolver,
  abi: resolverAbi,
  functionName: "getCredentialDetails",
  args: [uid],
  blockNumber,
});
```

Solidity

```solidity
interface ICredentialStatus {
    function isValidCredential(bytes32 uid) external view returns (bool);
}
```

An RPC error means verification is unavailable. A valid attestation does not establish the real-world truth of a qualification or the identity of its issuer. Issuer trust must be evaluated separately.
