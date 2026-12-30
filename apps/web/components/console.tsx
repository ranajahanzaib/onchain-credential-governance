"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Archive,
  ArrowDownRight,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  FileCode,
  KeyRound,
  LayoutDashboard,
  Menu,
  Network,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import {
  createWalletClient,
  custom,
  decodeEventLog,
  isAddress,
  keccak256,
  toBytes,
  zeroHash,
  type Abi,
  type Address,
  type EIP1193Provider,
  type Hex,
} from "viem";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { z } from "zod";
import { synchronize } from "../../../packages/chain-indexer/src";
import {
  chains,
  client,
  date,
  decodeCredential,
  deployment,
  deployments,
  easAbi,
  encodeCredential,
  labels,
  resolverAbi,
  short,
} from "../lib/chain";
import { ActivityChart } from "./activity-chart";
import { ActivityHistory } from "./activity-history";
import {
  CredentialEvidence,
  VerificationChecks,
  explorerLinks,
} from "./credential-evidence";
import { CredentialTable } from "./credential-table";
import { Button } from "./ui/button";
import { ConfirmDialog } from "./ui/dialog";

type ActivityItem = {
  label: string;
  actor: string;
  uid: string;
  block: bigint;
  tx: string;
};
type Row = {
  uid: Hex;
  recipient: Address;
  attester: Address;
  time: bigint;
  expirationTime: bigint;
  revocationTime: bigint;
  schema: Hex;
  data: Hex;
  revocable: boolean;
  refUID: Hex;
  status: number;
};
const nav = [
  ["/", "Overview", LayoutDashboard],
  ["/credentials", "Credentials", Archive],
  ["/issuers", "Issuers", Users],
  ["/policies", "Policies", SlidersHorizontal],
  ["/verify", "Verify", ShieldCheck],
  ["/activity", "Activity", Activity],
  ["/contracts", "Contracts", FileCode],
  ["/docs", "Integration", KeyRound],
  ["/settings", "Settings", Settings],
] as const;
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
const hash = (s: string) => keccak256(toBytes(s));
function fixture(): Row[] {
  const now = BigInt(Math.floor(Date.now() / 1000));
  return Array.from({ length: 150 }, (_, i) => {
    const time = now - BigInt(i * 86400);
    const expirationTime =
      i % 7 === 0
        ? now - 1n
        : i % 5 === 0
          ? now + BigInt((i % 25) + 1) * 86400n
          : now + BigInt(60 + (i % 240)) * 86400n;
    const revocationTime = i % 11 === 0 ? now - 1n : 0n;
    return {
      uid: hash("fixture-" + i),
      recipient: ("0x" + hash("recipient" + i).slice(-40)) as Address,
      attester: ("0x" + hash("issuer" + (i % 8)).slice(-40)) as Address,
      time,
      expirationTime,
      revocationTime,
      schema: zeroHash,
      data: encodeCredential(hash(kinds[i % 12]), hash("id" + i), zeroHash),
      revocable: true,
      refUID: zeroHash,
      status: revocationTime ? 4 : expirationTime <= now ? 3 : 2,
    };
  });
}
function name(r: Row) {
  try {
    const kind = decodeCredential(r.data)[0];
    return kinds.find((k) => hash(k) === kind) || short(kind);
  } catch {
    return "Unknown credential";
  }
}
function Badge({ status }: { status: number }) {
  return (
    <span className={"badge s" + status}>
      <i />
      {labels[status] || "Invalid"}
    </span>
  );
}
function CopyButton({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="icon"
      aria-label="Copy full value"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? <Check size={14} /> : <Copy size={14} />}
    </button>
  );
}
type WriteFn = (
  address: Address,
  abi: Abi,
  fn: string,
  args: readonly unknown[],
) => Promise<unknown>;
function injectedWallet() {
  const provider = (window as Window & { ethereum?: EIP1193Provider }).ethereum;
  if (!provider) throw Error("An injected wallet is required.");
  return provider;
}
const configuredDeployments = deployments();
const configuredDeployment = configuredDeployments[0] || null;
export function Console() {
  const { address: wallet } = useAccount();
  const { connectAsync, connectors } = useConnect();
  const { disconnectAsync } = useDisconnect();
  const { switchChainAsync } = useSwitchChain();
  const queries = useQueryClient();
  const [confirmation, setConfirmation] = useState<{
    description: string;
    resolve: (value: boolean) => void;
  } | null>(null);
  function ask(description: string) {
    return new Promise<boolean>((resolve) =>
      setConfirmation({ description, resolve }),
    );
  }
  function finishConfirmation(value: boolean) {
    confirmation?.resolve(value);
    setConfirmation(null);
  }
  const path = usePathname(),
    router = useRouter(),
    searchParams = useSearchParams();
  const [rows, setRows] = useState<Row[]>([]),
    [error, setError] = useState(""),
    [block, setBlock] = useState<bigint>(),
    [verifiedAt, setVerifiedAt] = useState<bigint>(),
    [mobile, setMobile] = useState(false),
    [collapsed, setCollapsed] = useState(false),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [page, setPage] = useState(0),
    [range, setRange] = useState("30"),
    [loading, setLoading] = useState(false),
    [coverage, setCoverage] = useState(""),
    [refresh, setRefresh] = useState(0),
    [message, setMessage] = useState(""),
    [uid, setUid] = useState(""),
    [result, setResult] = useState<Row | null>(null),
    [verifyError, setVerifyError] = useState(""),
    [authorized, setAuthorized] = useState(false),
    [admin, setAdmin] = useState(false),
    [policy, setPolicy] = useState<{
      min: bigint;
      max: bigint;
      paused: boolean;
      schema: Hex;
    } | null>(null),
    [issuers, setIssuers] = useState<Address[]>([]);
  const [events, setEvents] = useState<ActivityItem[]>([]),
    [detailRow, setDetailRow] = useState<Row | null>(null);
  const requestedChain = searchParams.get("chain");
  const d = requestedChain
    ? configuredDeployments.find((x) => x.chainId === Number(requestedChain)) ||
      null
    : configuredDeployment;
  const demo = !d;
  const chain = d?.chainId || (requestedChain ? Number(requestedChain) : 31337);
  useEffect(() => {
    let cancelled = false;
    setError("");
    setLoading(true);
    if (!d) {
      if (
        requestedChain &&
        !(
          configuredDeployments.length === 0 && Number(requestedChain) === 31337
        )
      ) {
        setRows([]);
        setCoverage("Network not configured");
        setLoading(false);
        return;
      }
      setRows(fixture());
      setCoverage("Read-only fixture");
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const c = client(chain),
          b = await c.getBlockNumber();
        const p = await c.readContract({
          address: d.resolver,
          abi: resolverAbi,
          functionName: "getPolicy",
        });
        if (cancelled) return;
        const tuple = p as [Hex, bigint, bigint, boolean];
        setPolicy({
          schema: tuple[0],
          min: tuple[1],
          max: tuple[2],
          paused: tuple[3],
        });
        setBlock(b);
        const start = BigInt(d.deploymentBlock);
        const sync = await synchronize({
          key: [chain, d.eas, d.resolver, d.schemaUID].join(":"),
          deploymentBlock: start,
          head: b,
          confirmations: chain === 31337 ? 0n : 2n,
          fetch: async (from, to) => {
            const [logs, rev, roles, pauses] = await Promise.all([
              c.getLogs({
                address: d.eas,
                event: {
                  type: "event",
                  name: "Attested",
                  inputs: [
                    { name: "recipient", type: "address", indexed: true },
                    { name: "attester", type: "address", indexed: true },
                    { name: "uid", type: "bytes32", indexed: false },
                    { name: "schemaUID", type: "bytes32", indexed: true },
                  ],
                },
                args: { schemaUID: d.schemaUID },
                fromBlock: from,
                toBlock: to,
              }),
              c.getLogs({
                address: d.eas,
                event: {
                  type: "event",
                  name: "Revoked",
                  inputs: [
                    { name: "recipient", type: "address", indexed: true },
                    { name: "attester", type: "address", indexed: true },
                    { name: "uid", type: "bytes32", indexed: false },
                    { name: "schemaUID", type: "bytes32", indexed: true },
                  ],
                },
                args: { schemaUID: d.schemaUID },
                fromBlock: from,
                toBlock: to,
              }),
              c.getLogs({
                address: d.resolver,
                events: [
                  {
                    type: "event",
                    name: "RoleGranted",
                    inputs: [
                      { name: "role", type: "bytes32", indexed: true },
                      { name: "account", type: "address", indexed: true },
                      { name: "sender", type: "address", indexed: true },
                    ],
                  },
                  {
                    type: "event",
                    name: "RoleRevoked",
                    inputs: [
                      { name: "role", type: "bytes32", indexed: true },
                      { name: "account", type: "address", indexed: true },
                      { name: "sender", type: "address", indexed: true },
                    ],
                  },
                ],
                fromBlock: from,
                toBlock: to,
              }),
              c.getLogs({
                address: d.resolver,
                event: {
                  type: "event",
                  name: "IssuancePauseChanged",
                  inputs: [{ name: "paused", type: "bool", indexed: false }],
                },
                fromBlock: from,
                toBlock: to,
              }),
            ]);
            const history: ActivityItem[] = [];
            for (const l of logs)
              history.push({
                label: "Credential issued",
                actor: l.args.attester || "",
                uid: l.args.uid || "",
                block: l.blockNumber,
                tx: l.transactionHash,
              });
            for (const l of rev)
              history.push({
                label: "Credential revoked",
                actor: l.args.attester || "",
                uid: l.args.uid || "",
                block: l.blockNumber,
                tx: l.transactionHash,
              });
            for (const l of roles) {
              if (l.args.role !== hash("ISSUER_ROLE")) continue;
              history.push({
                label:
                  l.eventName === "RoleGranted"
                    ? "Issuer authorized"
                    : "Issuer authorization removed",
                actor: l.args.account || "",
                uid: "",
                block: l.blockNumber,
                tx: l.transactionHash,
              });
            }
            for (const l of pauses)
              history.push({
                label: l.args.paused ? "Issuance paused" : "Issuance resumed",
                actor: "",
                uid: "",
                block: l.blockNumber,
                tx: l.transactionHash,
              });
            return history;
          },
        });
        const history = sync.events.sort((a, b) =>
          a.block > b.block ? -1 : a.block < b.block ? 1 : 0,
        );
        const roleAddresses = new Set(
          history
            .filter((e) => e.label.startsWith("Issuer ") && isAddress(e.actor))
            .map((e) => e.actor as Address),
        );
        const members: Address[] = [];
        for (const a of roleAddresses)
          if (
            await c.readContract({
              address: d.resolver,
              abi: resolverAbi,
              functionName: "isAuthorizedIssuer",
              args: [a],
            })
          )
            members.push(a);
        if (!cancelled) {
          setIssuers(members);
          setEvents(history);
        }
        const ids = [
          ...new Set(
            history
              .filter((e) => e.label === "Credential issued")
              .map((e) => e.uid as Hex),
          ),
        ];
        const output: Row[] = [];
        for (const id of ids) {
          const [status, a] = (await c.readContract({
            address: d.resolver,
            abi: resolverAbi,
            functionName: "getCredentialDetails",
            args: [id],
          })) as [number, Row];
          output.push({ ...a, status: Number(status) });
        }
        if (!cancelled) {
          setRows(output.sort((a, b) => (a.time > b.time ? -1 : 1)));
          setCoverage(
            sync.complete
              ? "From deployment"
              : "Partial · from block " + sync.first,
          );
        }
      } catch {
        if (!cancelled) {
          setError(
            "RPC synchronization unavailable. Direct verification can be retried.",
          );
          setRows([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // deployment is parsed on each render
  }, [d, chain, refresh, requestedChain]);
  useEffect(() => {
    if (!d || !wallet) {
      setAuthorized(false);
      setAdmin(false);
      return;
    }
    const c = client(chain);
    Promise.all([
      c.readContract({
        address: d.resolver,
        abi: resolverAbi,
        functionName: "isAuthorizedIssuer",
        args: [wallet],
      }),
      c.readContract({
        address: d.resolver,
        abi: resolverAbi,
        functionName: "hasRole",
        args: [zeroHash, wallet],
      }),
    ])
      .then(([a, b]) => {
        setAuthorized(Boolean(a));
        setAdmin(Boolean(b));
      })
      .catch(() => {
        setAuthorized(false);
        setAdmin(false);
      });
  }, [d, wallet, chain, refresh]);
  async function connect() {
    try {
      if (wallet) {
        await disconnectAsync();
        setAuthorized(false);
        setAdmin(false);
        return;
      }
      const connector = connectors.find((c) => c.type === "injected");
      if (!connector) throw Error("An injected wallet is required.");
      await connectAsync({ connector });
    } catch (e) {
      setMessage(String(e));
    }
  }
  async function switchChain() {
    try {
      await switchChainAsync({ chainId: chain as 31337 | 84532 | 11155420 });
    } catch (e) {
      setMessage(String(e));
    }
  }
  async function write(
    address: Address,
    abi: Abi,
    fn: string,
    args: readonly unknown[],
  ) {
    if (!d || !wallet)
      throw Error("Connect a wallet on a configured deployment.");
    const eth = injectedWallet();
    const walletChain = Number(
      BigInt(await eth.request({ method: "eth_chainId" })),
    );
    if (walletChain !== chain)
      throw Error("Switch to the selected network first.");
    const c = client(chain);
    await c.simulateContract({
      address,
      abi,
      functionName: fn,
      args,
      account: wallet,
    });
    setMessage("Awaiting wallet approval");
    const w = createWalletClient({ account: wallet, transport: custom(eth) });
    const tx = await w.writeContract({
      address,
      abi,
      functionName: fn,
      args,
      chain: null,
    });
    setMessage("Submitted " + tx);
    const receipt = await c.waitForTransactionReceipt({ hash: tx });
    if (receipt.status !== "success") throw Error("Transaction reverted");
    if (fn === "attest") {
      let issued: Hex | undefined;
      for (const log of receipt.logs) {
        if (log.address.toLowerCase() !== d.eas.toLowerCase()) continue;
        try {
          const event = decodeEventLog({
            abi: easAbi,
            topics: log.topics,
            data: log.data,
          });
          if (
            event.eventName === "Attested" &&
            event.args.schemaUID === d.schemaUID
          )
            issued = event.args.uid;
        } catch {}
      }
      if (!issued) throw Error("Confirmed transaction missing attestation UID");
      setMessage("Confirmed credential " + issued);
      router.push("/verify?uid=" + issued + "&chain=" + chain);
    } else setMessage("Confirmed " + tx);
    setRefresh((v) => v + 1);
    return receipt;
  }
  async function verify(value: string) {
    setVerifyError("");
    if (
      requestedChain &&
      !d &&
      !(configuredDeployments.length === 0 && Number(requestedChain) === 31337)
    ) {
      setVerifyError("This network is not configured in this workspace.");
      return;
    }

    setResult(null);
    setVerifyError("");
    if (!/^0x[0-9a-fA-F]{64}$/.test(value)) {
      setVerifyError("Enter a 32-byte attestation UID.");
      return;
    }
    try {
      if (!d) {
        const r = rows.find((r) => r.uid === value);
        if (!r) throw Error("Fixture not found");
        setResult(r);
        return;
      }
      const c = client(chain);
      const observed = await c.getBlock();
      const b = observed.number;
      const [status, a] = await queries.fetchQuery({
        queryKey: ["verification", chain, d.resolver, value, b.toString()],
        queryFn: () =>
          c.readContract({
            address: d.resolver,
            abi: resolverAbi,
            functionName: "getCredentialDetails",
            args: [value],
            blockNumber: b,
          }) as Promise<[number, Row]>,
        staleTime: 15000,
      });
      setBlock(b);
      setVerifiedAt(observed.timestamp);
      setResult({ ...a, status: Number(status) });
    } catch {
      setVerifyError(
        "Verification unavailable. Check the network and RPC connection.",
      );
    }
  }
  useEffect(() => {
    setResult(null);
    setVerifiedAt(undefined);
    setVerifyError("");
  }, [chain]);
  useEffect(() => {
    const v = searchParams.get("uid");
    const requested = searchParams.get("chain");
    if (
      requested &&
      !configuredDeployments.some((d) => d.chainId === Number(requested)) &&
      !(configuredDeployments.length === 0 && Number(requested) === 31337)
    ) {
      setVerifyError("This network is not configured in this workspace.");
      setResult(null);
      return;
    }
    if (path === "/verify" && v) {
      setUid(v);
      void verify(v);
    }
  }, [path, searchParams, rows.length]); // eslint-disable-line
  useEffect(() => {
    if (path === "/credentials") {
      setQuery(searchParams.get("q") || "");
      setFilter(searchParams.get("status") || "all");
    }
  }, [path, searchParams]);
  useEffect(() => {
    setDetailRow(null);
    const id = path.split("/")[2];
    if (
      !d ||
      !path.startsWith("/credentials/") ||
      !/^0x[0-9a-fA-F]{64}$/.test(id || "")
    )
      return;
    let cancelled = false;
    client(chain)
      .readContract({
        address: d.resolver,
        abi: resolverAbi,
        functionName: "getCredentialDetails",
        args: [id],
      })
      .then((v) => {
        const [status, a] = v as [number, Row];
        if (!cancelled) setDetailRow({ ...a, status: Number(status) });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [d, path, chain, refresh]);
  const issuerFilter = searchParams.get("issuer") || "";
  const typeFilter = searchParams.get("type") || "";
  const fromFilter = searchParams.get("from") || "";
  const toFilter = searchParams.get("to") || "";
  const visible = (searchParams.get("columns") ?? "issuer,issued,uid")
    .split(",")
    .filter((v) => v && v !== "none");
  function updateFilters(values: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(values)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    setPage(0);
    router.replace(
      "/credentials" + (params.size ? "?" + params.toString() : ""),
    );
  }
  const filtered = rows.filter(
    (r) =>
      (filter === "all" || String(r.status) === filter) &&
      (!issuerFilter ||
        r.attester.toLowerCase() === issuerFilter.toLowerCase()) &&
      (!typeFilter ||
        (() => {
          try {
            return decodeCredential(r.data)[0] === hash(typeFilter);
          } catch {
            return false;
          }
        })()) &&
      (!fromFilter ||
        Number(r.expirationTime) * 1000 >= Date.parse(fromFilter)) &&
      (!toFilter ||
        Number(r.expirationTime) * 1000 < Date.parse(toFilter) + 86400000) &&
      [name(r), r.uid, r.recipient, r.attester]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const active = nav.find(([p]) =>
    p === "/" ? path === "/" : path.startsWith(p),
  );
  const go = (p: string) => {
    const url = new URL(p, window.location.origin);
    if (requestedChain && !url.searchParams.has("chain"))
      url.searchParams.set("chain", requestedChain);
    router.push(url.pathname + url.search);
    setMobile(false);
    setPage(0);
    setQuery("");
    setFilter("all");
  };
  const now = BigInt(Math.floor(Date.now() / 1000));
  const soon = rows.filter(
    (r) => r.status === 2 && r.expirationTime <= now + 30n * 86400n,
  );
  const counts = [
    rows.length,
    rows.filter((r) => r.status === 2).length,
    soon.length,
    rows.filter((r) => r.status === 3).length,
    rows.filter((r) => r.status === 4).length,
  ];
  const table = (items: Row[]) => (
    <CredentialTable
      items={items}
      name={name}
      onOpen={(uid) => go("/credentials/" + uid)}
      renderBadge={(status) => <Badge status={status} />}
      renderCopy={(value) => <CopyButton value={value} />}
      visible={path === "/credentials" ? visible : undefined}
      offset={path === "/credentials" ? page * 15 : undefined}
      limit={path === "/credentials" ? 15 : undefined}
      scanLink={
        path === "/credentials" && d
          ? (uid) => explorerLinks(chain, uid as Hex)?.scan
          : undefined
      }
    />
  );
  const detail = (r: Row) => (
    <>
      <section className="panel detail">
        <Badge status={r.status} />
        <h2>{name(r)}</h2>
        {[
          ["Attestation UID", r.uid],
          ["Issuer", r.attester],
          ["Recipient", r.recipient],
          ["Issued", date(r.time)],
          ["Expires", date(r.expirationTime)],
          ["Revoked", r.revocationTime ? date(r.revocationTime) : "No"],
          ["Schema", r.schema],
          ["Verification block", block?.toString() || "Fixture"],
          [
            "Verification timestamp",
            verifiedAt
              ? new Date(Number(verifiedAt) * 1000).toLocaleString()
              : "Fixture",
          ],
          [
            "Network",
            chains.find((c) => c.id === chain)?.name || String(chain),
          ],
        ].map(([k, v]) => (
          <div className="field" key={k}>
            <span>{k}</span>
            <strong className="mono">
              {v} <CopyButton value={v} />
            </strong>
          </div>
        ))}
        <button onClick={() => go("/verify?uid=" + r.uid + "&chain=" + chain)}>
          Open verification <ArrowRight size={16} />
        </button>
        {d &&
          wallet?.toLowerCase() === r.attester.toLowerCase() &&
          !r.revocationTime && (
            <button
              onClick={async () => {
                if (await ask("Revoke this credential permanently?"))
                  void write(d.eas, easAbi, "revoke", [
                    { schema: d.schemaUID, data: { uid: r.uid, value: 0n } },
                  ]).catch((e) => setMessage(String(e)));
              }}
            >
              Revoke credential
            </button>
          )}
      </section>
      <CredentialEvidence
        record={r}
        chain={chain}
        deployment={d}
        tx={
          events.find((e) => e.uid === r.uid && e.label === "Credential issued")
            ?.tx
        }
      />
      {path === "/verify" && (
        <VerificationChecks
          record={r}
          expectedSchema={d?.schemaUID}
          observed={verifiedAt}
        />
      )}
    </>
  );
  return (
    <div className={"shell " + (collapsed ? "collapsed" : "")}>
      <ConfirmDialog
        open={!!confirmation}
        onOpenChange={(open) => {
          if (!open) finishConfirmation(false);
        }}
        title="Confirm action"
        description={confirmation?.description || ""}
        onConfirm={() => finishConfirmation(true)}
      />
      {mobile && <div className="scrim" onClick={() => setMobile(false)} />}
      <aside className={mobile ? "open" : ""}>
        <div className="brand">
          <div className="mark">
            <ShieldCheck size={25} />
          </div>
          <div className="brandtext">
            CredentialMesh<small>Credential infrastructure</small>
          </div>
          <button className="icon mobileclose" onClick={() => setMobile(false)}>
            <X size={18} />
          </button>
        </div>
        <div className="navlabel">WORKSPACE</div>
        <nav>
          {nav.map(([p, label, Icon]) => (
            <button
              key={p}
              className={active?.[0] === p ? "selected" : ""}
              onClick={() => go(p)}
            >
              <Icon size={19} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidefoot">
          <div className="mark sm">
            <Network size={17} />
          </div>
          <div>
            <b>CredentialMesh workspace</b>
            <small>Protocol console</small>
          </div>
        </div>
      </aside>
      <main>
        <header>
          <button
            className="icon menu"
            aria-label="Toggle navigation"
            onClick={() => {
              if (innerWidth < 900) setMobile(true);
              else setCollapsed(!collapsed);
            }}
          >
            <Menu size={20} />
          </button>
          <span className="crumb">
            Workspace <span>/</span> {active?.[1] || "Overview"}
          </span>
          <div className="headright">
            <form
              className="global-search"
              onSubmit={(e) => {
                e.preventDefault();
                const value = query;
                if (/^0x[0-9a-fA-F]{64}$/.test(value)) {
                  go("/verify?uid=" + value);
                } else {
                  go("/credentials?q=" + encodeURIComponent(value));
                  setMobile(false);
                }
              }}
            >
              <Search size={15} />
              <input
                aria-label="Global credential search"
                placeholder="Search credentials"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </form>
            <button onClick={() => go("/settings")}>
              <span className="dot" />
              {chains.find((c) => c.id === chain)?.name || "Network"}{" "}
              <ChevronDown size={14} />
            </button>
            <button onClick={connect}>
              <Wallet size={16} />
              {wallet ? short(wallet) : "Connect wallet"}
            </button>
          </div>
        </header>
        <div className="content">
          {message && (
            <div className="notice" role="status">
              {message}
              <button className="icon" onClick={() => setMessage("")}>
                <X size={15} />
              </button>
            </div>
          )}
          {error && (
            <div className="notice">
              {error}{" "}
              <button onClick={() => setRefresh((v) => v + 1)}>Retry</button>
            </div>
          )}
          {path === "/" && (
            <>
              <div className="eyebrow">
                <span className="dot" /> OPERATIONS OVERVIEW
              </div>
              <div className="titleline">
                <div>
                  <h1>Credential overview</h1>
                  <p>
                    Monitor credential health and activity across your
                    workspace.
                  </p>
                </div>
                <Button onClick={() => go("/credentials/new")}>
                  <Plus size={18} /> Issue credential
                </Button>
              </div>
              <div className="mode">
                <span className="dot" />
                {demo
                  ? "Read-only demo data"
                  : loading
                    ? "Synchronizing"
                    : coverage}{" "}
                <span>·</span>{" "}
                {demo
                  ? "No live transactions"
                  : block
                    ? "Block " + block
                    : "RPC unavailable"}
              </div>
              <div className="metrics">
                {[
                  "Indexed credentials",
                  "Currently valid",
                  "Expiring soon",
                  "Expired",
                  "Revoked",
                ].map((v, i) => {
                  const Icon = [
                    Archive,
                    ShieldCheck,
                    ArrowDownRight,
                    Activity,
                    KeyRound,
                  ][i];
                  return (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                      className={"metric m" + i}
                      key={v}
                    >
                      <div className="metricicon">
                        <Icon size={19} />
                      </div>
                      <small>{v}</small>
                      <strong className="tabular-nums">{counts[i]}</strong>
                      <span>
                        {
                          [
                            "In indexed scope",
                            "Active credentials",
                            "Within 30 days",
                            "Past expiration",
                            "Revoked on-chain",
                          ][i]
                        }
                      </span>
                    </motion.div>
                  );
                })}
              </div>
              <div className="charts">
                <section className="panel">
                  <div className="panelhead">
                    <div>
                      <h2>Credential activity</h2>
                      <p>Issuance over time</p>
                    </div>
                    <select
                      aria-label="Activity range"
                      value={range}
                      onChange={(e) => setRange(e.target.value)}
                    >
                      <option value="30">Last 30 days</option>
                      <option value="90">Last 90 days</option>
                    </select>
                  </div>
                  <ActivityChart
                    rows={rows}
                    days={Number(range)}
                    now={Number(now)}
                  />
                </section>
                <section className="panel distribution">
                  <h2>Credential distribution</h2>
                  <p>Current indexed status</p>
                  <div
                    className="donut"
                    style={{
                      background: counts[0]
                        ? "conic-gradient(#34d399 0 " +
                          (counts[1] / counts[0]) * 100 +
                          "%, #fbbf24 0 " +
                          ((counts[1] + counts[3]) / counts[0]) * 100 +
                          "%, #f87171 0 100%)"
                        : "#252b36",
                    }}
                  >
                    <div>
                      <strong>{counts[0]}</strong>
                      <small>Total</small>
                    </div>
                  </div>
                  {["Valid", "Expired", "Revoked"].map((s, i) => (
                    <div className="legend" key={s}>
                      <span>
                        <i
                          style={{
                            background: ["#34d399", "#fbbf24", "#f87171"][i],
                          }}
                        />
                        {s}
                      </span>
                      <b>{counts[[1, 3, 4][i]]}</b>
                    </div>
                  ))}
                </section>
              </div>
              <section className="panel">
                <div className="panelhead">
                  <div>
                    <h2>Upcoming expirations</h2>
                    <p>Credentials expiring within 30 days</p>
                  </div>
                  <button
                    onClick={() => {
                      go("/credentials");
                    }}
                  >
                    View credentials <ArrowRight size={15} />
                  </button>
                </div>
                {soon.length ? (
                  table(soon.slice(0, 5))
                ) : (
                  <p>No upcoming expirations in indexed data.</p>
                )}
              </section>
              <section className="panel">
                <div className="panelhead">
                  <div>
                    <h2>Recent activity</h2>
                    <p>Latest indexed events</p>
                  </div>
                  <button onClick={() => go("/activity")}>
                    View activity <ArrowRight size={15} />
                  </button>
                </div>
                {demo
                  ? table(rows.slice(0, 4))
                  : events.slice(0, 5).map((e, i) => (
                      <div className="field" key={e.tx + i}>
                        <span>{e.label}</span>
                        <span className="mono">Block {e.block.toString()}</span>
                      </div>
                    ))}
              </section>
              <section className="panel">
                <h2>Resolver health</h2>
                {[
                  ["Configuration", d ? "Configured" : "Read-only fixture"],
                  [
                    "Schema binding",
                    policy?.schema && policy.schema !== zeroHash
                      ? "Bound"
                      : demo
                        ? "Fixture"
                        : "Unknown",
                  ],
                  [
                    "Network",
                    error
                      ? "Unavailable"
                      : demo
                        ? "Fixture"
                        : block
                          ? "Connected"
                          : "Synchronizing",
                  ],
                  ["Index coverage", coverage],
                  ["Latest observed block", block?.toString() || "—"],
                ].map(([k, v]) => (
                  <div className="field" key={k}>
                    <span>{k}</span>
                    <strong>{v}</strong>
                  </div>
                ))}
              </section>
            </>
          )}
          {path === "/credentials" && (
            <>
              <h1>Credentials</h1>
              <p>Explore indexed attestations in this workspace.</p>
              <section className="panel">
                <div className="toolbar">
                  <input
                    placeholder="Search type, address or UID"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setPage(0);
                      updateFilters({ q: e.target.value });
                    }}
                  />
                  <select
                    aria-label="Credential status"
                    value={filter}
                    onChange={(e) => {
                      setFilter(e.target.value);
                      setPage(0);
                      updateFilters({ status: e.target.value });
                    }}
                  >
                    <option value="all">All statuses</option>
                    {[2, 3, 4].map((i) => (
                      <option key={i} value={i}>
                        {labels[i]}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => {
                      const csv = [
                        "uid,recipient,issuer,status,expiration",
                        ...filtered.map((r) =>
                          [
                            r.uid,
                            r.recipient,
                            r.attester,
                            labels[r.status],
                            r.expirationTime,
                          ].join(","),
                        ),
                      ].join("\n");
                      download(csv, "credentials.csv", "text/csv");
                    }}
                  >
                    Export CSV
                  </button>
                  <button
                    className="primary"
                    onClick={() => go("/credentials/new")}
                  >
                    Issue
                  </button>
                </div>
                <div className="toolbar">
                  <label>
                    Issuer{" "}
                    <select
                      aria-label="Issuer filter"
                      value={issuerFilter}
                      onChange={(e) =>
                        updateFilters({ issuer: e.target.value })
                      }
                    >
                      <option value="">All issuers</option>
                      {[...new Set(rows.map((r) => r.attester))].map((a) => (
                        <option key={a} value={a}>
                          {short(a)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Type{" "}
                    <select
                      aria-label="Credential type filter"
                      value={typeFilter}
                      onChange={(e) => updateFilters({ type: e.target.value })}
                    >
                      <option value="">All types</option>
                      {kinds.map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Expires from{" "}
                    <input
                      type="date"
                      value={fromFilter}
                      onChange={(e) => updateFilters({ from: e.target.value })}
                    />
                  </label>
                  <label>
                    Through{" "}
                    <input
                      type="date"
                      value={toFilter}
                      onChange={(e) => updateFilters({ to: e.target.value })}
                    />
                  </label>
                  <details>
                    <summary>Columns</summary>
                    {[
                      ["issuer", "Issuer"],
                      ["issued", "Issued at"],
                      ["uid", "Attestation UID"],
                    ].map(([key, label]) => (
                      <label key={key}>
                        <input
                          type="checkbox"
                          checked={visible.includes(key)}
                          onChange={(e) =>
                            updateFilters({
                              columns:
                                (e.target.checked
                                  ? [...visible, key]
                                  : visible.filter((v) => v !== key)
                                ).join(",") || "none",
                            })
                          }
                        />{" "}
                        {label}
                      </label>
                    ))}
                  </details>
                </div>
                {table(filtered)}
                <div className="toolbar">
                  <button disabled={!page} onClick={() => setPage(page - 1)}>
                    Previous
                  </button>{" "}
                  Page {page + 1}{" "}
                  <button
                    disabled={(page + 1) * 15 >= filtered.length}
                    onClick={() => setPage(page + 1)}
                  >
                    Next
                  </button>
                </div>
              </section>
            </>
          )}
          {path === "/credentials/new" && (
            <Issue
              enabled={
                !!d &&
                authorized &&
                !!policy &&
                !policy.paused &&
                policy.schema === d.schemaUID
              }
              min={policy?.min ?? 60n}
              max={policy?.max ?? 31536000n}
              connect={connect}
              write={write}
              d={d}
              wallet={wallet}
            />
          )}
          {path.startsWith("/credentials/") &&
            path != "/credentials/new" &&
            (() => {
              const r =
                detailRow || rows.find((r) => r.uid === path.split("/")[2]);
              return r ? (
                detail(r)
              ) : (
                <>
                  <h1>Credential details</h1>
                  <p>
                    Credential is outside indexed coverage. Use public
                    verification.
                  </p>
                  <button
                    onClick={() => go("/verify?uid=" + path.split("/")[2])}
                  >
                    Verify UID
                  </button>
                </>
              );
            })()}
          {path === "/verify" && (
            <>
              <div className="eyebrow">PUBLIC VERIFICATION</div>
              <h1>Verify a credential</h1>
              <p>
                Inspect an attestation directly against the selected resolver.
                No wallet required.
              </p>
              <section className="panel">
                <label>
                  Verification network
                  <select
                    value={chain}
                    onChange={(e) => {
                      setResult(null);
                      setVerifyError("");
                      router.replace(
                        "/verify?chain=" +
                          e.target.value +
                          (uid ? "&uid=" + encodeURIComponent(uid) : ""),
                      );
                    }}
                  >
                    {configuredDeployments.length ? (
                      configuredDeployments.map((x) => (
                        <option key={x.chainId} value={x.chainId}>
                          {chains.find((c) => c.id === x.chainId)?.name}
                        </option>
                      ))
                    ) : (
                      <option value={31337}>Local fixture</option>
                    )}
                  </select>
                </label>
                <form
                  className="toolbar"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void verify(uid);
                  }}
                >
                  <input
                    aria-label="Attestation UID"
                    placeholder="0x… Attestation UID"
                    value={uid}
                    onChange={(e) => setUid(e.target.value)}
                  />
                  <button className="primary">Verify</button>
                </form>
                {demo && (
                  <p>
                    Fixture example{" "}
                    <button
                      className="link"
                      onClick={() => setUid(rows[0]?.uid || "")}
                    >
                      {short(rows[0]?.uid || "")}
                    </button>
                  </p>
                )}
                {verifyError && <p role="alert">{verifyError}</p>}
              </section>
              {result && detail(result)}
            </>
          )}
          {path === "/policies" && (
            <>
              <h1>Resolver policies</h1>
              <p>Immutable rules and current issuance controls.</p>
              <section className="panel">
                <h2>Lifetime policy</h2>
                {[
                  ["Minimum lifetime", policy?.min.toString() || "60"],
                  ["Maximum lifetime", policy?.max.toString() || "31536000"],
                  ["Expiration", "Mandatory"],
                  ["Revocability", "Mandatory"],
                  [
                    "Issuance",
                    policy ? (policy.paused ? "Paused" : "Active") : "Fixture",
                  ],
                  [
                    "Schema",
                    "bytes32 credentialType, bytes32 credentialId, bytes32 metadataHash",
                  ],
                ].map(([k, v]) => (
                  <div className="field" key={k}>
                    <span>{k}</span>
                    <strong>{v}</strong>
                  </div>
                ))}
                {admin && d && (
                  <button
                    onClick={async () => {
                      if (await ask("Change issuance pause state?"))
                        void write(d.resolver, resolverAbi, "setPaused", [
                          !policy?.paused,
                        ]).catch((e) => setMessage(String(e)));
                    }}
                  >
                    Toggle issuance pause
                  </button>
                )}
              </section>
            </>
          )}
          {path === "/issuers" && (
            <>
              <h1>Issuer management</h1>
              <p>
                Removing permission prevents new issuance. Existing credentials
                remain valid.
              </p>
              <section className="panel">
                <h2>Issuer permissions</h2>
                {[...new Set(d ? issuers : rows.map((r) => r.attester))].map(
                  (a) => (
                    <div className="field" key={a}>
                      <span className="mono">{short(a)}</span>
                      <span>
                        {
                          rows.filter(
                            (r) => r.attester.toLowerCase() === a.toLowerCase(),
                          ).length
                        }{" "}
                        indexed credentials · {demo ? "Fixture" : "Authorized"}
                      </span>
                      <CopyButton value={a} />
                    </div>
                  ),
                )}
                {!demo && (
                  <details>
                    <summary>Authorization history</summary>
                    {events
                      .filter((e) => e.label.startsWith("Issuer "))
                      .map((e, i) => (
                        <div className="field" key={e.tx + i}>
                          <span>{e.label}</span>
                          <span className="mono">
                            {short(e.actor)} · Block {e.block.toString()}
                          </span>
                        </div>
                      ))}
                  </details>
                )}
                {admin && d && (
                  <IssuerForm
                    ask={ask}
                    submit={(a, grant) =>
                      write(
                        d.resolver,
                        resolverAbi,
                        grant ? "grantRole" : "revokeRole",
                        [hash("ISSUER_ROLE"), a],
                      )
                    }
                  />
                )}{" "}
                {!admin && (
                  <p>Connect an administrator wallet to manage roles.</p>
                )}
              </section>
            </>
          )}
          {path === "/activity" && (
            <>
              <h1>Activity</h1>
              <p>Indexed events · {coverage}</p>
              {demo ? (
                <section className="panel">
                  <p>Read-only fixture · No on-chain event history.</p>
                </section>
              ) : (
                <ActivityHistory
                  events={events}
                  chain={chain}
                  onOpen={(uid) => go("/credentials/" + uid)}
                />
              )}
            </>
          )}
          {path === "/contracts" && (
            <>
              <h1>Contracts</h1>
              <p>Deployment configuration and protocol addresses.</p>
              <section className="panel">
                {d ? (
                  Object.entries(d).map(([k, v]) => (
                    <div className="field" key={k}>
                      <span>{k}</span>
                      <strong className="mono">{String(v)}</strong>
                    </div>
                  ))
                ) : (
                  <p>
                    No deployment configured. Set NEXT_PUBLIC_DEPLOYMENT to a
                    verified manifest.
                  </p>
                )}
                <button
                  onClick={() =>
                    download(
                      JSON.stringify(resolverAbi, null, 2),
                      "resolver-abi.json",
                      "application/json",
                    )
                  }
                >
                  Download resolver ABI
                </button>
              </section>
            </>
          )}
          {path === "/settings" && (
            <>
              <h1>Workspace settings</h1>
              <p>Network and connection preferences.</p>
              <section className="panel">
                <h2>Active network</h2>
                <label>
                  Deployment{" "}
                  <select
                    value={chain}
                    onChange={(e) =>
                      router.push("/settings?chain=" + e.target.value)
                    }
                  >
                    {configuredDeployments.length ? (
                      configuredDeployments.map((x) => (
                        <option key={x.chainId} value={x.chainId}>
                          {chains.find((c) => c.id === x.chainId)?.name}
                        </option>
                      ))
                    ) : (
                      <option value={31337}>Local fixture</option>
                    )}
                  </select>
                </label>
                <p>
                  {chains.find((c) => c.id === chain)?.name} · {chain}
                </p>
                <button onClick={switchChain}>Switch wallet to network</button>
                <p>
                  Configure the deployment using NEXT_PUBLIC_DEPLOYMENT and
                  restart the application.
                </p>
              </section>
            </>
          )}
          {path === "/docs" && (
            <>
              <h1>Integration guide</h1>
              <section className="panel">
                <h2>Verify on-chain</h2>
                <p>
                  Call getCredentialStatus on the bound resolver. Status 2
                  indicates a valid credential at the observed block.
                </p>
                <pre>
                  {
                    'const status = await publicClient.readContract({\n  address: resolver, abi,\n  functionName: "getCredentialStatus", args: [uid]\n})'
                  }
                </pre>
              </section>
            </>
          )}
          {!active && (
            <>
              <h1>Page not found</h1>
              <button onClick={() => go("/")}>Return to overview</button>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
function download(data: string, name: string, type: string) {
  const u = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  URL.revokeObjectURL(u);
}
function IssuerForm({
  submit,
  ask,
}: {
  ask: (description: string) => Promise<boolean>;
  submit: (a: Address, g: boolean) => Promise<unknown>;
}) {
  const [a, setA] = useState(""),
    [err, setErr] = useState("");
  return (
    <form className="toolbar" onSubmit={(e) => e.preventDefault()}>
      <input
        placeholder="Issuer address"
        value={a}
        onChange={(e) => setA(e.target.value)}
      />
      {[true, false].map((g) => (
        <button
          key={String(g)}
          type="button"
          onClick={async () => {
            if (!isAddress(a)) {
              setErr("Invalid address");
              return;
            }
            if (
              await ask(
                (g ? "Authorize" : "Remove authorization for") + " " + a + "?",
              )
            )
              void submit(a, g).catch((e) => setErr(String(e)));
          }}
        >
          {g ? "Authorize" : "Remove"}
        </button>
      ))}
      <span role="alert">{err}</span>
    </form>
  );
}
function Issue({
  enabled,
  connect,
  write,
  d,
  wallet,
  min,
  max,
}: {
  min: bigint;
  max: bigint;
  enabled: boolean;
  connect: () => void;
  write: WriteFn;
  d: ReturnType<typeof deployment>;
  wallet?: Address;
}) {
  const schema = z.object({
    recipient: z
      .string()
      .refine((v) => Boolean(isAddress(v)), "Enter a valid address"),
    kind: z.string().min(1),
    id: z.string().trim().min(1, "Enter an identifier"),
    metadata: z
      .string()
      .refine(
        (v) => !v || /^0x[0-9a-fA-F]{64}$/.test(v),
        "Enter a bytes32 commitment",
      ),
    seconds: z
      .string()
      .regex(/^\d+$/, "Enter whole seconds")
      .refine(
        (v) => /^\d+$/.test(v) && BigInt(v) >= min && BigInt(v) <= max,
        "Lifetime outside resolver policy",
      ),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      recipient: "",
      kind: kinds[0],
      id: "",
      metadata: "",
      seconds: "86400",
    },
  });
  const [recipient, kind, id, seconds, metadata] = form.watch([
    "recipient",
    "kind",
    "id",
    "seconds",
    "metadata",
  ]);
  const setRecipient = (v: string) => form.setValue("recipient", v);
  const setKind = (v: string) => form.setValue("kind", v);
  const setId = (v: string) => form.setValue("id", v);
  const setSeconds = (v: string) => form.setValue("seconds", v);
  const [step, setStep] = useState(0),
    [err, setErr] = useState("");
  const [customDuration, setCustomDuration] = useState(false);
  const [expiration, setExpiration] = useState(0n),
    [gas, setGas] = useState<string>("Unavailable");
  const payload = encodeCredential(
    hash(kind),
    hash(id),
    (metadata || zeroHash) as Hex,
  );
  const request = {
    schema: d?.schemaUID || zeroHash,
    data: {
      recipient: recipient as Address,
      expirationTime: expiration,
      revocable: true,
      refUID: zeroHash,
      data: payload,
      value: 0n,
    },
  };
  function localDate(seconds: number) {
    const value = new Date(seconds * 1000);
    return Number.isFinite(value.getTime())
      ? new Date(value.getTime() - value.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16)
      : "";
  }
  return (
    <>
      <h1>Issue credential</h1>
      <p>Issue a revocable, time-limited EAS attestation.</p>
      <section className="panel form">
        <div className="eyebrow">STEP {step + 1} OF 4</div>
        {step === 0 ? (
          <>
            <h2>Recipient</h2>
            <label>
              Wallet address
              <input
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="0x…"
              />
            </label>
          </>
        ) : step === 1 ? (
          <>
            <h2>Credential details</h2>
            <label>
              Classification
              <select value={kind} onChange={(e) => setKind(e.target.value)}>
                {kinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Credential identifier
              <input value={id} onChange={(e) => setId(e.target.value)} />
            </label>
            <label>
              Metadata commitment (optional bytes32)
              <input
                value={metadata}
                onChange={(e) => form.setValue("metadata", e.target.value)}
                placeholder="0x…"
              />
            </label>
            <p>Canonical encoded payload</p>
            <code className="mono">{payload}</code>
          </>
        ) : step === 2 ? (
          <>
            <h2>Validity</h2>
            <label>
              Duration preset
              <select
                value={
                  customDuration
                    ? "custom"
                    : ["86400", "604800", "2592000", "31536000"].includes(
                          seconds,
                        )
                      ? seconds
                      : "custom"
                }
                onChange={(e) => {
                  setCustomDuration(e.target.value === "custom");
                  if (e.target.value !== "custom") setSeconds(e.target.value);
                }}
              >
                <option value="86400">1 day</option>
                <option value="604800">7 days</option>
                <option value="2592000">30 days</option>
                <option value="31536000">365 days</option>
                <option value="custom">Custom</option>
              </select>
            </label>
            <label>
              Duration in seconds
              <input
                value={seconds}
                onChange={(e) => setSeconds(e.target.value)}
              />
            </label>
            <label>
              Expiration (local time)
              <input
                type="datetime-local"
                value={localDate(
                  Math.floor(Date.now() / 1000) + (Number(seconds) || 0),
                )}
                onChange={(e) => {
                  const t = Math.floor(
                    new Date(e.target.value).getTime() / 1000,
                  );
                  if (Number.isFinite(t))
                    setSeconds(
                      String(Math.max(0, t - Math.floor(Date.now() / 1000))),
                    );
                }}
              />
            </label>
            <p>
              Revocable · Required. Policy: {min.toString()}–{max.toString()}{" "}
              seconds.
            </p>
          </>
        ) : (
          <>
            <h2>Review issuance</h2>
            {[
              ["Issuing wallet", wallet || "Not connected"],
              ["Recipient", recipient],
              ["Network", d?.chainId.toString() || "Unavailable"],
              ["Schema UID", d?.schemaUID || "Unavailable"],
              ["Resolver", d?.resolver || "Unavailable"],
              [
                "Expiration",
                new Date(Number(expiration) * 1000).toLocaleString(),
              ],
              ["Estimated gas", gas],
              ["Credential type", kind],
              ["Identifier", id],
              ["Encoded payload", payload],
            ].map(([k, v]) => (
              <div className="field" key={k}>
                <span>{k}</span>
                <strong className="mono">{v}</strong>
              </div>
            ))}
            <p>
              All attestation fields are public on-chain. Avoid including
              personal information.
            </p>
          </>
        )}
        {err && <p role="alert">{err}</p>}
        <div className="toolbar">
          {step > 0 && <button onClick={() => setStep(step - 1)}>Back</button>}
          {step < 3 ? (
            <button
              className="primary"
              onClick={async () => {
                const fields =
                  step === 0
                    ? ["recipient" as const]
                    : step === 1
                      ? ["kind" as const, "id" as const, "metadata" as const]
                      : ["seconds" as const];
                if (!(await form.trigger(fields))) {
                  setErr(
                    fields
                      .map((f) => form.getFieldState(f).error?.message)
                      .filter(Boolean)
                      .join(". "),
                  );
                  return;
                }
                setErr("");
                if (step === 2) {
                  const expires =
                    BigInt(Math.floor(Date.now() / 1000)) + BigInt(seconds);
                  setExpiration(expires);
                  if (d && wallet) {
                    try {
                      const estimate = await client(
                        d.chainId,
                      ).estimateContractGas({
                        address: d.eas,
                        abi: easAbi,
                        functionName: "attest",
                        args: [
                          {
                            ...request,
                            data: { ...request.data, expirationTime: expires },
                          },
                        ],
                        account: wallet,
                      });
                      setGas(estimate.toString());
                    } catch {
                      setGas("Unavailable");
                    }
                  }
                }
                setStep(step + 1);
              }}
            >
              Continue
            </button>
          ) : enabled && d ? (
            <button
              className="primary"
              onClick={() => {
                void write(d.eas, easAbi, "attest", [request]).catch(
                  (e: unknown) => setErr(String(e)),
                );
              }}
            >
              Submit transaction
            </button>
          ) : (
            <button onClick={connect} disabled={!!wallet || !d}>
              {!d
                ? "Live deployment required"
                : wallet
                  ? "Issuer role required"
                  : "Connect wallet"}
            </button>
          )}
        </div>
      </section>
    </>
  );
}
