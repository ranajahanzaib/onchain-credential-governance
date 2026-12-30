export type IndexedEvent = {
  label: string;
  actor: string;
  uid: string;
  block: bigint;
  tx: string;
};
type Checkpoint = { first: bigint; through: bigint; events: IndexedEvent[] };
const memory = new Map<string, Checkpoint>();
function database(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    // Keep the legacy database name so cached indexes survive the product rename.
    const r = indexedDB.open("credence-index", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("checkpoints");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => resolve(null);
    r.onblocked = () => resolve(null);
  });
}
async function load(key: string): Promise<Checkpoint | undefined> {
  if (memory.has(key)) return memory.get(key);
  const db = await database();
  if (!db) return;
  return new Promise((resolve) => {
    const r = db.transaction("checkpoints").objectStore("checkpoints").get(key);
    r.onsuccess = () => {
      db.close();
      resolve(r.result);
    };
    r.onerror = () => {
      db.close();
      resolve(undefined);
    };
  });
}
async function save(key: string, value: Checkpoint) {
  memory.set(key, value);
  const db = await database();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction("checkpoints", "readwrite");
    tx.objectStore("checkpoints").put(value, key);
    tx.oncomplete =
      tx.onerror =
      tx.onabort =
        () => {
          db.close();
          resolve();
        };
  });
}
async function retry<T>(fn: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i === 2) throw e;
      await new Promise((r) => setTimeout(r, 250 * 2 ** i));
    }
  }
}
export async function synchronize(options: {
  key: string;
  deploymentBlock: bigint;
  head: bigint;
  confirmations?: bigint;
  overlap?: bigint;
  initialWindow?: bigint;
  fetch: (from: bigint, to: bigint) => Promise<IndexedEvent[]>;
}) {
  const { key, deploymentBlock, head, fetch } = options;
  const end =
    head > (options.confirmations ?? 0n)
      ? head - (options.confirmations ?? 0n)
      : 0n;
  const window = options.initialWindow ?? 5000n,
    overlap = options.overlap ?? 12n;
  const cached = await load(key);
  const reusable =
    cached && cached.through <= end && cached.first >= deploymentBlock;
  const first = reusable
    ? cached.first
    : end - window > deploymentBlock
      ? end - window
      : deploymentBlock;
  const start = reusable
    ? cached.through - overlap > first
      ? cached.through - overlap
      : first
    : first;
  const events: IndexedEvent[] = reusable
    ? cached.events.filter((e) => e.block < start)
    : [];
  for (let from = start; from <= end; from += 1000n) {
    const to = from + 999n > end ? end : from + 999n;
    events.push(...(await retry(() => fetch(from, to))));
  }
  const unique = [
    ...new Map(
      events.map((e) => [
        e.tx + ":" + e.label + ":" + e.uid + ":" + e.actor,
        e,
      ]),
    ).values(),
  ];
  await save(key, { first, through: end, events: unique });
  return {
    events: unique,
    first,
    through: end,
    complete: first === deploymentBlock,
  };
}
