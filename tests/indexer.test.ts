import { describe, expect, it, vi } from "vitest";
import { synchronize } from "../packages/chain-indexer/src";
describe("incremental indexing", () => {
  it("rescans overlap and replaces reorganized events", async () => {
    const fetch = vi.fn(async (from: bigint, to: bigint) => [
      {
        label: "Credential issued",
        actor: "issuer",
        uid: to.toString(),
        block: to,
        tx: to.toString(),
      },
    ]);
    const first = await synchronize({
      key: "test-reorg",
      deploymentBlock: 10n,
      head: 30n,
      overlap: 5n,
      fetch,
    });
    expect(first.complete).toBe(true);
    const next = await synchronize({
      key: "test-reorg",
      deploymentBlock: 10n,
      head: 35n,
      overlap: 5n,
      fetch,
    });
    expect(fetch).toHaveBeenLastCalledWith(25n, 35n);
    expect(next.events.map((e) => e.uid)).toEqual(["35"]);
  });
  it("marks initial history as partial and bounds requests", async () => {
    const fetch = vi.fn(async () => []);
    const r = await synchronize({
      key: "test-window",
      deploymentBlock: 1n,
      head: 9000n,
      initialWindow: 2000n,
      fetch,
    });
    expect(r.complete).toBe(false);
    expect(r.first).toBe(7000n);
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});
