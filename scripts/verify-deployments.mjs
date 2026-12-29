import fs from "node:fs";
import { createPublicClient, http, isAddress, parseAbi } from "viem";
import { baseSepolia, foundry, optimismSepolia } from "viem/chains";
const abi = parseAbi([
  "function version() view returns (string)",
  "function getSchemaRegistry() view returns (address)",
]);
for (const file of process.argv.slice(2).length
  ? process.argv.slice(2)
  : ["base-sepolia", "optimism-sepolia"]) {
  const d = JSON.parse(
    fs.readFileSync("deployments/" + file + ".json", "utf8"),
  );
  const chain = [baseSepolia, optimismSepolia, foundry].find(
    (c) => c.id === d.chainId,
  );
  if (!chain) throw Error("Unsupported chain");
  const c = createPublicClient({
    chain,
    transport: http(process.env.RPC_URL || undefined),
  });
  if ((await c.getChainId()) !== d.chainId) throw Error("Chain mismatch");
  for (const address of [d.eas, d.registry]) {
    if (!isAddress(address) || !(await c.getCode({ address }))?.length)
      throw Error("Missing bytecode " + address);
    console.log(
      file,
      address,
      await c.readContract({ address, abi, functionName: "version" }),
    );
  }
  const registry = await c.readContract({
    address: d.eas,
    abi,
    functionName: "getSchemaRegistry",
  });
  if (registry.toLowerCase() !== d.registry.toLowerCase())
    throw Error("Registry mismatch");
  if (d.resolver) {
    const art = JSON.parse(
      fs.readFileSync("packages/contract-abis/src/resolver.json", "utf8"),
    );
    const [schema, min, max] = await c.readContract({
      address: d.resolver,
      abi: art,
      functionName: "getPolicy",
    });
    if (schema !== d.schemaUID) throw Error("Schema mismatch");
    console.log("Policy", schema, min.toString(), max.toString());
  }
  console.log("Observed block", String(await c.getBlockNumber()));
}
