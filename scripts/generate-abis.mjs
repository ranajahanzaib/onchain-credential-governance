import fs from "node:fs";
const artifact = JSON.parse(
  fs.readFileSync(
    "contracts/out/CredentialResolver.sol/CredentialResolver.json",
    "utf8",
  ),
);
fs.writeFileSync(
  "packages/contract-abis/src/resolver.json",
  JSON.stringify(artifact.abi, null, 2) + "\n",
);
