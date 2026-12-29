import fs from "node:fs";
import solc from "solc-eas";
import {
  createPublicClient,
  createWalletClient,
  decodeEventLog,
  encodeAbiParameters,
  http,
  keccak256,
  parseAbi,
  parseAbiParameters,
  toBytes,
  zeroHash,
} from "viem";
import { foundry } from "viem/chains";
const url = process.env.LOCAL_RPC_URL || "http://127.0.0.1:8545";
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw Error("Local deployment requires a loopback RPC");
const transport = http(url),
  pub = createPublicClient({ chain: foundry, transport });
if ((await pub.getChainId()) !== 31337) throw Error("Expected chain 31337");
const accountAddresses = await pub.request({ method: "eth_accounts" });
if (accountAddresses.length < 10)
  throw Error("Local seeding requires ten unlocked Anvil accounts");
const accounts = accountAddresses.slice(0, 10).map((address) => ({ address }));
const wallet = (i) =>
  createWalletClient({
    account: accounts[i].address,
    chain: foundry,
    transport,
  });
const send = async (hash) => {
  const r = await pub.waitForTransactionReceipt({ hash });
  if (r.status !== "success") throw Error("Transaction failed " + hash);
  return r;
};
const base = "@ethereum-attestation-service/eas-contracts/contracts/";
const sources = Object.fromEntries(
  ["EAS.sol", "SchemaRegistry.sol"].map((n) => [
    base + n,
    { content: fs.readFileSync("node_modules/" + base + n, "utf8") },
  ]),
);
const compiled = JSON.parse(
  solc.compile(
    JSON.stringify({
      language: "Solidity",
      sources,
      settings: {
        optimizer: { enabled: true, runs: 200 },
        outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
      },
    }),
    {
      import: (p) => {
        try {
          return { contents: fs.readFileSync("node_modules/" + p, "utf8") };
        } catch (e) {
          return { error: String(e) };
        }
      },
    },
  ),
);
if (compiled.errors?.some((e) => e.severity === "error"))
  throw Error(
    compiled.errors
      .filter((e) => e.severity === "error")
      .map((e) => e.formattedMessage)
      .join("\n"),
  );
async function deploy(abi, bytecode, args = []) {
  return send(await wallet(0).deployContract({ abi, bytecode, args }));
}
async function upstream(n, args = []) {
  const a = compiled.contracts[base + n + ".sol"][n];
  return (await deploy(a.abi, "0x" + a.evm.bytecode.object, args))
    .contractAddress;
}
const registry = await upstream("SchemaRegistry"),
  eas = await upstream("EAS", [registry]);
const art = JSON.parse(
  fs.readFileSync(
    "contracts/out/CredentialResolver.sol/CredentialResolver.json",
    "utf8",
  ),
);
const dep = await deploy(art.abi, art.bytecode.object, [
    eas,
    accounts[0].address,
    60n,
    31536000n,
  ]),
  resolver = dep.contractAddress;
const registryAbi = parseAbi([
  "function register(string schema,address resolver,bool revocable) returns (bytes32)",
  "event Registered(bytes32 indexed uid,address indexed registerer,(bytes32 uid,address resolver,bool revocable,string schema) schema)",
]);
const schema =
  "bytes32 credentialType, bytes32 credentialId, bytes32 metadataHash";
const reg = await send(
  await wallet(0).writeContract({
    address: registry,
    abi: registryAbi,
    functionName: "register",
    args: [schema, resolver, true],
  }),
);
const schemaUID = decodeEventLog({
  abi: registryAbi,
  ...reg.logs.find((l) => l.address.toLowerCase() === registry.toLowerCase()),
}).args.uid;
const call = (i, address, abi, functionName, args) =>
  wallet(i).writeContract({ address, abi, functionName, args }).then(send);
await call(0, resolver, art.abi, "bindSchema", [schemaUID]);
const role = keccak256(toBytes("ISSUER_ROLE"));
for (let i = 1; i <= 8; i++)
  await call(0, resolver, art.abi, "grantRole", [role, accounts[i].address]);
const easAbi = parseAbi([
  "function attest((bytes32 schema,(address recipient,uint64 expirationTime,bool revocable,bytes32 refUID,bytes data,uint256 value) data) request) payable returns (bytes32)",
  "function revoke((bytes32 schema,(bytes32 uid,uint256 value) data) request) payable",
  "event Attested(address indexed recipient,address indexed attester,bytes32 uid,bytes32 indexed schemaUID)",
]);
const params = parseAbiParameters(schema),
  hash = (s) => keccak256(toBytes(s));
const kinds = [
  "Professional certification",
  "Developer certification",
  "Course completion",
  "Membership",
  "Training completion",
  "Event participation",
  "Access credential",
  "Research fellowship",
  "Security accreditation",
  "Contributor award",
  "Academic qualification",
  "Partner certification",
];
for (let i = 0; i < 150; i++) {
  const now = (await pub.getBlock()).timestamp;
  const expiry =
    now +
    BigInt(
      i % 7 === 0
        ? 120
        : i % 5 === 0
          ? 86400 * ((i % 25) + 1)
          : 86400 * (60 + (i % 240)),
    );
  const data = encodeAbiParameters(params, [
    hash(kinds[i % 12]),
    hash("credential-" + i),
    zeroHash,
  ]);
  const receipt = await call((i % 8) + 1, eas, easAbi, "attest", [
    {
      schema: schemaUID,
      data: {
        recipient: accounts[(i + 3) % 10].address,
        expirationTime: expiry,
        revocable: true,
        refUID: zeroHash,
        data,
        value: 0n,
      },
    },
  ]);
  const log = receipt.logs.find(
    (l) =>
      l.address.toLowerCase() === eas.toLowerCase() &&
      l.topics[0] ===
        keccak256(toBytes("Attested(address,address,bytes32,bytes32)")),
  );
  const uid = decodeEventLog({ abi: easAbi, ...log }).args.uid;
  if (i % 11 === 0)
    await call((i % 8) + 1, eas, easAbi, "revoke", [
      { schema: schemaUID, data: { uid, value: 0n } },
    ]);
}
await call(0, resolver, art.abi, "revokeRole", [role, accounts[8].address]);
await pub.request({ method: "evm_increaseTime", params: [180] });
await pub.request({ method: "evm_mine", params: [] });
const manifest = {
  chainId: 31337,
  eas,
  registry,
  resolver,
  schemaUID,
  deploymentBlock: dep.blockNumber.toString(),
  deploymentTransaction: dep.transactionHash,
  compiler: "0.8.39",
  protocolVersion: await pub.readContract({
    address: eas,
    abi: parseAbi(["function version() view returns (string)"]),
    functionName: "version",
  }),
  minLifetime: 60,
  maxLifetime: 31536000,
};
fs.writeFileSync(
  "deployments/local.json",
  JSON.stringify(manifest, null, 2) + "\n",
);
fs.writeFileSync(
  "apps/web/.env.local",
  "NEXT_PUBLIC_DEPLOYMENT=" + JSON.stringify(manifest) + "\n",
);
console.log("Local deployment and 150 credentials created", manifest);
