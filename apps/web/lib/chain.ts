import {
  createPublicClient,
  decodeAbiParameters,
  encodeAbiParameters,
  http,
  parseAbi,
  parseAbiParameters,
  type Address,
  type Hex,
} from "viem";
import { baseSepolia, foundry, optimismSepolia } from "viem/chains";
import resolverArtifact from "../../../packages/contract-abis/src/resolver.json";
export const resolverAbi = resolverArtifact as unknown as import("viem").Abi;
export const schema =
  "bytes32 credentialType, bytes32 credentialId, bytes32 metadataHash";
export const params = parseAbiParameters(schema);
export const encodeCredential = (kind: Hex, id: Hex, hash: Hex) =>
  encodeAbiParameters(params, [kind, id, hash]);
export const decodeCredential = (data: Hex) =>
  decodeAbiParameters(params, data);
export const chains = [foundry, baseSepolia, optimismSepolia];
export const easAbi = parseAbi([
  "function attest((bytes32 schema,(address recipient,uint64 expirationTime,bool revocable,bytes32 refUID,bytes data,uint256 value) data) request) payable returns (bytes32)",
  "function revoke((bytes32 schema,(bytes32 uid,uint256 value) data) request) payable",
  "function getAttestation(bytes32 uid) view returns ((bytes32 uid,bytes32 schema,uint64 time,uint64 expirationTime,uint64 revocationTime,bytes32 refUID,address recipient,address attester,bool revocable,bytes data))",
  "event Attested(address indexed recipient,address indexed attester,bytes32 uid,bytes32 indexed schemaUID)",
  "event Revoked(address indexed recipient,address indexed attester,bytes32 uid,bytes32 indexed schemaUID)",
]);
export type Deployment = {
  chainId: number;
  eas: Address;
  resolver: Address;
  schemaUID: Hex;
  deploymentBlock: string;
  registry: Address;
};
export function deployments(): Deployment[] {
  try {
    const input = JSON.parse(process.env.NEXT_PUBLIC_DEPLOYMENTS || "null");
    const single = JSON.parse(process.env.NEXT_PUBLIC_DEPLOYMENT || "null");
    const list: Deployment[] = Array.isArray(input)
      ? input
      : single
        ? [single]
        : [];
    return list.filter(
      (d) =>
        d &&
        chains.some((c) => c.id === d.chainId) &&
        [d.eas, d.resolver, d.registry].every(
          (a) => typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a),
        ) &&
        /^0x[0-9a-fA-F]{64}$/.test(d.schemaUID) &&
        /^\d+$/.test(d.deploymentBlock),
    );
  } catch {
    return [];
  }
}
export function deployment(): Deployment | null {
  return deployments()[0] || null;
}
export function client(id: number) {
  const chain = chains.find((c) => c.id === id);
  if (!chain) throw Error("Unsupported network");
  return createPublicClient({ chain, transport: http() });
}
export const labels = [
  "Not found",
  "Wrong schema",
  "Valid",
  "Expired",
  "Revoked",
  "Invalid",
];
export const short = (s: string) =>
  s.length > 18 ? s.slice(0, 8) + "…" + s.slice(-6) : s;
export const date = (n: bigint) =>
  n > 8640000000000n
    ? "Out of range"
    : new Date(Number(n) * 1000).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
