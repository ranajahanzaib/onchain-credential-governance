import { createRequire } from "node:module";
import { type Hex, zeroHash } from "viem";
import { SCHEMA } from "./index.js";
const require = createRequire(import.meta.url);
const { SchemaEncoder } =
  require("@ethereum-attestation-service/eas-sdk") as typeof import("@ethereum-attestation-service/eas-sdk");
/** EAS SDK adapter for integrations using SchemaEncoder. */
export function encodeWithEasSdk(
  kind: Hex,
  id: Hex,
  metadata: Hex = zeroHash,
): Hex {
  return new SchemaEncoder(SCHEMA).encodeData([
    { name: "credentialType", type: "bytes32", value: kind },
    { name: "credentialId", type: "bytes32", value: id },
    { name: "metadataHash", type: "bytes32", value: metadata },
  ]) as Hex;
}
