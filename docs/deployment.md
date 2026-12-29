# Deployment

Build with `pnpm contracts:build`. Start a fresh local Anvil and run `pnpm chain:seed` for the local deployment. The local script only accepts loopback RPC URLs and chain ID 31337.

For public deployments, inspect the protocol addresses in `deployments` and run `pnpm deploy:verify`. Configure a funded deployment account and administrator. Never commit keys. The deployment command broadcasts transactions and requires explicit operator configuration.

```bash
RPC_URL=... DEPLOYER_KEY=... ADMIN_ADDRESS=... \
  CONFIRM_DEPLOYMENT=base-sepolia pnpm deploy base-sepolia
```

Use `optimism-sepolia` for the other network. When the administrator differs from the deployer, the administrator must call `bindSchema` using the UID in the generated manifest. Verify the binding and grant ISSUER_ROLE from the admin wallet. A new resolver is required for changed lifetime bounds. Public deployment and source verification require separate operator actions.

Set `NEXT_PUBLIC_DEPLOYMENT` to the JSON manifest in `apps/web/.env.local` and rebuild or restart Next.js. To configure multiple networks, set `NEXT_PUBLIC_DEPLOYMENTS` to a JSON array of manifests. The first deployment is the default. The workspace and verification network selectors use this list. A public RPC must be reachable by the browser. Never include private keys in public environment variables.

A Foundry deployment script is also available at
`contracts/script/DeployResolver.s.sol`. It requires `EXPECTED_CHAIN_ID`,
`CONFIRM_RESOLVER_DEPLOYMENT=true`, `DEPLOYER_KEY` and `EAS_ADDRESS`.
The deployer becomes administrator. Set `ISSUER_ADDRESS` to grant one issuer.
Use the JavaScript deployment command above when an exported manifest or a
separate multisignature administrator is required.
