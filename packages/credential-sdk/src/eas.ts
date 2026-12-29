import { SchemaEncoder } from "@ethereum-attestation-service/eas-sdk";
import { type Hex, zeroHash } from "viem";
import { SCHEMA } from "./index";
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
