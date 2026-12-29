import { readFile } from "node:fs/promises";
import { createPublicClient, http, isHex } from "viem";
import { baseSepolia, foundry, optimismSepolia } from "viem/chains";
import {
  credentialClient,
  parseManifest,
  Status,
} from "../packages/credential-sdk/src/index.ts";

const [uid, name = "local"] = process.argv.slice(2);
if (!isHex(uid) || uid.length !== 66 || !/^[-a-z]+$/.test(name)) {
  throw Error(
    "Usage: node --experimental-strip-types examples/verify.mjs UID [manifest]",
  );
}
const manifest = parseManifest(
  JSON.parse(
    await readFile(
      new URL(`../deployments/${name}.json`, import.meta.url),
      "utf8",
    ),
  ),
);
const chain = [foundry, baseSepolia, optimismSepolia].find(
  (c) => c.id === manifest.chainId,
);
if (!chain) throw Error("Unsupported chain");
const rpc =
  process.env.RPC_URL ||
  (chain.id === 31337 ? "http://127.0.0.1:8545" : undefined);
if (!rpc) throw Error("Set RPC_URL for a public network");
const publicClient = createPublicClient({ chain, transport: http(rpc) });
if ((await publicClient.getChainId()) !== manifest.chainId)
  throw Error("Chain mismatch");
const [status] = await credentialClient(publicClient, manifest).verify(uid);
console.log(
  JSON.stringify(
    { chainId: manifest.chainId, uid, status: Status[status] },
    null,
    2,
  ),
);
