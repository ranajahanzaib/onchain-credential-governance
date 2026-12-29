"use client";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  MinusCircle,
} from "lucide-react";
import { useState } from "react";
import { keccak256, type Hex } from "viem";
import {
  client,
  date,
  decodeCredential,
  labels,
  type Deployment,
} from "../lib/chain";

type RecordData = {
  uid: Hex;
  schema: Hex;
  data: Hex;
  time: bigint;
  expirationTime: bigint;
  revocationTime: bigint;
  status: number;
  recipient: string;
  attester: string;
  revocable: boolean;
  refUID: Hex;
};
export function explorerLinks(chain: number, uid: Hex, tx?: string) {
  const bases: Record<number, { explorer: string; scan: string }> = {
    84532: {
      explorer: "https://sepolia.basescan.org",
      scan: "https://base-sepolia.easscan.org",
    },
    11155420: {
      explorer: "https://sepolia-optimism.etherscan.io",
      scan: "https://optimism-sepolia.easscan.org",
    },
  };
  const b = bases[chain];
  return b
    ? {
        scan: b.scan + "/attestation/view/" + uid,
        explorer: b.explorer,
        transaction: tx ? b.explorer + "/tx/" + tx : undefined,
      }
    : null;
}
export function VerificationChecks({
  record,
  expectedSchema,
  observed,
}: {
  record: RecordData;
  expectedSchema?: Hex;
  observed?: bigint;
}) {
  let fields = false;
  try {
    const [kind, id] = decodeCredential(record.data);
    fields =
      kind !== "0x" + "00".repeat(32) &&
      id !== "0x" + "00".repeat(32) &&
      record.revocable &&
      record.expirationTime > record.time;
  } catch {}
  const exists = record.status !== 0;
  const checks = [
    ["Attestation exists", exists],
    [
      "Expected schema",
      exists &&
        (expectedSchema
          ? record.schema === expectedSchema
          : record.status !== 1),
    ],
    ["Credential fields valid", exists && fields],
    ["Not revoked", exists && record.revocationTime === 0n],
    [
      "Not expired",
      exists &&
        (observed !== undefined
          ? record.expirationTime > observed
          : record.status === 2),
    ],
  ] as const;
  return (
    <section className="panel">
      <h2>Verification checks</h2>
      {checks.map(([label, pass]) => (
        <div className="field" key={label}>
          <span>{label}</span>
          <strong className="check-result">
            {pass ? <CheckCircle2 size={16} /> : <MinusCircle size={16} />}{" "}
            {pass ? "Passed" : "Not established"}
          </strong>
        </div>
      ))}
      <p>
        Technical validity does not establish the issuer’s identity or the truth
        of a qualification.
      </p>
    </section>
  );
}
export function CredentialEvidence({
  record,
  chain,
  deployment,
  tx,
}: {
  record: RecordData;
  chain: number;
  deployment: Deployment | null;
  tx?: string;
}) {
  const [message, setMessage] = useState(""),
    [commitment, setCommitment] = useState("");
  let payload: readonly Hex[] = [];
  try {
    payload = decodeCredential(record.data);
  } catch {}
  const links = explorerLinks(chain, record.uid, tx);
  async function report() {
    if (!deployment) {
      setMessage("Reports require a live deployment.");
      return;
    }
    try {
      const c = client(chain),
        block = await c.getBlock();
      const [status, a] = (await c.readContract({
        address: deployment.resolver,
        abi: (await import("../lib/chain")).resolverAbi,
        functionName: "getCredentialDetails",
        args: [record.uid],
        blockNumber: block.number,
      })) as [number, RecordData];
      const data = {
        chainId: chain,
        contracts: {
          eas: deployment.eas,
          registry: deployment.registry,
          resolver: deployment.resolver,
        },
        schemaUID: deployment.schemaUID,
        attestationUID: record.uid,
        status: labels[Number(status)],
        observedBlock: block.number,
        observedBlockHash: block.hash,
        observedTimestamp: block.timestamp,
        attestation: a,
      };
      const url = URL.createObjectURL(
        new Blob(
          [
            JSON.stringify(
              data,
              (_, v) => (typeof v === "bigint" ? v.toString() : v),
              2,
            ),
          ],
          { type: "application/json" },
        ),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "credential-" + record.uid + ".json";
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setMessage("Verification report unavailable. Check the RPC connection.");
    }
  }
  async function checkFile(file?: File) {
    if (!file) return;
    const hash = keccak256(new Uint8Array(await file.arrayBuffer()));
    setCommitment(
      hash === payload[2] ? "Commitment matches" : "Commitment does not match",
    );
  }
  return (
    <section className="panel evidence">
      <h2>Credential lifecycle</h2>
      <div className="lifecycle">
        <div>
          <i />
          <b>Issued</b>
          <small>{date(record.time)}</small>
        </div>
        <div>
          <i />
          <b>{record.revocationTime ? "Revoked" : labels[record.status]}</b>
          <small>
            {record.revocationTime
              ? date(record.revocationTime)
              : "Current status"}
          </small>
        </div>
        <div>
          <i />
          <b>Expires</b>
          <small>{date(record.expirationTime)}</small>
        </div>
      </div>
      <h2>Encoded payload</h2>
      {["Credential type", "Credential ID", "Metadata commitment"].map(
        (label, i) => (
          <div className="field" key={label}>
            <span>{label}</span>
            <strong className="mono">{payload[i] || "Unavailable"}</strong>
          </div>
        ),
      )}
      {payload[2] && payload[2] !== "0x" + "00".repeat(32) && (
        <label className="file-check">
          Verify evidence locally
          <input
            type="file"
            onChange={(e) => void checkFile(e.target.files?.[0])}
          />
        </label>
      )}
      {commitment && <p role="status">{commitment}</p>}
      <div className="toolbar">
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(
                window.location.origin +
                  "/verify?chain=" +
                  chain +
                  "&uid=" +
                  record.uid,
              );
              setMessage("Verification link copied.");
            } catch {
              setMessage("Clipboard unavailable.");
            }
          }}
        >
          Copy verification link
        </button>
        <button disabled={!deployment} onClick={() => void report()}>
          <Download size={16} /> Download verification report
        </button>
        {links?.transaction && (
          <a
            className="external-link"
            href={links.transaction}
            target="_blank"
            rel="noreferrer"
          >
            View transaction <ExternalLink size={14} />
          </a>
        )}
        {links && (
          <a
            className="external-link"
            href={links.scan}
            target="_blank"
            rel="noreferrer"
          >
            EAS Scan <ExternalLink size={14} />
          </a>
        )}
      </div>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
