import fs from "node:fs";
import { createPublicClient, createWalletClient, http, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia, optimismSepolia } from "viem/chains";
const name = process.argv[2];
if (!["base-sepolia", "optimism-sepolia"].includes(name))
  throw Error("Choose base-sepolia or optimism-sepolia");
if (
  process.env.CONFIRM_DEPLOYMENT !== name ||
  !process.env.RPC_URL ||
  !process.env.DEPLOYER_KEY ||
  !process.env.ADMIN_ADDRESS
)
  throw Error("Explicit deployment configuration required");
const d = JSON.parse(fs.readFileSync("deployments/" + name + ".json", "utf8"));
const chain = name === "base-sepolia" ? baseSepolia : optimismSepolia;
const transport = http(process.env.RPC_URL),
  c = createPublicClient({ chain, transport });
const account = privateKeyToAccount(process.env.DEPLOYER_KEY),
  w = createWalletClient({ chain, transport, account });
if ((await c.getChainId()) !== chain.id) throw Error("Chain mismatch");
for (const address of [d.eas, d.registry])
  if (!(await c.getCode({ address }))?.length)
    throw Error("Missing protocol bytecode");
const check = await c.readContract({
  address: d.eas,
  abi: parseAbi(["function getSchemaRegistry() view returns (address)"]),
  functionName: "getSchemaRegistry",
});
if (check.toLowerCase() !== d.registry.toLowerCase())
  throw Error("Registry mismatch");
const art = JSON.parse(
  fs.readFileSync(
    "contracts/out/CredentialResolver.sol/CredentialResolver.json",
    "utf8",
  ),
);
async function wait(hash) {
  const r = await c.waitForTransactionReceipt({ hash });
  if (r.status !== "success") throw Error("Transaction reverted " + hash);
  return r;
}
const dep = await wait(
  await w.deployContract({
    abi: art.abi,
    bytecode: art.bytecode.object,
    args: [d.eas, process.env.ADMIN_ADDRESS, 60n, 31536000n],
  }),
);
const resolver = dep.contractAddress;
const registryAbi = parseAbi([
  "function register(string schema,address resolver,bool revocable) returns (bytes32)",
  "function getSchema(bytes32 uid) view returns ((bytes32 uid,address resolver,bool revocable,string schema))",
  "event Registered(bytes32 indexed uid,address indexed registerer,(bytes32 uid,address resolver,bool revocable,string schema) schema)",
]);
const schema =
  "bytes32 credentialType, bytes32 credentialId, bytes32 metadataHash";
const { decodeEventLog } = await import("viem");
const reg = await wait(
  await w.writeContract({
    address: d.registry,
    abi: registryAbi,
    functionName: "register",
    args: [schema, resolver, true],
  }),
);
const log = reg.logs.find(
  (l) => l.address.toLowerCase() === d.registry.toLowerCase(),
);
const schemaUID = decodeEventLog({ abi: registryAbi, ...log }).args.uid;
const record = await c.readContract({
  address: d.registry,
  abi: registryAbi,
  functionName: "getSchema",
  args: [schemaUID],
});
if (
  record.resolver.toLowerCase() !== resolver.toLowerCase() ||
  !record.revocable ||
  record.schema !== schema
)
  throw Error("Schema verification failed");
// The configured admin must bind the schema using its own wallet.
if (process.env.ADMIN_ADDRESS.toLowerCase() === account.address.toLowerCase())
  await wait(
    await w.writeContract({
      address: resolver,
      abi: art.abi,
      functionName: "bindSchema",
      args: [schemaUID],
    }),
  );
const manifest = {
  ...d,
  resolver,
  schemaUID,
  deploymentBlock: dep.blockNumber.toString(),
  deploymentTransaction: dep.transactionHash,
  compiler: "0.8.39",
  minLifetime: 60,
  maxLifetime: 31536000,
};
fs.writeFileSync(
  "deployments/" + name + "-resolver.json",
  JSON.stringify(manifest, null, 2) + "\n",
);
console.log(
  "Deployment recorded. If admin differs from deployer, bind schema from the admin wallet before issuance.",
  manifest,
);
