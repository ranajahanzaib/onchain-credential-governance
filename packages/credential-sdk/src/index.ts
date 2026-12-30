import resolver from "@credentialmesh/contract-abis/resolver.json" with { type: "json" };
import {
  decodeAbiParameters,
  encodeAbiParameters,
  isAddress,
  isHex,
  parseAbi,
  parseAbiParameters,
  zeroHash,
  type Abi,
  type Address,
  type Hex,
  type PublicClient,
  type WalletClient,
} from "viem";
export const SCHEMA =
  "bytes32 credentialType, bytes32 credentialId, bytes32 metadataHash";
export const Status = [
  "NOT_FOUND",
  "WRONG_SCHEMA",
  "VALID",
  "EXPIRED",
  "REVOKED",
  "INVALID",
] as const;
const params = parseAbiParameters(SCHEMA);
export const easAbi = parseAbi([
  "function attest((bytes32 schema,(address recipient,uint64 expirationTime,bool revocable,bytes32 refUID,bytes data,uint256 value) data) request) payable returns (bytes32)",
  "function revoke((bytes32 schema,(bytes32 uid,uint256 value) data) request) payable",
  "function getAttestation(bytes32 uid) view returns ((bytes32 uid,bytes32 schema,uint64 time,uint64 expirationTime,uint64 revocationTime,bytes32 refUID,address recipient,address attester,bool revocable,bytes data))",
  "event Attested(address indexed recipient,address indexed attester,bytes32 uid,bytes32 indexed schemaUID)",
]);
export const resolverAbi: Abi = resolver as Abi;
export type Manifest = {
  chainId: number;
  eas: Address;
  registry: Address;
  resolver: Address;
  schemaUID: Hex;
  deploymentBlock: string;
};
export function parseManifest(value: unknown): Manifest {
  if (!value || typeof value !== "object") throw Error("Invalid manifest");
  const m = value as Manifest;
  if (
    !Number.isSafeInteger(m.chainId) ||
    m.chainId <= 0 ||
    ![m.eas, m.registry, m.resolver].every(
      (a) => typeof a === "string" && isAddress(a),
    ) ||
    !isHex(m.schemaUID) ||
    m.schemaUID.length !== 66 ||
    typeof m.deploymentBlock !== "string" ||
    !/^\d+$/.test(m.deploymentBlock)
  )
    throw Error("Invalid manifest");
  return m;
}
export function encodeCredential(kind: Hex, id: Hex, metadata: Hex = zeroHash) {
  if (
    [kind, id, metadata].some((x) => !isHex(x) || x.length !== 66) ||
    kind === zeroHash ||
    id === zeroHash
  )
    throw Error("Invalid credential fields");
  return encodeAbiParameters(params, [kind, id, metadata]);
}
export const decodeCredential = (data: Hex) =>
  decodeAbiParameters(params, data);
export function validateIssuance(
  recipient: Address,
  expiration: bigint,
  now: bigint,
  min: bigint,
  max: bigint,
) {
  if (
    !isAddress(recipient) ||
    BigInt(recipient) === 0n ||
    expiration <= now ||
    expiration - now < min ||
    expiration - now > max ||
    expiration > 2n ** 64n - 1n
  )
    throw Error("Invalid recipient or expiration");
}
export function verificationUrl(origin: string, chain: number, uid: Hex) {
  if (!isHex(uid) || uid.length !== 66) throw Error("Invalid UID");
  return origin.replace(/\/$/, "") + "/verify?chain=" + chain + "&uid=" + uid;
}
export function formatTimestamp(t: bigint) {
  if (t < 0n || t > 8640000000000n) return "Out of range";
  return new Date(Number(t) * 1000).toISOString();
}
export function credentialClient(
  publicClient: PublicClient,
  manifest: Manifest,
  wallet?: WalletClient,
) {
  const m = parseManifest(manifest);
  const write = async (
    address: Address,
    abi: typeof easAbi,
    fn: string,
    args: unknown[],
  ) => {
    if (!wallet?.account) throw Error("Wallet account required");
    if (
      (await publicClient.getChainId()) !== m.chainId ||
      (await wallet.getChainId()) !== m.chainId
    )
      throw Error("Wrong chain");
    const { request } = await publicClient.simulateContract({
      address,
      abi: abi as Abi,
      functionName: fn,
      args,
      account: wallet.account,
    });
    const hash = await wallet.writeContract({
      ...request,
      account: wallet.account,
      chain: wallet.chain,
    });
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") throw Error("Transaction reverted");
    return receipt;
  };
  return {
    policy: () =>
      publicClient.readContract({
        address: m.resolver,
        abi: resolver,
        functionName: "getPolicy",
      }),
    authorized: (a: Address) =>
      publicClient.readContract({
        address: m.resolver,
        abi: resolver,
        functionName: "isAuthorizedIssuer",
        args: [a],
      }),
    verify: (uid: Hex) =>
      publicClient.readContract({
        address: m.resolver,
        abi: resolver,
        functionName: "getCredentialDetails",
        args: [uid],
      }),
    attestation: (uid: Hex) =>
      publicClient.readContract({
        address: m.eas,
        abi: easAbi,
        functionName: "getAttestation",
        args: [uid],
      }),
    issue: async (
      recipient: Address,
      expiration: bigint,
      data: Hex,
      refUID: Hex = zeroHash,
    ) => {
      const receipt = await write(m.eas, easAbi, "attest", [
        {
          schema: m.schemaUID,
          data: {
            recipient,
            expirationTime: expiration,
            revocable: true,
            refUID,
            data,
            value: 0n,
          },
        },
      ]);
      const { decodeEventLog } = await import("viem");
      for (const log of receipt.logs) {
        if (log.address.toLowerCase() !== m.eas.toLowerCase()) continue;
        try {
          const event = decodeEventLog({
            abi: easAbi,
            topics: log.topics,
            data: log.data,
          });
          if (
            event.eventName === "Attested" &&
            event.args.schemaUID === m.schemaUID
          )
            return event.args.uid;
        } catch {}
      }
      throw Error("Confirmed transaction missing attestation UID");
    },
    revoke: (uid: Hex) =>
      write(m.eas, easAbi, "revoke", [
        { schema: m.schemaUID, data: { uid, value: 0n } },
      ]),
  };
}
