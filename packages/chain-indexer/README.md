# @credentialmesh/chain-indexer

Incrementally fetches and deduplicates indexed events, rescans an overlap to handle reorganizations, and stores checkpoints in IndexedDB when available.

```bash
npm install @credentialmesh/chain-indexer
```

Call `synchronize` with a deployment key, block range, and `fetch(from, to)` callback. The callback owns event decoding and RPC access; the package handles bounded requests, retries, overlap rescans, deduplication, and checkpoint persistence.
