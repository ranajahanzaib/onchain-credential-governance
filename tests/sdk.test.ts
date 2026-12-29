import { zeroHash } from "viem";
import { describe, expect, it } from "vitest";
import {
  decodeCredential,
  encodeCredential,
  formatTimestamp,
  parseManifest,
  validateIssuance,
  verificationUrl,
} from "../packages/credential-sdk/src";
import { encodeWithEasSdk } from "../packages/credential-sdk/src/eas";
const one = ("0x" + "00".repeat(31) + "01") as `0x${string}`;
describe("credential utilities", () => {
  it("round trips canonical ABI encoding", () =>
    expect(decodeCredential(encodeCredential(one, one))).toEqual([
      one,
      one,
      zeroHash,
    ]));
  it("matches the official EAS SDK encoding", () =>
    expect(encodeWithEasSdk(one, one)).toBe(encodeCredential(one, one)));
  it("rejects empty identifiers", () =>
    expect(() => encodeCredential(one, zeroHash)).toThrow());
  it("validates manifests and expiration bounds", () => {
    expect(() => parseManifest({})).toThrow();
    expect(() =>
      validateIssuance(
        "0x0000000000000000000000000000000000000001",
        160n,
        100n,
        60n,
        100n,
      ),
    ).not.toThrow();
    expect(() =>
      validateIssuance(
        "0x0000000000000000000000000000000000000001",
        159n,
        100n,
        60n,
        100n,
      ),
    ).toThrow();
  });
  it("formats timestamps and links", () => {
    expect(formatTimestamp(0n)).toBe("1970-01-01T00:00:00.000Z");
    expect(verificationUrl("https://example.org", 84532, one)).toContain(
      "chain=84532",
    );
  });
});
