"use client";
import { useEffect, useState } from "react";
import { client, date, short } from "../lib/chain";
import { explorerLinks } from "./credential-evidence";
type Event = {
  label: string;
  actor: string;
  uid: string;
  block: bigint;
  tx: string;
};
export function ActivityHistory({
  events,
  chain,
  onOpen,
}: {
  events: Event[];
  chain: number;
  onOpen: (uid: string) => void;
}) {
  const [filter, setFilter] = useState(""),
    [page, setPage] = useState(0);
  const [timestamps, setTimestamps] = useState<Record<string, bigint>>({});
  const filtered = events.filter((e) => !filter || e.label === filter);
  const current = filtered.slice(page * 20, page * 20 + 20);
  const blocks = current.map((e) => e.block.toString()).join(",");
  useEffect(() => {
    let cancelled = false;
    if (chain === 31337 || !blocks) return;
    const c = client(chain);
    void Promise.all(
      [...new Set(blocks.split(","))].map(async (b) => {
        try {
          return [
            b,
            (await c.getBlock({ blockNumber: BigInt(b) })).timestamp,
          ] as const;
        } catch {
          return null;
        }
      }),
    ).then((values) => {
      if (!cancelled)
        setTimestamps((old) => ({
          ...old,
          ...Object.fromEntries(values.filter((v) => v !== null)),
        }));
    });
    return () => {
      cancelled = true;
    };
  }, [chain, blocks]);
  return (
    <section className="panel">
      <div className="toolbar">
        <label>
          Event category{" "}
          <select
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setPage(0);
            }}
          >
            <option value="">All events</option>
            {[...new Set(events.map((e) => e.label))].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
      </div>
      {current.length === 0 && <p>No indexed events.</p>}
      {current.map((e, i) => {
        const links = explorerLinks(chain, e.uid as `0x${string}`, e.tx);
        return (
          <div className="field" key={e.tx + i}>
            <div>
              <strong>{e.label}</strong>
              <p className="mono">
                {e.actor && short(e.actor)}{" "}
                {e.uid && (
                  <button className="link" onClick={() => onOpen(e.uid)}>
                    {short(e.uid)}
                  </button>
                )}
              </p>
            </div>
            <div>
              <span>
                Block {e.block.toString()} · Chain {chain}
              </span>
              <p>
                {timestamps[e.block.toString()]
                  ? date(timestamps[e.block.toString()])
                  : "Timestamp unavailable"}
              </p>
              {links?.transaction ? (
                <a href={links.transaction} target="_blank" rel="noreferrer">
                  Transaction ↗
                </a>
              ) : (
                <span className="mono">{short(e.tx)}</span>
              )}
            </div>
          </div>
        );
      })}
      <div className="toolbar">
        <button disabled={!page} onClick={() => setPage(page - 1)}>
          Previous
        </button>{" "}
        Page {page + 1}{" "}
        <button
          disabled={(page + 1) * 20 >= filtered.length}
          onClick={() => setPage(page + 1)}
        >
          Next
        </button>
      </div>
    </section>
  );
}
