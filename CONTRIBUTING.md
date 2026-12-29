# Contributing

Bug reports, feature proposals, documentation improvements and code contributions are welcome.

## Development

Install Node.js 22, pnpm 12.10.0 and Foundry 1.11.0. From the repository root, run

```bash
pnpm install
pnpm contracts:build
pnpm contracts:test
pnpm test
pnpm lint
pnpm typecheck
```

See the [README](README.md) for local chain setup and browser tests.

## Submitting changes

1. Open an issue to discuss substantial changes.
2. Create a branch and make the change.
3. Add tests for changed behavior and update relevant documentation.
4. Submit a pull request describing the change and the checks performed.

Use descriptive Conventional Commit messages. Follow the [Code of Conduct](CODE_OF_CONDUCT.md). Report vulnerabilities privately using the [security policy](.github/SECURITY.md).
