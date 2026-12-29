import fs from "node:fs";
import {
  createPublicClient,
  createWalletClient,
  decodeEventLog,
  encodeAbiParameters,
  http,
  isAddress,
  isHex,
  parseAbi,
  parseAbiParameters,
  zeroHash,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia, foundry, optimismSepolia } from "viem/chains";
const [action, manifestName, ...args] = process.argv.slice(2);
if (
  !["issue", "revoke", "verify", "authorize", "bind"].includes(action) ||
  !manifestName ||
  !/^[-a-z]+$/.test(manifestName)
)
  throw Error(
    "Usage: credential.mjs issue|revoke|verify|authorize|bind manifest [arguments]",
  );
const d = JSON.parse(
  fs.readFileSync("deployments/" + manifestName + ".json", "utf8"),
);
const chain = [foundry, baseSepolia, optimismSepolia].find(
  (c) => c.id === d.chainId,
);
if (!chain) throw Error("Unsupported chain");
const rpc =
  process.env.RPC_URL ||
  (chain.id === 31337 ? "http://127.0.0.1:8545" : undefined);
const transport = http(rpc),
  client = createPublicClient({ chain, transport });
if ((await client.getChainId()) !== d.chainId) throw Error("Chain mismatch");
const resolver = JSON.parse(
  fs.readFileSync("packages/contract-abis/src/resolver.json", "utf8"),
);
const eas = parseAbi([
  "function attest((bytes32 schema,(address recipient,uint64 expirationTime,bool revocable,bytes32 refUID,bytes data,uint256 value) data) request) payable returns (bytes32)",
  "function revoke((bytes32 schema,(bytes32 uid,uint256 value) data) request) payable",
  "event Attested(address indexed recipient,address indexed attester,bytes32 uid,bytes32 indexed schemaUID)",
]);
if (action === "verify") {
  if (!isHex(args[0]) || args[0].length !== 66) throw Error("Expected UID");
  const [status, record] = await client.readContract({
    address: d.resolver,
    abi: resolver,
    functionName: "getCredentialDetails",
    args: [args[0]],
  });
  console.log(
    JSON.stringify(
      {
        chainId: d.chainId,
        status: [
          "NOT_FOUND",
          "WRONG_SCHEMA",
          "VALID",
          "EXPIRED",
          "REVOKED",
          "INVALID",
        ][status],
        record,
      },
      (_, v) => (typeof v === "bigint" ? v.toString() : v),
      2,
    ),
  );
} else {
  if (!process.env.DEPLOYER_KEY) throw Error("Set DEPLOYER_KEY");
  if (chain.id !== 31337 && process.env.CONFIRM_DEPLOYMENT !== String(chain.id))
    throw Error("Explicit network confirmation required");
  const account = privateKeyToAccount(process.env.DEPLOYER_KEY),
    wallet = createWalletClient({ account, chain, transport });
  let address = d.resolver,
    abi = resolver,
    functionName,
    params;
  if (action === "issue") {
    const [recipient, expiry, kind, id, metadata = zeroHash] = args;
    if (!isAddress(recipient) || !/^\d+$/.test(expiry))
      throw Error(
        "Expected recipient, expiration Unix seconds, type bytes32, ID bytes32 and optional hash",
      );
    const data = encodeAbiParameters(
      parseAbiParameters("bytes32,bytes32,bytes32"),
      [kind, id, metadata],
    );
    address = d.eas;
    abi = eas;
    functionName = "attest";
    params = [
      {
        schema: d.schemaUID,
        data: {
          recipient,
          expirationTime: BigInt(expiry),
          revocable: true,
          refUID: zeroHash,
          data,
          value: 0n,
        },
      },
    ];
  } else if (action === "revoke") {
    address = d.eas;
    abi = eas;
    functionName = "revoke";
    params = [{ schema: d.schemaUID, data: { uid: args[0], value: 0n } }];
  } else if (action === "authorize") {
    if (!isAddress(args[0])) throw Error("Expected issuer address");
    const role = await client.readContract({
      address,
      abi,
      functionName: "ISSUER_ROLE",
    });
    functionName = args[1] === "remove" ? "revokeRole" : "grantRole";
    params = [role, args[0]];
  } else {
    functionName = "bindSchema";
    params = [d.schemaUID];
  }
  const { request } = await client.simulateContract({
    address,
    abi,
    functionName,
    args: params,
    account,
  });
  const hash = await wallet.writeContract(request);
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw Error("Reverted");
  console.log("Confirmed", hash);
  if (action === "issue")
    for (const log of receipt.logs) {
      try {
        const event = decodeEventLog({
          abi: eas,
          topics: log.topics,
          data: log.data,
        });
        if (
          log.address.toLowerCase() === d.eas.toLowerCase() &&
          event.eventName === "Attested"
        )
          console.log("UID", event.args.uid);
      } catch {}
    }
}
